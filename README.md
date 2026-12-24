# dfe

Documentos fiscais eletrônicos brasileiros (DF-e) em TypeScript.

Monta, assina e transmite **NFC-e** (modelo 65), **NF-e** (modelo 55, leiaute 4.00) e **NFS-e**
(Padrão Nacional, DPS 1.02) sem dependências nativas, sem Java e sem binário do OpenSSL. Roda em
**Deno** e em **Supabase Edge Functions**, com WebCrypto e `Deno.createHttpClient` para o TLS mútuo.

> Status: inicial, integrado ao [Oilio](https://oilio.com.br). Os endereços dos 27 estados já estão
> mapeados; a homologação em cada autorizador está em andamento.

## Recursos

- Montagem da NFC-e com entrada tipada (dinheiro em centavos, sem erro de ponto flutuante).
- XML canônico assinado com XMLDSig (enveloped, C14N, RSA-SHA1), validado contra os schemas oficiais
  (PL_010i) e conferido com `xmlsec1` no CI.
- QR Code v3 (padrão) e v2 (com CSC).
- Cliente SEFAZ: status do serviço, autorização síncrona, consulta de protocolo e cancelamento
  (evento 110111). Devolve o `nfeProc` / `procEventoNFe` que precisam ser guardados.
- **Notas de compra**: distribuição de DF-e do Ambiente Nacional (`DistributionClient`, `distDFeInt`
  1.01, por NSU ou por chave) com os `docZip` já descompactados e tipados (`resNFe`, `nfeProc` com
  itens, `resEvento`, `procEventoNFe`), e manifestação do destinatário (`ManifestationClient`,
  Ciência da Operação 210210 e demais, até 20 chaves por lote). Respeite a espera de 1 hora depois
  de cStat 137 ou de `ultNSU == maxNSU` (`isDistributionDrained`); consulta em excesso devolve 656 e
  bloqueia o CNPJ por 1 hora.
- DANFE NFC-e (80mm) em HTML para impressão, com QR Code em SVG.
- Certificado A1 (`.pfx`) carregado da memória; raízes ICP-Brasil embutidas.
- Endereços da SEFAZ dos **27 estados**, NF-e e NFC-e, produção e homologação, com o autorizador de
  cada um (SEFAZ própria, SVRS ou SVAN), contingência SVC e Ambiente Nacional.
- Validação da **Inscrição Estadual** dos 27 estados.
- **Consulta cadastro** (`NfeConsultaCadastro`, CadConsultaCadastro4): IE, situação e regime de
  apuração de um CNPJ, CPF ou IE na SEFAZ do estado (`lookupRegistry`), nos 14 estados que oferecem
  o serviço (`REGISTRY_STATES`; AC, PB, RN e SC pela SVRS).
- ICMS do Simples Nacional (CSOSN 101, 102, 103, 300, 400, 500, 900) e do regime normal (CST 00, 20,
  40, 41, 50, 60, 90), ICMS-ST retido anteriormente, CEST e PIS/COFINS com alíquota.
- Modo de teste local: `createFakeSefaz()` e `createTestCertificate()` simulam a SEFAZ e o
  certificado, sem bater em servidor real.

## Uso

```ts
import { createDenoFetch, loadCertificate, NfceClient, renderDanfe } from "jsr:@cbrl/dfe";

const certificate = await loadCertificate(pfxBytes, pfxPassword);
const fetch = createDenoFetch(certificate); // mTLS + raízes ICP-Brasil

const nfce = new NfceClient({
  state: "AM",
  environment: "homologation",
  certificate,
  fetch,
  software: { name: "meu-pdv", version: "1.0.0" },
});

const result = await nfce.authorize({
  issuer: {
    cnpj: "11222333000181",
    legalName: "EMPRESA LTDA",
    stateRegistration: "053456785",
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
  const html = renderDanfe(result.xml); // imprimir na térmica de 80mm
}
```

O Ambiente Nacional (distribuição DF-e, eventos AN, SVC-AN) e a Sefin Nacional da NFS-e pedem o
certificado do cliente por renegociação TLS, que o rustls (Deno, Supabase Edge Functions) não faz.
Para esses hosts, `createRelayFetch({ relayUrl, token, certificate })` entrega a mesma interface
`Fetch` passando por um relay Node/OpenSSL (`POST /forward`), que recebe o certificado a cada
chamada e devolve `{ status, headers, bodyBase64 }`.

Regime normal: `icms: { cst: "00", rate: 20 }`, `pis: { cst: "01", rate: 1.65 }`. Alíquotas são
percentuais com até 4 casas.

## Escopo

| Área                                                             | Status       |
| ---------------------------------------------------------------- | ------------ |
| NFC-e: autorização, consulta, cancelamento                       | ✅           |
| NF-e (modelo 55): venda, devolução, DIFAL                        | ✅           |
| CC-e (110110) e inutilização de numeração                        | ✅           |
| Contingência SVC (NF-e) e offline (NFC-e, `tpEmis=9`)            | ✅           |
| DANFE NFC-e 80mm e DANFE A4 com código de barras (HTML)          | ✅           |
| Reforma tributária (IBS/CBS, NT 2025.002 e 2026.005, cClassTrib) | ✅           |
| Pesáveis (etiqueta de balança) e unidade tributável              | ✅           |
| NFS-e Padrão Nacional: DPS 1.02, emissão, cancelamento, IBS/CBS  | ✅           |
| NFS-e: parâmetros municipais do ADN (convênio, alíquotas de ISS) | ✅           |
| Endereços dos 27 estados (NF-e e NFC-e)                          | ✅           |
| Inscrição Estadual dos 27 estados                                | ✅           |
| ICMS Simples e regime normal, ST retida, PIS/COFINS              | ✅           |
| Monitor semanal de NTs, schemas e prazos (`docs/prazos.md`)      | ✅           |
| Homologação em cada autorizador / produção restrita da NFS-e     | em andamento |

## Desenvolvimento

```sh
deno task check   # fmt, lint, type check e testes
deno run --allow-read --allow-write scripts/sample.ts ./out   # XMLs de exemplo para o xmllint
```

Nomes de campos em inglês; termos fiscais oficiais mantêm o nome em português (`cfop`, `ncm`,
`csosn`, `danfe`, nomes das tags).

## Licença

MIT
