import type { ServiceInvoice } from "../src/nfse/dps.ts";

/** Haircut in Manaus by a Simples Nacional ME. */
export const haircut: ServiceInvoice = {
  environment: "restricted",
  series: "1",
  number: 42,
  issuedAt: new Date("2026-12-09T14:00:00Z"),
  utcOffsetMinutes: -240,
  cityCode: "1302603",
  provider: {
    taxId: "11222333000181",
    municipalRegistration: "123456",
    simples: 3,
    simplesRegime: 1,
  },
  customer: { taxId: "12345678909", name: "Cliente da Silva" },
  service: { nationalCode: "060101", description: "Corte de cabelo masculino" },
  amountCents: 5000,
  issRate: 2.5,
  simplesTaxRate: 6,
  software: { name: "dfe", version: "0.1.0" },
};

/** Same service by a regular (non-Simples) company, with the IBS/CBS group. */
export const reformHaircut: ServiceInvoice = {
  ...haircut,
  number: 43,
  provider: { ...haircut.provider, simples: 1, simplesRegime: undefined },
  simplesTaxRate: undefined,
  ibsCbs: {
    operationCode: "100301",
    finalConsumer: true,
    cst: "000",
    classification: "000001",
  },
};
