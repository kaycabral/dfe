import { blocksOf, innerOf, textOf } from "../xml.ts";
import { code128cSvg } from "./barcode.ts";
import { brl, cnpj, dateTime, esc, quantity } from "./danfe.ts";

const FREIGHT_LABELS: Readonly<Record<string, string>> = {
  "0": "0 - Por conta do Remetente",
  "1": "1 - Por conta do Destinatário",
  "2": "2 - Por conta de Terceiros",
  "3": "3 - Próprio por conta do Remetente",
  "4": "4 - Próprio por conta do Destinatário",
  "9": "9 - Sem Transporte",
};

function document(value: string | undefined): string {
  const digits = value ?? "";
  if (digits.length === 11) {
    return digits.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4");
  }
  return cnpj(digits);
}

function date(value: string | undefined): string {
  return dateTime(value).slice(0, 10);
}

function field(label: string, value: string, className = ""): string {
  return `<td class="${className}"><small>${label}</small><span>${value || "&nbsp;"}</span></td>`;
}

function row(...cells: string[]): string {
  return `<table class="g"><tr>${cells.join("")}</tr></table>`;
}

/**
 * Renders the DANFE (A4 portrait) of an NF-e as a self-contained HTML document
 * from an authorized `nfeProc` XML, with the access key barcode (Code 128C) inline.
 */
export function renderDanfeA4(nfeProc: string): string {
  const ide = innerOf(nfeProc, "ide") ?? "";
  const emit = innerOf(nfeProc, "emit") ?? "";
  const emitAddress = innerOf(emit, "enderEmit") ?? "";
  const dest = innerOf(nfeProc, "dest") ?? "";
  const destAddress = innerOf(dest, "enderDest") ?? "";
  const total = innerOf(nfeProc, "ICMSTot") ?? "";
  const reformTotal = innerOf(nfeProc, "IBSCBSTot");
  const transport = innerOf(nfeProc, "transp") ?? "";
  const carrier = innerOf(transport, "transporta") ?? "";
  const protocol = innerOf(nfeProc, "infProt");
  const accessKey = textOf(protocol ?? "", "chNFe") ??
    /Id="NFe(\d{44})"/.exec(nfeProc)?.[1] ?? "";
  const number = String(textOf(ide, "nNF") ?? "").padStart(9, "0")
    .replace(/(\d{3})(\d{3})(\d{3})/, "$1.$2.$3");
  const series = textOf(ide, "serie") ?? "";
  const homologation = textOf(ide, "tpAmb") === "2";
  const tpEmis = textOf(ide, "tpEmis") ?? "1";
  const issuerName = esc(textOf(emit, "xNome"));
  const destId = textOf(dest, "CNPJ") ?? textOf(dest, "CPF");

  const duplicates = blocksOf(nfeProc, "dup").map((dup) =>
    `<td><small>${esc(textOf(dup, "nDup"))}</small><span>${date(textOf(dup, "dVenc"))} · R$ ${
      brl(textOf(dup, "vDup"))
    }</span></td>`
  );

  const items = blocksOf(nfeProc, "det").map((det) => {
    const prod = innerOf(det, "prod") ?? "";
    const icms = innerOf(det, "ICMS") ?? "";
    const ipi = innerOf(det, "IPITrib") ?? "";
    const situation = (textOf(icms, "orig") ?? "") +
      (textOf(icms, "CST") ?? textOf(icms, "CSOSN") ?? "");
    return `<tr><td>${esc(textOf(prod, "cProd"))}</td><td>${esc(textOf(prod, "xProd"))}${
      textOf(det, "infAdProd") ? `<br><small>${esc(textOf(det, "infAdProd"))}</small>` : ""
    }</td><td>${esc(textOf(prod, "NCM"))}</td><td>${esc(situation)}</td><td>${
      esc(textOf(prod, "CFOP"))
    }</td><td>${esc(textOf(prod, "uCom"))}</td><td class="r">${
      quantity(textOf(prod, "qCom"))
    }</td><td class="r">${brl(textOf(prod, "vUnCom"))}</td><td class="r">${
      brl(textOf(prod, "vProd"))
    }</td><td class="r">${brl(textOf(icms, "vBC"))}</td><td class="r">${
      brl(textOf(icms, "vICMS"))
    }</td><td class="r">${brl(textOf(ipi, "vIPI"))}</td><td class="r">${
      brl(textOf(icms, "pICMS"))
    }</td><td class="r">${brl(textOf(ipi, "pIPI"))}</td></tr>`;
  });

  const notices = [
    homologation ? "EMITIDA EM AMBIENTE DE HOMOLOGAÇÃO - SEM VALOR FISCAL" : "",
    tpEmis !== "1" ? `EMITIDA EM CONTINGÊNCIA (tpEmis ${esc(tpEmis)})` : "",
    protocol ? "" : "SEM AUTORIZAÇÃO DE USO",
  ].filter(Boolean);

  const complementary = [textOf(nfeProc, "infCpl"), textOf(nfeProc, "infAdFisco")]
    .filter(Boolean).map((text) => esc(text)).join("<br>");

  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8">
<title>DANFE NF-e ${number}</title>
<style>
@page{size:A4 portrait;margin:7mm}
*{box-sizing:border-box}
body{margin:0;font:8px/1.2 Arial,Helvetica,sans-serif;color:#000}
h3{font-size:8px;margin:2mm 0 0.5mm;text-transform:uppercase}
table{width:100%;border-collapse:collapse}
.g td{border:1px solid #000;padding:0.5mm 1mm;vertical-align:top}
.g small{display:block;font-size:6px;text-transform:uppercase}
.g span{display:block;font-size:9px;min-height:10px}
.r{text-align:right}.c{text-align:center}.b{font-weight:bold}
.items td,.items th{border:1px solid #000;padding:0.5mm;font-size:7px}
.items th{font-size:6px}
.barcode svg{width:100%;height:12mm}
.notice{border:2px solid #000;text-align:center;font-weight:bold;font-size:11px;padding:1mm;margin:1mm 0}
</style></head><body>
${
    row(
      field(
        `Recebemos de ${issuerName} os produtos e/ou serviços constantes da nota fiscal indicada ao lado`,
        "",
      ),
      field("NF-e", `Nº ${number}<br>Série ${esc(series)}`, "c"),
    )
  }
${
    row(
      field("Data de recebimento", ""),
      field("Identificação e assinatura do recebedor", ""),
    )
  }
${notices.map((notice) => `<div class="notice">${notice}</div>`).join("")}
<table class="g"><tr>
<td style="width:40%"><span class="b">${issuerName}</span><span>${
    esc(textOf(emitAddress, "xLgr"))
  }, ${esc(textOf(emitAddress, "nro"))} - ${esc(textOf(emitAddress, "xBairro"))}</span><span>${
    esc(textOf(emitAddress, "xMun"))
  } - ${esc(textOf(emitAddress, "UF"))} CEP ${esc(textOf(emitAddress, "CEP"))}</span><span>${
    esc(textOf(emitAddress, "fone"))
  }</span></td>
<td class="c" style="width:18%"><span class="b" style="font-size:12px">DANFE</span><small>Documento Auxiliar da Nota Fiscal Eletrônica</small><span>${
    textOf(ide, "tpNF") === "0" ? "0 - ENTRADA" : "1 - SAÍDA"
  }</span><span class="b">Nº ${number}</span><span>Série ${
    esc(series)
  }</span><span>Folha 1/1</span></td>
<td style="width:42%"><div class="barcode">${
    code128cSvg(accessKey)
  }</div><small>Chave de acesso</small><span class="c b">${
    accessKey.replace(/(\d{4})(?=\d)/g, "$1 ")
  }</span><small>Consulta de autenticidade no portal nacional da NF-e www.nfe.fazenda.gov.br/portal ou no site da SEFAZ autorizadora</small></td>
</tr></table>
${
    row(
      field("Natureza da operação", esc(textOf(ide, "natOp"))),
      field(
        "Protocolo de autorização de uso",
        protocol
          ? `${esc(textOf(protocol, "nProt"))} ${dateTime(textOf(protocol, "dhRecbto"))}`
          : "",
      ),
    )
  }
${
    row(
      field("Inscrição estadual", esc(textOf(emit, "IE"))),
      field("Inscrição estadual do subst. trib.", esc(textOf(emit, "IEST"))),
      field("CNPJ", cnpj(textOf(emit, "CNPJ"))),
    )
  }
<h3>Destinatário / Remetente</h3>
${
    row(
      field("Nome / Razão social", esc(textOf(dest, "xNome"))),
      field("CNPJ / CPF", document(destId)),
      field("Data da emissão", date(textOf(ide, "dhEmi"))),
    )
  }
${
    row(
      field(
        "Endereço",
        `${esc(textOf(destAddress, "xLgr"))}, ${esc(textOf(destAddress, "nro"))}`,
      ),
      field("Bairro / Distrito", esc(textOf(destAddress, "xBairro"))),
      field("CEP", esc(textOf(destAddress, "CEP"))),
      field("Data da saída/entrada", date(textOf(ide, "dhSaiEnt"))),
    )
  }
${
    row(
      field("Município", esc(textOf(destAddress, "xMun"))),
      field("UF", esc(textOf(destAddress, "UF"))),
      field("Fone / Fax", esc(textOf(destAddress, "fone"))),
      field("Inscrição estadual", esc(textOf(dest, "IE"))),
    )
  }
${
    duplicates.length
      ? `<h3>Fatura / Duplicatas</h3><table class="g"><tr>${duplicates.join("")}</tr></table>`
      : ""
  }
<h3>Cálculo do imposto</h3>
${
    row(
      field("Base de cálc. do ICMS", brl(textOf(total, "vBC")), "r"),
      field("Valor do ICMS", brl(textOf(total, "vICMS")), "r"),
      field("Base de cálc. ICMS S.T.", brl(textOf(total, "vBCST")), "r"),
      field("Valor do ICMS subst.", brl(textOf(total, "vST")), "r"),
      field("V. ICMS UF dest.", brl(textOf(total, "vICMSUFDest")), "r"),
      field("V. tot. tributos", brl(textOf(total, "vTotTrib")), "r"),
      field("Valor total dos produtos", brl(textOf(total, "vProd")), "r"),
    )
  }
${
    row(
      field("Valor do frete", brl(textOf(total, "vFrete")), "r"),
      field("Valor do seguro", brl(textOf(total, "vSeg")), "r"),
      field("Desconto", brl(textOf(total, "vDesc")), "r"),
      field("Outras despesas", brl(textOf(total, "vOutro")), "r"),
      field("Valor total do IPI", brl(textOf(total, "vIPI")), "r"),
      field("Valor total da nota", `<b>${brl(textOf(nfeProc, "vNF"))}</b>`, "r"),
    )
  }
${
    reformTotal
      ? row(
        field("Base IBS/CBS", brl(textOf(reformTotal, "vBCIBSCBS")), "r"),
        field("Valor do IBS", brl(textOf(innerOf(reformTotal, "gIBS") ?? "", "vIBS")), "r"),
        field("Valor da CBS", brl(textOf(innerOf(reformTotal, "gCBS") ?? "", "vCBS")), "r"),
      )
      : ""
  }
<h3>Transportador / Volumes transportados</h3>
${
    row(
      field("Nome / Razão social", esc(textOf(carrier, "xNome"))),
      field("Frete", FREIGHT_LABELS[textOf(transport, "modFrete") ?? ""] ?? ""),
      field("CNPJ / CPF", document(textOf(carrier, "CNPJ") ?? textOf(carrier, "CPF"))),
      field("Inscrição estadual", esc(textOf(carrier, "IE"))),
      field("UF", esc(textOf(carrier, "UF"))),
    )
  }
<h3>Dados dos produtos / serviços</h3>
<table class="items"><tr><th>Código</th><th>Descrição</th><th>NCM/SH</th><th>CST/CSOSN</th><th>CFOP</th><th>Un</th><th>Quant.</th><th>V. unitário</th><th>V. total</th><th>BC ICMS</th><th>V. ICMS</th><th>V. IPI</th><th>Alíq. ICMS</th><th>Alíq. IPI</th></tr>
${items.join("\n")}
</table>
<h3>Dados adicionais</h3>
${row(field("Informações complementares", complementary), field("Reservado ao fisco", ""))}
</body></html>`;
}
