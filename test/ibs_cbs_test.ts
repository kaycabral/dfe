import { assertEquals, assertStringIncludes, assertThrows } from "@std/assert";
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
  const { xml } = await buildConsumerInvoice({
    ...simplesReformInvoice,
    issuer: { ...simplesReformInvoice.issuer, ibsCbsRegime: 1 },
  }, options);
  assertStringIncludes(xml, "<CRT>1</CRT><tpRegimeIBSCBS>1</tpRegimeIBSCBS>");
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
