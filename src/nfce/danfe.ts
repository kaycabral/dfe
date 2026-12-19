import qrcode from "qrcode-generator";
import { blocksOf, innerOf, textOf } from "../xml.ts";

export const PAYMENT_LABELS: Readonly<Record<string, string>> = {
  "01": "Dinheiro",
  "02": "Cheque",
  "03": "Cartão de Crédito",
  "04": "Cartão de Débito",
  "05": "Crédito Loja",
  "10": "Vale Alimentação",
  "11": "Vale Refeição",
  "12": "Vale Presente",
  "13": "Vale Combustível",
  "15": "Boleto Bancário",
  "16": "Depósito Bancário",
  "17": "PIX",
  "18": "Transferência",
  "19": "Fidelidade",
  "20": "PIX",
  "90": "Sem pagamento",
  "99": "Outros",
};

export type DanfeLogo = {
  /** A `data:image/...` URI: the DANFE is self-contained. */
  readonly src: string;
  readonly alt: string;
  /** Printed height in millimeters. */
  readonly height: number;
  /** Where the logo's text baseline sits, as a fraction of its height from the top. Defaults to the bottom. */
  readonly baseline?: number;
};

/** One centered line of the footer: text and logos, in order. */
export type DanfeFooterLine = readonly (string | DanfeLogo)[];

export type DanfeOptions = {
  /** The issuer's logo, printed above its name. Only `data:image/...` URIs are used. */
  readonly logo?: { readonly src: string; readonly alt: string };
  /** Printed after the fiscal content (e.g. the issuing software). Never part of the XML. */
  readonly footer?: readonly DanfeFooterLine[];
};

function footerPart(part: string | DanfeLogo): string {
  if (typeof part === "string") return `<span>${esc(part)}</span>`;
  if (!part.src.startsWith("data:image/")) return "";
  const below = (1 - (part.baseline ?? 1)) * part.height;
  const shift = below > 0 ? `;position:relative;top:${below.toFixed(2)}mm` : "";
  return `<img src="${esc(part.src)}" alt="${esc(part.alt)}" style="height:${
    Number(part.height)
  }mm${shift}">`;
}

function footerHtml(lines: readonly DanfeFooterLine[] = []): string {
  const rows = lines.map((line) => line.map(footerPart).join("")).filter(Boolean);
  return rows.length ? `<footer>${rows.map((row) => `<p>${row}</p>`).join("")}</footer>` : "";
}

/**
 * Renders the DANFE NFC-e (80mm receipt) as a self-contained HTML document
 * from an authorized `nfeProc` XML. Print it from a browser or a thermal
 * printer driver; the QR Code is inline SVG.
 */
export function renderDanfe(nfeProc: string, options: DanfeOptions = {}): string {
  const ide = innerOf(nfeProc, "ide") ?? "";
  const emit = innerOf(nfeProc, "emit") ?? "";
  const address = innerOf(emit, "enderEmit") ?? "";
  const total = innerOf(nfeProc, "ICMSTot") ?? "";
  const dest = innerOf(nfeProc, "dest");
  const protocol = innerOf(nfeProc, "infProt");
  const accessKey = textOf(protocol ?? "", "chNFe") ??
    /Id="NFe(\d{44})"/.exec(nfeProc)?.[1] ?? "";
  const qrCode = textOf(nfeProc, "qrCode") ?? "";
  const homologation = textOf(ide, "tpAmb") === "2";
  const contingency = textOf(ide, "tpEmis") === "9";

  const items = blocksOf(nfeProc, "det").map((det) => {
    const prod = innerOf(det, "prod") ?? "";
    return `<tr><td>${esc(textOf(prod, "cProd"))}</td><td>${esc(textOf(prod, "xProd"))}</td>` +
      `<td class="r">${quantity(textOf(prod, "qCom"))}</td><td>${esc(textOf(prod, "uCom"))}</td>` +
      `<td class="r">${brl(textOf(prod, "vUnCom"))}</td><td class="r">${
        brl(textOf(prod, "vProd"))
      }</td></tr>`;
  });

  const payments = blocksOf(nfeProc, "detPag").map((payment) =>
    `<tr><td>${esc(PAYMENT_LABELS[textOf(payment, "tPag") ?? ""] ?? textOf(payment, "xPag"))}` +
    `</td><td class="r">${brl(textOf(payment, "vPag"))}</td></tr>`
  );
  const reform = innerOf(nfeProc, "IBSCBSTot");
  const ibs = reform && textOf(innerOf(reform, "gIBS") ?? "", "vIBS");
  const cbs = reform && textOf(innerOf(reform, "gCBS") ?? "", "vCBS");
  const totalTaxes = textOf(total, "vTotTrib");
  const taxRows = [
    totalTaxes && Number(totalTaxes) > 0
      ? `<tr><td>Tributos totais incidentes (Lei 12.741/2012) R$</td><td class="r">${
        brl(totalTaxes)
      }</td></tr>`
      : "",
    ibs ? `<tr><td>IBS R$</td><td class="r">${brl(ibs)}</td></tr>` : "",
    cbs ? `<tr><td>CBS R$</td><td class="r">${brl(cbs)}</td></tr>` : "",
  ].filter(Boolean);
  const change = textOf(nfeProc, "vTroco");
  const discount = Number(textOf(total, "vDesc") ?? 0);
  const buyerId = dest && (textOf(dest, "CPF") ?? textOf(dest, "CNPJ"));

  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8">
<title>NFC-e ${esc(textOf(ide, "nNF"))}</title>
<style>
@page{size:80mm auto;margin:0}
*{box-sizing:border-box}
body{width:80mm;margin:0;padding:3mm;font:11px/1.3 monospace;color:#000}
h1,h2{font-size:11px;margin:0;text-align:center}
p{margin:0}
.c{text-align:center}.r{text-align:right}.b{font-weight:bold}
section{border-top:1px dashed #000;padding:2mm 0}
table{width:100%;border-collapse:collapse}
td{vertical-align:top;padding:0 1px}
.qr{display:flex;justify-content:center;padding:2mm 0}
.qr svg{width:38mm;height:38mm}
.key{word-spacing:2px}
.logo{display:flex;justify-content:center;padding-bottom:1.5mm}
.logo img{max-height:14mm;max-width:50mm;filter:grayscale(1)}
footer{border-top:1px dashed #000;padding:1.5mm 0 0;font-size:10px}
footer p{display:flex;justify-content:center;align-items:baseline;gap:1.5mm;white-space:nowrap;line-height:1}
footer img{display:inline-block}
</style></head><body>
${
    options.logo?.src.startsWith("data:image/")
      ? `<div class="logo"><img src="${esc(options.logo.src)}" alt="${
        esc(options.logo.alt)
      }"></div>`
      : ""
  }
<section style="border-top:0">
<h1>${esc(textOf(emit, "xFant") ?? textOf(emit, "xNome"))}</h1>
<p class="c">${esc(textOf(emit, "xNome"))}</p>
<p class="c">CNPJ ${cnpj(textOf(emit, "CNPJ"))} IE ${esc(textOf(emit, "IE"))}</p>
<p class="c">${esc(textOf(address, "xLgr"))}, ${esc(textOf(address, "nro"))}, ${
    esc(textOf(address, "xBairro"))
  }, ${esc(textOf(address, "xMun"))} - ${esc(textOf(address, "UF"))}</p>
</section>
<section><h2>Documento Auxiliar da Nota Fiscal de Consumidor Eletrônica</h2></section>
${
    homologation
      ? "<section><h2>EMITIDA EM AMBIENTE DE HOMOLOGAÇÃO - SEM VALOR FISCAL</h2></section>"
      : ""
  }
${contingency ? "<section><h2>EMITIDA EM CONTINGÊNCIA</h2></section>" : ""}
<section><table>
<tr class="b"><td>Cód</td><td>Descrição</td><td class="r">Qtd</td><td>Un</td><td class="r">Vl Un</td><td class="r">Total</td></tr>
${items.join("\n")}
</table></section>
<section><table>
<tr><td>Qtde. total de itens</td><td class="r">${items.length}</td></tr>
<tr><td>Valor total R$</td><td class="r">${brl(textOf(total, "vProd"))}</td></tr>
${discount > 0 ? `<tr><td>Desconto R$</td><td class="r">${brl(String(discount))}</td></tr>` : ""}
<tr class="b"><td>Valor a pagar R$</td><td class="r">${brl(textOf(total, "vNF"))}</td></tr>
<tr class="b"><td>FORMA PAGAMENTO</td><td class="r">VALOR PAGO R$</td></tr>
${payments.join("\n")}
${change ? `<tr><td>Troco R$</td><td class="r">${brl(change)}</td></tr>` : ""}
</table></section>
${taxRows.length ? `<section><table>${taxRows.join("\n")}</table></section>` : ""}
<section class="c">
<p class="b">Consulte pela Chave de Acesso em</p>
<p>${esc(textOf(nfeProc, "urlChave"))}</p>
<p class="key">${accessKey.replace(/(\d{4})(?=\d)/g, "$1 ")}</p>
</section>
<section class="c">
<p class="b">${
    buyerId
      ? `CONSUMIDOR ${buyerId.length === 11 ? "CPF" : "CNPJ"} ${esc(buyerId)}`
      : "CONSUMIDOR NÃO IDENTIFICADO"
  }</p>
</section>
<section class="c">
<p class="b">NFC-e nº ${esc(textOf(ide, "nNF"))} Série ${esc(textOf(ide, "serie"))} ${
    dateTime(textOf(ide, "dhEmi"))
  }</p>
${
    protocol
      ? `<p>Protocolo de autorização: ${esc(textOf(protocol, "nProt"))}</p>
<p>Data de autorização: ${dateTime(textOf(protocol, "dhRecbto"))}</p>`
      : ""
  }
<div class="qr">${qrSvg(qrCode)}</div>
</section>
${
    textOf(nfeProc, "infCpl")
      ? `<section class="c"><p>${esc(textOf(nfeProc, "infCpl"))}</p></section>`
      : ""
  }
${footerHtml(options.footer)}
</body></html>`;
}

function qrSvg(content: string): string {
  if (!content) return "";
  const qr = qrcode(0, "M");
  qr.addData(content);
  qr.make();
  return qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
}

export function esc(value: string | undefined): string {
  return (value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export function brl(value: string | undefined): string {
  return Number(value ?? 0).toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function quantity(value: string | undefined): string {
  return Number(value ?? 0).toLocaleString("pt-BR", { maximumFractionDigits: 4 });
}

export function cnpj(value: string | undefined): string {
  return (value ?? "").replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5");
}

/** `2026-12-08T10:00:00-04:00` -> `08/12/2026 10:00:00` (issuer local time). */
export function dateTime(value: string | undefined): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}:\d{2}:\d{2})/.exec(value ?? "");
  return match ? `${match[3]}/${match[2]}/${match[1]} ${match[4]}` : "";
}
