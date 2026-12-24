import { assert, assertEquals, assertRejects } from "@std/assert";
import { createRelayFetch, FiscalRelayError } from "../src/relay.ts";
import { isTransportFailure } from "../src/transport.ts";

const certificate = { certificatePem: "CERT", privateKeyPem: "KEY" };

function relay(answer: (body: Record<string, unknown>) => Response) {
  const calls: { url: string; init: RequestInit; body: Record<string, unknown> }[] = [];
  const fetch = ((url: string | URL | Request, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
    calls.push({ url: String(url), init: init ?? {}, body });
    return Promise.resolve(answer(body));
  }) as typeof globalThis.fetch;
  return { calls, fetch };
}

function base64(text: string): string {
  return btoa(text);
}

Deno.test("relay fetch: forwards the request with the certificate and token", async () => {
  const { calls, fetch } = relay(() =>
    Response.json({
      status: 200,
      headers: { "content-type": "application/soap+xml" },
      bodyBase64: base64("<ok/>"),
    })
  );
  const relayFetch = createRelayFetch({
    relayUrl: "https://relay.example/",
    token: "secret",
    certificate,
    timeoutMs: 20_000,
    fetch,
  });
  const response = await relayFetch("https://www1.nfe.fazenda.gov.br/ws", {
    method: "POST",
    headers: { "Content-Type": "application/soap+xml" },
    body: "<envelope/>",
  });
  assertEquals(response.status, 200);
  assertEquals(response.headers.get("content-type"), "application/soap+xml");
  assertEquals(await response.text(), "<ok/>");
  assertEquals(calls[0].url, "https://relay.example/forward");
  assertEquals(new Headers(calls[0].init.headers).get("authorization"), "Bearer secret");
  assertEquals(calls[0].body, {
    url: "https://www1.nfe.fazenda.gov.br/ws",
    method: "POST",
    headers: { "content-type": "application/soap+xml" },
    body: "<envelope/>",
    certificatePem: "CERT",
    privateKeyPem: "KEY",
    timeoutMs: 20_000,
  });
  relayFetch.close();
});

Deno.test("relay fetch: passes upstream error statuses through", async () => {
  const { calls, fetch } = relay(() =>
    Response.json({ status: 500, headers: {}, bodyBase64: base64("fault") })
  );
  const relayFetch = createRelayFetch({
    relayUrl: "https://relay.example",
    token: "t",
    certificate,
    fetch,
  });
  const response = await relayFetch("https://sefin.nfse.gov.br/SefinNacional/nfse/1", {});
  assertEquals(response.status, 500);
  assertEquals(await response.text(), "fault");
  assertEquals(calls[0].body.method, "GET");
  assertEquals(calls[0].body.body, undefined);
});

Deno.test("relay fetch: relay-side upstream failures are transport failures", async () => {
  const { fetch } = relay(() =>
    Response.json({ error: "upstream_failure", errorClass: "ECONNRESET" }, { status: 502 })
  );
  const relayFetch = createRelayFetch({
    relayUrl: "https://relay.example",
    token: "t",
    certificate,
    fetch,
  });
  const error = await assertRejects(() => relayFetch("https://www1.nfe.fazenda.gov.br/ws", {}));
  assert(error instanceof TypeError);
  assert(isTransportFailure(error));
});

Deno.test("relay fetch: relay refusals are not transport failures", async () => {
  const { fetch } = relay(() =>
    Response.json({ error: "host_not_allowed", errorClass: "host_not_allowed" }, { status: 403 })
  );
  const relayFetch = createRelayFetch({
    relayUrl: "https://relay.example",
    token: "t",
    certificate,
    fetch,
  });
  const error = await assertRejects(
    () => relayFetch("https://evil.example/ws", {}),
    FiscalRelayError,
  );
  assertEquals(error.code, "host_not_allowed");
  assert(!isTransportFailure(error));
});

Deno.test("relay fetch: a malformed relay answer is refused", async () => {
  const { fetch } = relay(() => Response.json({ nope: true }));
  const relayFetch = createRelayFetch({
    relayUrl: "https://relay.example",
    token: "t",
    certificate,
    fetch,
  });
  await assertRejects(() => relayFetch("https://www1.nfe.fazenda.gov.br/ws", {}), FiscalRelayError);
});
