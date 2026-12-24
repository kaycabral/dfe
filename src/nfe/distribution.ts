import { gunzipBase64 } from "../nfse/client.ts";
import { NFE_NAMESPACE } from "../nfce/build.ts";
import type { Environment } from "../nfce/types.ts";
import { nationalServiceUrl, stateInfo } from "../states.ts";
import { callSoap, type Fetch } from "../transport.ts";
import { blocksOf, el, innerOf, serialize, textOf } from "../xml.ts";

/**
 * Distribution of DF-e to interested parties (`NFeDistribuicaoDFe`,
 * `distDFeInt` 1.01, NT 2014.002), served by the Ambiente Nacional.
 *
 * The service is rate limited: a query that finds nothing new (cStat 137) or
 * that reaches `maxNSU` obliges the caller to wait one hour before asking
 * again, and querying too often is answered with cStat 656 (consumo indevido),
 * which blocks the CNPJ for one hour.
 */

/** No document found for the requested NSU range. */
export const DISTRIBUTION_NOTHING_FOUND = 137;
/** Documents found. */
export const DISTRIBUTION_FOUND = 138;
/** Excessive use: the CNPJ is blocked for one hour. */
export const DISTRIBUTION_BLOCKED = 656;

export interface DistributionOptions {
  readonly environment: Environment;
  /** `fetch` with mTLS configured with the interested party's certificate. */
  readonly fetch: Fetch;
  readonly timeoutMs?: number;
}

/** Who asks: the CNPJ (or CPF) of the interested party and its state. */
export interface DistributionParty {
  readonly cnpj?: string;
  readonly cpf?: string;
  /** Two-letter state of the interested party (`cUFAutor`). */
  readonly state: string;
}

export interface InvoiceItem {
  /** `nItem`. */
  readonly line: number;
  /** `cProd`: the supplier's code. */
  readonly code: string;
  readonly description: string;
  /** Valid GTIN from `cEAN`, else from `cEANTrib`. */
  readonly gtin?: string;
  readonly ncm?: string;
  readonly cest?: string;
  readonly cfop?: string;
  /** `uCom`. */
  readonly unit: string;
  /** `qCom`, as written (up to 4 decimals). */
  readonly quantity: string;
  /** `vUnCom`, as written (up to 10 decimals). */
  readonly unitPrice: string;
  /** `vProd` in cents. */
  readonly totalCents: number;
}

interface DocumentBase {
  readonly nsu: string;
  /** Schema of the document, e.g. "procNFe_v4.00.xsd". */
  readonly schema: string;
  /** Decompressed XML. */
  readonly xml: string;
}

/** Summary of an NF-e addressed to the party (`resNFe`), before the manifestation. */
export interface InvoiceSummary extends DocumentBase {
  readonly kind: "summary";
  readonly accessKey: string;
  readonly issuerCnpj?: string;
  readonly issuerCpf?: string;
  readonly issuerName: string;
  readonly issuerStateRegistration?: string;
  readonly issuedAt: string;
  /** 0 entry, 1 exit. */
  readonly operationType: number;
  readonly totalCents: number;
  readonly protocol?: string;
  /** 1 authorized, 2 denied, 3 cancelled. */
  readonly situation: number;
}

/** Full NF-e with its authorization protocol (`nfeProc`). */
export interface FullInvoice extends DocumentBase {
  readonly kind: "full";
  readonly accessKey: string;
  readonly issuerCnpj?: string;
  readonly issuerCpf?: string;
  readonly issuerName: string;
  readonly issuedAt: string;
  readonly totalCents: number;
  readonly protocol?: string;
  readonly items: readonly InvoiceItem[];
}

/** An event about an NF-e of interest: summary (`resEvento`) or full (`procEventoNFe`). */
export interface InvoiceEvent extends DocumentBase {
  readonly kind: "event";
  readonly accessKey: string;
  readonly eventType: string;
  readonly description?: string;
  readonly sequence: number;
  readonly authorCnpj?: string;
  readonly protocol?: string;
  readonly registeredAt?: string;
}

/** A document of a schema this library does not interpret. */
export interface OtherDocument extends DocumentBase {
  readonly kind: "other";
}

export type DistributedDocument = InvoiceSummary | FullInvoice | InvoiceEvent | OtherDocument;

export interface DistributionResult {
  readonly code: number;
  readonly message: string;
  /** Last NSU returned in this answer; resume from here. */
  readonly lastNsu: string;
  /** Highest NSU available for the party. */
  readonly maxNsu: string;
  readonly respondedAt?: string;
  readonly documents: readonly DistributedDocument[];
}

/** Whether the queue was drained: the caller must wait one hour before asking again. */
export function isDistributionDrained(result: DistributionResult): boolean {
  return result.code === DISTRIBUTION_NOTHING_FOUND || result.code === DISTRIBUTION_BLOCKED ||
    BigInt(result.lastNsu || "0") >= BigInt(result.maxNsu || "0");
}

function nsu(value: string | number | bigint): string {
  const text = String(value).replace(/\D/g, "") || "0";
  if (text.length > 15) throw new RangeError("NSU has at most 15 digits");
  return text.padStart(15, "0");
}

function party(party: DistributionParty) {
  if (party.cnpj && /^\d{14}$/.test(party.cnpj)) return el("CNPJ", party.cnpj);
  if (party.cpf && /^\d{11}$/.test(party.cpf)) return el("CPF", party.cpf);
  throw new Error("The interested party needs a CNPJ (14 digits) or a CPF (11 digits)");
}

/** The `distDFeInt` request. */
export function distributionRequest(
  input:
    & DistributionParty
    & { readonly environment: Environment }
    & (
      | { readonly lastNsu: string | number | bigint }
      | { readonly accessKey: string }
    ),
): string {
  const query = "accessKey" in input
    ? (() => {
      if (!/^\d{44}$/.test(input.accessKey)) throw new Error("Invalid access key");
      return el("consChNFe", el("chNFe", input.accessKey));
    })()
    : el("distNSU", el("ultNSU", nsu(input.lastNsu)));
  return serialize(el(
    "distDFeInt",
    { xmlns: NFE_NAMESPACE, versao: "1.01" },
    el("tpAmb", input.environment === "production" ? 1 : 2),
    el("cUFAutor", stateInfo(input.state).code),
    party(input),
    query,
  ));
}

const DISTRIBUTION_SOAP = {
  service: "NFeDistribuicaoDFe",
  operation: "nfeDistDFeInteresse",
  wrapper: "nfeDistDFeInteresse",
} as const;

/** Client of the Ambiente Nacional distribution service for one interested party. */
export class DistributionClient {
  constructor(private readonly options: DistributionOptions & DistributionParty) {}

  /** Documents after `lastNsu` (up to 50 per call). Use "0" on the first call. */
  async byNsu(lastNsu: string | number | bigint): Promise<DistributionResult> {
    return await this.send(distributionRequest({ ...this.options, lastNsu }));
  }

  /** Documents of one access key (full XML only after the manifestation). */
  async byAccessKey(accessKey: string): Promise<DistributionResult> {
    return await this.send(distributionRequest({ ...this.options, accessKey }));
  }

  private async send(payload: string): Promise<DistributionResult> {
    const response = await callSoap(
      this.options.fetch,
      nationalServiceUrl(this.options.environment, "distribution"),
      DISTRIBUTION_SOAP,
      payload,
      this.options.timeoutMs,
    );
    return await parseDistributionResponse(response);
  }
}

/** Parses `retDistDFeInt`, decompressing every `docZip`. */
export async function parseDistributionResponse(xml: string): Promise<DistributionResult> {
  const answer = blocksOf(xml, "retDistDFeInt")[0] ?? xml;
  const header = answer.replace(
    /<(?:[\w-]+:)?loteDistDFeInt[\s\S]*<\/(?:[\w-]+:)?loteDistDFeInt>/,
    "",
  );
  const zips = [
    ...answer.matchAll(/<(?:[\w-]+:)?docZip\s([^>]*)>([^<]*)<\/(?:[\w-]+:)?docZip>/g),
  ];
  const documents: DistributedDocument[] = [];
  for (const [, attributes, content] of zips) {
    const nsuValue = /NSU="(\d+)"/.exec(attributes)?.[1] ?? "";
    const schema = /schema="([^"]+)"/.exec(attributes)?.[1] ?? "";
    const decoded = await gunzipBase64(content.trim());
    documents.push(parseDocument(nsuValue, schema, decoded));
  }
  return {
    code: Number(textOf(header, "cStat")),
    message: textOf(header, "xMotivo") ?? "",
    lastNsu: textOf(header, "ultNSU") ?? "000000000000000",
    maxNsu: textOf(header, "maxNSU") ?? "000000000000000",
    respondedAt: textOf(header, "dhResp"),
    documents,
  };
}

function cents(value: string | undefined): number {
  if (!value) return 0;
  const [units, decimals = ""] = value.trim().split(".");
  const sign = units.startsWith("-") ? -1 : 1;
  return sign * (Math.abs(Number(units)) * 100 + Number((decimals + "00").slice(0, 2)));
}

/** Parses one decompressed document by its schema. */
export function parseDocument(nsuValue: string, schema: string, xml: string): DistributedDocument {
  const base = { nsu: nsuValue, schema, xml };
  if (schema.startsWith("resNFe")) {
    return {
      ...base,
      kind: "summary",
      accessKey: textOf(xml, "chNFe") ?? "",
      issuerCnpj: textOf(xml, "CNPJ"),
      issuerCpf: textOf(xml, "CPF"),
      issuerName: textOf(xml, "xNome") ?? "",
      issuerStateRegistration: textOf(xml, "IE"),
      issuedAt: textOf(xml, "dhEmi") ?? "",
      operationType: Number(textOf(xml, "tpNF") ?? "1"),
      totalCents: cents(textOf(xml, "vNF")),
      protocol: textOf(xml, "nProt"),
      situation: Number(textOf(xml, "cSitNFe") ?? "1"),
    };
  }
  if (schema.startsWith("procNFe")) return parseFullInvoice(nsuValue, schema, xml);
  if (schema.startsWith("resEvento") || schema.startsWith("procEventoNFe")) {
    const info = blocksOf(xml, "infEvento")[0] ?? xml;
    const result = blocksOf(xml, "retEvento")[0];
    return {
      ...base,
      kind: "event",
      accessKey: textOf(info, "chNFe") ?? "",
      eventType: textOf(info, "tpEvento") ?? "",
      description: textOf(info, "xEvento") ?? textOf(info, "descEvento"),
      sequence: Number(textOf(info, "nSeqEvento") ?? "1"),
      authorCnpj: textOf(info, "CNPJ"),
      protocol: textOf(result ?? info, "nProt"),
      registeredAt: textOf(result ?? info, "dhRegEvento") ?? textOf(info, "dhRecbto"),
    };
  }
  return { ...base, kind: "other" };
}

/** Parses an `nfeProc` (or a bare `NFe`) into its header and items. */
export function parseFullInvoice(nsuValue: string, schema: string, xml: string): FullInvoice {
  const issuer = blocksOf(xml, "emit")[0] ?? "";
  const ide = blocksOf(xml, "ide")[0] ?? "";
  const totals = blocksOf(xml, "ICMSTot")[0] ?? "";
  const protocol = blocksOf(xml, "protNFe")[0];
  const accessKey = /Id="NFe(\d{44})"/.exec(xml)?.[1] ?? textOf(protocol ?? "", "chNFe") ?? "";
  const items = [
    ...xml.matchAll(/<(?:[\w-]+:)?det\s[^>]*nItem="(\d+)"[^>]*>([\s\S]*?)<\/(?:[\w-]+:)?det>/g),
  ]
    .map(([, line, body]): InvoiceItem => {
      const product = innerOf(body, "prod") ?? "";
      const gtin = validGtin(textOf(product, "cEAN")) ?? validGtin(textOf(product, "cEANTrib"));
      return {
        line: Number(line),
        code: textOf(product, "cProd") ?? "",
        description: textOf(product, "xProd") ?? "",
        ...(gtin ? { gtin } : {}),
        ncm: textOf(product, "NCM"),
        cest: textOf(product, "CEST"),
        cfop: textOf(product, "CFOP"),
        unit: textOf(product, "uCom") ?? "",
        quantity: textOf(product, "qCom") ?? "0",
        unitPrice: textOf(product, "vUnCom") ?? "0",
        totalCents: cents(textOf(product, "vProd")),
      };
    });
  return {
    nsu: nsuValue,
    schema,
    xml,
    kind: "full",
    accessKey,
    issuerCnpj: textOf(issuer, "CNPJ"),
    issuerCpf: textOf(issuer, "CPF"),
    issuerName: textOf(issuer, "xNome") ?? "",
    issuedAt: textOf(ide, "dhEmi") ?? textOf(ide, "dEmi") ?? "",
    totalCents: cents(textOf(totals, "vNF")),
    protocol: protocol && textOf(protocol, "nProt"),
    items,
  };
}

/** The GTIN when it is a valid GTIN-8/12/13/14 (not "SEM GTIN", not in-store prefix 2). */
export function validGtin(value: string | undefined): string | undefined {
  const digits = value?.trim() ?? "";
  if (!/^(\d{8}|\d{12,14})$/.test(digits)) return undefined;
  if (/^0+$/.test(digits)) return undefined;
  const padded = digits.padStart(14, "0");
  if (digits.length === 13 && digits.startsWith("2")) return undefined;
  const sum = [...padded.slice(0, 13)].reduce(
    (total, digit, index) => total + Number(digit) * (index % 2 === 0 ? 3 : 1),
    0,
  );
  return (10 - (sum % 10)) % 10 === Number(padded[13]) ? digits : undefined;
}
