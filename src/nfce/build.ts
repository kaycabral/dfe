import { buildAccessKey, isValidAccessKey, randomCode } from "../access-key.ts";
import type { Certificate } from "../certificate.ts";
import { formatDateTime } from "../datetime.ts";
import { hex, sha1, signElement } from "../signature.ts";
import { consumerLookup, stateInfo } from "../states.ts";
import { el, opt, serialize, textOf, type XmlElement } from "../xml.ts";
import { commercialAmounts, lineTotalCents } from "../line-total.ts";
import { qrCodeUrl, type QrCodeVersion } from "./qrcode.ts";
import { assertReformRegime, ibsCbsTotal, itemIbsCbs } from "./ibs-cbs.ts";
import {
  assertIcmsMatchesRegime,
  destinationIcmsGroup,
  type ItemTaxes,
  itemTaxes,
  money,
} from "./taxes.ts";
import type {
  Address,
  ConsumerInvoice,
  Contingency,
  CscToken,
  Environment,
  Invoice,
  Issuer,
  Item,
  Payment,
  Recipient,
  TechnicalContact,
} from "./types.ts";

export const NFE_NAMESPACE = "http://www.portalfiscal.inf.br/nfe";
const LAYOUT_VERSION = "4.00";
/** Mandatory texts in homologation: first item description and recipient name. */
const HOMOLOGATION_TEXT = "NOTA FISCAL EMITIDA EM AMBIENTE DE HOMOLOGACAO - SEM VALOR FISCAL";
const HOMOLOGATION_BUYER = "NF-E EMITIDA EM AMBIENTE DE HOMOLOGACAO - SEM VALOR FISCAL";

const EMISSION_TYPES: Readonly<Record<Contingency["type"], number>> = {
  "svc-an": 6,
  "svc-rs": 7,
  offline: 9,
};

export interface BuildOptions {
  readonly environment: Environment;
  readonly certificate: Certificate;
  readonly software: { readonly name: string; readonly version: string };
  readonly qrCodeVersion?: QrCodeVersion;
  /** Required for QR Code v2 and for offline contingency. */
  readonly csc?: CscToken;
  readonly technicalContact?: TechnicalContact;
  /** Emit in contingency (SVC for NF-e, offline for NFC-e). */
  readonly contingency?: Contingency;
}

export interface BuiltDocument {
  readonly accessKey: string;
  /** Signed `<NFe>` element, canonical XML. */
  readonly xml: string;
  readonly totalCents: number;
  readonly issuedAt: string;
  /** `tpEmis`: 1 normal, 6/7 SVC, 9 offline. */
  readonly emissionType: number;
}

export interface BuiltInvoice extends BuiltDocument {
  readonly qrCodeUrl: string;
  readonly lookupUrl: string;
}

interface Document {
  readonly model: 55 | 65;
  readonly issuer: Issuer;
  readonly recipient?: XmlElement;
  readonly recipientState?: string;
  readonly series: number;
  readonly number: number;
  readonly issuedAt: Date;
  readonly items: readonly Item[];
  readonly payments: readonly Payment[];
  readonly changeCents?: number;
  readonly operation?: string;
  readonly additionalInfo?: string;
  readonly direction: 0 | 1;
  readonly purpose: number;
  readonly references: readonly string[];
  readonly finalConsumer: boolean;
  readonly presence: number;
  readonly freightMode: number;
}

interface Assembled {
  readonly infNFe: XmlElement;
  readonly accessKey: string;
  readonly issuedAt: string;
  readonly totalCents: number;
  readonly emissionType: number;
  readonly environmentCode: 1 | 2;
}

/** Builds and signs an NFC-e (model 65, layout 4.00). */
export async function buildConsumerInvoice(
  invoice: ConsumerInvoice,
  options: BuildOptions,
): Promise<BuiltInvoice> {
  if (options.contingency && options.contingency.type !== "offline") {
    throw new Error("NFC-e contingency is offline only (tpEmis 9)");
  }
  const homologation = options.environment === "homologation";
  const document: Document = {
    ...invoice,
    model: 65,
    recipient: invoice.buyer &&
      el(
        "dest",
        el(invoice.buyer.taxId.length === 11 ? "CPF" : "CNPJ", invoice.buyer.taxId),
        opt("xNome", homologation ? HOMOLOGATION_BUYER : invoice.buyer.name),
        el("indIEDest", 9),
      ),
    direction: 1,
    purpose: 1,
    references: [],
    finalConsumer: true,
    presence: 1,
    freightMode: 9,
  };
  const assembled = assemble(document, options);
  const signature = await signElement(assembled.infNFe, NFE_NAMESPACE, options.certificate);
  const state = stateInfo(invoice.issuer.address.state);
  const lookup = consumerLookup(state.state, options.environment);
  const qrCode = options.contingency
    ? await offlineQrCode(assembled, lookup.qrCodeUrl, serialize(signature), options.csc)
    : await qrCodeUrl({
      baseUrl: lookup.qrCodeUrl,
      accessKey: assembled.accessKey,
      environmentCode: assembled.environmentCode,
      version: options.qrCodeVersion ?? 3,
      csc: options.csc,
    });
  const nfe = el(
    "NFe",
    { xmlns: NFE_NAMESPACE },
    assembled.infNFe,
    el("infNFeSupl", el("qrCode", qrCode), el("urlChave", lookup.lookupUrl)),
    signature,
  );
  return {
    accessKey: assembled.accessKey,
    xml: serialize(nfe),
    totalCents: assembled.totalCents,
    issuedAt: assembled.issuedAt,
    emissionType: assembled.emissionType,
    qrCodeUrl: qrCode,
    lookupUrl: lookup.lookupUrl,
  };
}

/** Builds and signs an NF-e (model 55, layout 4.00). */
export async function buildInvoice(
  invoice: Invoice,
  options: BuildOptions,
): Promise<BuiltDocument> {
  if (options.contingency?.type === "offline") {
    throw new Error("NF-e contingency uses SVC (svc-an or svc-rs)");
  }
  const homologation = options.environment === "homologation";
  validateRecipient(invoice.recipient);
  const document: Document = {
    ...invoice,
    model: 55,
    recipient: recipientElement(invoice.recipient, homologation),
    recipientState: invoice.recipient.address?.state,
    direction: invoice.direction === "in" ? 0 : 1,
    purpose: invoice.purpose ?? 1,
    references: invoice.references ?? [],
    finalConsumer: invoice.finalConsumer ?? false,
    presence: invoice.presence ?? 1,
    freightMode: invoice.freightMode ?? 9,
  };
  const assembled = assemble(document, options);
  const signature = await signElement(assembled.infNFe, NFE_NAMESPACE, options.certificate);
  const nfe = el("NFe", { xmlns: NFE_NAMESPACE }, assembled.infNFe, signature);
  return {
    accessKey: assembled.accessKey,
    xml: serialize(nfe),
    totalCents: assembled.totalCents,
    issuedAt: assembled.issuedAt,
    emissionType: assembled.emissionType,
  };
}

function assemble(document: Document, options: BuildOptions): Assembled {
  const contingency = options.contingency;
  if (contingency) validateContingency(contingency);
  const destination = document.model === 55 && document.recipientState &&
      document.recipientState !== document.issuer.address.state
    ? 2
    : 1;
  validate(document, destination);
  const state = stateInfo(document.issuer.address.state);
  const environmentCode = options.environment === "production" ? 1 : 2;
  const emissionType = contingency ? EMISSION_TYPES[contingency.type] : 1;

  const issuedAt = formatDateTime(document.issuedAt, state.utcOffsetMinutes);
  const code = randomCode(document.number);
  const accessKey = buildAccessKey({
    stateCode: state.code,
    issuedAt,
    cnpj: document.issuer.cnpj,
    model: document.model,
    series: document.series,
    number: document.number,
    emissionType,
    randomCode: code,
  });

  const lines = document.items.map(lineAmounts);
  const productsCents = sum(lines.map((line) => line.grossCents));
  const discountCents = sum(lines.map((line) => line.discountCents));
  const totalCents = productsCents - discountCents;
  const nets = lines.map((line) => line.grossCents - line.discountCents);
  const taxes = document.items.map((item, index) => itemTaxes(item, nets[index]));
  const difal = document.items.map((item, index) =>
    item.destinationIcms ? destinationIcmsGroup(item.destinationIcms, nets[index]) : null
  );
  const reform = document.items.map((item, index) => {
    const tax = taxes[index];
    return itemIbsCbs(item.ibsCbs, nets[index] - tax.icmsCents - tax.pisCents - tax.cofinsCents, {
      document: document.model === 55 ? "nfe" : "nfce",
      on: document.issuedAt,
    });
  });
  const taxTotal = (pick: (tax: ItemTaxes) => number) => sum(taxes.map(pick));
  const difalTotal = (pick: (group: NonNullable<(typeof difal)[number]>) => number) =>
    sum(difal.map((group) => (group ? pick(group) : 0)));
  const hasDifal = difal.some(Boolean);
  const homologation = environmentCode === 2;

  const infNFe = el(
    "infNFe",
    { Id: `NFe${accessKey}`, versao: LAYOUT_VERSION },
    el(
      "ide",
      el("cUF", state.code),
      el("cNF", code),
      el("natOp", document.operation ?? "VENDA"),
      el("mod", document.model),
      el("serie", document.series),
      el("nNF", document.number),
      el("dhEmi", issuedAt),
      el("tpNF", document.direction),
      el("idDest", destination),
      el("cMunFG", document.issuer.address.cityCode),
      el("tpImp", document.model === 55 ? 1 : 4),
      el("tpEmis", emissionType),
      el("cDV", accessKey[43]),
      el("tpAmb", environmentCode),
      el("finNFe", document.purpose),
      el("indFinal", document.finalConsumer ? 1 : 0),
      el("indPres", document.presence),
      el("procEmi", 0),
      el("verProc", `${options.software.name} ${options.software.version}`.slice(0, 20)),
      contingency && el("dhCont", formatDateTime(contingency.since, state.utcOffsetMinutes)),
      contingency && el("xJust", contingency.reason),
      document.references.map((key) => el("NFref", el("refNFe", key))),
    ),
    issuerElement(document.issuer),
    document.recipient,
    document.items.map((item, index) =>
      itemElement(
        item,
        index,
        lines[index],
        [...taxes[index].elements, difal[index]?.element ?? null, reform[index].element],
        homologation && index === 0,
      )
    ),
    el(
      "total",
      el(
        "ICMSTot",
        el("vBC", money(taxTotal((tax) => tax.icmsBaseCents))),
        el("vICMS", money(taxTotal((tax) => tax.icmsCents))),
        el("vICMSDeson", money(0)),
        hasDifal && el("vFCPUFDest", money(difalTotal((group) => group.fcpCents))),
        hasDifal && el("vICMSUFDest", money(difalTotal((group) => group.destinationCents))),
        hasDifal && el("vICMSUFRemet", money(0)),
        ...[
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
    el("transp", el("modFrete", document.freightMode)),
    el(
      "pag",
      document.payments.map(paymentElement),
      document.changeCents ? el("vTroco", money(document.changeCents)) : null,
    ),
    document.additionalInfo && el("infAdic", el("infCpl", document.additionalInfo)),
    options.technicalContact && technicalContactElement(options.technicalContact),
  );
  return { infNFe, accessKey, issuedAt, totalCents, emissionType, environmentCode };
}

/**
 * Offline QR Code v2 (NT 2015.002): `key|2|tpAmb|day|vNF|digVal|idCSC|hash`,
 * where digVal is the hex of the signature DigestValue text.
 */
async function offlineQrCode(
  assembled: Assembled,
  baseUrl: string,
  signature: string,
  csc: CscToken | undefined,
): Promise<string> {
  if (!csc) throw new Error("Offline contingency requires a CSC token (QR Code v2)");
  const digest = textOf(signature, "DigestValue") ?? "";
  const digestHex = hex(new TextEncoder().encode(digest).buffer);
  const day = assembled.issuedAt.slice(8, 10);
  const params = [
    assembled.accessKey,
    2,
    assembled.environmentCode,
    day,
    money(assembled.totalCents),
    digestHex,
    Number(csc.id),
  ].join("|");
  const hash = hex(await sha1(params + csc.secret)).toUpperCase();
  return `${baseUrl}?p=${params}|${hash}`;
}

interface LineAmounts {
  readonly grossCents: number;
  readonly discountCents: number;
}

function lineAmounts(item: Item): LineAmounts {
  return {
    grossCents: item.totalCents ?? lineTotalCents(item.quantity, item.unitPriceCents),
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

function recipientIndicator(recipient: Recipient): 1 | 2 | 9 {
  return recipient.stateRegistrationIndicator ?? (recipient.stateRegistration ? 1 : 9);
}

function recipientElement(recipient: Recipient, homologation: boolean): XmlElement {
  const indicator = recipientIndicator(recipient);
  return el(
    "dest",
    el(recipient.taxId.length === 11 ? "CPF" : "CNPJ", recipient.taxId),
    el("xNome", homologation ? HOMOLOGATION_BUYER : recipient.name),
    recipient.address && addressElement("enderDest", recipient.address),
    el("indIEDest", indicator),
    indicator === 1 && el("IE", recipient.stateRegistration ?? ""),
    opt("email", recipient.email),
  );
}

function validateRecipient(recipient: Recipient): void {
  if (!/^(\d{11}|\d{14})$/.test(recipient.taxId)) {
    throw new Error("Recipient tax id must be a CPF (11) or CNPJ (14) digits");
  }
  const indicator = recipientIndicator(recipient);
  if (indicator === 1 && !recipient.stateRegistration) {
    throw new Error("Recipient indIEDest 1 requires a state registration");
  }
  if (indicator !== 1 && recipient.stateRegistration) {
    throw new Error(`Recipient indIEDest ${indicator} must not carry a state registration`);
  }
}

function validateContingency(contingency: Contingency): void {
  const length = contingency.reason.trim().length;
  if (length < 15 || length > 256) {
    throw new Error("Contingency reason (xJust) must have 15 to 256 characters");
  }
}

function itemElement(
  item: Item,
  index: number,
  amounts: LineAmounts,
  taxes: readonly (XmlElement | null)[],
  homologationLabel: boolean,
): XmlElement {
  const gtin = item.gtin ?? "SEM GTIN";
  const { quantity, unitPrice } = commercialAmounts(item);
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
      el("cEANTrib", item.taxUnit?.gtin ?? gtin),
      el("uTrib", item.taxUnit?.unit ?? item.unit),
      el("qTrib", item.taxUnit ? item.taxUnit.quantity.toFixed(4) : quantity),
      el(
        "vUnTrib",
        item.taxUnit ? (amounts.grossCents / 100 / item.taxUnit.quantity).toFixed(10) : unitPrice,
      ),
      amounts.discountCents > 0 && el("vDesc", money(amounts.discountCents)),
      el("indTot", 1),
      opt("cAtivSN", item.simplesActivity),
    ),
    el("imposto", ...taxes),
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

/** First CFOP digit by direction and destination: 5/6 out, 1/2 in. */
function expectedCfopDigit(direction: 0 | 1, destination: 1 | 2): string {
  if (direction === 1) return destination === 1 ? "5" : "6";
  return destination === 1 ? "1" : "2";
}

function validate(document: Document, destination: 1 | 2): void {
  if (document.items.length === 0) throw new Error("Invoice has no items");
  if (document.items.length > 990) throw new Error("Invoice exceeds 990 items");
  const cfopDigit = expectedCfopDigit(document.direction, destination);
  for (const item of document.items) {
    if (!/^\d{8}$/.test(item.ncm)) throw new Error(`Invalid NCM for item ${item.code}`);
    if (!/^\d{4}$/.test(item.cfop)) throw new Error(`Invalid CFOP for item ${item.code}`);
    if (item.cfop[0] !== cfopDigit) {
      throw new Error(`Item ${item.code}: CFOP ${item.cfop} must start with ${cfopDigit} here`);
    }
    if (!(item.quantity > 0)) throw new Error(`Invalid quantity for item ${item.code}`);
    if (item.taxUnit && !(item.taxUnit.quantity > 0)) {
      throw new Error(`Invalid taxable quantity for item ${item.code}`);
    }
    if (item.gtin?.startsWith("2")) {
      throw new Error(
        `Item ${item.code}: in-store codes (prefix 2) are not GTINs; leave gtin empty`,
      );
    }
    if (item.cest !== undefined && !/^\d{7}$/.test(item.cest)) {
      throw new Error(`Invalid CEST for item ${item.code}`);
    }
    if (item.destinationIcms && destination !== 2) {
      throw new Error(`Item ${item.code}: DIFAL (ICMSUFDest) only on interstate operations`);
    }
    assertIcmsMatchesRegime(item.icms, document.issuer.taxRegime, item.code);
  }
  for (const key of document.references) {
    if (!isValidAccessKey(key)) throw new Error(`Invalid referenced access key ${key}`);
  }
  if (document.purpose === 4 && document.references.length === 0) {
    throw new Error("A return of goods (finNFe 4) must reference the original document");
  }
  assertReformRegime(document.issuer, document.items);
  if (document.purpose === 3 || document.purpose === 4) {
    const noPayment = document.payments.length === 1 && document.payments[0].method === "90" &&
      document.payments[0].amountCents === 0;
    if (!noPayment) throw new Error(`finNFe ${document.purpose} requires a single tPag 90 of 0`);
    return;
  }
  const total = sum(document.items.map((item) => {
    const { grossCents, discountCents } = lineAmounts(item);
    return grossCents - discountCents;
  }));
  const paid = sum(document.payments.map((payment) => payment.amountCents));
  if (paid - (document.changeCents ?? 0) !== total) {
    throw new Error(`Payments (${paid}) minus change do not match the total (${total})`);
  }
}

function sum(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0);
}
