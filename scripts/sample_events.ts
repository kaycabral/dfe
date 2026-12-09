/**
 * Writes sample signed events for schema validation:
 *
 *   deno run --allow-read --allow-write scripts/sample_events.ts <output-dir>
 *   xmllint --noout --schema schemas/cce/envCCe_v1.00.xsd <output-dir>/cce.xml
 *   xmllint --noout --schema schemas/inut/inutNFe_v4.00.xsd <output-dir>/inut.xml
 */
import { buildInvoice, correctionEvent, eventBatch, voidingRequest } from "../mod.ts";
import { certificate } from "../test/helpers.ts";
import { businessInvoice } from "../test/nfe_fixtures.ts";

const [outputDir = "."] = Deno.args;
const base = { environment: "homologation" as const, certificate };
const built = await buildInvoice(businessInvoice, {
  ...base,
  software: { name: "dfe", version: "0.1.0" },
});

const correction = await correctionEvent({
  ...base,
  accessKey: built.accessKey,
  sequence: 1,
  correction: "Corrige o complemento do endereco de entrega",
});
await Deno.writeTextFile(`${outputDir}/cce.xml`, eventBatch("000000000000001", [correction]));

const voiding = await voidingRequest({
  ...base,
  cnpj: built.accessKey.slice(6, 20),
  state: "AM",
  model: 55,
  series: 1,
  firstNumber: 10,
  lastNumber: 12,
  reason: "Numeracao pulada por falha no sistema",
  year: 2026,
});
await Deno.writeTextFile(`${outputDir}/inut.xml`, voiding);
