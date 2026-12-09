import { loadCertificate } from "../src/certificate.ts";
import { IBS_CBS_RATES_2026 } from "../src/nfce/ibs-cbs.ts";
import type { ConsumerInvoice } from "../src/nfce/types.ts";

export const certificate = await loadCertificate(
  await Deno.readFile(new URL("./fixtures/certificate.pfx", import.meta.url)),
  "test",
);

export const invoice: ConsumerInvoice = {
  issuer: {
    cnpj: "11222333000181",
    legalName: "EMPRESA TESTE LTDA",
    tradeName: "Teste Construcoes",
    stateRegistration: "053456789",
    taxRegime: 1,
    address: {
      street: "Rua das Flores",
      number: "100",
      district: "Centro",
      cityCode: "1302603",
      cityName: "Manaus",
      state: "AM",
      postalCode: "69005000",
    },
  },
  series: 1,
  number: 42,
  issuedAt: new Date("2026-12-08T14:00:00Z"),
  items: [
    {
      code: "CIM50",
      description: "Cimento CP II 50kg",
      gtin: "7891234567895",
      ncm: "25232910",
      cfop: "5102",
      unit: "SC",
      quantity: 3,
      unitPriceCents: 3990,
      discountCents: 70,
      icms: { csosn: "102" },
      pis: { cst: "49" },
      cofins: { cst: "49" },
    },
    {
      code: "AREIA",
      description: "Areia media & lavada",
      ncm: "25059000",
      cfop: "5102",
      unit: "M3",
      quantity: 0.5,
      unitPriceCents: 12000,
      icms: { csosn: "102" },
      pis: { cst: "07" },
      cofins: { cst: "07" },
    },
  ],
  payments: [{ method: "17", amountCents: 17900 }],
};

/** Normal regime (CRT 3): taxed, reduced base and PIS/COFINS with rates. */
export const normalInvoice: ConsumerInvoice = {
  ...invoice,
  issuer: { ...invoice.issuer, taxRegime: 3 },
  items: [
    {
      ...invoice.items[0],
      icms: { cst: "00", rate: 20 },
      pis: { cst: "01", rate: 1.65 },
      cofins: { cst: "01", rate: 7.6 },
    },
    {
      ...invoice.items[1],
      icms: { cst: "20", rate: 20, baseReduction: 50, origin: 1 },
      pis: { cst: "01", rate: 1.65 },
      cofins: { cst: "01", rate: 7.6 },
    },
  ],
};

/** Simples Nacional with credit (101) and ICMS-ST withheld earlier (500, with CEST). */
export const simplesStInvoice: ConsumerInvoice = {
  ...invoice,
  items: [
    { ...invoice.items[0], icms: { csosn: "101", creditRate: 2.56 } },
    {
      ...invoice.items[1],
      cest: "1000300",
      icms: {
        csosn: "500",
        retained: { baseCents: 7000, rate: 20, substituteCents: 500, amountCents: 900 },
      },
    },
  ],
};

const full = { cst: "000", classification: "000001", rates: IBS_CBS_RATES_2026 };

export const reformInvoice: ConsumerInvoice = {
  ...normalInvoice,
  items: normalInvoice.items.map((item) => ({ ...item, ibsCbs: full })),
};

export const simplesReformInvoice: ConsumerInvoice = {
  ...invoice,
  items: [
    {
      ...invoice.items[0],
      simplesActivity: "01",
      ibsCbs: { cst: "000", classification: "000001", simples: { ibsRate: 0.1, cbsRate: 0.9 } },
    },
    { ...invoice.items[1], simplesActivity: "01" },
  ],
};
