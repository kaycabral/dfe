import { assert, assertEquals, assertMatch, assertRejects, assertThrows } from "@std/assert";
import { buildAccessKey, checkDigit, isValidAccessKey, randomCode } from "../src/access-key.ts";
import { CertificateError, loadCertificate } from "../src/certificate.ts";
import { formatDateTime } from "../src/datetime.ts";
import { qrCodeUrl } from "../src/nfce/qrcode.ts";
import { hex, sha1 } from "../src/signature.ts";
import { blocksOf, el, opt, serialize, textOf } from "../src/xml.ts";
import { certificate } from "./helpers.ts";

Deno.test("xml: serializes canonically", () => {
  const xml = serialize(
    el(
      "a",
      { z: "1", Id: "x", xmlns: "urn:n" },
      el("b"),
      opt("c", undefined),
      el("d", 'x & y < z > "q"\r'),
      el("e", { v: 'a"b\n' }),
    ),
  );
  assertEquals(
    xml,
    '<a xmlns="urn:n" Id="x" z="1"><b></b><d>x &amp; y &lt; z &gt; "q"&#xD;</d>' +
      '<e v="a&quot;b&#xA;"></e></a>',
  );
});

Deno.test("xml: reads text and blocks ignoring prefixes", () => {
  const xml = '<s:r><x:cStat>100</x:cStat><p a="1"><n>1</n></p><p><n>2</n></p></s:r>';
  assertEquals(textOf(xml, "cStat"), "100");
  assertEquals(blocksOf(xml, "p").length, 2);
  assertEquals(textOf(xml, "missing"), undefined);
});

Deno.test("access key: modulo 11 check digit", () => {
  assertEquals(checkDigit("1"), 9); // 1*2 = 2 -> 11 - 2
  assertEquals(checkDigit("5"), 1); // 10 % 11 = 10 -> 1
  assertEquals(checkDigit("0"), 0); // rest 0 -> 0
  assertEquals(checkDigit("11"), 6); // 1*2 + 1*3 = 5 -> 6
});

Deno.test("access key: builds 44 valid digits from local date", () => {
  const key = buildAccessKey({
    stateCode: 13,
    issuedAt: "2026-12-08T10:00:00-04:00",
    cnpj: "11222333000181",
    model: 65,
    series: 1,
    number: 42,
    emissionType: 1,
    randomCode: "12345678",
  });
  assertEquals(key.length, 44);
  assertEquals(key.slice(0, 43), "1326121122233300018165001000000042112345678");
  assert(isValidAccessKey(key));
  assert(!isValidAccessKey(key.slice(0, 43) + ((Number(key[43]) + 1) % 10)));
  assertThrows(() => buildAccessKey({ ...validParts(), cnpj: "123" }), RangeError);
});

Deno.test("access key: random code never equals the number", () => {
  for (let i = 0; i < 200; i++) assert(randomCode(i) !== String(i).padStart(8, "0"));
  assertMatch(randomCode(1), /^\d{8}$/);
});

Deno.test("datetime: formats local time with offset", () => {
  assertEquals(
    formatDateTime(new Date("2026-01-01T02:30:00Z"), -240),
    "2025-12-31T22:30:00-04:00",
  );
});

Deno.test("certificate: loads A1 from memory", () => {
  assertEquals(certificate.cnpj, "11222333000181");
  assertMatch(certificate.certificatePem, /BEGIN CERTIFICATE/);
  assert(certificate.notAfter > certificate.notBefore);
});

Deno.test("certificate: wrong password is reported", async () => {
  const pfx = await Deno.readFile(new URL("./fixtures/certificate.pfx", import.meta.url));
  const error = await assertRejects(() => loadCertificate(pfx, "nope"), CertificateError);
  assertEquals(error.message, "Invalid certificate password");
});

Deno.test("qr code: v3 carries no secret", async () => {
  assertEquals(
    await qrCodeUrl({ baseUrl: "https://q", accessKey: "K", environmentCode: 2, version: 3 }),
    "https://q?p=K|3|2",
  );
});

Deno.test("qr code: v2 hashes parameters with the CSC", async () => {
  const url = await qrCodeUrl({
    baseUrl: "https://q",
    accessKey: "K",
    environmentCode: 1,
    version: 2,
    csc: { id: "000001", secret: "SECRET" },
  });
  const expected = hex(await sha1("K|2|1|1SECRET")).toUpperCase();
  assertEquals(url, `https://q?p=K|2|1|1|${expected}`);
});

Deno.test("signature: key signs with RSA-SHA1", async () => {
  const data = new TextEncoder().encode("x");
  const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", certificate.signingKey, data);
  assertEquals(signature.byteLength, 256);
});

function validParts() {
  return {
    stateCode: 13,
    issuedAt: "2026-12-08T10:00:00-04:00",
    cnpj: "11222333000181",
    model: 65 as const,
    series: 1,
    number: 1,
    emissionType: 1,
    randomCode: "00000002",
  };
}

const fixture = (name: string) => Deno.readFile(new URL(`./fixtures/${name}`, import.meta.url));

Deno.test("certificate: PBES2 with 600,000 iterations loads in under 2s", async () => {
  const pfx = await fixture("certificate-pbes2-600k.pfx");
  const start = performance.now();
  const loaded = await loadCertificate(pfx, "test");
  const elapsed = performance.now() - start;
  assertEquals(loaded.cnpj, "11222333000181");
  assertEquals(loaded.certificateBase64, certificate.certificateBase64);
  assertEquals(loaded.privateKeyPem, certificate.privateKeyPem);
  assert(elapsed < 2000, `took ${elapsed.toFixed(0)}ms`);
});

Deno.test("certificate: PBES2 with default iterations loads", async () => {
  const loaded = await loadCertificate(await fixture("certificate-pbes2.pfx"), "test");
  assertEquals(loaded.privateKeyPem, certificate.privateKeyPem);
});

Deno.test("certificate: PBES2 wrong password is reported", async () => {
  for (const name of ["certificate-pbes2-600k.pfx", "certificate-pbes2.pfx"]) {
    const error = await assertRejects(
      async () => loadCertificate(await fixture(name), "nope"),
      CertificateError,
    );
    assertEquals(error.message, "Invalid certificate password");
  }
});

Deno.test("certificate: legacy 3DES PBE still loads through node-forge", async () => {
  const loaded = await loadCertificate(await fixture("certificate.pfx"), "test");
  assertEquals(loaded.cnpj, "11222333000181");
});
