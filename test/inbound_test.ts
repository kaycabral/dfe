import {
  assert,
  assertEquals,
  assertRejects,
  assertStringIncludes,
  assertThrows,
} from "@std/assert";
import { createFakeSefaz, createTestCertificate, type FakeInboundInvoice } from "../src/fake.ts";
import {
  DistributionClient,
  distributionRequest,
  isDistributionDrained,
  parseDistributionResponse,
  validGtin,
} from "../src/nfe/distribution.ts";
import {
  ManifestationClient,
  manifestationEvent,
  parseManifestationResponse,
} from "../src/nfe/manifestation.ts";
import { gzipBase64 } from "../src/nfse/client.ts";
import type { Fetch } from "../src/transport.ts";

const RECIPIENT = "11222333000181";
const KEY = "13261299999999000191550010000001231000001235";
const certificate = await createTestCertificate({ cnpj: RECIPIENT });

const inbound: FakeInboundInvoice = {
  accessKey: KEY,
  issuerCnpj: "99999999000191",
  issuerName: "DISTRIBUIDORA TESTE LTDA",
  recipientCnpj: RECIPIENT,
  issuedAt: "2026-12-20T10:00:00-04:00",
  items: [
    {
      code: "A1",
      description: "Oleo 5W30 1L",
      gtin: "7891234567895",
      ncm: "27101932",
      cest: "0600700",
      cfop: "5405",
      unit: "UN",
      quantity: 12,
      unitPriceCents: 3250,
    },
    {
      code: "B2",
      description: "Filtro de oleo",
      ncm: "84212300",
      cfop: "5102",
      unit: "UN",
      quantity: 2,
      unitPriceCents: 1999,
    },
  ],
};

function recording(fetch: Fetch) {
  const calls: { url: string; action: string; body: string }[] = [];
  const wrapped: Fetch = (url, init) => {
    calls.push({
      url,
      action: new Headers(init.headers).get("content-type") ?? "",
      body: String(init.body),
    });
    return fetch(url, init);
  };
  return { calls, fetch: wrapped };
}

Deno.test("distribution: distNSU request follows distDFeInt 1.01", () => {
  const xml = distributionRequest({
    environment: "homologation",
    state: "AM",
    cnpj: RECIPIENT,
    lastNsu: 42,
  });
  assertEquals(
    xml,
    `<distDFeInt xmlns="http://www.portalfiscal.inf.br/nfe" versao="1.01"><tpAmb>2</tpAmb>` +
      `<cUFAutor>13</cUFAutor><CNPJ>${RECIPIENT}</CNPJ><distNSU><ultNSU>000000000000042</ultNSU>` +
      `</distNSU></distDFeInt>`,
  );
});

Deno.test("distribution: consChNFe request carries the key", () => {
  const xml = distributionRequest({
    environment: "production",
    state: "AM",
    cnpj: RECIPIENT,
    accessKey: KEY,
  });
  assertStringIncludes(xml, `<tpAmb>1</tpAmb>`);
  assertStringIncludes(xml, `<consChNFe><chNFe>${KEY}</chNFe></consChNFe>`);
  assertThrows(() =>
    distributionRequest({ environment: "production", state: "AM", cnpj: RECIPIENT, accessKey: "1" })
  );
  assertThrows(() =>
    distributionRequest({ environment: "production", state: "AM", cnpj: "1", lastNsu: 0 })
  );
});

Deno.test("distribution: parses a recorded answer with zipped documents", async () => {
  const summary = `<resNFe xmlns="http://www.portalfiscal.inf.br/nfe" versao="1.01">` +
    `<chNFe>${KEY}</chNFe><CNPJ>99999999000191</CNPJ><xNome>FORNECEDOR &amp; CIA</xNome>` +
    `<IE>041234561</IE><dhEmi>2026-12-20T10:00:00-04:00</dhEmi><tpNF>1</tpNF>` +
    `<vNF>1234.5</vNF><digVal>x</digVal><dhRecbto>2026-12-20T10:00:05-04:00</dhRecbto>` +
    `<nProt>113260000000001</nProt><cSitNFe>1</cSitNFe></resNFe>`;
  const event = `<resEvento xmlns="http://www.portalfiscal.inf.br/nfe" versao="1.01">` +
    `<cOrgao>13</cOrgao><CNPJ>99999999000191</CNPJ><chNFe>${KEY}</chNFe>` +
    `<dhEvento>2026-12-21T10:00:00-04:00</dhEvento><tpEvento>110111</tpEvento>` +
    `<nSeqEvento>1</nSeqEvento><xEvento>Cancelamento</xEvento>` +
    `<dhRecbto>2026-12-21T10:00:01-04:00</dhRecbto><nProt>113260000000002</nProt></resEvento>`;
  const response =
    `<nfeDistDFeInteresseResult><retDistDFeInt xmlns="http://www.portalfiscal.inf.br/nfe" ` +
    `versao="1.01"><tpAmb>1</tpAmb><verAplic>1.5.0</verAplic><cStat>138</cStat>` +
    `<xMotivo>Documento(s) localizado(s)</xMotivo><dhResp>2026-12-22T10:00:00-03:00</dhResp>` +
    `<ultNSU>000000000000002</ultNSU><maxNSU>000000000000009</maxNSU><loteDistDFeInt>` +
    `<docZip NSU="000000000000001" schema="resNFe_v1.01.xsd">${await gzipBase64(
      summary,
    )}</docZip>` +
    `<docZip NSU="000000000000002" schema="resEvento_v1.01.xsd">${await gzipBase64(
      event,
    )}</docZip>` +
    `</loteDistDFeInt></retDistDFeInt></nfeDistDFeInteresseResult>`;
  const result = await parseDistributionResponse(response);
  assertEquals(result.code, 138);
  assertEquals(result.lastNsu, "000000000000002");
  assertEquals(result.maxNsu, "000000000000009");
  assertEquals(isDistributionDrained(result), false);
  const [first, second] = result.documents;
  assert(first.kind === "summary");
  assertEquals(first.issuerName, "FORNECEDOR & CIA");
  assertEquals(first.totalCents, 123450);
  assertEquals(first.situation, 1);
  assertEquals(first.nsu, "000000000000001");
  assert(second.kind === "event");
  assertEquals(second.eventType, "110111");
  assertEquals(second.description, "Cancelamento");
  assertEquals(second.protocol, "113260000000002");
});

Deno.test("distribution: nothing found and consumo indevido drain the queue", async () => {
  const answer = (code: number) =>
    `<retDistDFeInt versao="1.01"><cStat>${code}</cStat><xMotivo>x</xMotivo>` +
    `<ultNSU>000000000000005</ultNSU><maxNSU>000000000000009</maxNSU></retDistDFeInt>`;
  assert(isDistributionDrained(await parseDistributionResponse(answer(137))));
  assert(isDistributionDrained(await parseDistributionResponse(answer(656))));
  assertEquals((await parseDistributionResponse(answer(656))).documents, []);
});

Deno.test("distribution: GTIN validation", () => {
  assertEquals(validGtin("7891234567895"), "7891234567895");
  assertEquals(validGtin("7891234567890"), undefined);
  assertEquals(validGtin("SEM GTIN"), undefined);
  assertEquals(validGtin("2001234567893"), undefined);
  assertEquals(validGtin("00000000"), undefined);
  assertEquals(validGtin(undefined), undefined);
  assertEquals(validGtin("96385074"), "96385074");
});

Deno.test("manifestation: signed 210210 event for the Ambiente Nacional", async () => {
  const xml = await manifestationEvent({
    accessKey: KEY,
    recipient: RECIPIENT,
    manifestation: "awareness",
    environment: "production",
    certificate,
    at: new Date("2026-12-22T13:00:00Z"),
  });
  assertStringIncludes(xml, `<infEvento Id="ID210210${KEY}01">`);
  assertStringIncludes(xml, `<cOrgao>91</cOrgao><tpAmb>1</tpAmb><CNPJ>${RECIPIENT}</CNPJ>`);
  assertStringIncludes(xml, `<dhEvento>2026-12-22T10:00:00-03:00</dhEvento>`);
  assertStringIncludes(xml, `<descEvento>Ciencia da Operacao</descEvento>`);
  assertStringIncludes(xml, `<Signature xmlns="http://www.w3.org/2000/09/xmldsig#">`);
  await assertRejects(() =>
    manifestationEvent({
      accessKey: KEY.slice(0, 20) + "65" + KEY.slice(22),
      recipient: RECIPIENT,
      manifestation: "awareness",
      environment: "production",
      certificate,
    })
  );
  await assertRejects(() =>
    manifestationEvent({
      accessKey: KEY,
      recipient: RECIPIENT,
      manifestation: "notPerformed",
      environment: "production",
      certificate,
      reason: "curto",
    })
  );
});

Deno.test("manifestation: batch limit and per-key results", async () => {
  const client = new ManifestationClient({
    environment: "homologation",
    certificate,
    fetch: createFakeSefaz(),
    recipient: RECIPIENT,
  });
  await assertRejects(() => client.manifest([]));
  const keys = Array.from({ length: 21 }, (_, i) => KEY.slice(0, 30) + String(i).padStart(14, "0"));
  await assertRejects(() => client.manifest(keys));
  const parsed = parseManifestationResponse(
    `<retEnvEvento><cStat>128</cStat><xMotivo>Lote</xMotivo><retEvento><infEvento>` +
      `<cStat>573</cStat><xMotivo>Duplicidade</xMotivo><chNFe>${KEY}</chNFe></infEvento>` +
      `</retEvento></retEnvEvento>`,
    new Map([[KEY, "<evento/>"], ["1".repeat(44), "<evento/>"]]),
  );
  assertEquals(parsed.results[0].status, "duplicate");
  assertEquals(parsed.results[1].status, "rejected");
  assertEquals(parsed.results[1].code, 128);
});

Deno.test("fake: summary, ciência, then the full invoice by NSU and by key", async () => {
  const { calls, fetch } = recording(createFakeSefaz({ inbound: [inbound] }));
  const distribution = new DistributionClient({
    environment: "homologation",
    fetch,
    state: "AM",
    cnpj: RECIPIENT,
  });
  const first = await distribution.byNsu(0);
  assertEquals(first.code, 138);
  assertEquals(first.documents.length, 1);
  assert(first.documents[0].kind === "summary");
  assertEquals(first.documents[0].totalCents, 42998);
  assert(isDistributionDrained(first));
  assertEquals((await distribution.byNsu(first.lastNsu)).code, 137);
  assertEquals((await distribution.byAccessKey(KEY)).documents[0].kind, "summary");

  const manifestation = new ManifestationClient({
    environment: "homologation",
    certificate,
    fetch,
    recipient: RECIPIENT,
  });
  const result = await manifestation.manifest([KEY, KEY]);
  assertEquals(result.code, 128);
  assertEquals(result.results.length, 1);
  assertEquals(result.results[0].status, "registered");
  assertStringIncludes(result.results[0].xml ?? "", "<procEventoNFe");
  assertEquals((await manifestation.manifest([KEY])).results[0].status, "duplicate");

  const next = await distribution.byNsu(first.lastNsu);
  const full = next.documents[0];
  assert(full.kind === "full");
  assertEquals(full.accessKey, KEY);
  assertEquals(full.issuerName, "DISTRIBUIDORA TESTE LTDA");
  assertEquals(full.totalCents, 42998);
  assertEquals(full.items.length, 2);
  assertEquals(full.items[0].gtin, "7891234567895");
  assertEquals(full.items[0].ncm, "27101932");
  assertEquals(full.items[0].cest, "0600700");
  assertEquals(full.items[0].quantity, "12.0000");
  assertEquals(full.items[0].totalCents, 39000);
  assertEquals(full.items[1].gtin, undefined);
  assertEquals((await distribution.byAccessKey(KEY)).documents[0].kind, "full");

  const distCall = calls.find((call) => call.url.includes("NFeDistribuicaoDFe"));
  assertStringIncludes(distCall?.body ?? "", "<nfeDistDFeInteresse xmlns=");
  assertStringIncludes(distCall?.action ?? "", "NFeDistribuicaoDFe/nfeDistDFeInteresse");
  assert(calls.some((call) => call.url.includes("hom1.nfe.fazenda.gov.br/NFeRecepcaoEvento4")));
});

Deno.test("fake: blocked distribution answers 656", async () => {
  const distribution = new DistributionClient({
    environment: "homologation",
    fetch: createFakeSefaz({ inbound: [inbound], distributionBlocked: true }),
    state: "AM",
    cnpj: RECIPIENT,
  });
  const result = await distribution.byNsu(0);
  assertEquals(result.code, 656);
  assert(isDistributionDrained(result));
});

Deno.test("fake: keys manifested before rebuild the same feed", async () => {
  const distribution = new DistributionClient({
    environment: "homologation",
    fetch: createFakeSefaz({ inbound: [inbound], manifested: [KEY] }),
    state: "AM",
    cnpj: RECIPIENT,
  });
  const result = await distribution.byNsu(0);
  assertEquals(result.documents.map((doc) => doc.kind), ["summary", "full"]);
  assertEquals(result.maxNsu, "000000000000002");
});
