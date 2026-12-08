/**
 * Checks the SEFAZ NFC-e service status with a real certificate:
 *
 *   DFE_PFX=cert.pfx DFE_PFX_PASSWORD=... deno run -A scripts/status.ts [state] [environment]
 */
import { createDenoFetch, loadCertificate, NfceClient } from "../mod.ts";

const [state = "AM", environment = "homologation"] = Deno.args;
const certificate = await loadCertificate(
  await Deno.readFile(Deno.env.get("DFE_PFX") ?? "test/fixtures/certificate.pfx"),
  Deno.env.get("DFE_PFX_PASSWORD") ?? "test",
);
const fetch = createDenoFetch(certificate);
try {
  const client = new NfceClient({
    state,
    environment: environment as "homologation" | "production",
    certificate,
    fetch,
    software: { name: "dfe", version: "0.1.0" },
  });
  console.log(await client.status());
} finally {
  fetch.close();
}
