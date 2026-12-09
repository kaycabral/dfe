import { assertEquals, assertMatch, assertRejects, assertStringIncludes } from "@std/assert";
import { buildConsumerInvoice, buildInvoice, type BuildOptions } from "../src/nfce/build.ts";
import type { Invoice } from "../src/nfce/types.ts";
import { textOf } from "../src/xml.ts";
import { certificate, invoice } from "./helpers.ts";
import { businessInvoice, interstateInvoice, originalSale, returnInvoice } from "./nfe_fixtures.ts";

const options: BuildOptions = {
  environment: "homologation",
  certificate,
  software: { name: "dfe", version: "0.1.0" },
};

const longReason = "Motivo de contingencia de teste";

Deno.test("nfe: in-state B2B sale (model 55)", async () => {
  const built = await buildInvoice(businessInvoice, options);
  assertEquals(built.accessKey.slice(20, 22), "55");
  assertEquals(textOf(built.xml, "mod"), "55");
  assertEquals(textOf(built.xml, "tpImp"), "1");
  assertEquals(textOf(built.xml, "idDest"), "1");
  assertEquals(textOf(built.xml, "indFinal"), "0");
  assertEquals(textOf(built.xml, "indPres"), "9");
  assertStringIncludes(
    built.xml,
    "<indIEDest>1</indIEDest><IE>053123450</IE><email>compras@example.com</email>",
  );
  assertStringIncludes(built.xml, "<enderDest><xLgr>Av. Djalma Batista</xLgr>");
  assertStringIncludes(built.xml, "<transp><modFrete>0</modFrete></transp>");
  assertEquals(built.xml.includes("infNFeSupl"), false);
  assertEquals(built.emissionType, 1);
});

Deno.test("nfe: interstate sale to a consumer carries DIFAL", async () => {
  const { xml } = await buildInvoice(interstateInvoice, options);
  assertEquals(textOf(xml, "idDest"), "2");
  assertEquals(textOf(xml, "indIEDest"), "9");
  assertStringIncludes(
    xml,
    "<ICMSUFDest><vBCUFDest>119.00</vBCUFDest><vBCFCPUFDest>119.00</vBCFCPUFDest>" +
      "<pFCPUFDest>0.0000</pFCPUFDest><pICMSUFDest>19.0000</pICMSUFDest><pICMSInter>12.00</pICMSInter>" +
      "<pICMSInterPart>100.0000</pICMSInterPart><vFCPUFDest>0.00</vFCPUFDest>" +
      "<vICMSUFDest>8.33</vICMSUFDest><vICMSUFRemet>0.00</vICMSUFRemet></ICMSUFDest>",
  );
  assertStringIncludes(
    xml,
    "<vICMSDeson>0.00</vICMSDeson><vFCPUFDest>0.00</vFCPUFDest><vICMSUFDest>12.53</vICMSUFDest>" +
      "<vICMSUFRemet>0.00</vICMSUFRemet><vFCP>",
  );
});

Deno.test("nfe: return of goods references the sale and has no payment", async () => {
  const { xml } = await buildInvoice(returnInvoice, options);
  assertEquals(textOf(xml, "tpNF"), "0");
  assertEquals(textOf(xml, "finNFe"), "4");
  assertStringIncludes(xml, `<NFref><refNFe>${originalSale}</refNFe></NFref>`);
  assertStringIncludes(xml, "<detPag><tPag>90</tPag><vPag>0.00</vPag></detPag>");
});

Deno.test("nfe: SVC contingency (tpEmis 7 for AM)", async () => {
  const built = await buildInvoice(businessInvoice, {
    ...options,
    contingency: {
      type: "svc-rs",
      since: new Date("2026-12-08T13:00:00Z"),
      reason: "SEFAZ do Amazonas fora do ar",
    },
  });
  assertEquals(built.emissionType, 7);
  assertEquals(built.accessKey[34], "7");
  assertStringIncludes(
    built.xml,
    "<dhCont>2026-12-08T09:00:00-04:00</dhCont><xJust>SEFAZ do Amazonas fora do ar</xJust>",
  );
});

Deno.test("nfce: offline contingency uses tpEmis 9 and the offline QR Code", async () => {
  const built = await buildConsumerInvoice(invoice, {
    ...options,
    csc: { id: "000001", secret: "0123456789" },
    contingency: {
      type: "offline",
      since: new Date("2026-12-08T13:50:00Z"),
      reason: "Sem conexao com a internet na loja",
    },
  });
  assertEquals(built.emissionType, 9);
  const [key, version, env, day, total, digest, csc, hash] = built.qrCodeUrl
    .split("?p=")[1]
    .split("|");
  assertEquals([key, version, env, day, total, csc], [
    built.accessKey,
    "2",
    "2",
    "08",
    "179.00",
    "1",
  ]);
  assertMatch(digest, /^[0-9a-f]{56}$/);
  assertMatch(hash, /^[0-9A-F]{40}$/);
  assertStringIncludes(built.xml, "<tpEmis>9</tpEmis>");
});

async function rejects(input: Invoice, message: string, extra: Partial<BuildOptions> = {}) {
  await assertRejects(() => buildInvoice(input, { ...options, ...extra }), Error, message);
}

function withItems(base: Invoice, change: Partial<Invoice["items"][number]>): Invoice {
  return { ...base, items: base.items.map((item) => ({ ...item, ...change })) };
}

Deno.test("nfe: CFOP must match direction and destination", async () => {
  await rejects(withItems(businessInvoice, { cfop: "6102" }), "must start with 5");
  await rejects(withItems(interstateInvoice, { cfop: "5102" }), "must start with 6");
  await rejects(withItems(returnInvoice, { cfop: "5202" }), "must start with 1");
});

Deno.test("nfe: recipient rules", async () => {
  const recipient = businessInvoice.recipient;
  await rejects(
    {
      ...businessInvoice,
      recipient: { ...recipient, stateRegistration: undefined, stateRegistrationIndicator: 1 },
    },
    "requires a state registration",
  );
  await rejects(
    { ...businessInvoice, recipient: { ...recipient, stateRegistrationIndicator: 9 } },
    "must not carry",
  );
  await rejects(
    { ...businessInvoice, recipient: { ...recipient, taxId: "123" } },
    "CPF (11) or CNPJ (14)",
  );
});

Deno.test("nfe: return, DIFAL and contingency rules", async () => {
  await rejects({ ...returnInvoice, references: [] }, "must reference");
  await rejects({ ...returnInvoice, references: ["1".repeat(44)] }, "Invalid referenced");
  await rejects({ ...returnInvoice, payments: [{ method: "01", amountCents: 0 }] }, "tPag 90");
  await rejects(
    withItems(businessInvoice, { destinationIcms: { internalRate: 20, interstateRate: 12 } }),
    "only on interstate",
  );
  await rejects(
    withItems(interstateInvoice, { destinationIcms: { internalRate: 7, interstateRate: 12 } }),
    "must not be lower",
  );
  await rejects(businessInvoice, "15 to 256", {
    contingency: { type: "svc-an", since: new Date(), reason: "curta" },
  });
  await rejects(businessInvoice, "SVC", {
    contingency: { type: "offline", since: new Date(), reason: longReason },
  });
  await assertRejects(
    () =>
      buildConsumerInvoice(invoice, {
        ...options,
        contingency: { type: "svc-an", since: new Date(), reason: longReason },
      }),
    Error,
    "offline only",
  );
  await assertRejects(
    () =>
      buildConsumerInvoice(invoice, {
        ...options,
        contingency: { type: "offline", since: new Date(), reason: longReason },
      }),
    Error,
    "requires a CSC",
  );
});
