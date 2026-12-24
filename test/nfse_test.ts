import { assertEquals, assertRejects, assertStringIncludes } from "@std/assert";
import { gunzipBase64, gzipBase64, NfseClient } from "../src/nfse/client.ts";
import { buildDps, buildEventRequest, dpsId } from "../src/nfse/dps.ts";
import type { Fetch } from "../src/transport.ts";
import { certificate } from "./helpers.ts";
import { haircut, reformHaircut } from "./nfse_fixtures.ts";

const ACCESS_KEY = "13026032211222333000181000000000004226120000000016";

Deno.test("nfse: DPS id and layout", async () => {
  const dps = await buildDps(haircut, certificate);
  assertEquals(dps.id, "DPS130260321122233300018100001000000000000042");
  assertEquals(dps.id, dpsId(haircut));
  assertStringIncludes(dps.xml, '<DPS xmlns="http://www.sped.fazenda.gov.br/nfse" versao="1.02">');
  assertStringIncludes(dps.xml, "<dhEmi>2026-12-09T10:00:00-04:00</dhEmi>");
  assertStringIncludes(dps.xml, "<opSimpNac>3</opSimpNac><regApTribSN>1</regApTribSN>");
  assertStringIncludes(dps.xml, "<totTrib><pTotTribSN>6.00</pTotTribSN></totTrib>");
  assertStringIncludes(dps.xml, "<vServ>50.00</vServ>");
  assertStringIncludes(dps.xml, "<Signature");
});

Deno.test("nfse: the issuing provider carries no name or address (E0121)", async () => {
  const dps = await buildDps({
    ...haircut,
    provider: {
      ...haircut.provider,
      name: "Barbearia Exemplo",
      address: {
        cityCode: "1302603",
        zipCode: "69000000",
        street: "Rua A",
        number: "1",
        district: "Centro",
      },
    },
  }, certificate);
  assertStringIncludes(dps.xml, "<prest><CNPJ>11222333000181</CNPJ><IM>123456</IM><regTrib>");
  assertStringIncludes(dps.xml, "<toma><CPF>12345678909</CPF><xNome>Cliente da Silva</xNome>");
});

Deno.test("nfse: IBS/CBS group for regular companies", async () => {
  const dps = await buildDps(reformHaircut, certificate);
  assertStringIncludes(
    dps.xml,
    "<IBSCBS><indFinal>1</indFinal><cIndOp>100301</cIndOp><valores><trib><CST>000</CST>" +
      "<cClassTrib>000001</cClassTrib></trib></valores></IBSCBS>",
  );
  assertStringIncludes(dps.xml, "<indTotTrib>0</indTotTrib>");
  await assertRejects(
    () =>
      buildDps({
        ...reformHaircut,
        provider: { ...reformHaircut.provider, simples: 2 },
      }, certificate),
    Error,
    "MEI",
  );
});

Deno.test("nfse: validation", async () => {
  await assertRejects(
    () => buildDps({ ...haircut, simplesTaxRate: undefined }, certificate),
    Error,
    "approximate tax rate",
  );
  await assertRejects(
    () =>
      buildDps({ ...haircut, service: { ...haircut.service, nationalCode: "601" } }, certificate),
    Error,
    "cTribNac",
  );
});

Deno.test("nfse: event requests", async () => {
  const base = {
    accessKey: ACCESS_KEY,
    authorTaxId: "11222333000181",
    environment: "restricted" as const,
    utcOffsetMinutes: -240,
    certificate,
    software: { name: "dfe", version: "0.1.0" },
  };
  const cancellation = await buildEventRequest({
    ...base,
    event: { type: "cancellation", reason: 2, description: "Servico nao foi prestado" },
  });
  assertStringIncludes(cancellation, `<infPedReg Id="PRE${ACCESS_KEY}101101">`);
  assertStringIncludes(cancellation, "<CNPJAutor>11222333000181</CNPJAutor>");
  await assertRejects(
    () =>
      buildEventRequest({
        ...base,
        event: { type: "cancellation", reason: 1, description: "curto" },
      }),
    RangeError,
  );
});

Deno.test("nfse: gzip round trip", async () => {
  assertEquals(await gunzipBase64(await gzipBase64("<DPS>á</DPS>")), "<DPS>á</DPS>");
});

function sefin(handler: (url: string, body: Record<string, string>) => Promise<Response>): {
  fetch: Fetch;
  urls: string[];
} {
  const urls: string[] = [];
  return {
    urls,
    fetch: async (url, init) => {
      urls.push(url);
      return await handler(url, init.body ? JSON.parse(String(init.body)) : {});
    },
  };
}

function client(fetch: Fetch) {
  return new NfseClient({
    environment: "restricted",
    certificate,
    fetch,
    utcOffsetMinutes: -240,
    software: { name: "dfe", version: "0.1.0" },
  });
}

Deno.test("nfse client: issues, recovers and cancels", async () => {
  const server = sefin(async (url, body) => {
    if (url.endsWith("/nfse")) {
      const dps = await gunzipBase64(body.dpsXmlGZipB64);
      assertStringIncludes(dps, '<?xml version="1.0" encoding="UTF-8"?><DPS ');
      return Response.json({
        chaveAcesso: ACCESS_KEY,
        idDps: /Id="(DPS\d+)"/.exec(dps)?.[1],
        nfseXmlGZipB64: await gzipBase64(`<NFSe><infNFSe>${dps}</infNFSe></NFSe>`),
        alertas: [],
      }, { status: 201 });
    }
    if (url.endsWith("/eventos")) {
      const request = await gunzipBase64(body.pedidoRegistroEventoXmlGZipB64);
      assertStringIncludes(request, '<?xml version="1.0" encoding="UTF-8"?><pedRegEvento ');
      return Response.json({ eventoXmlGZipB64: await gzipBase64(`<evento>${request}</evento>`) });
    }
    return Response.json({ chaveAcesso: ACCESS_KEY });
  });
  const nfse = client(server.fetch);
  const issued = await nfse.issue(haircut);
  assertEquals(issued.status, "issued");
  if (issued.status !== "issued") return;
  assertEquals(issued.accessKey, ACCESS_KEY);
  assertStringIncludes(issued.xml, "<NFSe>");
  assertStringIncludes(issued.danfseUrl, `adn.producaorestrita.nfse.gov.br/danfse/${ACCESS_KEY}`);
  assertEquals(server.urls[0], "https://sefin.producaorestrita.nfse.gov.br/SefinNacional/nfse");
  assertEquals(await nfse.accessKeyOf(issued.dpsId), ACCESS_KEY);

  const cancelled = await nfse.cancel({
    accessKey: ACCESS_KEY,
    authorTaxId: "11222333000181",
    reason: 1,
    description: "Erro na emissao da nota",
  });
  assertEquals(cancelled.status, "registered");
});

Deno.test("nfse client: rejection carries the Sefin errors", async () => {
  const nfse = client(
    sefin(() =>
      Promise.resolve(Response.json({
        erros: [{ Codigo: "E0312", Descricao: "Municipio nao conveniado" }],
      }, { status: 400 }))
    ).fetch,
  );
  const result = await nfse.issue(haircut);
  assertEquals(result.status, "rejected");
  if (result.status !== "rejected") return;
  assertEquals(result.errors[0], {
    code: "E0312",
    description: "Municipio nao conveniado",
    complement: undefined,
  });
});

Deno.test("nfse client: replacement sends subst", async () => {
  let sent = "";
  const nfse = client(
    sefin(async (_url, body) => {
      sent = await gunzipBase64(body.dpsXmlGZipB64);
      return Response.json({ erros: [] }, { status: 400 });
    }).fetch,
  );
  await nfse.replace(haircut, {
    accessKey: ACCESS_KEY,
    reason: "99",
    description: "Valor do servico incorreto",
  });
  assertStringIncludes(sent, `<subst><chSubstda>${ACCESS_KEY}</chSubstda><cMotivo>99</cMotivo>`);
});
