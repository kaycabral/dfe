/**
 * Writes sample signed NFC-e documents for schema validation:
 *
 *   deno run --allow-read --allow-write scripts/sample.ts <output-dir>
 *   xmllint --noout --schema <PL>/NFe/nfe_v4.00.xsd <output-dir>/*.xml
 */
import { buildConsumerInvoice, IBS_CBS_RATES_2026 } from "../mod.ts";
import {
  certificate,
  invoice,
  normalInvoice,
  reformInvoice,
  simplesReformInvoice,
  simplesStInvoice,
} from "../test/helpers.ts";

const [outputDir = "."] = Deno.args;
const options = {
  environment: "homologation" as const,
  certificate,
  software: { name: "dfe", version: "0.1.0" },
  technicalContact: {
    cnpj: "11222333000181",
    name: "Suporte",
    email: "suporte@example.com",
    phone: "92999999999",
  },
};

const samples = {
  "with-buyer": await buildConsumerInvoice({
    ...invoice,
    buyer: { taxId: "12345678909", name: "Cliente" },
    additionalInfo: "Obrigado pela preferencia",
  }, options),
  "card-qrcode-v2": await buildConsumerInvoice(
    { ...invoice, payments: [{ method: "03", amountCents: 17900 }] },
    { ...options, qrCodeVersion: 2, csc: { id: "000001", secret: "SECRET" } },
  ),
  "cash-with-change": await buildConsumerInvoice(
    { ...invoice, payments: [{ method: "01", amountCents: 20000 }], changeCents: 2100 },
    options,
  ),
  "normal-regime": await buildConsumerInvoice(normalInvoice, options),
  "simples-credit-st": await buildConsumerInvoice(simplesStInvoice, options),
  "ibs-cbs-regular": await buildConsumerInvoice(reformInvoice, options),
  "ibs-cbs-reduced": await buildConsumerInvoice({
    ...reformInvoice,
    items: reformInvoice.items.map((item) => ({
      ...item,
      ibsCbs: { cst: "200", classification: "200034", rates: IBS_CBS_RATES_2026 },
    })),
  }, options),
  "ibs-cbs-simples": await buildConsumerInvoice({
    ...simplesReformInvoice,
    issuer: { ...simplesReformInvoice.issuer, ibsCbsRegime: 1 },
  }, options),
};

for (const [name, built] of Object.entries(samples)) {
  await Deno.writeTextFile(`${outputDir}/${name}.xml`, built.xml);
}
