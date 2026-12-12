/// <reference lib="deno.ns" />
import { SEFAZ_CA_CERTIFICATES } from "./ca.ts";
import type { Certificate } from "./certificate.ts";
import type { Fetch } from "./transport.ts";

/**
 * A `fetch` that authenticates with the issuer certificate (mTLS) and trusts
 * the given CA certificates (PEM) on top of the system roots. SEFAZ servers
 * use the ICP-Brasil chain, which is not in the default trust store.
 *
 * Works on Deno and on Supabase Edge Functions.
 */
export function createDenoFetch(
  certificate: Certificate,
  caCertificates: readonly string[] = SEFAZ_CA_CERTIFICATES,
): Fetch & { close(): void } {
  const client = Deno.createHttpClient({
    cert: certificate.certificatePem,
    key: certificate.privateKeyPem,
    caCerts: [...caCertificates],
    // Sefin Nacional (NFS-e) refuses HTTP/2 ("endpoint requires HTTP/1.1"); SEFAZ speaks HTTP/1.1 too.
    http1: true,
    http2: false,
  });
  const fetchWithClient =
    ((input: string, init: RequestInit) => fetch(input, { ...init, client } as RequestInit)) as
      & Fetch
      & { close(): void };
  fetchWithClient.close = () => client.close();
  return fetchWithClient;
}
