import type { Certificate } from "../certificate.ts";
import { formatDateTime } from "../datetime.ts";
import { signElement } from "../signature.ts";
import { type StateConfig, stateConfig } from "../states.ts";
import { callSoap, type Fetch } from "../transport.ts";
import { blocksOf, el, serialize, textOf } from "../xml.ts";
import {
  buildConsumerInvoice,
  type BuildOptions,
  type BuiltInvoice,
  NFE_NAMESPACE,
} from "./build.ts";
import type { ConsumerInvoice, Environment } from "./types.ts";

export interface SefazStatus {
  /** `cStat`: 107 means the service is up. */
  readonly code: number;
  readonly message: string;
  readonly receivedAt?: string;
  readonly averageSeconds?: number;
}

export type AuthorizationResult =
  | {
    readonly status: "authorized";
    readonly code: number;
    readonly message: string;
    readonly accessKey: string;
    readonly protocol: string;
    readonly authorizedAt: string;
    /** `nfeProc`: signed invoice plus authorization protocol, the legal file to keep. */
    readonly xml: string;
    readonly qrCodeUrl: string;
    readonly lookupUrl: string;
    readonly totalCents: number;
  }
  | {
    readonly status: "rejected" | "denied";
    readonly code: number;
    readonly message: string;
    readonly accessKey: string;
    /** The signed invoice that was sent, useful for troubleshooting. */
    readonly sentXml: string;
  };

export interface CancellationResult {
  readonly status: "cancelled" | "rejected";
  readonly code: number;
  readonly message: string;
  readonly protocol?: string;
  /** `procEventoNFe` when cancelled. */
  readonly xml?: string;
}

export interface ProtocolQueryResult {
  /** `cStat`: 100/150 authorized, 101/135/155 cancelled, 217 not found. */
  readonly code: number;
  readonly message: string;
  readonly protocol?: string;
  readonly authorizedAt?: string;
  /** Raw `<protNFe>`, to rebuild the `nfeProc` with `attachProtocol`. */
  readonly protocolXml?: string;
}

export interface NfceClientOptions extends Omit<BuildOptions, "certificate"> {
  readonly state: string;
  readonly certificate: Certificate;
  /** `fetch` with mTLS configured, e.g. from `createDenoFetch`. */
  readonly fetch: Fetch;
  readonly timeoutMs?: number;
}

/** Codes meaning the invoice is legally authorized (100: on time, 150: late). */
const AUTHORIZED = new Set([100, 150]);
/** Denial codes ("uso denegado"): the number is consumed, the sale is not valid. */
const DENIED = new Set([110, 301, 302, 303]);
/** Event registered: 135 linked, 155 cancellation after the deadline accepted. */
const EVENT_REGISTERED = new Set([135, 155]);

/** NFC-e operations against one state's authorizer. */
export class NfceClient {
  readonly #options: NfceClientOptions;
  readonly #state: StateConfig;

  constructor(options: NfceClientOptions) {
    this.#options = options;
    this.#state = stateConfig(options.state);
  }

  get #environmentCode(): 1 | 2 {
    return this.#options.environment === "production" ? 1 : 2;
  }

  #url(service: keyof StateConfig["nfce"][Environment]["services"]): string {
    return this.#state.nfce[this.#options.environment].services[service];
  }

  async status(): Promise<SefazStatus> {
    const payload = serialize(el(
      "consStatServ",
      { xmlns: NFE_NAMESPACE, versao: "4.00" },
      el("tpAmb", this.#environmentCode),
      el("cUF", this.#state.code),
      el("xServ", "STATUS"),
    ));
    const response = await callSoap(
      this.#options.fetch,
      this.#url("status"),
      { service: "NFeStatusServico4", operation: "nfeStatusServicoNF" },
      payload,
      this.#options.timeoutMs,
    );
    const averageSeconds = textOf(response, "tMed");
    return {
      code: Number(textOf(response, "cStat")),
      message: textOf(response, "xMotivo") ?? "",
      receivedAt: textOf(response, "dhRecbto"),
      averageSeconds: averageSeconds ? Number(averageSeconds) : undefined,
    };
  }

  /** Builds, signs and sends an invoice synchronously (`indSinc=1`). */
  async authorize(invoice: ConsumerInvoice): Promise<AuthorizationResult> {
    return await this.send(await this.build(invoice));
  }

  /** Builds and signs without sending, so the caller can persist the attempt first. */
  async build(invoice: ConsumerInvoice): Promise<BuiltInvoice> {
    return await buildConsumerInvoice(invoice, this.#options);
  }

  /** Sends a built invoice synchronously (`indSinc=1`). */
  async send(built: BuiltInvoice): Promise<AuthorizationResult> {
    const payload = `<enviNFe xmlns="${NFE_NAMESPACE}" versao="4.00">` +
      `<idLote>${batchId()}</idLote><indSinc>1</indSinc>${built.xml}</enviNFe>`;
    const response = await callSoap(
      this.#options.fetch,
      this.#url("authorization"),
      { service: "NFeAutorizacao4", operation: "nfeAutorizacaoLote" },
      payload,
      this.#options.timeoutMs,
    );

    const protocol = blocksOf(response, "protNFe")[0];
    // Batch-level rejection (e.g. 225 schema error) carries no protNFe.
    const source = protocol ?? response;
    const code = Number(textOf(source, "cStat"));
    const message = textOf(source, "xMotivo") ?? "";

    if (protocol && AUTHORIZED.has(code)) {
      return {
        status: "authorized",
        code,
        message,
        accessKey: built.accessKey,
        protocol: textOf(protocol, "nProt") ?? "",
        authorizedAt: textOf(protocol, "dhRecbto") ?? "",
        xml: attachProtocol(built.xml, protocol),
        qrCodeUrl: built.qrCodeUrl,
        lookupUrl: built.lookupUrl,
        totalCents: built.totalCents,
      };
    }
    return {
      status: DENIED.has(code) ? "denied" : "rejected",
      code,
      message,
      accessKey: built.accessKey,
      sentXml: built.xml,
    };
  }

  /** Queries the current situation of an invoice by access key. */
  async query(accessKey: string): Promise<ProtocolQueryResult> {
    const payload = serialize(el(
      "consSitNFe",
      { xmlns: NFE_NAMESPACE, versao: "4.00" },
      el("tpAmb", this.#environmentCode),
      el("xServ", "CONSULTAR"),
      el("chNFe", accessKey),
    ));
    const response = await callSoap(
      this.#options.fetch,
      this.#url("protocolQuery"),
      { service: "NFeConsultaProtocolo4", operation: "nfeConsultaNF" },
      payload,
      this.#options.timeoutMs,
    );
    const protocolXml = blocksOf(response, "protNFe")[0];
    const source = protocolXml ?? response;
    return {
      code: Number(textOf(source, "cStat")),
      message: textOf(source, "xMotivo") ?? "",
      protocol: protocolXml && textOf(protocolXml, "nProt"),
      authorizedAt: protocolXml && textOf(protocolXml, "dhRecbto"),
      protocolXml,
    };
  }

  /** Cancels an authorized invoice (event 110111). */
  async cancel(input: {
    readonly accessKey: string;
    readonly protocol: string;
    /** 15 to 255 characters. */
    readonly reason: string;
    readonly at?: Date;
  }): Promise<CancellationResult> {
    const reason = input.reason.trim();
    if (reason.length < 15 || reason.length > 255) {
      throw new RangeError("Cancellation reason must have 15 to 255 characters");
    }
    const cnpj = input.accessKey.slice(6, 20);
    const infEvento = el(
      "infEvento",
      { Id: `ID110111${input.accessKey}01` },
      el("cOrgao", this.#state.code),
      el("tpAmb", this.#environmentCode),
      el("CNPJ", cnpj),
      el("chNFe", input.accessKey),
      el("dhEvento", formatDateTime(input.at ?? new Date(), this.#state.utcOffsetMinutes)),
      el("tpEvento", "110111"),
      el("nSeqEvento", 1),
      el("verEvento", "1.00"),
      el(
        "detEvento",
        { versao: "1.00" },
        el("descEvento", "Cancelamento"),
        el("nProt", input.protocol),
        el("xJust", reason),
      ),
    );
    const signature = await signElement(infEvento, NFE_NAMESPACE, this.#options.certificate);
    const event = serialize(el("evento", { versao: "1.00" }, infEvento, signature));
    const payload = `<envEvento xmlns="${NFE_NAMESPACE}" versao="1.00">` +
      `<idLote>${batchId()}</idLote>${event}</envEvento>`;

    const response = await callSoap(
      this.#options.fetch,
      this.#url("event"),
      { service: "NFeRecepcaoEvento4", operation: "nfeRecepcaoEvento" },
      payload,
      this.#options.timeoutMs,
    );
    const result = blocksOf(response, "retEvento")[0] ?? response;
    const code = Number(textOf(result, "cStat"));
    const message = textOf(result, "xMotivo") ?? "";
    if (!EVENT_REGISTERED.has(code)) return { status: "rejected", code, message };
    return {
      status: "cancelled",
      code,
      message,
      protocol: textOf(result, "nProt"),
      xml: `<procEventoNFe xmlns="${NFE_NAMESPACE}" versao="1.00">${
        event.replace("<evento ", `<evento xmlns="${NFE_NAMESPACE}" `)
      }${withNamespace(result)}</procEventoNFe>`,
    };
  }
}

/**
 * Wraps a signed `<NFe>` and its `<protNFe>` into the `nfeProc` file that must
 * be kept, e.g. after recovering a lost answer with `NfceClient.query`.
 */
export function attachProtocol(nfeXml: string, protocolXml: string): string {
  return `<nfeProc xmlns="${NFE_NAMESPACE}" versao="4.00">${nfeXml}${
    withNamespace(protocolXml)
  }</nfeProc>`;
}

/** Codes that mean the invoice is authorized. */
export function isAuthorizedCode(code: number): boolean {
  return AUTHORIZED.has(code);
}

/** 15-digit batch id; uniqueness per issuer is enough. */
function batchId(): string {
  return String(Date.now()).padStart(15, "0").slice(-15);
}

/** Drops namespace prefixes so a response fragment can be embedded as-is. */
function withNamespace(fragment: string): string {
  return fragment.replace(/<(\/?)[\w-]+:/g, "<$1");
}
