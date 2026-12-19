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
  assert(!renderDanfe(result.xml).includes("<footer"));
  const footer = renderDanfe(result.xml, {
    footer: [
      ["Emitido com <Oilio>"],
      [
        { src: "data:image/png;base64,AA==", alt: "Oilio", height: 5 },
        { src: "https://tracker.example/x.png", alt: "remote", height: 5 },
      ],
    ],
  });
  assert(footer.includes('<img src="data:image/png;base64,AA==" alt="Oilio" style="height:5mm">'));
  assert(!footer.includes("tracker.example"));
  assert(!renderDanfe(result.xml).includes('class="logo"'));
  assert(!renderDanfe(result.xml).includes('class="promo"'));
  const promo = renderDanfe(result.xml, {
    promo: {
      url: "https://oilio.com.br/n",
      lines: ["Gerencie <sua> loja", "Teste grátis"],
    },
  });
  assert(promo.includes('<p class="b">Gerencie &lt;sua&gt; loja</p><p>Teste grátis</p>'));
  assert(promo.indexOf('class="promo"') > promo.indexOf("Consulte pela Chave"));
  assert(
    !renderDanfe(result.xml, { promo: { url: "javascript:alert(1)", lines: ["x"] } })
      .includes('class="promo"'),
  );
  assert(
    renderDanfe(result.xml, { logo: { src: "data:image/webp;base64,AA==", alt: "Loja" } })
      .includes('<img class="logo" src="data:image/webp;base64,AA==" alt="Loja">'),
  );
  assert(
    !renderDanfe(result.xml, { logo: { src: "https://tracker.example/l.png", alt: "x" } })
      .includes("tracker.example"),
  );
  assert(footer.includes("<span>Emitido com &lt;Oilio&gt;</span>"));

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

Deno.test("fake: a lost cancellation answer is recovered by query", async () => {
  const sefaz = client();
  const result = await sefaz.authorize(invoice);
  if (result.status !== "authorized") throw new Error("not authorized");
  const input = {
    accessKey: result.accessKey,
    protocol: result.protocol,
    reason: "Cliente desistiu da compra no caixa",
  };
  const first = await sefaz.cancel(input);

  const again = await sefaz.cancel(input);
  assertEquals(again.status, "rejected");
  assertEquals(again.code, 573);

  const query = await sefaz.query(result.accessKey);
  assertEquals(query.code, 101);
  assertEquals(query.cancellation?.protocol, first.protocol);
  assert(
    query.cancellation?.xml.startsWith('<procEventoNFe xmlns="http://www.portalfiscal.inf.br/nfe"'),
  );
  assert(query.cancellation?.xml.includes("<tpEvento>110111</tpEvento>"));
});

Deno.test("fake: an authorized invoice has no cancellation", async () => {
  const sefaz = client();
  const result = await sefaz.authorize(invoice);
  if (result.status !== "authorized") throw new Error("not authorized");
  assertEquals((await sefaz.query(result.accessKey)).cancellation, undefined);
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
