# dfe

Brazilian electronic fiscal documents (DF-e) for TypeScript.

Build, sign and transmit **NFC-e** (model 65, layout 4.00) to SEFAZ with no native dependencies, no
Java and no OpenSSL binary. Runs on **Deno** and **Supabase Edge Functions** using WebCrypto and
`Deno.createHttpClient` for mutual TLS.

> Status: early. NFC-e for **AM** (Amazonas). The core is state-agnostic; adding a state is a data
> change in [`src/states.ts`](src/states.ts).

## Features

- NFC-e builder with typed input (money in cents, no float drift).
- Canonical XML output signed with XMLDSig (enveloped, C14N, RSA-SHA1) — validated against the
  official schemas (PL_010i) and verified with `xmlsec1`.
- QR Code v3 (default) and v2 (CSC).
- SEFAZ client: service status, synchronous authorization, protocol query and cancellation (event
  110111). Returns the `nfeProc` / `procEventoNFe` files you must keep.
- DANFE NFC-e (80mm) as printable HTML with inline SVG QR Code.
- A1 certificate (`.pfx`) loaded from memory; ICP-Brasil roots bundled.

## Usage

```ts
import { createDenoFetch, loadCertificate, NfceClient, renderDanfe } from "jsr:@cbrl/dfe";

const certificate = await loadCertificate(pfxBytes, pfxPassword);
const fetch = createDenoFetch(certificate); // mTLS + ICP-Brasil roots

const nfce = new NfceClient({
  state: "AM",
  environment: "homologation",
  certificate,
  fetch,
  software: { name: "my-pos", version: "1.0.0" },
});

const result = await nfce.authorize({
  issuer: {
    cnpj: "11222333000181",
    legalName: "EMPRESA LTDA",
    stateRegistration: "053456789",
    taxRegime: 1, // Simples Nacional
    address: {
      street: "Rua A",
      number: "1",
      district: "Centro",
      cityCode: "1302603",
      cityName: "Manaus",
      state: "AM",
      postalCode: "69005000",
    },
  },
  series: 1,
  number: 42,
  issuedAt: new Date(),
  items: [{
    code: "CIM50",
    description: "Cimento CP II 50kg",
    ncm: "25232910",
    cfop: "5102",
    unit: "SC",
    quantity: 2,
    unitPriceCents: 3990,
    icms: { csosn: "102" },
    pis: { cst: "49" },
    cofins: { cst: "49" },
  }],
  payments: [{ method: "17", amountCents: 7980 }],
});

if (result.status === "authorized") {
  const html = renderDanfe(result.xml); // print on an 80mm thermal printer
}
```

## Scope

| Area                                     | Status  |
| ---------------------------------------- | ------- |
| NFC-e authorization, query, cancel (AM)  | ✅      |
| DANFE NFC-e 80mm (HTML)                  | ✅      |
| Simples Nacional (CSOSN 102/103/300/400) | ✅      |
| Offline contingency (`tpEmis=9`)         | planned |
| Tax reform group (IBS/CBS, NT 2025.002)  | planned |
| Normal regime ICMS, ST                   | planned |
| NF-e (model 55), other states            | planned |

## Development

```sh
deno task check   # fmt, lint, type check and tests
deno run --allow-read --allow-write scripts/sample.ts ./out   # sample XMLs for xmllint
```

Field names are in English; official fiscal terms keep their Portuguese names (`cfop`, `ncm`,
`csosn`, `danfe`, tag names).

## License

MIT
