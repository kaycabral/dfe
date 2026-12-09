import { assert, assertEquals, assertStringIncludes } from "@std/assert";
import { CODE128_PATTERNS, code128cSvg, code128cValues } from "../src/nfce/barcode.ts";
import { createFakeSefaz } from "../src/fake.ts";
import { NfeClient } from "../src/nfce/client.ts";
import { renderDanfeA4 } from "../src/nfce/danfe-a4.ts";
import { certificate } from "./helpers.ts";
import { businessInvoice } from "./nfe_fixtures.ts";

Deno.test("barcode: Code 128 table is well formed", () => {
  assertEquals(CODE128_PATTERNS.length, 107);
  assertEquals(new Set(CODE128_PATTERNS).size, 107);
  CODE128_PATTERNS.slice(0, 106).forEach((pattern) => {
    assertEquals([...pattern].reduce((sum, width) => sum + Number(width), 0), 11);
  });
});

Deno.test("barcode: Code 128C check digit", () => {
  assertEquals(code128cValues("123456"), [105, 12, 34, 56, 44, 106]);
  assertStringIncludes(code128cSvg("12"), "<rect");
});

Deno.test("danfe a4: renders the mandatory blocks from nfeProc", async () => {
  const client = new NfeClient({
    state: "AM",
    environment: "homologation",
    certificate,
    fetch: createFakeSefaz(),
    software: { name: "dfe", version: "0.1.0" },
  });
  const result = await client.authorize(businessInvoice);
  assert(result.status === "authorized");
  const html = renderDanfeA4(result.xml);
  for (
    const text of [
      "DANFE",
      "Destinatário / Remetente",
      "Cálculo do imposto",
      "Transportador",
      "Dados dos produtos",
      "Dados adicionais",
      "SEM VALOR FISCAL",
      result.protocol,
      "<svg",
    ]
  ) assertStringIncludes(html, text);
});
