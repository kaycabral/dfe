import { buildAccessKey, randomCode } from "../access-key.ts";
import type { Certificate } from "../certificate.ts";
import { formatDateTime } from "../datetime.ts";
import { signElement } from "../signature.ts";
import { consumerLookup, stateInfo } from "../states.ts";
import { el, opt, serialize, type XmlElement } from "../xml.ts";
import { qrCodeUrl, type QrCodeVersion } from "./qrcode.ts";
import { assertReformRegime, ibsCbsTotal, type ItemIbsCbs, itemIbsCbs } from "./ibs-cbs.ts";
import { assertIcmsMatchesRegime, type ItemTaxes, itemTaxes, money } from "./taxes.ts";
import type {
  Address,
  Buyer,
  ConsumerInvoice,
  CscToken,
  Environment,
  Issuer,
  Item,
  Payment,
  TechnicalContact,
} from "./types.ts";

export const NFE_NAMESPACE = "http://www.portalfiscal.inf.br/nfe";
const LAYOUT_VERSION = "4.00";
const MODEL = 65;
/** Mandatory texts in homologation: first item description and buyer name. */
const HOMOLOGATION_TEXT = "NOTA FISCAL EMITIDA EM AMBIENTE DE HOMOLOGACAO - SEM VALOR FISCAL";
const HOMOLOGATION_BUYER = "NF-E EMITIDA EM AMBIENTE DE HOMOLOGACAO - SEM VALOR FISCAL";

export interface BuildOptions {
  readonly environment: Environment;
  readonly certificate: Certificate;
  readonly software: { readonly name: string; readonly version: string };
  readonly qrCodeVersion?: QrCodeVersion;
  /** Required for QR Code v2. */
  readonly csc?: CscToken;
  readonly technicalContact?: TechnicalContact;
}

export interface BuiltInvoice {
  readonly accessKey: string;
  /** Signed `<NFe>` element, canonical XML. */
  readonly xml: string;
  readonly totalCents: number;
  readonly qrCodeUrl: string;
  readonly lookupUrl: string;
  readonly issuedAt: string;
}

/** Builds and signs an NFC-e (model 65, layout 4.00). */
export async function buildConsumerInvoice(
  invoice: ConsumerInvoice,
  options: BuildOptions,
): Promise<BuiltInvoice> {
  validate(invoice);
  const state = stateInfo(invoice.issuer.address.state);
  const endpoints = consumerLookup(state.state, options.environment);
  const environmentCode = options.environment === "production" ? 1 : 2;
  const emissionType = 1;

  const issuedAt = formatDateTime(invoice.issuedAt, state.utcOffsetMinutes);
  const code = randomCode(invoice.number);
  const accessKey = buildAccessKey({
    stateCode: state.code,
    issuedAt,
    cnpj: invoice.issuer.cnpj,
    model: MODEL,
    series: invoice.series,
    number: invoice.number,
    emissionType,
    randomCode: code,
  });

  const lines = invoice.items.map(lineAmounts);
  const productsCents = sum(lines.map((line) => line.grossCents));
  const discountCents = sum(lines.map((line) => line.discountCents));
  const totalCents = productsCents - discountCents;
  const taxes = invoice.items.map((item, index) =>
    itemTaxes(item, lines[index].grossCents - lines[index].discountCents)
  );
  const taxTotal = (pick: (tax: ItemTaxes) => number) => sum(taxes.map(pick));
  const reform = invoice.items.map((item, index) => {
    const tax = taxes[index];
    const net = lines[index].grossCents - lines[index].discountCents;
    return itemIbsCbs(item.ibsCbs, net - tax.icmsCents - tax.pisCents - tax.cofinsCents, {
      document: "nfce",
      on: invoice.issuedAt,
    });
  });
  const homologation = environmentCode === 2;

  const infNFe = el(
    "infNFe",
    { Id: `NFe${accessKey}`, versao: LAYOUT_VERSION },
    el(
      "ide",
      el("cUF", state.code),
      el("cNF", code),
      el("natOp", invoice.operation ?? "VENDA"),
      el("mod", MODEL),
      el("serie", invoice.series),
      el("nNF", invoice.number),
      el("dhEmi", issuedAt),
      el("tpNF", 1),
      el("idDest", 1),
      el("cMunFG", invoice.issuer.address.cityCode),
      el("tpImp", 4),
      el("tpEmis", emissionType),
      el("cDV", accessKey[43]),
      el("tpAmb", environmentCode),
      el("finNFe", 1),
      el("indFinal", 1),
      el("indPres", 1),
      el("procEmi", 0),
      el("verProc", `${options.software.name} ${options.software.version}`.slice(0, 20)),
    ),
    issuerElement(invoice.issuer),
    invoice.buyer && buyerElement(invoice.buyer, homologation),
    invoice.items.map((item, index) =>
      itemElement(
        item,
        index,
        lines[index],
        taxes[index],
        reform[index],
        homologation && index === 0,
      )
    ),
    el(
      "total",
      el(
        "ICMSTot",
        ...[
          ["vBC", taxTotal((tax) => tax.icmsBaseCents)],
          ["vICMS", taxTotal((tax) => tax.icmsCents)],
          ["vICMSDeson", 0],
          ["vFCP", 0],
          ["vBCST", 0],
          ["vST", 0],
          ["vFCPST", 0],
          ["vFCPSTRet", 0],
          ["vProd", productsCents],
          ["vFrete", 0],
          ["vSeg", 0],
          ["vDesc", discountCents],
          ["vII", 0],
          ["vIPI", 0],
          ["vIPIDevol", 0],
          ["vPIS", taxTotal((tax) => tax.pisCents)],
          ["vCOFINS", taxTotal((tax) => tax.cofinsCents)],
          ["vOutro", 0],
          ["vNF", totalCents],
        ].map(([name, cents]) => el(name as string, money(cents as number))),
      ),
      ibsCbsTotal(reform),
    ),
    el("transp", el("modFrete", 9)),
    el(
      "pag",
      invoice.payments.map(paymentElement),
      invoice.changeCents ? el("vTroco", money(invoice.changeCents)) : null,
    ),
    invoice.additionalInfo && el("infAdic", el("infCpl", invoice.additionalInfo)),
    options.technicalContact && technicalContactElement(options.technicalContact),
  );

  const signature = await signElement(infNFe, NFE_NAMESPACE, options.certificate);
  const qrCode = await qrCodeUrl({
    baseUrl: endpoints.qrCodeUrl,
    accessKey,
    environmentCode,
    version: options.qrCodeVersion ?? 3,
    csc: options.csc,
  });

  const nfe = el(
    "NFe",
    { xmlns: NFE_NAMESPACE },
    infNFe,
    el("infNFeSupl", el("qrCode", qrCode), el("urlChave", endpoints.lookupUrl)),
    signature,
  );

  return {
    accessKey,
    xml: serialize(nfe),
    totalCents,
    qrCodeUrl: qrCode,
    lookupUrl: endpoints.lookupUrl,
    issuedAt,
  };
}

interface LineAmounts {
  readonly grossCents: number;
  readonly discountCents: number;
}

function lineAmounts(item: Item): LineAmounts {
  return {
    grossCents: Math.round(item.quantity * item.unitPriceCents),
    discountCents: item.discountCents ?? 0,
  };
}

function issuerElement(issuer: Issuer): XmlElement {
  return el(
    "emit",
    el("CNPJ", issuer.cnpj),
    el("xNome", issuer.legalName),
    opt("xFant", issuer.tradeName),
    addressElement("enderEmit", issuer.address),
    el("IE", issuer.stateRegistration),
    el("CRT", issuer.taxRegime),
    opt("tpRegimeIBSCBS", issuer.ibsCbsRegime),
  );
}

function addressElement(name: string, address: Address): XmlElement {
  return el(
    name,
    el("xLgr", address.street),
    el("nro", address.number),
    opt("xCpl", address.complement),
    el("xBairro", address.district),
    el("cMun", address.cityCode),
    el("xMun", address.cityName),
    el("UF", address.state),
    el("CEP", address.postalCode),
    el("cPais", "1058"),
    el("xPais", "BRASIL"),
    opt("fone", address.phone),
  );
}

function buyerElement(buyer: Buyer, homologation: boolean): XmlElement {
  return el(
    "dest",
    el(buyer.taxId.length === 11 ? "CPF" : "CNPJ", buyer.taxId),
    opt("xNome", homologation ? HOMOLOGATION_BUYER : buyer.name),
    el("indIEDest", 9),
  );
}

function itemElement(
  item: Item,
  index: number,
  amounts: LineAmounts,
  taxes: ItemTaxes,
  reform: ItemIbsCbs,
  homologationLabel: boolean,
): XmlElement {
  const gtin = item.gtin ?? "SEM GTIN";
  const quantity = item.quantity.toFixed(4);
  const unitPrice = money(item.unitPriceCents);
  return el(
    "det",
    { nItem: String(index + 1) },
    el(
      "prod",
      el("cProd", item.code),
      el("cEAN", gtin),
      el("xProd", homologationLabel ? HOMOLOGATION_TEXT : item.description),
      el("NCM", item.ncm),
      opt("CEST", item.cest),
      el("CFOP", item.cfop),
      el("uCom", item.unit),
      el("qCom", quantity),
      el("vUnCom", unitPrice),
      el("vProd", money(amounts.grossCents)),
      el("cEANTrib", gtin),
      el("uTrib", item.unit),
      el("qTrib", quantity),
      el("vUnTrib", unitPrice),
      amounts.discountCents > 0 && el("vDesc", money(amounts.discountCents)),
      el("indTot", 1),
      opt("cAtivSN", item.simplesActivity),
    ),
    el("imposto", ...taxes.elements, reform.element),
  );
}

/** Methods that require the `card` group (SEFAZ rule 391: cards and PIX). */
const CARD_METHODS = new Set(["03", "04", "17"]);

function paymentElement(payment: Payment): XmlElement {
  return el(
    "detPag",
    el("tPag", payment.method),
    payment.method === "99" && el("xPag", payment.description ?? "Outros"),
    el("vPag", money(payment.amountCents)),
    CARD_METHODS.has(payment.method) && el("card", el("tpIntegra", 2)),
  );
}

function technicalContactElement(contact: TechnicalContact): XmlElement {
  return el(
    "infRespTec",
    el("CNPJ", contact.cnpj),
    el("xContato", contact.name),
    el("email", contact.email),
    el("fone", contact.phone),
  );
}

function validate(invoice: ConsumerInvoice): void {
  if (invoice.items.length === 0) throw new Error("Invoice has no items");
  if (invoice.items.length > 990) throw new Error("Invoice exceeds 990 items");
  for (const item of invoice.items) {
    if (!/^\d{8}$/.test(item.ncm)) throw new Error(`Invalid NCM for item ${item.code}`);
    if (!/^\d{4}$/.test(item.cfop)) throw new Error(`Invalid CFOP for item ${item.code}`);
    if (!(item.quantity > 0)) throw new Error(`Invalid quantity for item ${item.code}`);
    if (item.cest !== undefined && !/^\d{7}$/.test(item.cest)) {
      throw new Error(`Invalid CEST for item ${item.code}`);
    }
    assertIcmsMatchesRegime(item.icms, invoice.issuer.taxRegime, item.code);
  }
  assertReformRegime(invoice.issuer, invoice.items);
  const total = sum(invoice.items.map((item) => {
    const { grossCents, discountCents } = lineAmounts(item);
    return grossCents - discountCents;
  }));
  const paid = sum(invoice.payments.map((payment) => payment.amountCents));
  if (paid - (invoice.changeCents ?? 0) !== total) {
    throw new Error(`Payments (${paid}) minus change do not match the total (${total})`);
  }
}

function sum(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0);
}
