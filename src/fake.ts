// @ts-types="@types/node-forge"
import forge from "node-forge";
import type { Certificate } from "./certificate.ts";
import { formatDateTime } from "./datetime.ts";
import { lineTotalCents } from "./line-total.ts";
import type { RegistryEntry } from "./registry.ts";
import type { Fetch } from "./transport.ts";
import { NFE_NAMESPACE } from "./nfce/build.ts";
import { gzipBase64 } from "./nfse/client.ts";

const CANCELLATION_EVENT = "110111";

/** A SEFAZ outcome the fake should answer with instead of authorizing. */
export interface FakeRejection {
  readonly code: number;
  readonly message: string;
}

/** What the fake registry lookup answers: the registrations found, empty for none. */
export type FakeRegistry = (
  query: { readonly state: string; readonly document: string },
) => readonly RegistryEntry[];

export interface FakeSefazOptions {
  /**
   * Answers the registry lookup (CadConsultaCadastro4). By default every
   * document has one enabled registration, "SIMPLES NACIONAL".
   */
  readonly registry?: FakeRegistry;
  /** Decides, per access key, whether to reject instead of authorizing. */
  readonly reject?: (accessKey: string) => FakeRejection | undefined;
  /** Clock, for deterministic tests. */
  readonly now?: () => Date;
  /**
   * NF-e addressed to the interested party, served by the distribution
   * service: a summary (`resNFe`) at first and the full `nfeProc` once the
   * recipient registers a manifestation for the key.
   */
  readonly inbound?: readonly FakeInboundInvoice[];
  /**
   * Access keys whose manifestation was registered before this fake was
   * created, in order: their full `nfeProc` follows the summaries in the feed.
   * Lets a stateless caller rebuild the same feed on every request.
   */
  readonly manifested?: readonly string[];
  /** Answer every distribution query with cStat 656 (consumo indevido). */
  readonly distributionBlocked?: boolean;
}

/** An NF-e the fake distribution service delivers to the recipient. */
export interface FakeInboundInvoice {
  readonly accessKey: string;
  readonly issuerCnpj: string;
  readonly issuerName: string;
  readonly recipientCnpj: string;
  readonly issuedAt: string;
  readonly items: readonly {
    readonly code: string;
    readonly description: string;
    readonly gtin?: string;
    readonly ncm: string;
    readonly cest?: string;
    readonly cfop: string;
    readonly unit: string;
    readonly quantity: number;
    readonly unitPriceCents: number;
  }[];
}

function money(centsValue: number): string {
  return (centsValue / 100).toFixed(2);
}

function invoiceTotal(invoice: FakeInboundInvoice): number {
  return invoice.items.reduce(
    (total, item) => total + lineTotalCents(item.quantity, item.unitPriceCents),
    0,
  );
}

function fakeSummary(invoice: FakeInboundInvoice, environment: string): string {
  return `<resNFe xmlns="${NFE_NAMESPACE}" versao="1.01"><chNFe>${invoice.accessKey}</chNFe>` +
    `<CNPJ>${invoice.issuerCnpj}</CNPJ><xNome>${invoice.issuerName}</xNome><IE>041234561</IE>` +
    `<dhEmi>${invoice.issuedAt}</dhEmi><tpNF>1</tpNF><vNF>${money(invoiceTotal(invoice))}</vNF>` +
    `<digVal>ZmFrZQ==</digVal><dhRecbto>${invoice.issuedAt}</dhRecbto>` +
    `<nProt>${environment}${invoice.accessKey.slice(-14)}</nProt><cSitNFe>1</cSitNFe></resNFe>`;
}

function fakeFull(invoice: FakeInboundInvoice, environment: string): string {
  const items = invoice.items.map((item, index) =>
    `<det nItem="${index + 1}"><prod><cProd>${item.code}</cProd>` +
    `<cEAN>${item.gtin ?? "SEM GTIN"}</cEAN><xProd>${item.description}</xProd>` +
    `<NCM>${item.ncm}</NCM>${item.cest ? `<CEST>${item.cest}</CEST>` : ""}` +
    `<CFOP>${item.cfop}</CFOP><uCom>${item.unit}</uCom>` +
    `<qCom>${item.quantity.toFixed(4)}</qCom><vUnCom>${
      (item.unitPriceCents / 100).toFixed(10)
    }</vUnCom><vProd>${money(lineTotalCents(item.quantity, item.unitPriceCents))}</vProd>` +
    `<cEANTrib>${item.gtin ?? "SEM GTIN"}</cEANTrib><uTrib>${item.unit}</uTrib>` +
    `<qTrib>${item.quantity.toFixed(4)}</qTrib><vUnTrib>${
      (item.unitPriceCents / 100).toFixed(10)
    }</vUnTrib><indTot>1</indTot></prod></det>`
  ).join("");
  return `<nfeProc xmlns="${NFE_NAMESPACE}" versao="4.00"><NFe><infNFe Id="NFe${invoice.accessKey}" ` +
    `versao="4.00"><ide><cUF>${invoice.accessKey.slice(0, 2)}</cUF><mod>55</mod>` +
    `<dhEmi>${invoice.issuedAt}</dhEmi><tpNF>1</tpNF><tpAmb>${environment}</tpAmb></ide>` +
    `<emit><CNPJ>${invoice.issuerCnpj}</CNPJ><xNome>${invoice.issuerName}</xNome></emit>` +
    `<dest><CNPJ>${invoice.recipientCnpj}</CNPJ></dest>${items}<total><ICMSTot>` +
    `<vProd>${money(invoiceTotal(invoice))}</vProd><vNF>${
      money(invoiceTotal(invoice))
    }</vNF></ICMSTot></total></infNFe></NFe><protNFe versao="4.00"><infProt>` +
    `<tpAmb>${environment}</tpAmb><chNFe>${invoice.accessKey}</chNFe>` +
    `<nProt>${environment}${invoice.accessKey.slice(-14)}</nProt><cStat>100</cStat>` +
    `<xMotivo>Autorizado o uso da NF-e</xMotivo></infProt></protNFe></nfeProc>`;
}

/**
 * A `fetch` that answers the NFC-e SOAP services in memory, for development
 * and tests: authorizes every invoice (unless `reject` says otherwise),
 * remembers what it authorized for protocol queries and registers
 * cancellations. Nothing leaves the process.
 */
export function createFakeSefaz(options: FakeSefazOptions = {}): Fetch {
  const now = options.now ?? (() => new Date());
  const authorized = new Map<string, string>();
  const cancelled = new Map<string, string>();
  let sequence = 0;
  const feed: { nsu: number; schema: string; xml: string }[] = [];
  const manifested = new Set<string>();
  let feedEnvironment: string | undefined;
  const fillFeed = (environment: string) => {
    if (feedEnvironment) return;
    feedEnvironment = environment;
    for (const invoice of options.inbound ?? []) {
      feed.push({
        nsu: feed.length + 1,
        schema: "resNFe_v1.01.xsd",
        xml: fakeSummary(invoice, environment),
      });
    }
    for (const accessKey of options.manifested ?? []) {
      const invoice = options.inbound?.find((candidate) => candidate.accessKey === accessKey);
      if (!invoice || manifested.has(accessKey)) continue;
      manifested.add(accessKey);
      manifested.add(`210210:${accessKey}`);
      feed.push({
        nsu: feed.length + 1,
        schema: "procNFe_v4.00.xsd",
        xml: fakeFull(invoice, environment),
      });
    }
  };
  const nextProtocol = () => `9${String(++sequence).padStart(14, "0")}`;

  return (_url, init) => {
    const action = /action="[^"]*\/([^"/]+)\/[^"/]+"/.exec(
      new Headers(init.headers).get("content-type") ?? "",
    )?.[1];
    const body = String(init.body ?? "");
    const environment = /<tpAmb>(\d)<\/tpAmb>/.exec(body)?.[1] ?? "2";
    const receivedAt = formatDateTime(now(), -240);

    switch (action) {
      case "NFeStatusServico4":
        return respond(
          `<retConsStatServ xmlns="${NFE_NAMESPACE}" versao="4.00"><tpAmb>${environment}</tpAmb>` +
            `<verAplic>FAKE</verAplic><cStat>107</cStat><xMotivo>Servico em Operacao</xMotivo>` +
            `<cUF>13</cUF><dhRecbto>${receivedAt}</dhRecbto><tMed>1</tMed></retConsStatServ>`,
        );
      case "NFeAutorizacao4": {
        const accessKey = /Id="NFe(\d{44})"/.exec(body)?.[1] ?? "";
        const rejection = options.reject?.(accessKey);
        if (rejection) {
          return respond(
            `<retEnviNFe xmlns="${NFE_NAMESPACE}" versao="4.00"><tpAmb>${environment}</tpAmb>` +
              `<verAplic>FAKE</verAplic><cStat>104</cStat><xMotivo>Lote processado</xMotivo>` +
              `<cUF>13</cUF><dhRecbto>${receivedAt}</dhRecbto>` +
              protocol(environment, accessKey, receivedAt, undefined, rejection) +
              `</retEnviNFe>`,
          );
        }
        const prot = protocol(environment, accessKey, receivedAt, nextProtocol(), {
          code: 100,
          message: "Autorizado o uso da NF-e",
        });
        authorized.set(accessKey, prot);
        return respond(
          `<retEnviNFe xmlns="${NFE_NAMESPACE}" versao="4.00"><tpAmb>${environment}</tpAmb>` +
            `<verAplic>FAKE</verAplic><cStat>104</cStat><xMotivo>Lote processado</xMotivo>` +
            `<cUF>13</cUF><dhRecbto>${receivedAt}</dhRecbto>${prot}</retEnviNFe>`,
        );
      }
      case "NFeConsultaProtocolo4": {
        const accessKey = /<chNFe>(\d{44})<\/chNFe>/.exec(body)?.[1] ?? "";
        const prot = authorized.get(accessKey);
        const cancellation = cancelled.get(accessKey);
        return respond(
          `<retConsSitNFe xmlns="${NFE_NAMESPACE}" versao="4.00"><tpAmb>${environment}</tpAmb>` +
            `<verAplic>FAKE</verAplic>` +
            (prot && cancellation
              ? `<cStat>101</cStat><xMotivo>Cancelamento de NF-e homologado</xMotivo>` +
                `<cUF>13</cUF><chNFe>${accessKey}</chNFe>${prot}${cancellation}`
              : prot
              ? `<cStat>100</cStat><xMotivo>Autorizado o uso da NF-e</xMotivo><cUF>13</cUF>` +
                `<chNFe>${accessKey}</chNFe>${prot}`
              : `<cStat>217</cStat><xMotivo>Rejeicao: NF-e nao consta na base de dados da SEFAZ</xMotivo>` +
                `<cUF>13</cUF><chNFe>${accessKey}</chNFe>`) +
            `</retConsSitNFe>`,
        );
      }
      case "NFeDistribuicaoDFe": {
        fillFeed(environment);
        return distribution(body, environment, receivedAt);
      }
      case "NFeRecepcaoEvento4": {
        if (/<cOrgao>91<\/cOrgao>/.test(body)) {
          fillFeed(environment);
          return manifestation(body, environment, receivedAt);
        }
        const accessKey = /<chNFe>(\d{44})<\/chNFe>/.exec(body)?.[1] ?? "";
        const type = /<tpEvento>(\d+)<\/tpEvento>/.exec(body)?.[1] ?? "110111";
        const eventSequence = /<nSeqEvento>(\d+)<\/nSeqEvento>/.exec(body)?.[1] ?? "1";
        const lot = (result: string) =>
          `<retEnvEvento xmlns="${NFE_NAMESPACE}" versao="1.00"><idLote>1</idLote>` +
          `<tpAmb>${environment}</tpAmb><verAplic>FAKE</verAplic><cOrgao>13</cOrgao>` +
          `<cStat>128</cStat><xMotivo>Lote de Evento Processado</xMotivo>${result}</retEnvEvento>`;
        const eventResult = (code: number, message: string, number?: string) =>
          `<retEvento versao="1.00"><infEvento><tpAmb>${environment}</tpAmb>` +
          `<verAplic>FAKE</verAplic><cOrgao>13</cOrgao><cStat>${code}</cStat>` +
          `<xMotivo>${message}</xMotivo><chNFe>${accessKey}</chNFe>` +
          `<tpEvento>${type}</tpEvento><nSeqEvento>${eventSequence}</nSeqEvento>` +
          `<dhRegEvento>${receivedAt}</dhRegEvento>` +
          (number ? `<nProt>${number}</nProt>` : "") + `</infEvento></retEvento>`;
        if (type === CANCELLATION_EVENT && cancelled.has(accessKey)) {
          return respond(lot(eventResult(573, "Rejeicao: Duplicidade de evento")));
        }
        const registered = eventResult(135, "Evento registrado e vinculado a NF-e", nextProtocol());
        if (type === CANCELLATION_EVENT) {
          const event = /<evento[\s>][\s\S]*<\/evento>/.exec(body)?.[0] ?? "";
          cancelled.set(
            accessKey,
            `<procEventoNFe versao="1.00">${event}${registered}</procEventoNFe>`,
          );
        }
        return respond(lot(registered));
      }
      case "NFeInutilizacao4": {
        const id = /<infInut Id="ID(\d{41})"/.exec(body)?.[1] ?? "";
        return respond(
          `<retInutNFe xmlns="${NFE_NAMESPACE}" versao="4.00"><infInut>` +
            `<tpAmb>${environment}</tpAmb><verAplic>FAKE</verAplic><cStat>102</cStat>` +
            `<xMotivo>Inutilizacao de numero homologado</xMotivo><cUF>${id.slice(0, 2)}</cUF>` +
            `<ano>${id.slice(2, 4)}</ano><CNPJ>${id.slice(4, 18)}</CNPJ><mod>${
              id.slice(18, 20)
            }</mod>` +
            `<serie>${Number(id.slice(20, 23))}</serie><nNFIni>${
              Number(id.slice(23, 32))
            }</nNFIni>` +
            `<nNFFin>${Number(id.slice(32, 41))}</nNFFin><dhRecbto>${receivedAt}</dhRecbto>` +
            `<nProt>${nextProtocol()}</nProt></infInut></retInutNFe>`,
        );
      }
      case "CadConsultaCadastro4": {
        const state = /<UF>([A-Z]{2})<\/UF>/.exec(body)?.[1] ?? "";
        const document = /<(?:CNPJ|CPF|IE)>(\d+)<\/(?:CNPJ|CPF|IE)>/.exec(body)?.[1] ?? "";
        const entries = (options.registry ?? defaultRegistry)({ state, document });
        return respond(registryAnswer(state, document, receivedAt, entries));
      }
      default:
        return Promise.resolve(new Response("Unknown service", { status: 404 }));
    }
  };

  async function distribution(body: string, environment: string, receivedAt: string) {
    const header = (code: number, message: string, last: number) =>
      `<tpAmb>${environment}</tpAmb><verAplic>FAKE</verAplic><cStat>${code}</cStat>` +
      `<xMotivo>${message}</xMotivo><dhResp>${receivedAt}</dhResp>` +
      `<ultNSU>${String(last).padStart(15, "0")}</ultNSU>` +
      `<maxNSU>${String(feed.length).padStart(15, "0")}</maxNSU>`;
    const answer = async (code: number, message: string, last: number, docs: typeof feed) => {
      const zips = await Promise.all(
        docs.map(async (doc) =>
          `<docZip NSU="${
            String(doc.nsu).padStart(15, "0")
          }" schema="${doc.schema}">${await gzipBase64(
            doc.xml,
          )}</docZip>`
        ),
      );
      return await respond(
        `<retDistDFeInt xmlns="${NFE_NAMESPACE}" versao="1.01">${header(code, message, last)}` +
          (zips.length ? `<loteDistDFeInt>${zips.join("")}</loteDistDFeInt>` : "") +
          `</retDistDFeInt>`,
        "nfeDistDFeInteresseResult",
      );
    };
    const requested = Number(/<ultNSU>(\d+)<\/ultNSU>/.exec(body)?.[1] ?? "0");
    if (options.distributionBlocked) {
      return await answer(656, "Rejeicao: Consumo Indevido", requested, []);
    }
    const accessKey = /<consChNFe><chNFe>(\d{44})<\/chNFe>/.exec(body)?.[1];
    if (accessKey) {
      const invoice = options.inbound?.find((candidate) => candidate.accessKey === accessKey);
      if (!invoice) return await answer(137, "Nenhum documento localizado", 0, []);
      const full = manifested.has(accessKey);
      return await answer(138, "Documento localizado", 0, [{
        nsu: 0,
        schema: full ? "procNFe_v4.00.xsd" : "resNFe_v1.01.xsd",
        xml: full ? fakeFull(invoice, environment) : fakeSummary(invoice, environment),
      }]);
    }
    const docs = feed.filter((doc) => doc.nsu > requested).slice(0, 50);
    if (docs.length === 0) {
      return await answer(137, "Nenhum documento localizado", feed.length, []);
    }
    return await answer(138, "Documento(s) localizado(s)", docs[docs.length - 1].nsu, docs);
  }

  function manifestation(body: string, environment: string, receivedAt: string) {
    const results = [...body.matchAll(/<evento[\s>][\s\S]*?<\/evento>/g)].map(([event]) => {
      const accessKey = /<chNFe>(\d{44})<\/chNFe>/.exec(event)?.[1] ?? "";
      const type = /<tpEvento>(\d+)<\/tpEvento>/.exec(event)?.[1] ?? "";
      const author = /<CNPJ>(\d{14})<\/CNPJ>/.exec(event)?.[1] ?? "";
      const invoice = options.inbound?.find((candidate) => candidate.accessKey === accessKey);
      const result = (code: number, message: string, number?: string) =>
        `<retEvento versao="1.00"><infEvento><tpAmb>${environment}</tpAmb>` +
        `<verAplic>FAKE</verAplic><cOrgao>91</cOrgao><cStat>${code}</cStat>` +
        `<xMotivo>${message}</xMotivo><chNFe>${accessKey}</chNFe><tpEvento>${type}</tpEvento>` +
        `<nSeqEvento>1</nSeqEvento><CNPJDest>${author}</CNPJDest>` +
        `<dhRegEvento>${receivedAt}</dhRegEvento>` +
        (number ? `<nProt>${number}</nProt>` : "") + `</infEvento></retEvento>`;
      if (!invoice) return result(217, "Rejeicao: NF-e nao consta na base de dados da SEFAZ");
      if (manifested.has(`${type}:${accessKey}`)) {
        return result(573, "Rejeicao: Duplicidade de evento");
      }
      manifested.add(`${type}:${accessKey}`);
      if (!manifested.has(accessKey)) {
        manifested.add(accessKey);
        feed.push({
          nsu: feed.length + 1,
          schema: "procNFe_v4.00.xsd",
          xml: fakeFull(invoice, environment),
        });
      }
      return result(135, "Evento registrado e vinculado a NF-e", nextProtocol());
    });
    return respond(
      `<retEnvEvento xmlns="${NFE_NAMESPACE}" versao="1.00"><idLote>1</idLote>` +
        `<tpAmb>${environment}</tpAmb><verAplic>FAKE</verAplic><cOrgao>91</cOrgao>` +
        `<cStat>128</cStat><xMotivo>Lote de Evento Processado</xMotivo>${
          results.join("")
        }</retEnvEvento>`,
    );
  }
}

const defaultRegistry: FakeRegistry = ({ state, document }) => [{
  state,
  stateRegistration: "041234561",
  ...(document.length === 11 ? { cpf: document } : { cnpj: document }),
  enabled: true,
  name: "EMPRESA DE TESTE LTDA",
  taxRegime: "SIMPLES NACIONAL",
}];

function registryAnswer(
  state: string,
  document: string,
  receivedAt: string,
  entries: readonly RegistryEntry[],
): string {
  const found = entries.length === 0
    ? `<cStat>259</cStat><xMotivo>Rejeicao: CNPJ da consulta nao cadastrado como contribuinte na UF</xMotivo>`
    : entries.length === 1
    ? `<cStat>111</cStat><xMotivo>Consulta cadastro com uma ocorrencia</xMotivo>`
    : `<cStat>112</cStat><xMotivo>Consulta cadastro com mais de uma ocorrencia</xMotivo>`;
  const field = (tag: string, value: string | undefined) =>
    value ? `<${tag}>${value}</${tag}>` : "";
  const cadastros = entries.map((entry) =>
    `<infCad><IE>${entry.stateRegistration}</IE>${field("CNPJ", entry.cnpj)}` +
    `${field("CPF", entry.cpf)}<UF>${entry.state}</UF><cSit>${entry.enabled ? 1 : 0}</cSit>` +
    `<indCredNFe>1</indCredNFe><indCredCTe>4</indCredCTe><xNome>${entry.name}</xNome>` +
    `${field("xFant", entry.tradeName)}${field("xRegApur", entry.taxRegime)}` +
    `${field("CNAE", entry.activity)}${field("dIniAtiv", entry.startedAt)}` +
    `${field("dUltSit", entry.situationSince)}${field("dBaixa", entry.closedAt)}</infCad>`
  ).join("");
  return `<retConsCad xmlns="${NFE_NAMESPACE}" versao="2.00"><infCons><verAplic>FAKE</verAplic>` +
    `${found}<UF>${state}</UF>${field(document.length === 11 ? "CPF" : "CNPJ", document)}` +
    `<dhCons>${receivedAt}</dhCons><cUF>13</cUF>${cadastros}</infCons></retConsCad>`;
}

function protocol(
  environment: string,
  accessKey: string,
  receivedAt: string,
  number: string | undefined,
  outcome: FakeRejection,
): string {
  return `<protNFe versao="4.00"><infProt><tpAmb>${environment}</tpAmb>` +
    `<verAplic>FAKE</verAplic><chNFe>${accessKey}</chNFe><dhRecbto>${receivedAt}</dhRecbto>` +
    (number ? `<nProt>${number}</nProt>` : "") +
    `<cStat>${outcome.code}</cStat><xMotivo>${outcome.message}</xMotivo></infProt></protNFe>`;
}

function respond(result: string, wrapper = "nfeResultMsg"): Promise<Response> {
  return Promise.resolve(
    new Response(
      `<soap:Envelope xmlns:soap="http://www.w3.org/2003/05/soap-envelope"><soap:Body>` +
        `<${wrapper}>${result}</${wrapper}></soap:Body></soap:Envelope>`,
      { status: 200, headers: { "Content-Type": "application/soap+xml" } },
    ),
  );
}

/**
 * A self-signed certificate for the given CNPJ, generated in memory. It signs
 * like an A1 but no SEFAZ trusts it: use it only with `createFakeSefaz`.
 */
export async function createTestCertificate(
  input: { cnpj: string; name?: string; validDays?: number },
): Promise<Certificate> {
  const pair = await crypto.subtle.generateKey(
    {
      name: "RSASSA-PKCS1-v1_5",
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: "SHA-1",
    },
    true,
    ["sign", "verify"],
  );
  const pkcs8 = new Uint8Array(await crypto.subtle.exportKey("pkcs8", pair.privateKey));
  const privateKey = forge.pki.privateKeyFromAsn1(
    forge.asn1.fromDer(forge.util.binary.raw.encode(pkcs8)),
  ) as forge.pki.rsa.PrivateKey;

  const commonName = `${input.name ?? "EMPRESA DE TESTE"}:${input.cnpj}`;
  const certificate = forge.pki.createCertificate();
  certificate.publicKey = forge.pki.setRsaPublicKey(privateKey.n, privateKey.e);
  certificate.serialNumber = "01";
  certificate.validity.notBefore = new Date(Date.now() - 60_000);
  certificate.validity.notAfter = new Date(
    Date.now() + (input.validDays ?? 365) * 24 * 60 * 60 * 1000,
  );
  const subject = [{ name: "commonName", value: commonName }];
  certificate.setSubject(subject);
  certificate.setIssuer(subject);
  certificate.sign(privateKey, forge.md.sha256.create());

  const der = forge.asn1.toDer(forge.pki.certificateToAsn1(certificate)).getBytes();
  return {
    signingKey: pair.privateKey,
    certificateBase64: forge.util.encode64(der),
    certificatePem: forge.pki.certificateToPem(certificate),
    privateKeyPem: forge.pki.privateKeyToPem(privateKey),
    cnpj: input.cnpj,
    subject: commonName,
    notBefore: certificate.validity.notBefore,
    notAfter: certificate.validity.notAfter,
  };
}
