import {
  assertEquals,
  assertMatch,
  assertRejects,
  assertStringIncludes,
  assertThrows,
} from "@std/assert";
import { buildConsumerInvoice } from "../src/nfce/build.ts";
import { itemTaxes, percentOf } from "../src/nfce/taxes.ts";
import { serialize } from "../src/xml.ts";
import { certificate, invoice, normalInvoice, simplesStInvoice } from "./helpers.ts";

const options = {
  environment: "homologation" as const,
  certificate,
  software: { name: "dfe", version: "0.1.0" },
};

function xmlOf(taxes: ReturnType<typeof itemTaxes>): string {
  return taxes.elements.map(serialize).join("");
}

function total(xml: string, tag: string): string {
  return xml.match(new RegExp(`<ICMSTot>.*<${tag}>([^<]+)</${tag}>`))?.[1] ?? "";
}

const pisNt = { cst: "07" };

Deno.test("taxes: percentOf rounds half up with 4-decimal rates", () => {
  assertEquals(percentOf(11900, 1.65), 196);
  assertEquals(percentOf(11900, 7.6), 904);
  assertEquals(percentOf(1000, 0.05), 1);
  assertEquals(percentOf(999, 0.05), 0);
});

Deno.test("taxes: CST 00 and PIS/COFINS with rate", () => {
  const xml = xmlOf(itemTaxes(normalInvoice.items[0], 11900));
  assertStringIncludes(
    xml,
    "<ICMS00><orig>0</orig><CST>00</CST><modBC>3</modBC><vBC>119.00</vBC><pICMS>20.0000</pICMS><vICMS>23.80</vICMS></ICMS00>",
  );
  assertStringIncludes(
    xml,
    "<PISAliq><CST>01</CST><vBC>119.00</vBC><pPIS>1.6500</pPIS><vPIS>1.96</vPIS></PISAliq>",
  );
  assertStringIncludes(
    xml,
    "<COFINSAliq><CST>01</CST><vBC>119.00</vBC><pCOFINS>7.6000</pCOFINS><vCOFINS>9.04</vCOFINS></COFINSAliq>",
  );
});

Deno.test("taxes: CST 20 reduces the base before the rate", () => {
  assertStringIncludes(
    xmlOf(itemTaxes(normalInvoice.items[1], 6000)),
    "<ICMS20><orig>1</orig><CST>20</CST><modBC>3</modBC><pRedBC>50.0000</pRedBC><vBC>30.00</vBC><pICMS>20.0000</pICMS><vICMS>6.00</vICMS></ICMS20>",
  );
});

Deno.test("taxes: exempt, retained ST and other groups", () => {
  assertStringIncludes(
    xmlOf(itemTaxes({ icms: { cst: "40" }, pis: pisNt, cofins: pisNt }, 100)),
    "<ICMS40><orig>0</orig><CST>40</CST></ICMS40>",
  );
  const retained = { baseCents: 7000, rate: 20, amountCents: 900 };
  assertStringIncludes(
    xmlOf(itemTaxes({ icms: { cst: "60", retained }, pis: pisNt, cofins: pisNt }, 100)),
    "<ICMS60><orig>0</orig><CST>60</CST><vBCSTRet>70.00</vBCSTRet><pST>20.0000</pST><vICMSSTRet>9.00</vICMSSTRet></ICMS60>",
  );
  assertStringIncludes(
    xmlOf(itemTaxes({ icms: { cst: "60" }, pis: pisNt, cofins: pisNt }, 100)),
    "<ICMS60><orig>0</orig><CST>60</CST></ICMS60>",
  );
  assertStringIncludes(
    xmlOf(itemTaxes({ icms: { cst: "90" }, pis: pisNt, cofins: pisNt }, 100)),
    "<ICMS90><orig>0</orig><CST>90</CST></ICMS90>",
  );
  assertStringIncludes(
    xmlOf(itemTaxes({ icms: { csosn: "900" }, pis: pisNt, cofins: pisNt }, 100)),
    "<ICMSSN900><orig>0</orig><CSOSN>900</CSOSN></ICMSSN900>",
  );
  assertStringIncludes(
    xmlOf(itemTaxes({ icms: { csosn: "900", rate: 18 }, pis: pisNt, cofins: pisNt }, 1000)),
    "<ICMSSN900><orig>0</orig><CSOSN>900</CSOSN><modBC>3</modBC><vBC>10.00</vBC><pICMS>18.0000</pICMS><vICMS>1.80</vICMS></ICMSSN900>",
  );
  assertStringIncludes(
    xmlOf(
      itemTaxes(
        { icms: { cst: "90", rate: 18, baseReduction: 10 }, pis: pisNt, cofins: pisNt },
        1000,
      ),
    ),
    "<modBC>3</modBC><vBC>9.00</vBC><pRedBC>10.0000</pRedBC><pICMS>18.0000</pICMS><vICMS>1.62</vICMS>",
  );
});

Deno.test("taxes: Simples credit and retained ST", () => {
  const [credit, retained] = simplesStInvoice.items;
  assertStringIncludes(
    xmlOf(itemTaxes(credit, 11900)),
    "<ICMSSN101><orig>0</orig><CSOSN>101</CSOSN><pCredSN>2.5600</pCredSN><vCredICMSSN>3.05</vCredICMSSN></ICMSSN101>",
  );
  assertStringIncludes(
    xmlOf(itemTaxes(retained, 6000)),
    "<vBCSTRet>70.00</vBCSTRet><pST>20.0000</pST><vICMSSubstituto>5.00</vICMSSubstituto><vICMSSTRet>9.00</vICMSSTRet>",
  );
});

Deno.test("taxes: PIS/COFINS rules", () => {
  const icms = { csosn: "102" } as const;
  const other = { cst: "49" };
  assertThrows(
    () => itemTaxes({ icms, pis: { cst: "01" }, cofins: other }, 100),
    Error,
    "requires a rate",
  );
  assertThrows(
    () => itemTaxes({ icms, pis: { cst: "03" }, cofins: other }, 100),
    Error,
    "not supported",
  );
  assertStringIncludes(
    xmlOf(itemTaxes({ icms, pis: { cst: "99", rate: 1 }, cofins: other }, 1000)),
    "<vPIS>0.10</vPIS>",
  );
});

Deno.test("taxes: invoice totals sum item taxes", async () => {
  const { xml } = await buildConsumerInvoice(normalInvoice, options);
  assertEquals(total(xml, "vBC"), "149.00");
  assertEquals(total(xml, "vICMS"), "29.80");
  assertEquals(total(xml, "vPIS"), "2.95");
  assertEquals(total(xml, "vCOFINS"), "13.60");
  assertEquals(total(xml, "vNF"), "179.00");
  const simples = await buildConsumerInvoice(simplesStInvoice, options);
  assertEquals(total(simples.xml, "vICMS"), "0.00");
  assertMatch(simples.xml, /<CEST>1000300<\/CEST>/);
});

Deno.test("taxes: ICMS code must match the issuer regime", async () => {
  await assertRejects(
    () => buildConsumerInvoice({ ...normalInvoice, issuer: invoice.issuer }, options),
    Error,
    "normal regime",
  );
  await assertRejects(
    () => buildConsumerInvoice({ ...invoice, issuer: normalInvoice.issuer }, options),
    Error,
    "Simples Nacional",
  );
  await assertRejects(
    () =>
      buildConsumerInvoice({
        ...invoice,
        items: [{ ...invoice.items[0], cest: "123" }, invoice.items[1]],
      }, options),
    Error,
    "Invalid CEST",
  );
});
