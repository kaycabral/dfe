import {
  assert,
  assertEquals,
  assertMatch,
  assertRejects,
  assertStringIncludes,
} from "@std/assert";
import { createFakeSefaz, createTestCertificate } from "../src/fake.ts";
import { NfceClient, NfeClient } from "../src/nfce/client.ts";
import { correctionEvent, voidingRequest } from "../src/nfce/events.ts";
import type { Contingency } from "../src/nfce/types.ts";
import type { Fetch } from "../src/transport.ts";
import { invoice } from "./helpers.ts";
import { businessInvoice } from "./nfe_fixtures.ts";

const certificate = await createTestCertificate({ cnpj: invoice.issuer.cnpj });

function recording(fetch: Fetch): { fetch: Fetch; urls: string[] } {
  const urls: string[] = [];
  return {
    urls,
    fetch: (url, init) => {
      urls.push(String(url));
      return fetch(url, init);
    },
  };
}

function nfe(fetch: Fetch, contingency?: Contingency) {
  return new NfeClient({
    state: "AM",
    environment: "homologation",
    certificate,
    fetch,
    software: { name: "dfe", version: "0.1.0" },
    contingency,
  });
}

Deno.test("nfe client: authorizes an NF-e at the state authorizer", async () => {
  const { fetch, urls } = recording(createFakeSefaz());
  const result = await nfe(fetch).authorize(businessInvoice);
  assertEquals(result.status, "authorized");
  if (result.status !== "authorized") return;
  assertStringIncludes(result.xml, "<nfeProc");
  assertMatch(urls[0], /homnfe\.sefaz\.am\.gov\.br/);
});

Deno.test("nfe client: SVC contingency routes to SVC-RS and refuses voiding", async () => {
  const { fetch, urls } = recording(createFakeSefaz());
  const client = nfe(fetch, {
    type: "svc-rs",
    since: new Date(),
    reason: "SEFAZ do Amazonas fora do ar",
  });
  const result = await client.authorize(businessInvoice);
  assertEquals(result.status, "authorized");
  assertMatch(urls[0], /svrs\.rs\.gov\.br/);
  await assertRejects(
    () =>
      client.voidNumbers({
        cnpj: invoice.issuer.cnpj,
        series: 1,
        firstNumber: 5,
        lastNumber: 6,
        reason: "Numeracao pulada por falha",
      }),
    Error,
    "SVC does not void",
  );
});

Deno.test("nfe client: correction letter (CC-e) is registered", async () => {
  const client = nfe(createFakeSefaz());
  const sale = await client.authorize(businessInvoice);
  const result = await client.correct({
    accessKey: sale.accessKey,
    sequence: 2,
    correction: "Corrige o complemento do endereco de entrega",
  });
  assertEquals(result.status, "registered");
  assertStringIncludes(result.xml ?? "", "<tpEvento>110110</tpEvento>");
  assertStringIncludes(result.xml ?? "", `Id="ID110110${sale.accessKey}02"`);
  assertStringIncludes(result.xml ?? "", "<descEvento>Carta de Correcao</descEvento>");
});

Deno.test("nfce client: voids a skipped number range", async () => {
  const client = new NfceClient({
    state: "AM",
    environment: "homologation",
    certificate,
    fetch: createFakeSefaz(),
    software: { name: "dfe", version: "0.1.0" },
  });
  const result = await client.voidNumbers({
    cnpj: invoice.issuer.cnpj,
    series: 1,
    firstNumber: 10,
    lastNumber: 12,
    reason: "Numeracao pulada por falha no sistema",
    year: 2026,
  });
  assertEquals(result.status, "voided");
  assertEquals(result.code, 102);
  assertStringIncludes(
    result.xml ?? "",
    `<infInut Id="ID13261122233300018165001000000010000000012">`,
  );
  assertStringIncludes(result.xml ?? "", "<procInutNFe");
});

Deno.test("events: validation", async () => {
  const base = { environment: "homologation" as const, certificate };
  const nfceKey = (await new NfceClient({
    state: "AM",
    ...base,
    fetch: createFakeSefaz(),
    software: { name: "dfe", version: "0.1.0" },
  }).build(invoice)).accessKey;
  await assertRejects(
    () => correctionEvent({ ...base, accessKey: nfceKey, sequence: 1, correction: "x".repeat(20) }),
    Error,
    "model 55",
  );
  const nfeKey = nfceKey.slice(0, 20) + "55" + nfceKey.slice(22);
  await assertRejects(
    () => correctionEvent({ ...base, accessKey: nfeKey, sequence: 21, correction: "x".repeat(20) }),
    RangeError,
    "1 and 20",
  );
  await assertRejects(
    () => correctionEvent({ ...base, accessKey: nfeKey, sequence: 1, correction: "curta" }),
    RangeError,
    "15 to 1000",
  );
  const voiding = {
    ...base,
    cnpj: invoice.issuer.cnpj,
    state: "AM",
    model: 65 as const,
    series: 1,
    firstNumber: 5,
    lastNumber: 4,
    reason: "Numeracao pulada por falha",
  };
  await assertRejects(() => voidingRequest(voiding), RangeError, "lower than the first");
  await assertRejects(
    () => voidingRequest({ ...voiding, lastNumber: 6, cnpj: "1" }),
    Error,
    "CNPJ",
  );
  assert(await voidingRequest({ ...voiding, lastNumber: 6 }));
});
