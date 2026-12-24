import type { Certificate } from "../certificate.ts";
import type { Fetch } from "../transport.ts";
import {
  buildDps,
  buildEventRequest,
  type NfseEnvironment,
  type NfseEvent,
  type ServiceInvoice,
} from "./dps.ts";

const BASE_URLS: Readonly<Record<NfseEnvironment, string>> = {
  production: "https://sefin.nfse.gov.br/SefinNacional",
  restricted: "https://sefin.producaorestrita.nfse.gov.br/SefinNacional",
};

/** Public DANFSe of the national environment (ADN). */
const DANFSE_URLS: Readonly<Record<NfseEnvironment, string>> = {
  production: "https://adn.nfse.gov.br/danfse",
  restricted: "https://adn.producaorestrita.nfse.gov.br/danfse",
};

export interface NfseMessage {
  readonly code: string;
  readonly description: string;
  readonly complement?: string;
}

export type NfseIssueResult =
  | {
    readonly status: "issued";
    readonly accessKey: string;
    readonly dpsId: string;
    /** Signed NFS-e XML, the legal file to keep. */
    readonly xml: string;
    readonly danfseUrl: string;
    readonly alerts: readonly NfseMessage[];
  }
  | {
    readonly status: "rejected";
    readonly dpsId: string;
    readonly errors: readonly NfseMessage[];
    /** The signed DPS that was sent. */
    readonly sentXml: string;
  };

export type NfseEventResult =
  | { readonly status: "registered"; readonly xml: string }
  | { readonly status: "rejected"; readonly errors: readonly NfseMessage[] };

export interface NfseClientOptions {
  readonly environment: NfseEnvironment;
  readonly certificate: Certificate;
  /** `fetch` with mTLS configured with the same certificate. */
  readonly fetch: Fetch;
  /** UTC offset of the issuer in minutes. */
  readonly utcOffsetMinutes: number;
  readonly software: { readonly name: string; readonly version: string };
  readonly timeoutMs?: number;
}

const XML_DECLARATION = '<?xml version="1.0" encoding="UTF-8"?>';

/** The Sefin rejects a document without the UTF-8 declaration (E1229). */
export function withXmlDeclaration(xml: string): string {
  return xml.startsWith("<?xml") ? xml : `${XML_DECLARATION}${xml}`;
}

export async function gzipBase64(text: string): Promise<string> {
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream("gzip"));
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

export async function gunzipBase64(encoded: string): Promise<string> {
  const bytes = Uint8Array.from(atob(encoded), (char) => char.charCodeAt(0));
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
  return await new Response(stream).text();
}

interface RawMessage {
  readonly Codigo?: string;
  readonly codigo?: string;
  readonly Descricao?: string;
  readonly descricao?: string;
  readonly Complemento?: string;
  readonly complemento?: string;
}

function messages(raw: unknown): NfseMessage[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((item: RawMessage) => ({
    code: item.Codigo ?? item.codigo ?? "",
    description: item.Descricao ?? item.descricao ?? "",
    complement: item.Complemento ?? item.complemento,
  }));
}

/** Sefin Nacional NFS-e API (Padrão Nacional, layout 1.02). */
export class NfseClient {
  readonly #options: NfseClientOptions;

  constructor(options: NfseClientOptions) {
    this.#options = options;
  }

  get #base(): string {
    return BASE_URLS[this.#options.environment];
  }

  async #request(method: string, path: string, body?: unknown): Promise<Response> {
    return await this.#options.fetch(`${this.#base}${path}`, {
      method,
      headers: { "content-type": "application/json", accept: "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(this.#options.timeoutMs ?? 30_000),
    });
  }

  /** Builds, signs and sends a DPS; the Sefin answers synchronously with the NFS-e. */
  async issue(invoice: ServiceInvoice): Promise<NfseIssueResult> {
    const dps = await buildDps(
      { ...invoice, environment: this.#options.environment },
      this.#options.certificate,
    );
    const response = await this.#request("POST", "/nfse", {
      dpsXmlGZipB64: await gzipBase64(withXmlDeclaration(dps.xml)),
    });
    const json = await response.json().catch(() => ({}));
    if (response.ok && json.nfseXmlGZipB64) {
      return {
        status: "issued",
        accessKey: json.chaveAcesso,
        dpsId: json.idDps ?? dps.id,
        xml: await gunzipBase64(json.nfseXmlGZipB64),
        danfseUrl: `${DANFSE_URLS[this.#options.environment]}/${json.chaveAcesso}`,
        alerts: messages(json.alertas),
      };
    }
    const errors = messages(json.erros ?? json.Erros);
    return {
      status: "rejected",
      dpsId: dps.id,
      errors: errors.length
        ? errors
        : [{ code: String(response.status), description: response.statusText }],
      sentXml: dps.xml,
    };
  }

  /** Fetches an NFS-e by access key; `null` when it does not exist. */
  async query(accessKey: string): Promise<string | null> {
    const response = await this.#request("GET", `/nfse/${accessKey}`);
    if (response.status === 404) return null;
    const json = await response.json();
    return json.nfseXmlGZipB64 ? await gunzipBase64(json.nfseXmlGZipB64) : null;
  }

  /** Access key of the NFS-e generated from a DPS, to recover a lost answer. */
  async accessKeyOf(dpsId: string): Promise<string | null> {
    const response = await this.#request("GET", `/dps/${dpsId}`);
    if (!response.ok) return null;
    const json = await response.json();
    return json.chaveAcesso ?? null;
  }

  async #event(accessKey: string, authorTaxId: string, event: NfseEvent): Promise<NfseEventResult> {
    const request = await buildEventRequest({
      accessKey,
      authorTaxId,
      event,
      environment: this.#options.environment,
      utcOffsetMinutes: this.#options.utcOffsetMinutes,
      certificate: this.#options.certificate,
      software: this.#options.software,
    });
    const response = await this.#request("POST", `/nfse/${accessKey}/eventos`, {
      pedidoRegistroEventoXmlGZipB64: await gzipBase64(withXmlDeclaration(request)),
    });
    const json = await response.json().catch(() => ({}));
    if (response.ok && json.eventoXmlGZipB64) {
      return { status: "registered", xml: await gunzipBase64(json.eventoXmlGZipB64) };
    }
    const errors = messages(json.erros ?? json.Erros);
    return {
      status: "rejected",
      errors: errors.length
        ? errors
        : [{ code: String(response.status), description: response.statusText }],
    };
  }

  /** Cancels an NFS-e (event 101101); the municipality sets the deadline. */
  async cancel(input: {
    readonly accessKey: string;
    readonly authorTaxId: string;
    /** 1 issuing error, 2 service not provided, 9 other. */
    readonly reason: 1 | 2 | 9;
    /** 15 to 255 characters. */
    readonly description: string;
  }): Promise<NfseEventResult> {
    return await this.#event(input.accessKey, input.authorTaxId, {
      type: "cancellation",
      reason: input.reason,
      description: input.description,
    });
  }

  /**
   * Replaces an NFS-e: issues a new DPS with `replaces`, and the Sefin cancels
   * the original by substitution (event 105102) in the same call.
   */
  async replace(
    invoice: ServiceInvoice,
    replaces: NonNullable<ServiceInvoice["replaces"]>,
  ): Promise<NfseIssueResult> {
    return await this.issue({ ...invoice, replaces });
  }
}
