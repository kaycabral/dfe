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

export type DanfePromo = {
  /** Opened by the QR Code. */
  readonly url: string;
  /** Printed beside the QR Code; the first line is bold. */
  readonly lines: readonly string[];
};

export type DanfeOptions = {
  /** Printed after the DANFE, before the footer: a QR Code with a short call to action. */
  readonly promo?: DanfePromo;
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

function brandHtml(
  promo: DanfePromo | undefined,
  lines: readonly DanfeFooterLine[] = [],
): string {
  const rows = lines.map((line) => line.map(footerPart).join("")).filter(Boolean)
    .map((row) => `<p class="brand">${row}</p>`).join("");
  const call = promo?.url.startsWith("https://") && promo.lines.length ? promo : undefined;
  if (!call) return rows ? `<footer>${rows}</footer>` : "";
  const [title, ...rest] = call.lines;
  return `<footer class="promo"><div class="pqr">${qrSvg(call.url)}</div><div><p class="b">${
    esc(title)
  }</p>${rest.map((line) => `<p>${esc(line)}</p>`).join("")}${rows}</div></footer>`;
}

/**
 * Renders the DANFE NFC-e (58mm or 80mm receipt, manual v6.1) as a self-contained HTML document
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
  const contingencyNotice = contingency
    ? "<section><h2>EMITIDA EM CONTINGÊNCIA</h2><h2>Pendente de autorização</h2></section>"
    : "";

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
  const selective = textOf(innerOf(nfeProc, "ISTot") ?? "", "vIS");
  const informative = [
    ["IBS", ibs],
    ["CBS", cbs],
    ["IS", selective],
  ].filter(([, value]) => value && Number(value) > 0)
    .map(([label, value]) => `<tr><td>${label} R$</td><td class="r">${brl(value ?? "")}</td></tr>`);
  const totalTaxes = textOf(total, "vTotTrib");
  const taxRows = totalTaxes && Number(totalTaxes) > 0
    ? `<section><table><tr><td>Tributos totais incidentes (Lei 12.741/2012) R$</td><td class="r">${
      brl(totalTaxes)
    }</td></tr></table></section>`
    : "";
  const amountDue = textOf(nfeProc, "vNFTot") ?? textOf(total, "vNF");
  const change = textOf(nfeProc, "vTroco");
  const discount = Number(textOf(total, "vDesc") ?? 0);
  const buyerId = dest && (textOf(dest, "CPF") ?? textOf(dest, "CNPJ"));

  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8">
<title>NFC-e ${esc(textOf(ide, "nNF"))}</title>
<style>
@page{margin:0}
*{box-sizing:border-box}
body{width:100%;max-width:80mm;min-width:56mm;margin:0;padding:2mm 3mm;font:11px/1.25 Arial,Helvetica,sans-serif;font-variant-numeric:tabular-nums;color:#000}
h1,h2{font-size:11px;margin:0;text-align:center}
p{margin:0}
.c{text-align:center}.r{text-align:right}.b{font-weight:bold}
section{border-top:1px dashed #000;padding:1.8mm 0}
table{width:100%;border-collapse:collapse}
td{vertical-align:top;padding:0 1px;overflow-wrap:anywhere}
@media (max-width:62mm){body{font-size:9.5px;padding:2mm}.pay td{font-size:12px}.qr svg{width:25mm;height:25mm}}
.qr{display:flex;justify-content:center;padding:1mm 0 0}
.qr svg{width:30mm;height:30mm}
.pay td{font-size:14px;padding-top:0.5mm}
.key{word-spacing:2px}
.head{display:flex;align-items:center;gap:2.5mm}
.head div{flex:1;text-align:left}
.head h1{text-align:left}
.head p{font-size:9.5px}
.logo{max-width:20mm;max-height:15mm;object-fit:contain;filter:grayscale(1)}
.in{border-top:0;padding-top:0}
.promo{display:flex;justify-content:center;align-items:center;gap:2.5mm}
.promo p{text-align:left}
.promo .brand{justify-content:flex-start;margin-top:1mm}
.pqr svg{width:13mm;height:13mm;display:block}
footer{border-top:1px dashed #000;padding:1.8mm 0 0;font-size:10px}
footer .brand,footer>p{display:flex;justify-content:center;align-items:baseline;gap:1.5mm;white-space:nowrap;line-height:1}
footer img{display:inline-block}
</style></head><body>
<section class="head" style="border-top:0">
${
    options.logo?.src.startsWith("data:image/")
      ? `<img class="logo" src="${esc(options.logo.src)}" alt="${esc(options.logo.alt)}">`
      : ""
  }
<div>
<h1>${esc(textOf(emit, "xFant") ?? textOf(emit, "xNome"))}</h1>
<p>${esc(textOf(emit, "xNome"))}</p>
<p>CNPJ ${cnpj(textOf(emit, "CNPJ"))} IE ${esc(textOf(emit, "IE"))}</p>
<p>${esc(textOf(address, "xLgr"))}, ${esc(textOf(address, "nro"))}, ${
    esc(textOf(address, "xBairro"))
  }, ${esc(textOf(address, "xMun"))} - ${esc(textOf(address, "UF"))}</p>
</div>
</section>
<section class="in"><h2>Documento Auxiliar da Nota Fiscal de Consumidor Eletrônica</h2></section>
${contingencyNotice}
<section><table>
<tr class="b"><td>Cód</td><td>Descrição</td><td class="r">Qtd</td><td>Un</td><td class="r">Vl Un</td><td class="r">Total</td></tr>
${items.join("\n")}
</table></section>
<section><table>
<tr><td>Qtde. total de itens</td><td class="r">${items.length}</td></tr>
<tr><td>Valor total R$</td><td class="r">${brl(textOf(total, "vProd"))}</td></tr>
${discount > 0 ? `<tr><td>Desconto R$</td><td class="r">${brl(String(discount))}</td></tr>` : ""}
<tr class="b pay"><td>Valor a pagar R$</td><td class="r">${brl(amountDue)}</td></tr>
<tr class="b"><td>FORMA PAGAMENTO</td><td class="r">VALOR PAGO R$</td></tr>
${payments.join("\n")}
${change ? `<tr><td>Troco R$</td><td class="r">${brl(change)}</td></tr>` : ""}
</table></section>
${
    informative.length
      ? `<section><h2>TRIBUTOS MERAMENTE INFORMATIVOS</h2><table>${
        informative.join("\n")
      }</table></section>`
      : ""
  }
${taxRows}
<section class="c">
<p class="b">Consulte pela Chave de Acesso em</p>
<p>${esc(textOf(nfeProc, "urlChave"))}</p>
<p class="key">${accessKey.replace(/(\d{4})(?=\d)/g, "$1 ")}</p>
<div class="qr">${qrSvg(qrCode)}</div>
</section>
<section class="c in">
<p class="b">${
    buyerId
      ? `CONSUMIDOR ${buyerId.length === 11 ? "CPF" : "CNPJ"} ${esc(buyerId)}`
      : "CONSUMIDOR NÃO IDENTIFICADO"
  }</p>
</section>
<section class="c in">
<p class="b">NFC-e nº ${esc(textOf(ide, "nNF"))} Série ${esc(textOf(ide, "serie"))} ${
    dateTime(textOf(ide, "dhEmi"))
  }</p>
${
    protocol && !contingency
      ? `<p>Protocolo de autorização: ${esc(textOf(protocol, "nProt"))}</p>
<p>Data de autorização: ${dateTime(textOf(protocol, "dhRecbto"))}</p>`
      : ""
  }
</section>
${contingencyNotice}
${
    homologation
      ? "<section><h2>EMITIDA EM AMBIENTE DE HOMOLOGAÇÃO - SEM VALOR FISCAL</h2></section>"
      : ""
  }
${
    textOf(nfeProc, "infCpl")
      ? `<section class="c"><p>${esc(textOf(nfeProc, "infCpl"))}</p></section>`
      : ""
  }
${brandHtml(options.promo, options.footer)}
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
  const cents = Math.round(Number(value ?? 0) * 100);
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(cents);
  const units = String(Math.floor(abs / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${sign}${units},${String(abs % 100).padStart(2, "0")}`;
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
