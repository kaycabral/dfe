import { assertEquals, assertRejects, assertStringIncludes } from "@std/assert";
import { createFakeSefaz } from "../src/fake.ts";
import { buildConsumerInvoice } from "../src/nfce/build.ts";
import { NfceClient } from "../src/nfce/client.ts";
import { renderDanfe } from "../src/nfce/danfe.ts";
import { parseScaleLabel, weightFromPrice } from "../src/nfce/scale.ts";
import { certificate, invoice, reformInvoice } from "./helpers.ts";

const options = {
  environment: "homologation" as const,
  certificate,
  software: { name: "dfe", version: "0.1.0" },
};

Deno.test("scale: reads price and weight labels", () => {
  assertEquals(parseScaleLabel("2001230012342", { codeLength: 5, value: "price" }), {
    productCode: "00123",
    priceCents: 1234,
  });
  assertEquals(parseScaleLabel("2001230012342", { codeLength: 5, value: "weight" }), {
    productCode: "00123",
    weightKg: 1.234,
  });
  assertEquals(parseScaleLabel("2001230012343", { codeLength: 5, value: "price" }), null);
  assertEquals(parseScaleLabel("7891000100103", { codeLength: 5, value: "price" }), null);
  assertEquals(weightFromPrice(1234, 4990), 0.247);
});

Deno.test("retail: weighed item and taxable unit", async () => {
  const [first] = invoice.items;
  const built = await buildConsumerInvoice({
    ...invoice,
    items: [
      {
        ...first,
        unit: "KG",
        quantity: 0.247,
        unitPriceCents: 4990,
        gtin: undefined,
        discountCents: 0,
      },
      {
        ...first,
        code: "CX12",
        unit: "CX",
        quantity: 1,
        unitPriceCents: 2400,
        discountCents: 0,
        taxUnit: { unit: "UN", quantity: 12 },
      },
    ],
    payments: [{ method: "01", amountCents: 3633 }],
  }, options);
  assertStringIncludes(built.xml, "<qCom>0.2470</qCom>");
  assertStringIncludes(built.xml, "<vProd>12.33</vProd>");
  assertStringIncludes(built.xml, "<uTrib>UN</uTrib><qTrib>12.0000</qTrib>");
  assertStringIncludes(built.xml, "<vUnTrib>2.0000000000</vUnTrib>");
});

Deno.test("retail: in-store code is not a GTIN", async () => {
  const [first] = invoice.items;
  await assertRejects(
    () =>
      buildConsumerInvoice({ ...invoice, items: [{ ...first, gtin: "2001230012342" }] }, options),
    Error,
    "prefix 2",
  );
});

Deno.test("danfce: shows IBS and CBS", async () => {
  const client = new NfceClient({ ...options, state: "AM", fetch: createFakeSefaz() });
  const result = await client.authorize(reformInvoice);
  if (result.status !== "authorized") throw new Error("expected authorization");
  const html = renderDanfe(result.xml);
  assertStringIncludes(html, "IBS R$");
  assertStringIncludes(html, "CBS R$");
});
