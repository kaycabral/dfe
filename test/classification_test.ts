import { assert, assertEquals, assertStringIncludes, assertThrows } from "@std/assert";
import {
  assertClassification,
  classification,
  CLASSIFICATION_TABLE_VERSION,
  ClassificationError,
  CLASSIFICATIONS,
  classificationsFor,
  taxSituation,
} from "../src/nfce/classification.ts";
import { IBS_CBS_RATES_2026, itemIbsCbs } from "../src/nfce/ibs-cbs.ts";
import { serialize } from "../src/xml.ts";

const on = new Date("2026-12-09T12:00:00Z");
const nfce = { document: "nfce" as const, on };

Deno.test("classification: official table v1.71 loaded", () => {
  assertEquals(CLASSIFICATION_TABLE_VERSION, "1.71");
  assertEquals(CLASSIFICATIONS.length, 173);
  assert(CLASSIFICATIONS.every((entry) => entry.code.startsWith(entry.cst)));
  assertEquals(
    classification("000001")?.name,
    "Situações tributadas integralmente pelo IBS e CBS.",
  );
  assertEquals(taxSituation("000")?.regular, true);
  assertEquals(taxSituation("200")?.reduction, true);
  assert(classificationsFor("nfce", on).some((entry) => entry.code === "200034"));
  assert(!classificationsFor("nfce", on).some((entry) => entry.code === "000002"));
});

Deno.test("classification: pair checks (rejection 1024)", () => {
  assertEquals(assertClassification("000", "000001", "nfce", on).code, "000001");
  assertThrows(
    () => assertClassification("000", "999999", "nfce", on),
    ClassificationError,
    "Unknown cClassTrib",
  );
  assertThrows(
    () => assertClassification("999", "000001", "nfce", on),
    ClassificationError,
    "Unknown IBS/CBS CST",
  );
  assertThrows(
    () => assertClassification("200", "000001", "nfce", on),
    ClassificationError,
    "does not belong",
  );
  assertThrows(
    () => assertClassification("000", "000002", "nfce", on),
    ClassificationError,
    "not allowed",
  );
  assertThrows(
    () => assertClassification("000", "000001", "nfce", new Date("2025-06-01T12:00:00Z")),
    ClassificationError,
    "not in force",
  );
});

Deno.test("classification: reduced rate emits gRed with the effective rate", () => {
  const item = itemIbsCbs(
    { cst: "200", classification: "200034", rates: IBS_CBS_RATES_2026 },
    10000,
    nfce,
  );
  const xml = item.element ? serialize(item.element) : "";
  assertStringIncludes(
    xml,
    "<gIBSUF><pIBSUF>0.1000</pIBSUF><gRed><pRedAliq>60.0000</pRedAliq><pAliqEfet>0.0400</pAliqEfet></gRed><vIBSUF>0.04</vIBSUF></gIBSUF>",
  );
  assertStringIncludes(
    xml,
    "<gCBS><pCBS>0.9000</pCBS><gRed><pRedAliq>60.0000</pRedAliq><pAliqEfet>0.3600</pAliqEfet></gRed><vCBS>0.36</vCBS></gCBS>",
  );
  assertEquals(item.cbsCents, 36);
});

Deno.test("classification: rates required or forbidden by the CST", () => {
  assertThrows(
    () => itemIbsCbs({ cst: "000", classification: "000001" }, 100, nfce),
    Error,
    "requires rates",
  );
  assertThrows(
    () =>
      itemIbsCbs({ cst: "410", classification: "410001", rates: IBS_CBS_RATES_2026 }, 100, nfce),
    Error,
    "does not take rates",
  );
  assert(itemIbsCbs({ cst: "410", classification: "410001" }, 100, nfce).element);
});
