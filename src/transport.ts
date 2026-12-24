/**
 * HTTP transport to the SEFAZ web services. SEFAZ requires TLS client
 * authentication with the issuer's certificate and serves certificates from
 * the ICP-Brasil chain, so the caller supplies a `fetch` already configured
 * with both (see `createDenoFetch`).
 */
export type Fetch = (input: string, init: RequestInit) => Promise<Response>;

const SOAP_NAMESPACE = "http://www.w3.org/2003/05/soap-envelope";
const WSDL_BASE = "http://www.portalfiscal.inf.br/nfe/wsdl";

export interface SoapOperation {
  /** WSDL service name, e.g. "NFeAutorizacao4". */
  readonly service: string;
  /** Operation name, e.g. "nfeAutorizacaoLote". */
  readonly operation: string;
  /**
   * Element that wraps `nfeDadosMsg` in the SOAP body, for services whose WSDL
   * uses the document/literal wrapped style (e.g. "nfeDistDFeInteresse").
   */
  readonly wrapper?: string;
}

export class SefazHttpError extends Error {
  override name = "SefazHttpError";
  constructor(readonly status: number, readonly body: string) {
    super(`SEFAZ responded with HTTP ${status}`);
  }
}

/** Posts a SOAP 1.2 request and returns the inner `nfeResultMsg` XML. */
export async function callSoap(
  fetch: Fetch,
  url: string,
  { service, operation, wrapper }: SoapOperation,
  payload: string,
  timeoutMs = 30_000,
): Promise<string> {
  const namespace = `${WSDL_BASE}/${service}`;
  const message = wrapper
    ? `<${wrapper} xmlns="${namespace}"><nfeDadosMsg>${payload}</nfeDadosMsg></${wrapper}>`
    : `<nfeDadosMsg xmlns="${namespace}">${payload}</nfeDadosMsg>`;
  const envelope = `<soap12:Envelope xmlns:soap12="${SOAP_NAMESPACE}">` +
    `<soap12:Body>${message}</soap12:Body></soap12:Envelope>`;

  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": `application/soap+xml; charset=utf-8; action="${namespace}/${operation}"`,
    },
    body: envelope,
    signal: AbortSignal.timeout(timeoutMs),
  });
  const body = await response.text();
  if (!response.ok) throw new SefazHttpError(response.status, body);

  const match = /<(?:[\w-]+:)?(nfeResultMsg|\w+Result)(?:\s[^>]*)?>([\s\S]*)<\/(?:[\w-]+:)?\1>/
    .exec(body);
  if (!match) throw new SefazHttpError(response.status, body);
  return match[2];
}

const NETWORK_ERROR_NAMES = new Set([
  "AbortError",
  "TimeoutError",
  "Http",
  "ConnectionRefused",
  "ConnectionReset",
  "ConnectionAborted",
  "NotConnected",
  "TimedOut",
  "BrokenPipe",
  "UnexpectedEof",
  "AddrNotAvailable",
  "NetworkUnreachable",
]);
const NETWORK_TYPE_ERROR =
  /error sending request|fetch failed|network|connection|tls|certificate|dns/i;
const MAX_CAUSES = 5;

function causes(error: unknown): unknown[] {
  const chain: unknown[] = [];
  let current: unknown = error;
  while (current !== undefined && current !== null && chain.length < MAX_CAUSES) {
    chain.push(current);
    current = current instanceof Error ? current.cause : undefined;
  }
  return chain;
}

/**
 * Whether a failure means the web service could not be reached or answered
 * with a server error (network, TLS, timeout, HTTP 5xx), as opposed to a bug
 * or a bad input. `fetch` reports network failures as a `TypeError`, so a
 * `TypeError` counts only when its message or cause looks like one.
 */
export function isTransportFailure(error: unknown): boolean {
  return causes(error).some((link) => {
    if (link instanceof SefazHttpError) return link.status >= 500;
    if (!(link instanceof Error)) return false;
    if (NETWORK_ERROR_NAMES.has(link.name)) return true;
    return link instanceof TypeError && NETWORK_TYPE_ERROR.test(link.message);
  });
}

/**
 * One line with the name and message of an error and its causes, for logs.
 * Long digit runs (tax ids, access keys) are masked and the line is capped.
 */
export function describeError(error: unknown, maxLength = 600): string {
  const line = causes(error)
    .map((link) =>
      link instanceof Error ? `${link.name}: ${link.message}` : `non-error: ${typeof link}`
    )
    .join(" <- ")
    .replace(/\d{11,}/g, "[digits]");
  return line.length > maxLength ? `${line.slice(0, maxLength)}...` : line;
}
