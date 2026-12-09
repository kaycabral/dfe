import { buildAccessKey } from "../src/access-key.ts";
import type { Invoice } from "../src/nfce/types.ts";
import { invoice, normalInvoice } from "./helpers.ts";

/** In-state B2B sale to a contributor company. */
export const businessInvoice: Invoice = {
  issuer: invoice.issuer,
  recipient: {
    taxId: "11444777000161",
    name: "CONSTRUTORA EXEMPLO LTDA",
    stateRegistration: "053123450",
    email: "compras@example.com",
    address: {
      street: "Av. Djalma Batista",
      number: "1000",
      district: "Chapada",
      cityCode: "1302603",
      cityName: "Manaus",
      state: "AM",
      postalCode: "69050010",
    },
  },
  series: 1,
  number: 7,
  issuedAt: invoice.issuedAt,
  items: invoice.items,
  payments: [{ method: "15", amountCents: 17900 }],
  presence: 9,
  freightMode: 0,
};

/** Interstate sale to a non-contributor consumer in Pará, with DIFAL. */
export const interstateInvoice: Invoice = {
  issuer: normalInvoice.issuer,
  recipient: {
    taxId: "12345678909",
    name: "Cliente Final",
    address: {
      street: "Rua das Mangueiras",
      number: "10",
      district: "Nazaré",
      cityCode: "1501402",
      cityName: "Belem",
      state: "PA",
      postalCode: "66035000",
    },
  },
  series: 1,
  number: 8,
  issuedAt: invoice.issuedAt,
  items: normalInvoice.items.map((item) => ({
    ...item,
    cfop: "6108",
    icms: { cst: "00" as const, rate: 12 },
    destinationIcms: { internalRate: 19, interstateRate: 12 as const, fcpRate: 0 },
  })),
  payments: [{ method: "17", amountCents: 17900 }],
  finalConsumer: true,
  presence: 2,
};

/** Access key of the NFC-e being returned. */
export const originalSale = buildAccessKey({
  stateCode: 13,
  issuedAt: "2026-12-01T10:00:00-04:00",
  cnpj: "11222333000181",
  model: 65,
  series: 1,
  number: 42,
  emissionType: 1,
  randomCode: "12345678",
});

/** Return of goods by a consumer, referencing the original sale. */
export const returnInvoice: Invoice = {
  ...businessInvoice,
  number: 9,
  operation: "DEVOLUCAO DE VENDA",
  direction: "in",
  purpose: 4,
  references: [originalSale],
  items: invoice.items.map((item) => ({ ...item, cfop: "1202" })),
  payments: [{ method: "90", amountCents: 0 }],
};
