import { assertEquals, assertRejects, assertStringIncludes, assertThrows } from "@std/assert";
import type { ConsumerInvoice } from "../src/nfce/types.ts";
import { buildConsumerInvoice } from "../src/nfce/build.ts";
import { itemIbsCbs } from "../src/nfce/ibs-cbs.ts";
import { serialize } from "../src/xml.ts";
import { certificate, invoice, reformInvoice, simplesReformInvoice } from "./helpers.ts";

const options = {
  environment: "homologation" as const,
  certificate,
  software: { name: "dfe", version: "0.1.0" },
};

Deno.test("ibs/cbs: item group follows the schema order", () => {
  const { element } = itemIbsCbs(
    { cst: "000", classification: "000001", rates: { state: 0.1, city: 0.05, cbs: 0.9 } },
    10000,
  );
  assertStringIncludes(
    element ? serialize(element) : "",
    "<gIBSMun><pIBSMun>0.0500</pIBSMun><vIBSMun>0.05</vIBSMun></gIBSMun><vIBS>0.15</vIBS>",
  );
});

Deno.test("ibs/cbs: base excludes ICMS, PIS and COFINS; totals per sphere", async () => {
  const { xml } = await buildConsumerInvoice(reformInvoice, options);
  assertStringIncludes(
    xml,
    "<IBSCBS><CST>000</CST><cClassTrib>000001</cClassTrib><gIBSCBS><vBC>84.20</vBC>" +
      "<gIBSUF><pIBSUF>0.1000</pIBSUF><vIBSUF>0.08</vIBSUF></gIBSUF>" +
      "<gIBSMun><pIBSMun>0.0000</pIBSMun><vIBSMun>0.00</vIBSMun></gIBSMun><vIBS>0.08</vIBS>" +
      "<gCBS><pCBS>0.9000</pCBS><vCBS>0.76</vCBS></gCBS></gIBSCBS></IBSCBS>",
  );
  assertStringIncludes(
    xml,
    "</ICMSTot><IBSCBSTot><vBCIBSCBS>132.65</vBCIBSCBS><gIBS><gIBSUF><vDif>0.00</vDif>" +
      "<vDevTrib>0.00</vDevTrib><vIBSUF>0.13</vIBSUF></gIBSUF><gIBSMun><vDif>0.00</vDif>" +
      "<vDevTrib>0.00</vDevTrib><vIBSMun>0.00</vIBSMun></gIBSMun><vIBS>0.13</vIBS>" +
      "<vCredPres>0.00</vCredPres><vCredPresCondSus>0.00</vCredPresCondSus></gIBS>" +
      "<gCBS><vDif>0.00</vDif><vDevTrib>0.00</vDevTrib><vCBS>1.20</vCBS>",
  );
  assertStringIncludes(xml, "<vNF>179.00</vNF>");
});

Deno.test("ibs/cbs: Simples Nacional group, activity and regime", async () => {
  const { xml } = await buildConsumerInvoice(simplesReformInvoice, options);
  assertStringIncludes(xml, "<CRT>1</CRT></emit>");
  assertStringIncludes(xml, "<indTot>1</indTot><cAtivSN>01</cAtivSN></prod>");
  assertStringIncludes(
    xml,
    "<gTribSN><gIBSSN><pIBSSN>0.1000</pIBSSN><vIBSSN>0.12</vIBSSN></gIBSSN>" +
      "<gCBSSN><pCBSSN>0.9000</pCBSSN><vCBSSN>1.07</vCBSSN></gCBSSN></gTribSN></IBSCBS>",
  );
  assertStringIncludes(
    xml,
    "<IBSCBSTot><vBCIBSCBS>0.00</vBCIBSCBS><gTribSN><vIBSSN>0.12</vIBSSN><vCBSSN>1.07</vCBSSN></gTribSN></IBSCBSTot>",
  );
});

Deno.test("ibs/cbs: no group, no total", async () => {
  const { xml } = await buildConsumerInvoice(invoice, options);
  assertEquals(xml.includes("IBSCBS"), false);
  assertEquals(xml.includes("tpRegimeIBSCBS"), false);
});

Deno.test("ibs/cbs: classification without rates and invalid codes", () => {
  const { element, baseCents } = itemIbsCbs({ cst: "410", classification: "410001" }, 1000);
  assertEquals(baseCents, 0);
  assertEquals(element !== null, true);
  assertThrows(() => itemIbsCbs({ cst: "00", classification: "000001" }, 1), Error, "CST");
  assertThrows(() => itemIbsCbs({ cst: "000", classification: "1" }, 1), Error, "cClassTrib");
});

Deno.test("ibs/cbs: NT 2026.005 filling rules per regime", async () => {
  const regularSimples = {
    ...reformInvoice,
    issuer: { ...reformInvoice.issuer, taxRegime: 1 as const, ibsCbsRegime: 1 as const },
    items: reformInvoice.items.map((item) => ({
      ...item,
      icms: { csosn: "102" as const },
      simplesActivity: "01" as const,
    })),
  };
  const built = await buildConsumerInvoice(regularSimples, options);
  assertStringIncludes(built.xml, "<CRT>1</CRT><tpRegimeIBSCBS>1</tpRegimeIBSCBS>");

  const cases: [ConsumerInvoice, string][] = [
    [
      { ...simplesReformInvoice, issuer: { ...invoice.issuer, ibsCbsRegime: 1 } },
      "gTribSN not allowed",
    ],
    [
      { ...simplesReformInvoice, issuer: { ...invoice.issuer, taxRegime: 4 } },
      "MEI does not report",
    ],
    [
      {
        ...simplesReformInvoice,
        issuer: { ...invoice.issuer, taxRegime: 2 },
        items: simplesReformInvoice.items.map((item) => ({
          ...item,
          icms: { cst: "40" as const },
        })),
      },
      "gIBSSN not allowed",
    ],
    [
      { ...reformInvoice, issuer: { ...reformInvoice.issuer, ibsCbsRegime: 1 } },
      "requires CRT 1 or 2",
    ],
    [{ ...simplesReformInvoice, issuer: { ...invoice.issuer, ibsCbsRegime: 2 } }, "requires CRT 3"],
    [{
      ...simplesReformInvoice,
      items: [simplesReformInvoice.items[0], invoice.items[1]],
    }, "cAtivSN is required"],
    [{
      ...reformInvoice,
      items: [{ ...reformInvoice.items[0], simplesActivity: "01" }, reformInvoice.items[1]],
    }, "only for Simples"],
  ];
  for (const [input, message] of cases) {
    await assertRejects(() => buildConsumerInvoice(input, options), Error, message);
  }
});
