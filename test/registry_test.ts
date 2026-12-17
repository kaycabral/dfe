import { assertEquals, assertStringIncludes, assertThrows } from "@std/assert";
import { createFakeSefaz } from "../src/fake.ts";
import {
  hasRegistryService,
  lookupRegistry,
  parseRegistryResponse,
  REGISTRY_STATES,
  registryRequest,
  registryServiceUrl,
} from "../src/registry.ts";
import { UnsupportedStateError } from "../src/states.ts";
import type { Fetch } from "../src/transport.ts";

const CNPJ = "11222333000181";

Deno.test("registry: states with the service and their addresses", () => {
  assertEquals(REGISTRY_STATES.length, 14);
  assertEquals(hasRegistryService("AM"), true);
  assertEquals(hasRegistryService("RJ"), false);
  assertEquals(
    registryServiceUrl("AM", "homologation"),
    "https://homnfe.sefaz.am.gov.br/services2/services/CadConsultaCadastro4",
  );
  assertStringIncludes(registryServiceUrl("SC", "production"), "cad.svrs.rs.gov.br");
  assertThrows(() => registryServiceUrl("RJ", "production"), UnsupportedStateError);
  assertThrows(() => registryServiceUrl("XX", "production"), UnsupportedStateError);
});

Deno.test("registry: request by CNPJ, CPF or state registration", () => {
  assertEquals(
    registryRequest("AM", { cnpj: "11.222.333/0001-81" }),
    `<ConsCad xmlns="http://www.portalfiscal.inf.br/nfe" versao="2.00"><infCons>` +
      `<xServ>CONS-CAD</xServ><UF>AM</UF><CNPJ>${CNPJ}</CNPJ></infCons></ConsCad>`,
  );
  assertStringIncludes(registryRequest("SP", { cpf: "123.456.789-09" }), "<CPF>12345678909</CPF>");
  assertStringIncludes(
    registryRequest("SP", { stateRegistration: "110.042.490.114" }),
    "<IE>110042490114</IE>",
  );
});

Deno.test("registry: posts SOAP to the state's service and reads the registration", async () => {
  const calls: { url: string; action: string }[] = [];
  const sefaz = createFakeSefaz({
    registry: ({ state, document }) => [{
      state,
      stateRegistration: "053456789",
      cnpj: document,
      enabled: true,
      name: "EMPRESA TESTE LTDA",
      tradeName: "TESTE",
      taxRegime: "SIMPLES NACIONAL",
      activity: "4744099",
      startedAt: "2020-01-02",
    }],
  });
  const fetch: Fetch = (url, init) => {
    calls.push({ url, action: new Headers(init.headers).get("content-type") ?? "" });
    return sefaz(url, init);
  };
  const result = await lookupRegistry({ cnpj: CNPJ }, {
    state: "AM",
    environment: "homologation",
    fetch,
  });
  assertEquals(result.code, 111);
  assertEquals(result.entries, [{
    state: "AM",
    stateRegistration: "053456789",
    cnpj: CNPJ,
    enabled: true,
    name: "EMPRESA TESTE LTDA",
    tradeName: "TESTE",
    taxRegime: "SIMPLES NACIONAL",
    activity: "4744099",
    startedAt: "2020-01-02",
  }]);
  assertEquals(calls[0].url, registryServiceUrl("AM", "homologation"));
  assertStringIncludes(calls[0].action, "CadConsultaCadastro4/consultaCadastro");
});

Deno.test("registry: the fake finds one enabled registration by default", async () => {
  const result = await lookupRegistry({ cnpj: CNPJ }, {
    state: "SP",
    environment: "homologation",
    fetch: createFakeSefaz(),
  });
  assertEquals(result.entries.length, 1);
  assertEquals(result.entries[0].enabled, true);
  assertEquals(result.entries[0].cnpj, CNPJ);
});

Deno.test("registry: not registered in the state has no entries", async () => {
  const result = await lookupRegistry({ cnpj: CNPJ }, {
    state: "AM",
    environment: "production",
    fetch: createFakeSefaz({ registry: () => [] }),
  });
  assertEquals(result.code, 259);
  assertEquals(result.entries, []);
});

Deno.test("registry: several registrations, disabled ones and the address", () => {
  const xml = `<retConsCad xmlns="http://www.portalfiscal.inf.br/nfe" versao="2.00"><infCons>` +
    `<verAplic>SP_NFE_PL_008i2</verAplic><cStat>112</cStat>` +
    `<xMotivo>Consulta cadastro com mais de uma ocorrencia</xMotivo><UF>SP</UF>` +
    `<CNPJ>${CNPJ}</CNPJ><dhCons>2026-12-16T10:00:00-03:00</dhCons><cUF>35</cUF>` +
    `<infCad><IE>110042490114</IE><CNPJ>${CNPJ}</CNPJ><UF>SP</UF><cSit>1</cSit>` +
    `<indCredNFe>1</indCredNFe><indCredCTe>4</indCredCTe><xNome>ACME &amp; CIA LTDA</xNome>` +
    `<xRegApur>NORMAL - REGIME PERIÓDICO DE APURAÇÃO</xRegApur><CNAE>4744099</CNAE>` +
    `<ender><xLgr>RUA A</xLgr><nro>10</nro><xBairro>CENTRO</xBairro><cMun>3550308</cMun>` +
    `<xMun>SAO PAULO</xMun><CEP>01001000</CEP></ender></infCad>` +
    `<infCad><IE>110042490115</IE><CNPJ>${CNPJ}</CNPJ><UF>SP</UF><cSit>0</cSit>` +
    `<indCredNFe>0</indCredNFe><indCredCTe>4</indCredCTe><xNome>ACME &amp; CIA LTDA</xNome>` +
    `<dBaixa>2024-05-01</dBaixa></infCad></infCons></retConsCad>`;
  const result = parseRegistryResponse(xml);
  assertEquals(result.code, 112);
  assertEquals(result.entries.length, 2);
  assertEquals(result.entries[0].name, "ACME & CIA LTDA");
  assertEquals(result.entries[0].address, {
    street: "RUA A",
    number: "10",
    district: "CENTRO",
    cityCode: "3550308",
    cityName: "SAO PAULO",
    postalCode: "01001000",
  });
  assertEquals(result.entries[0].taxRegime, "NORMAL - REGIME PERIÓDICO DE APURAÇÃO");
  assertEquals(result.entries[1].enabled, false);
  assertEquals(result.entries[1].closedAt, "2024-05-01");
  assertEquals(result.entries[1].address, undefined);
});

Deno.test("registry: a rejection keeps the code and message", () => {
  const result = parseRegistryResponse(
    `<retConsCad versao="2.00"><infCons><cStat>215</cStat>` +
      `<xMotivo>Rejeicao: Falha no schema XML</xMotivo></infCons></retConsCad>`,
  );
  assertEquals(result, { code: 215, message: "Rejeicao: Falha no schema XML", entries: [] });
});

Deno.test("registry: reads a result wrapped in the operation's own element (SEFAZ-AM)", async () => {
  const fetch: Fetch = () =>
    Promise.resolve(
      new Response(
        `<?xml version='1.0' encoding='utf-8'?><soapenv:Envelope xmlns:soapenv="http://www.w3.org/2003/05/soap-envelope"><soapenv:Body><consultaCadastro2Result xmlns="http://www.portalfiscal.inf.br/nfe/wsdl/CadConsultaCadastro2"><retConsCad xmlns="http://www.portalfiscal.inf.br/nfe" versao="2.00"><infCons><verAplic>AM4.00</verAplic><cStat>111</cStat><xMotivo>Consulta cadastro com uma ocorrencia</xMotivo><UF>AM</UF><CNPJ>${CNPJ}</CNPJ><dhCons>2026-12-16T22:59:08-04:00</dhCons><cUF>13</cUF><infCad><IE>123456789</IE><CNPJ>${CNPJ}</CNPJ><UF>AM</UF><cSit>1</cSit><indCredNFe>4</indCredNFe><indCredCTe>4</indCredCTe><xNome>EMPRESA TESTE</xNome><CNAE>4530703</CNAE><dIniAtiv>2022-01-20</dIniAtiv><ender/></infCad></infCons></retConsCad></consultaCadastro2Result></soapenv:Body></soapenv:Envelope>`,
      ),
    );
  const result = await lookupRegistry({ cnpj: CNPJ }, {
    state: "AM",
    environment: "homologation",
    fetch,
  });
  assertEquals(result.code, 111);
  assertEquals(result.entries.map((entry) => [entry.stateRegistration, entry.enabled]), [[
    "123456789",
    true,
  ]]);
});
