// @ts-types="@types/node-forge"
import forge from "node-forge";
import type { Certificate } from "./certificate.ts";
import { formatDateTime } from "./datetime.ts";
import type { RegistryEntry } from "./registry.ts";
import type { Fetch } from "./transport.ts";
import { NFE_NAMESPACE } from "./nfce/build.ts";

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
      case "NFeRecepcaoEvento4": {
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

function respond(result: string): Promise<Response> {
  return Promise.resolve(
    new Response(
      `<soap:Envelope xmlns:soap="http://www.w3.org/2003/05/soap-envelope"><soap:Body>` +
        `<nfeResultMsg>${result}</nfeResultMsg></soap:Body></soap:Envelope>`,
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
