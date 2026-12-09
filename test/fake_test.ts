import { assert, assertEquals } from "@std/assert";
import { createFakeSefaz, createTestCertificate } from "../src/fake.ts";
import { NfceClient } from "../src/nfce/client.ts";
import { renderDanfe } from "../src/nfce/danfe.ts";
import { invoice } from "./helpers.ts";

const certificate = await createTestCertificate({ cnpj: invoice.issuer.cnpj });

function client(fetch = createFakeSefaz()) {
  return new NfceClient({
    state: "AM",
    environment: "homologation",
    certificate,
    fetch,
    software: { name: "dfe", version: "0.1.0" },
  });
}

Deno.test("fake: test certificate carries the CNPJ and signs", () => {
  assertEquals(certificate.cnpj, invoice.issuer.cnpj);
  assert(certificate.notAfter > new Date());
});

Deno.test("fake: status is up", async () => {
  assertEquals((await client().status()).code, 107);
});

Deno.test("fake: authorizes, answers queries and cancels", async () => {
  const sefaz = client();
  const result = await sefaz.authorize(invoice);
  assertEquals(result.status, "authorized");
  if (result.status !== "authorized") return;
  assert(result.protocol.length === 15);
  assert(renderDanfe(result.xml).includes(result.accessKey.slice(0, 4)));

  const query = await sefaz.query(result.accessKey);
  assertEquals(query.code, 100);
  assertEquals(query.protocol, result.protocol);

  const cancel = await sefaz.cancel({
    accessKey: result.accessKey,
    protocol: result.protocol,
    reason: "Cliente desistiu da compra no caixa",
  });
  assertEquals(cancel.status, "cancelled");
});

Deno.test("fake: unknown key is not found", async () => {
  assertEquals((await client().query("1".repeat(44))).code, 217);
});

Deno.test("fake: rejects when asked to", async () => {
  const result = await client(
    createFakeSefaz({ reject: () => ({ code: 778, message: "Rejeicao: NCM inexistente" }) }),
  ).authorize(invoice);
  assertEquals(result.status, "rejected");
  assertEquals(result.code, 778);
});
