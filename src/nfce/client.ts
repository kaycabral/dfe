import type { Certificate } from "../certificate.ts";
import {
  contingencyServiceUrl,
  type Service,
  serviceUrl,
  type StateInfo,
  stateInfo,
} from "../states.ts";
import { callSoap, type Fetch } from "../transport.ts";
import { blocksOf, el, serialize, textOf } from "../xml.ts";
import {
  buildConsumerInvoice,
  buildInvoice,
  type BuildOptions,
  type BuiltDocument,
  type BuiltInvoice,
  NFE_NAMESPACE,
} from "./build.ts";
import { cancellationEvent, correctionEvent, eventBatch, voidingRequest } from "./events.ts";
import type { ConsumerInvoice, Invoice } from "./types.ts";

export interface SefazStatus {
  /** `cStat`: 107 means the service is up. */
  readonly code: number;
  readonly message: string;
  readonly receivedAt?: string;
  readonly averageSeconds?: number;
}

interface Authorized {
  readonly status: "authorized";
  readonly code: number;
  readonly message: string;
  readonly accessKey: string;
  readonly protocol: string;
  readonly authorizedAt: string;
  /** `nfeProc`: signed invoice plus authorization protocol, the legal file to keep. */
  readonly xml: string;
  readonly totalCents: number;
}

interface NotAuthorized {
  readonly status: "rejected" | "denied";
  readonly code: number;
  readonly message: string;
  readonly accessKey: string;
  /** The signed invoice that was sent, useful for troubleshooting. */
  readonly sentXml: string;
}

/** Result of sending an NFC-e. */
export type AuthorizationResult =
  | (Authorized & { readonly qrCodeUrl: string; readonly lookupUrl: string })
  | NotAuthorized;

/** Result of sending an NF-e. */
export type InvoiceAuthorizationResult = Authorized | NotAuthorized;

export interface EventResult {
  readonly status: "registered" | "rejected";
  readonly code: number;
  readonly message: string;
  readonly protocol?: string;
  /** `procEventoNFe` when registered. */
  readonly xml?: string;
}

export interface CancellationResult {
  readonly status: "cancelled" | "rejected";
  readonly code: number;
  readonly message: string;
  readonly protocol?: string;
  /** `procEventoNFe` when cancelled. */
  readonly xml?: string;
}

export interface VoidingResult {
  readonly status: "voided" | "rejected";
  readonly code: number;
  readonly message: string;
  readonly protocol?: string;
  /** `procInutNFe` when voided. */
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
  /**
   * The registered cancellation (event 110111), when the invoice is cancelled:
   * lets a caller that lost the answer of `cancel` record it afterwards.
   */
  readonly cancellation?: { readonly protocol: string; readonly xml: string };
}

export interface NfceClientOptions extends Omit<BuildOptions, "certificate"> {
  readonly state: string;
  readonly certificate: Certificate;
  /** `fetch` with mTLS configured, e.g. from `createDenoFetch`. */
  readonly fetch: Fetch;
  readonly timeoutMs?: number;
}

export type NfeClientOptions = NfceClientOptions;

/** Codes meaning the invoice is legally authorized (100: on time, 150: late). */
const AUTHORIZED = new Set([100, 150]);
/** Denial codes ("uso denegado"): the number is consumed, the sale is not valid. */
const DENIED = new Set([110, 301, 302, 303]);
/** Event registered: 135 linked, 136 registered unlinked, 155 late cancellation accepted. */
const EVENT_REGISTERED = new Set([135, 136, 155]);
/** Number range voided. */
const VOIDED = 102;

/** Operations shared by NF-e and NFC-e against one state's authorizer. */
abstract class SefazClient {
  protected readonly options: NfceClientOptions;
  protected readonly state: StateInfo;
  protected abstract readonly model: 55 | 65;

  constructor(options: NfceClientOptions) {
    this.options = options;
    this.state = stateInfo(options.state);
  }

  protected get environmentCode(): 1 | 2 {
    return this.options.environment === "production" ? 1 : 2;
  }

  protected url(service: Service): string {
    const contingency = this.options.contingency;
    if (this.model === 55 && contingency && contingency.type !== "offline") {
      if (service === "numberVoiding") throw new Error("SVC does not void numbers");
      return contingencyServiceUrl(
        contingency.type === "svc-an" ? "SVC-AN" : "SVC-RS",
        this.options.environment,
        service,
      );
    }
    const model = this.model === 55 ? "nfe" : "nfce";
    return serviceUrl(this.state.state, model, this.options.environment, service);
  }

  protected async soap(
    service: Service,
    soapService: string,
    operation: string,
    payload: string,
  ): Promise<string> {
    return await callSoap(
      this.options.fetch,
      this.url(service),
      { service: soapService, operation },
      payload,
      this.options.timeoutMs,
    );
  }

  async status(): Promise<SefazStatus> {
    const payload = serialize(el(
      "consStatServ",
      { xmlns: NFE_NAMESPACE, versao: "4.00" },
      el("tpAmb", this.environmentCode),
      el("cUF", this.state.code),
      el("xServ", "STATUS"),
    ));
    const response = await this.soap("status", "NFeStatusServico4", "nfeStatusServicoNF", payload);
    const averageSeconds = textOf(response, "tMed");
    return {
      code: Number(textOf(response, "cStat")),
      message: textOf(response, "xMotivo") ?? "",
      receivedAt: textOf(response, "dhRecbto"),
      averageSeconds: averageSeconds ? Number(averageSeconds) : undefined,
    };
  }

  protected async sendBuilt(built: BuiltDocument): Promise<InvoiceAuthorizationResult> {
    const payload = `<enviNFe xmlns="${NFE_NAMESPACE}" versao="4.00">` +
      `<idLote>${batchId()}</idLote><indSinc>1</indSinc>${built.xml}</enviNFe>`;
    const response = await this.soap(
      "authorization",
      "NFeAutorizacao4",
      "nfeAutorizacaoLote",
      payload,
    );
    const protocol = blocksOf(response, "protNFe")[0];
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
      el("tpAmb", this.environmentCode),
      el("xServ", "CONSULTAR"),
      el("chNFe", accessKey),
    ));
    const response = await this.soap(
      "protocolQuery",
      "NFeConsultaProtocolo4",
      "nfeConsultaNF",
      payload,
    );
    const protocolXml = blocksOf(response, "protNFe")[0];
    const source = protocolXml ?? response;
    return {
      code: Number(textOf(response, "cStat") ?? textOf(source, "cStat")),
      message: textOf(response, "xMotivo") ?? textOf(source, "xMotivo") ?? "",
      protocol: protocolXml && textOf(protocolXml, "nProt"),
      authorizedAt: protocolXml && textOf(protocolXml, "dhRecbto"),
      protocolXml,
      cancellation: registeredCancellation(response),
    };
  }

  protected async sendEvent(event: string): Promise<EventResult> {
    const response = await this.soap(
      "event",
      "NFeRecepcaoEvento4",
      "nfeRecepcaoEvento",
      eventBatch(batchId(), [event]),
    );
    const result = blocksOf(response, "retEvento")[0] ?? response;
    const code = Number(textOf(result, "cStat"));
    const message = textOf(result, "xMotivo") ?? "";
    if (!EVENT_REGISTERED.has(code)) return { status: "rejected", code, message };
    return {
      status: "registered",
      code,
      message,
      protocol: textOf(result, "nProt"),
      xml: `<procEventoNFe xmlns="${NFE_NAMESPACE}" versao="1.00">${event}${
        withNamespace(result)
      }</procEventoNFe>`,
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
    const event = await cancellationEvent({
      ...input,
      environment: this.options.environment,
      certificate: this.options.certificate,
    });
    const result = await this.sendEvent(event);
    return { ...result, status: result.status === "registered" ? "cancelled" : "rejected" };
  }

  /** Voids (inutiliza) a range of numbers that were skipped and never used. */
  async voidNumbers(input: {
    readonly cnpj: string;
    readonly series: number;
    readonly firstNumber: number;
    readonly lastNumber: number;
    /** 15 to 255 characters. */
    readonly reason: string;
    readonly year?: number;
  }): Promise<VoidingResult> {
    const request = await voidingRequest({
      ...input,
      state: this.state.state,
      model: this.model,
      environment: this.options.environment,
      certificate: this.options.certificate,
    });
    const response = await this.soap(
      "numberVoiding",
      "NFeInutilizacao4",
      "nfeInutilizacaoNF",
      request,
    );
    const result = blocksOf(response, "retInutNFe")[0] ?? response;
    const code = Number(textOf(result, "cStat"));
    const message = textOf(result, "xMotivo") ?? "";
    if (code !== VOIDED) return { status: "rejected", code, message };
    return {
      status: "voided",
      code,
      message,
      protocol: textOf(result, "nProt"),
      xml: `<procInutNFe xmlns="${NFE_NAMESPACE}" versao="4.00">${request}${
        withNamespace(result)
      }</procInutNFe>`,
    };
  }
}

/** NFC-e (model 65) operations against one state's authorizer. */
export class NfceClient extends SefazClient {
  protected readonly model = 65;

  /** Builds, signs and sends an invoice synchronously (`indSinc=1`). */
  async authorize(invoice: ConsumerInvoice): Promise<AuthorizationResult> {
    return await this.send(await this.build(invoice));
  }

  /** Builds and signs without sending, so the caller can persist the attempt first. */
  async build(invoice: ConsumerInvoice): Promise<BuiltInvoice> {
    return await buildConsumerInvoice(invoice, this.options);
  }

  /** Sends a built invoice synchronously (`indSinc=1`). */
  async send(built: BuiltInvoice): Promise<AuthorizationResult> {
    const result = await this.sendBuilt(built);
    if (result.status !== "authorized") return result;
    return { ...result, qrCodeUrl: built.qrCodeUrl, lookupUrl: built.lookupUrl };
  }
}

/** NF-e (model 55) operations against one state's authorizer, or its SVC in contingency. */
export class NfeClient extends SefazClient {
  protected readonly model = 55;

  async authorize(invoice: Invoice): Promise<InvoiceAuthorizationResult> {
    return await this.send(await this.build(invoice));
  }

  async build(invoice: Invoice): Promise<BuiltDocument> {
    return await buildInvoice(invoice, this.options);
  }

  async send(built: BuiltDocument): Promise<InvoiceAuthorizationResult> {
    return await this.sendBuilt(built);
  }

  /** Sends a correction letter (CC-e, event 110110); `sequence` from 1 to 20. */
  async correct(input: {
    readonly accessKey: string;
    readonly sequence: number;
    /** 15 to 1000 characters. */
    readonly correction: string;
    readonly at?: Date;
  }): Promise<EventResult> {
    const event = await correctionEvent({
      ...input,
      environment: this.options.environment,
      certificate: this.options.certificate,
    });
    return await this.sendEvent(event);
  }
}

/**
 * Wraps a signed `<NFe>` and its `<protNFe>` into the `nfeProc` file that must
 * be kept, e.g. after recovering a lost answer with `query`.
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

const NUMBER_UNAVAILABLE = new Set([206, 539]);

/**
 * Codes that mean the series and number can never be authorized for this
 * issuer: 206 (number voided at SEFAZ) and 539 (number taken by another
 * invoice with a different access key). Resending the same number fails
 * forever; the issuer must move on to the next number.
 */
export function isNumberUnavailableCode(code: number): boolean {
  return NUMBER_UNAVAILABLE.has(code);
}

/** 15-digit batch id; uniqueness per issuer is enough. */
function batchId(): string {
  return String(Date.now()).padStart(15, "0").slice(-15);
}

/** Drops namespace prefixes so a response fragment can be embedded as-is. */
const CANCELLATION = "110111";

function registeredCancellation(
  response: string,
): { protocol: string; xml: string } | undefined {
  for (const block of blocksOf(response, "procEventoNFe")) {
    const result = blocksOf(block, "retEvento")[0];
    if (!result || textOf(result, "tpEvento") !== CANCELLATION) continue;
    const protocol = textOf(result, "nProt");
    if (!protocol || !EVENT_REGISTERED.has(Number(textOf(result, "cStat")))) continue;
    const xml = withNamespace(block).replace(
      /^<procEventoNFe(?![^>]*xmlns=)/,
      `<procEventoNFe xmlns="${NFE_NAMESPACE}"`,
    );
    return { protocol, xml };
  }
  return undefined;
}

function withNamespace(fragment: string): string {
  return fragment.replace(/<(\/?)[\w-]+:/g, "<$1");
}
