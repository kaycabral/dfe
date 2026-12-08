/**
 * Input model of a consumer invoice (NFC-e, model 65).
 *
 * Money is always an integer number of cents and quantities are decimal
 * numbers with up to 4 places, so totals never suffer from float drift.
 * Field names are English; fiscal codes keep their official names.
 */

export type Environment = "production" | "homologation";

/** `CRT`: 1 Simples Nacional, 2 Simples (excess revenue), 3 normal, 4 MEI. */
export type TaxRegime = 1 | 2 | 3 | 4;

export interface Address {
  readonly street: string;
  readonly number: string;
  readonly complement?: string;
  readonly district: string;
  /** IBGE city code (7 digits). */
  readonly cityCode: string;
  readonly cityName: string;
  /** Two-letter state, e.g. "AM". */
  readonly state: string;
  /** CEP, 8 digits. */
  readonly postalCode: string;
  readonly phone?: string;
}

export interface Issuer {
  /** CNPJ, digits only. */
  readonly cnpj: string;
  readonly legalName: string;
  readonly tradeName?: string;
  /** Inscrição Estadual, digits only. */
  readonly stateRegistration: string;
  readonly taxRegime: TaxRegime;
  readonly address: Address;
}

export interface Buyer {
  /** CPF (11 digits) or CNPJ (14 digits). */
  readonly taxId: string;
  readonly name?: string;
}

/** ICMS for Simples Nacional issuers (`ICMSSN102`: CSOSN 102, 103, 300, 400). */
export interface IcmsSimples {
  readonly csosn: "102" | "103" | "300" | "400";
}

/** PIS/COFINS treatment, by CST. Simples Nacional issuers usually use "49" or "99". */
export interface PisCofins {
  readonly cst: string;
}

export interface Item {
  /** Merchant SKU / internal code. */
  readonly code: string;
  readonly description: string;
  /** GTIN (EAN) when the product has one. */
  readonly gtin?: string;
  /** NCM, 8 digits. */
  readonly ncm: string;
  readonly cest?: string;
  /** CFOP, e.g. "5102". */
  readonly cfop: string;
  /** Commercial unit, e.g. "UN", "KG", "M". */
  readonly unit: string;
  /** Up to 4 decimal places. */
  readonly quantity: number;
  readonly unitPriceCents: number;
  readonly discountCents?: number;
  readonly icms: IcmsSimples;
  readonly pis: PisCofins;
  readonly cofins: PisCofins;
}

/**
 * `tPag` codes: 01 cash, 03 credit card, 04 debit card, 05 store credit,
 * 10 food voucher, 11 meal voucher, 15 boleto, 17 Pix (dynamic),
 * 20 Pix (static), 90 no payment, 99 other.
 */
export type PaymentMethod =
  | "01"
  | "02"
  | "03"
  | "04"
  | "05"
  | "10"
  | "11"
  | "12"
  | "13"
  | "15"
  | "16"
  | "17"
  | "18"
  | "19"
  | "20"
  | "90"
  | "99";

export interface Payment {
  readonly method: PaymentMethod;
  readonly amountCents: number;
  /** Required by the layout when method is "99". */
  readonly description?: string;
}

/** Software house identification (`infRespTec`). */
export interface TechnicalContact {
  readonly cnpj: string;
  readonly name: string;
  readonly email: string;
  readonly phone: string;
}

export interface ConsumerInvoice {
  readonly issuer: Issuer;
  readonly buyer?: Buyer;
  readonly series: number;
  readonly number: number;
  readonly issuedAt: Date;
  readonly items: readonly Item[];
  readonly payments: readonly Payment[];
  /** Change returned to the customer (`vTroco`). */
  readonly changeCents?: number;
  /** Operation nature (`natOp`). Defaults to "VENDA". */
  readonly operation?: string;
  /** Free text printed on the DANFE (`infCpl`). */
  readonly additionalInfo?: string;
}

export interface CscToken {
  /** CSC id (`idToken`), as registered at the SEFAZ. */
  readonly id: string;
  readonly secret: string;
}
