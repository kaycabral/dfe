import { assert, assertEquals, assertMatch, assertRejects } from "@std/assert";
// @ts-types="@types/node-forge"
import forge from "node-forge";
import { isValidAccessKey } from "../src/access-key.ts";
import { buildConsumerInvoice, NFE_NAMESPACE } from "../src/nfce/build.ts";
import { attachProtocol, isAuthorizedCode, NfceClient } from "../src/nfce/client.ts";
import { brl, renderDanfe } from "../src/nfce/danfe.ts";
import { base64, sha1, utf8 } from "../src/signature.ts";
import type { Fetch } from "../src/transport.ts";
import { innerOf, textOf } from "../src/xml.ts";
import { certificate, invoice } from "./helpers.ts";

const options = {
  environment: "homologation" as const,
  certificate,
  software: { name: "dfe", version: "0.1.0" },
};

Deno.test("nfce: builds the invoice with totals and homologation labels", async () => {
  const built = await buildConsumerInvoice(invoice, options);
  assert(isValidAccessKey(built.accessKey));
  assertEquals(built.totalCents, 17900);
  assertEquals(built.issuedAt, "2026-12-08T10:00:00-04:00");
  assertEquals(textOf(built.xml, "vProd"), "119.70");
  assertEquals(textOf(built.xml, "vDesc"), "0.70");
  assertEquals(textOf(built.xml, "vNF"), "179.00");
  assertEquals(textOf(built.xml, "tpAmb"), "2");
  assertMatch(built.xml, /<xProd>NOTA FISCAL EMITIDA EM AMBIENTE DE HOMOLOGACAO/);
  assertMatch(built.xml, /<xProd>Areia media &amp; lavada<\/xProd>/);
  assertMatch(built.xml, /<cEAN>SEM GTIN<\/cEAN>/);
  assertMatch(built.xml, /<PISNT><CST>07<\/CST><\/PISNT>/);
  assertEquals(
    built.qrCodeUrl,
    `https://sistemas.sefaz.am.gov.br/nfceweb-hom/consultarNFCe.jsp?p=${built.accessKey}|3|2`,
  );
  assertMatch(built.xml, /^<NFe xmlns="http:\/\/www.portalfiscal.inf.br\/nfe"><infNFe Id="NFe/);
  assertMatch(
    built.xml,
    /<\/infNFeSupl><Signature xmlns="http:\/\/www.w3.org\/2000\/09\/xmldsig#">/,
  );
});

Deno.test("nfce: signature digest and value verify", async () => {
  const { xml, accessKey } = await buildConsumerInvoice(invoice, options);

  const infNFe = /<infNFe [\s\S]*<\/infNFe>/.exec(xml)![0]
    .replace("<infNFe ", `<infNFe xmlns="${NFE_NAMESPACE}" `);
  assertEquals(textOf(xml, "DigestValue"), base64(await sha1(infNFe)));
  assertMatch(xml, new RegExp(`<Reference URI="#NFe${accessKey}">`));

  const signedInfo = `<SignedInfo xmlns="http://www.w3.org/2000/09/xmldsig#">${
    innerOf(xml, "SignedInfo")
  }</SignedInfo>`;
  const publicKey = await crypto.subtle.importKey(
    "spki",
    spki(certificate.certificatePem),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-1" },
    false,
    ["verify"],
  );
  const signature = Uint8Array.from(atob(textOf(xml, "SignatureValue")!), (c) => c.charCodeAt(0));
  assert(
    await crypto.subtle.verify("RSASSA-PKCS1-v1_5", publicKey, signature, utf8(signedInfo)),
  );
});

Deno.test("nfce: rejects payments that do not match the total", async () => {
  await assertRejects(
    () =>
      buildConsumerInvoice(
        { ...invoice, payments: [{ method: "01", amountCents: 100 }] },
        options,
      ),
    Error,
    "do not match",
  );
});

Deno.test("nfce: pix and card payments carry the card group (rule 391)", async () => {
  for (const method of ["03", "04", "17"] as const) {
    const built = await buildConsumerInvoice(
      { ...invoice, payments: [{ method, amountCents: 17900 }] },
      options,
    );
    assertMatch(built.xml, /<card><tpIntegra>2<\/tpIntegra><\/card>/);
  }
  const cash = await buildConsumerInvoice(
    { ...invoice, payments: [{ method: "01", amountCents: 17900 }] },
    options,
  );
  assert(!cash.xml.includes("<card>"));
});

Deno.test("nfce: accepts change on cash payments", async () => {
  const built = await buildConsumerInvoice(
    { ...invoice, payments: [{ method: "01", amountCents: 20000 }], changeCents: 2100 },
    options,
  );
  assertEquals(textOf(built.xml, "vTroco"), "21.00");
});

function fakeSefaz(result: string): { fetch: Fetch; requests: Request[] } {
  const requests: Request[] = [];
  const fetch: Fetch = (input, init) => {
    requests.push(new Request(input, init));
    return Promise.resolve(
      new Response(
        `<soap:Envelope xmlns:soap="http://www.w3.org/2003/05/soap-envelope"><soap:Body>` +
          `<nfeResultMsg xmlns="urn:wsdl">${result}</nfeResultMsg></soap:Body></soap:Envelope>`,
      ),
    );
  };
  return { fetch, requests };
}

Deno.test("client: status", async () => {
  const sefaz = fakeSefaz(
    `<retConsStatServ versao="4.00"><cStat>107</cStat><xMotivo>Servico em Operacao</xMotivo>` +
      `<tMed>1</tMed></retConsStatServ>`,
  );
  const client = new NfceClient({ ...options, state: "AM", fetch: sefaz.fetch });
  assertEquals((await client.status()).code, 107);
  const request = sefaz.requests[0];
  assertEquals(
    request.url,
    "https://homnfce.sefaz.am.gov.br/nfce-services/services/NfeStatusServico4",
  );
  assertMatch(request.headers.get("content-type")!, /NFeStatusServico4\/nfeStatusServicoNF/);
  assertMatch(await request.text(), /<consStatServ xmlns="[^"]+" versao="4.00"><tpAmb>2<\/tpAmb>/);
});

Deno.test("client: authorization returns nfeProc", async () => {
  const sefaz = fakeSefaz(
    `<retEnviNFe versao="4.00"><cStat>104</cStat><xMotivo>Lote processado</xMotivo>` +
      `<protNFe versao="4.00"><infProt><chNFe>K</chNFe><dhRecbto>2026-12-08T10:00:01-04:00` +
      `</dhRecbto><nProt>113260000000001</nProt><cStat>100</cStat>` +
      `<xMotivo>Autorizado o uso da NF-e</xMotivo></infProt></protNFe></retEnviNFe>`,
  );
  const client = new NfceClient({ ...options, state: "AM", fetch: sefaz.fetch });
  const result = await client.authorize(invoice);
  assertEquals(result.status, "authorized");
  if (result.status !== "authorized") return;
  assertEquals(result.protocol, "113260000000001");
  assertMatch(result.xml, /^<nfeProc [^>]+><NFe [\s\S]+<\/NFe><protNFe[\s\S]+<\/nfeProc>$/);
  assertMatch(await sefaz.requests[0].text(), /<indSinc>1<\/indSinc><NFe /);
});

Deno.test("client: query recovers the protocol of a lost answer", async () => {
  const sefaz = fakeSefaz(
    `<retConsSitNFe versao="4.00"><cStat>100</cStat><xMotivo>Autorizado</xMotivo>` +
      `<protNFe versao="4.00"><infProt><nProt>113260000000009</nProt>` +
      `<dhRecbto>2026-12-08T10:00:01-04:00</dhRecbto><cStat>100</cStat>` +
      `<xMotivo>Autorizado o uso da NF-e</xMotivo></infProt></protNFe></retConsSitNFe>`,
  );
  const client = new NfceClient({ ...options, state: "AM", fetch: sefaz.fetch });
  const result = await client.query("1".repeat(44));
  assertEquals(result.protocol, "113260000000009");
  assert(isAuthorizedCode(result.code));
  assertMatch(attachProtocol("<NFe></NFe>", result.protocolXml!), /<\/NFe><protNFe /);
});

Deno.test("client: rejection keeps the sent xml", async () => {
  const sefaz = fakeSefaz(
    `<retEnviNFe versao="4.00"><cStat>225</cStat><xMotivo>Falha no Schema XML</xMotivo></retEnviNFe>`,
  );
  const client = new NfceClient({ ...options, state: "AM", fetch: sefaz.fetch });
  const result = await client.authorize(invoice);
  assertEquals(result.status, "rejected");
  assertEquals(result.code, 225);
});

Deno.test("client: cancellation event", async () => {
  const sefaz = fakeSefaz(
    `<retEnvEvento versao="1.00"><cStat>128</cStat><retEvento versao="1.00"><infEvento>` +
      `<cStat>135</cStat><xMotivo>Evento registrado</xMotivo><nProt>113260000000002</nProt>` +
      `</infEvento></retEvento></retEnvEvento>`,
  );
  const client = new NfceClient({ ...options, state: "AM", fetch: sefaz.fetch });
  const key = "13261211222333000181650010000000421123456780";
  const result = await client.cancel({
    accessKey: key,
    protocol: "113260000000001",
    reason: "Venda cancelada pelo cliente",
  });
  assertEquals(result.status, "cancelled");
  const body = await sefaz.requests[0].text();
  assertMatch(body, new RegExp(`<infEvento Id="ID110111${key}01">`));
  assertMatch(body, /<tpEvento>110111<\/tpEvento>/);
});

Deno.test("danfe: renders the 80mm receipt from nfeProc", async () => {
  const sefaz = fakeSefaz(
    `<retEnviNFe versao="4.00"><cStat>104</cStat><xMotivo>Lote processado</xMotivo>` +
      `<protNFe versao="4.00"><infProt><dhRecbto>2026-12-08T10:00:01-04:00</dhRecbto>` +
      `<nProt>113260000000001</nProt><cStat>100</cStat><xMotivo>Autorizado</xMotivo>` +
      `</infProt></protNFe></retEnviNFe>`,
  );
  const client = new NfceClient({ ...options, state: "AM", fetch: sefaz.fetch });
  const result = await client.authorize({
    ...invoice,
    payments: [{ method: "01", amountCents: 20000 }],
    changeCents: 2100,
  });
  if (result.status !== "authorized") throw new Error("expected authorization");
  const html = renderDanfe(result.xml);
  assertMatch(html, /CNPJ 11\.222\.333\/0001-81/);
  assertMatch(html, /Valor a pagar R\$<\/td><td class="r">179,00/);
  assertMatch(html, /Dinheiro<\/td><td class="r">200,00/);
  assertMatch(html, /Troco R\$<\/td><td class="r">21,00/);
  assertMatch(html, /Protocolo de autorização: 113260000000001/);
  assertMatch(html, /CONSUMIDOR NÃO IDENTIFICADO/);
  assertMatch(html, /HOMOLOGAÇÃO/);
  assertMatch(html, /<svg /);
  assertMatch(html, /Areia media &amp; lavada/);
});

function spki(pem: string): Uint8Array<ArrayBuffer> {
  const cert = forge.pki.certificateFromPem(pem);
  const der = forge.asn1.toDer(forge.pki.publicKeyToAsn1(cert.publicKey)).getBytes();
  return Uint8Array.from(der, (c: string) => c.charCodeAt(0));
}

Deno.test("danfe: thousands separator with dot", () => {
  assertEquals(brl("1316.25"), "1.316,25");
  assertEquals(brl("1234567.5"), "1.234.567,50");
  assertEquals(brl("0.07"), "0,07");
  assertEquals(brl(undefined), "0,00");
});

Deno.test("danfe: split payment, change and informative taxes (manual 6.1)", () => {
  const xml = `<nfeProc><NFe><infNFe Id="NFe${"1".repeat(44)}"><ide><tpAmb>1</tpAmb>` +
    `<tpEmis>1</tpEmis><nNF>7</nNF><serie>1</serie></ide><emit><CNPJ>11222333000181</CNPJ>` +
    `<xNome>Loja</xNome></emit><total><ICMSTot><vProd>1316.25</vProd><vNF>1316.25</vNF>` +
    `</ICMSTot><IBSCBSTot><gIBS><vIBS>1.32</vIBS></gIBS><gCBS><vCBS>11.85</vCBS></gCBS>` +
    `</IBSCBSTot><vNFTot>1329.42</vNFTot></total><pag><detPag><tPag>17</tPag><vPag>1000.00</vPag>` +
    `</detPag><detPag><tPag>01</tPag><vPag>350.00</vPag></detPag><vTroco>20.58</vTroco></pag>` +
    `</infNFe></NFe></nfeProc>`;
  const html = renderDanfe(xml);
  assertMatch(html, /Valor a pagar R\$<\/td><td class="r">1\.329,42/);
  assertMatch(html, /PIX<\/td><td class="r">1\.000,00/);
  assertMatch(html, /Dinheiro<\/td><td class="r">350,00/);
  assertMatch(html, /Troco R\$<\/td><td class="r">20,58/);
  assertMatch(html, /TRIBUTOS MERAMENTE INFORMATIVOS/);
  assertMatch(html, /IBS R\$<\/td><td class="r">1,32/);
  assertMatch(html, /CBS R\$<\/td><td class="r">11,85/);
  assert(!html.includes("IS R$"));
  assert(html.includes("min-width:56mm") && html.includes("padding:2mm"));
});

Deno.test("danfe: no informative block without IBS, CBS or IS values", () => {
  const html = renderDanfe(
    `<nfeProc><total><ICMSTot><vNF>10.00</vNF></ICMSTot></total></nfeProc>`,
  );
  assert(!html.includes("MERAMENTE INFORMATIVOS"));
  assertMatch(html, /Valor a pagar R\$<\/td><td class="r">10,00/);
});
