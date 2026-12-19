import { assertEquals, assertRejects } from "@std/assert";
import { NfseParametersClient, NfseParametersError } from "../src/nfse/parameters.ts";
import type { Fetch } from "../src/transport.ts";

function server(routes: Record<string, [number, unknown]>): { fetch: Fetch; urls: string[] } {
  const urls: string[] = [];
  return {
    urls,
    fetch: (url) => {
      urls.push(url);
      const path = url.replace(/^https:\/\/[^/]+\/parametrizacao/, "");
      const [status, body] = routes[path] ?? [404, { mensagem: "not found" }];
      return Promise.resolve(new Response(JSON.stringify(body), { status }));
    },
  };
}

function client(fetch: Fetch, environment: "production" | "restricted" = "restricted") {
  return new NfseParametersClient({ environment, fetch });
}

Deno.test("agreement maps the yes/no flags", async () => {
  const { fetch, urls } = server({
    "/1302603/convenio": [200, {
      parametrosConvenio: {
        aderenteAmbienteNacional: 1,
        aderenteEmissorNacional: 0,
        situacaoEmissaoPadraoContribuintesRFB: -1,
      },
      mensagem: "ok",
    }],
  });
  assertEquals(await client(fetch, "production").agreement("1302603"), {
    nationalEnvironment: true,
    nationalIssuer: false,
    nationalStandardByDefault: null,
  });
  assertEquals(urls, ["https://adn.nfse.gov.br/parametrizacao/1302603/convenio"]);
});

Deno.test("agreement is null when the municipality has none", async () => {
  const { fetch } = server({
    "/9999999/convenio": [404, { parametrosConvenio: null, mensagem: "não encontrado" }],
  });
  assertEquals(await client(fetch).agreement("9999999"), null);
  const empty = server({ "/1302603/convenio": [200, { parametrosConvenio: null }] });
  assertEquals(await client(empty.fetch).agreement("1302603"), null);
});

Deno.test("services lists the rates of a date and filters by cTribNac", async () => {
  const { fetch, urls } = server({
    "/1302603/2026-12-18/servicos": [200, {
      servicos: [
        {
          codigoTributacaoNacional: "060101",
          codigoTributacaoMunicipal: "100",
          descricao: "Barbearia",
          aliquota: 5,
        },
        { codigoTributacaoNacional: "042201", codigoTributacaoMunicipal: "700", aliquota: 2 },
        { codigoTributacaoNacional: "010101", aliquota: null },
      ],
    }],
  });
  const parameters = client(fetch);
  assertEquals(await parameters.servicesOf("1302603", "060101", "2026-12-18"), [
    { nationalCode: "060101", municipalCode: "100", description: "Barbearia", rate: 5 },
  ]);
  assertEquals((await parameters.services("1302603", "2026-12-18"))?.[1], {
    nationalCode: "042201",
    municipalCode: "700",
    description: "",
    rate: 2,
  });
  assertEquals(
    urls[0],
    "https://adn.producaorestrita.nfse.gov.br/parametrizacao/1302603/2026-12-18/servicos",
  );
  assertEquals(await parameters.servicesOf("3550308", "060101", "2026-12-18"), []);
  const odd = server({ "/1302603/2026-12-18/servicos": [200, { servicos: null }] });
  assertEquals(await client(odd.fetch).services("1302603", "2026-12-18"), null);
});

Deno.test("rate picks the period that covers the date", async () => {
  const { fetch } = server({
    "/1302603/06.01.01.100/2026-12-18/aliquota": [200, {
      aliquotas: {
        "06.01.01.100": [
          {
            Incidencia: "SIM",
            Aliq: 3,
            DtIni: "2020-01-01T00:00:00",
            DtFim: "2023-02-27T00:00:00",
          },
          { Incidencia: "SIM", Aliq: 5, DtIni: "2023-02-28T00:00:00", DtFim: null },
        ],
      },
    }],
    "/1302603/06.01.01.200/2026-12-18/aliquota": [200, {
      aliquotas: { "06.01.01.200": [{ Incidencia: "NAO", DtIni: "2027-01-01T00:00:00" }] },
    }],
    "/1302603/06.01.01.300/2026-12-18/aliquota": [200, {
      aliquotas: { "06.01.01.300": [{ Incidencia: "NAO", DtIni: "2020-01-01T00:00:00" }] },
    }],
    "/1302603/06.01.01.400/2026-12-18/aliquota": [200, { aliquotas: {} }],
  });
  const parameters = client(fetch);
  assertEquals(await parameters.rate("1302603", "060101", "100", "2026-12-18"), {
    rate: 5,
    taxable: true,
    from: "2023-02-28",
    until: null,
  });
  assertEquals(await parameters.rate("1302603", "060101", "200", "2026-12-18"), null);
  assertEquals(await parameters.rate("1302603", "060101", "300", "2026-12-18"), {
    rate: null,
    taxable: false,
    from: "2020-01-01",
    until: null,
  });
  assertEquals(await parameters.rate("1302603", "060101", "400", "2026-12-18"), null);
  assertEquals(await parameters.rate("1302603", "060101", "500", "2026-12-18"), null);
});

Deno.test("errors carry the status and the API message", async () => {
  const { fetch } = server({
    "/1302603/2026-12-18/servicos": [400, { mensagem: "Chamada mal formada." }],
    "/1302603/convenio": [500, "boom"],
  });
  const parameters = client(fetch);
  const error = await assertRejects(
    () => parameters.services("1302603", "2026-12-18"),
    NfseParametersError,
    "Chamada mal formada.",
  );
  assertEquals(error.status, 400);
  await assertRejects(() => parameters.agreement("1302603"), NfseParametersError);
  const broken: Fetch = () => Promise.resolve(new Response("<html>", { status: 403 }));
  await assertRejects(() => client(broken).agreement("1302603"), NfseParametersError);
});

Deno.test("inputs are validated before any request", async () => {
  const { fetch, urls } = server({});
  const parameters = client(fetch);
  await assertRejects(() => parameters.agreement("13026"), RangeError);
  await assertRejects(() => parameters.services("1302603", "18/12/2026"), RangeError);
  await assertRejects(() => parameters.servicesOf("1302603", "0601", "2026-12-18"), RangeError);
  await assertRejects(() => parameters.rate("1302603", "060101", "1", "2026-12-18"), RangeError);
  assertEquals(urls, []);
});
