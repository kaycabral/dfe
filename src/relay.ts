import type { Certificate } from "./certificate.ts";
import type { Fetch } from "./transport.ts";

export interface RelayFetchOptions {
  /** Base URL of the fiscal relay, e.g. "https://fiscal-relay-xyz.a.run.app". */
  readonly relayUrl: string;
  /** Bearer token the relay expects. */
  readonly token: string;
  /** Issuer certificate the relay presents to the web service. */
  readonly certificate: Pick<Certificate, "certificatePem" | "privateKeyPem">;
  /** Upstream timeout the relay enforces. The caller's `signal` still applies. */
  readonly timeoutMs?: number;
  /** Underlying `fetch`, for tests. */
  readonly fetch?: typeof fetch;
}

/** The relay refused the request itself (token, host or payload), not the web service. */
export class FiscalRelayError extends Error {
  override name = "FiscalRelayError";
  constructor(readonly status: number, readonly code: string) {
    super(`Fiscal relay refused the request: HTTP ${status} ${code}`);
  }
}

interface RelayAnswer {
  readonly status: number;
  readonly headers: Record<string, string>;
  readonly bodyBase64: string;
}

function isRelayAnswer(value: unknown): value is RelayAnswer {
  if (typeof value !== "object" || value === null) return false;
  const answer = value as Record<string, unknown>;
  return typeof answer.status === "number" && typeof answer.bodyBase64 === "string" &&
    typeof answer.headers === "object" && answer.headers !== null;
}

function decodeBase64(value: string): Uint8Array<ArrayBuffer> {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

async function requestBody(body: RequestInit["body"]): Promise<string | undefined> {
  if (body === undefined || body === null) return undefined;
  if (typeof body === "string") return body;
  return await new Response(body).text();
}

/**
 * A `fetch` that reaches the web service through the fiscal relay
 * (oilio `services/fiscal-relay`), a Node/OpenSSL proxy. Use it for hosts that
 * ask for the client certificate by TLS renegotiation (Ambiente Nacional,
 * SVC-AN, Sefin Nacional), which rustls-based runtimes such as Supabase Edge
 * Functions cannot do. The certificate travels to the relay on every call.
 *
 * Relay-side network failures surface as `TypeError("fetch failed ...")`, so
 * `isTransportFailure` treats them like a direct connection failure.
 */
export function createRelayFetch(options: RelayFetchOptions): Fetch & { close(): void } {
  const send = options.fetch ?? fetch;
  const endpoint = new URL("/forward", options.relayUrl).toString();
  const relayFetch = (async (input: string, init: RequestInit) => {
    const response = await send(endpoint, {
      method: "POST",
      headers: {
        authorization: `Bearer ${options.token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        url: input,
        method: init.method ?? "GET",
        headers: Object.fromEntries(new Headers(init.headers).entries()),
        body: await requestBody(init.body),
        certificatePem: options.certificate.certificatePem,
        privateKeyPem: options.certificate.privateKeyPem,
        timeoutMs: options.timeoutMs ?? 60_000,
      }),
      signal: init.signal,
    });
    const payload: unknown = await response.json().catch(() => null);
    const code = typeof payload === "object" && payload !== null &&
        typeof (payload as Record<string, unknown>).errorClass === "string"
      ? String((payload as Record<string, unknown>).errorClass)
      : "unknown";
    if (response.status >= 500) {
      throw new TypeError(`fetch failed via fiscal relay (HTTP ${response.status} ${code})`);
    }
    if (!response.ok) throw new FiscalRelayError(response.status, code);
    if (!isRelayAnswer(payload)) throw new FiscalRelayError(response.status, "invalid_answer");
    const status = payload.status;
    const nullBody = status === 204 || status === 205 || status === 304;
    return new Response(nullBody ? null : decodeBase64(payload.bodyBase64), {
      status,
      headers: payload.headers,
    });
  }) as Fetch & { close(): void };
  relayFetch.close = () => {};
  return relayFetch;
}
