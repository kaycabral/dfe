import { assertEquals } from "@std/assert";
import { buildConsumerInvoice } from "../src/nfce/build.ts";
import { lineTotalCents } from "../src/line-total.ts";
import { textOf } from "../src/xml.ts";
import { certificate, invoice } from "./helpers.ts";

Deno.test("line total: an exact half cent rounds up", () => {
  assertEquals(lineTotalCents(0.018, 1750), 32);
  assertEquals(lineTotalCents(0.009, 1500), 14);
  assertEquals(lineTotalCents(0.5, 101), 51);
  assertEquals(lineTotalCents(3, 3990), 11970);
});

Deno.test("line total: matches exact arithmetic for every weight up to 2 kg", () => {
  for (let grams = 1; grams <= 2000; grams++) {
    for (let price = 5; price <= 3000; price += 5) {
      assertEquals(lineTotalCents(grams / 1000, price), Math.floor((grams * price + 500) / 1000));
    }
  }
});

Deno.test("line total: vProd keeps the half cent", async () => {
  const item = {
    ...invoice.items[0],
    quantity: 0.018,
    unitPriceCents: 1750,
    discountCents: undefined,
    taxUnit: undefined,
  };
  const built = await buildConsumerInvoice(
    { ...invoice, items: [item], payments: [{ method: "01", amountCents: 32 }] },
    { environment: "homologation", certificate, software: { name: "dfe", version: "0.1.0" } },
  );
  assertEquals(textOf(built.xml, "vProd"), "0.32");
  assertEquals(built.totalCents, 32);
});
