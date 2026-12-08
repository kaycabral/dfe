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
  { service, operation }: SoapOperation,
  payload: string,
  timeoutMs = 30_000,
): Promise<string> {
  const namespace = `${WSDL_BASE}/${service}`;
  const envelope = `<soap12:Envelope xmlns:soap12="${SOAP_NAMESPACE}">` +
    `<soap12:Body><nfeDadosMsg xmlns="${namespace}">${payload}</nfeDadosMsg>` +
    `</soap12:Body></soap12:Envelope>`;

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

  const match = /<(?:[\w-]+:)?nfeResultMsg[^>]*>([\s\S]*)<\/(?:[\w-]+:)?nfeResultMsg>/.exec(body);
  if (!match) throw new SefazHttpError(response.status, body);
  return match[1];
}
