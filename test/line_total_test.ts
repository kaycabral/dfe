import { assertEquals } from "@std/assert";
import { buildConsumerInvoice } from "../src/nfce/build.ts";
import { commercialAmounts, lineTotalCents } from "../src/line-total.ts";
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

/** Cents of `quantity` x `unitPrice`, multiplied as integers. */
function roundedProduct(quantity: string, unitPrice: string): bigint {
  const scaled = (value: string, decimals: number) => {
    const [whole, fraction = ""] = value.split(".");
    return BigInt(whole + fraction.padEnd(decimals, "0"));
  };
  const scale = 10n ** 12n;
  return (scaled(quantity, 4) * scaled(unitPrice, 10) * 2n + scale) / (2n * scale);
}

Deno.test("fixed total: qCom x vUnCom yields it to the cent at any price", () => {
  for (const unitPriceCents of [990, 2490, 5990, 12990, 29900, 99999]) {
    for (let totalCents = 1; totalCents <= 9999; totalCents++) {
      const { quantity, unitPrice } = commercialAmounts({
        quantity: 1,
        unitPriceCents,
        totalCents,
      });
      assertEquals(roundedProduct(quantity, unitPrice), BigInt(totalCents));
    }
  }
});

Deno.test("fixed total: keeps the listed price per kg on ordinary goods", () => {
  assertEquals(commercialAmounts({ quantity: 0.077, unitPriceCents: 12990, totalCents: 1000 }), {
    quantity: "0.0770",
    unitPrice: "129.90",
  });
});

Deno.test("fixed total: the document charges the printed price", async () => {
  const item = {
    ...invoice.items[0],
    quantity: 0.384,
    unitPriceCents: 12990,
    totalCents: 4990,
    discountCents: undefined,
    taxUnit: undefined,
  };
  const built = await buildConsumerInvoice(
    { ...invoice, items: [item], payments: [{ method: "01", amountCents: 4990 }] },
    { environment: "homologation", certificate, software: { name: "dfe", version: "0.1.0" } },
  );
  assertEquals(textOf(built.xml, "vProd"), "49.90");
  assertEquals(textOf(built.xml, "qCom"), "0.3841");
  assertEquals(textOf(built.xml, "qTrib"), "0.3841");
  assertEquals(textOf(built.xml, "vUnCom"), "129.9140848737");
  assertEquals(built.totalCents, 4990);
});
