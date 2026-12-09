/**
 * Writes sample signed NFS-e documents (DPS and event requests) for schema validation:
 *
 *   deno run --allow-read --allow-write scripts/sample_nfse.ts <output-dir>
 */
import { buildDps, buildEventRequest } from "../mod.ts";
import { certificate } from "../test/helpers.ts";
import { haircut, reformHaircut } from "../test/nfse_fixtures.ts";

const [outputDir = "."] = Deno.args;
const accessKey = "13026032211222333000181000000000004226120000000016";
const base = {
  accessKey,
  authorTaxId: "11222333000181",
  environment: "restricted" as const,
  utcOffsetMinutes: -240,
  certificate,
  software: { name: "dfe", version: "0.1.0" },
};

const documents: Record<string, string> = {
  "dps-simples": (await buildDps(haircut, certificate)).xml,
  "dps-ibs-cbs": (await buildDps(reformHaircut, certificate)).xml,
  "dps-replacement": (await buildDps({
    ...haircut,
    number: 44,
    unconditionalDiscountCents: 500,
    replaces: { accessKey, reason: "99", description: "Valor do servico incorreto" },
  }, certificate)).xml,
  "event-cancellation": await buildEventRequest({
    ...base,
    event: { type: "cancellation", reason: 2, description: "Servico nao foi prestado" },
  }),
  "event-replacement": await buildEventRequest({
    ...base,
    event: { type: "replacement", reason: "99", replacementKey: accessKey },
  }),
};

for (const [name, xml] of Object.entries(documents)) {
  await Deno.writeTextFile(`${outputDir}/${name}.xml`, xml);
}
