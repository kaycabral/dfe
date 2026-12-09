/**
 * Writes sample signed NFC-e documents for schema validation:
 *
 *   deno run --allow-read --allow-write scripts/sample.ts <output-dir>
 *   xmllint --noout --schema <PL>/NFe/nfe_v4.00.xsd <output-dir>/*.xml
 */
import { buildConsumerInvoice, buildInvoice, IBS_CBS_RATES_2026 } from "../mod.ts";
import { businessInvoice, interstateInvoice, returnInvoice } from "../test/nfe_fixtures.ts";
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
  "retail-weighed": await buildConsumerInvoice({
    ...invoice,
    items: [
      {
        ...invoice.items[0],
        unit: "KG",
        quantity: 0.247,
        unitPriceCents: 4990,
        gtin: undefined,
        discountCents: 0,
      },
      {
        ...invoice.items[0],
        code: "CX12",
        unit: "CX",
        quantity: 1,
        unitPriceCents: 2400,
        discountCents: 0,
        taxUnit: { unit: "UN", quantity: 12 },
      },
    ],
    payments: [{ method: "01", amountCents: 3633 }],
  }, options),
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
  "ibs-cbs-simples": await buildConsumerInvoice(simplesReformInvoice, options),
  "ibs-cbs-simples-regular": await buildConsumerInvoice({
    ...reformInvoice,
    issuer: { ...reformInvoice.issuer, taxRegime: 1, ibsCbsRegime: 1 },
    items: reformInvoice.items.map((item) => ({
      ...item,
      icms: { csosn: "102" as const },
      simplesActivity: "01" as const,
    })),
  }, options),
  "nfe-business": await buildInvoice(businessInvoice, options),
  "nfe-interstate-difal": await buildInvoice(interstateInvoice, options),
  "nfe-return": await buildInvoice(returnInvoice, options),
  "nfe-svc-contingency": await buildInvoice(businessInvoice, {
    ...options,
    contingency: {
      type: "svc-rs",
      since: invoice.issuedAt,
      reason: "SEFAZ do Amazonas fora do ar",
    },
  }),
  "nfce-offline": await buildConsumerInvoice(invoice, {
    ...options,
    csc: { id: "000001", secret: "0123456789" },
    contingency: { type: "offline", since: invoice.issuedAt, reason: "Sem conexao com a internet" },
  }),
};

for (const [name, built] of Object.entries(samples)) {
  await Deno.writeTextFile(`${outputDir}/${name}.xml`, built.xml);
}
