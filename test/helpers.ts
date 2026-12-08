import { loadCertificate } from "../src/certificate.ts";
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
