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
  /**
   * `tpRegimeIBSCBS` (NT 2026.005): 1 Simples (CRT 1/2) opting for the regular
   * IBS/CBS regime; 2-4 normal regime (CRT 3) with a pending Simples option.
   */
  readonly ibsCbsRegime?: 1 | 2 | 3 | 4;
  readonly address: Address;
}

export interface Buyer {
  /** CPF (11 digits) or CNPJ (14 digits). */
  readonly taxId: string;
  readonly name?: string;
}

/** Merchandise origin (`orig`): 0 domestic, 1-8 imported or import content. */
export type Origin = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

/** ICMS-ST already withheld earlier in the chain (CSOSN 500 / CST 60). */
export interface RetainedSt {
  /** `vBCSTRet`. */
  readonly baseCents: number;
  /** `pST`, final consumer rate including FCP, in percent. */
  readonly rate: number;
  /** `vICMSSubstituto`: the substitute's own ICMS. */
  readonly substituteCents?: number;
  /** `vICMSSTRet`. */
  readonly amountCents: number;
}

/** Rates are percentages with up to 4 decimals (18 means 18%). */
interface IcmsBase {
  readonly origin?: Origin;
}

/** Simples Nacional / MEI (CRT 1 or 4), no credit: CSOSN 102, 103, 300, 400. */
export interface IcmsSimples extends IcmsBase {
  readonly csosn: "102" | "103" | "300" | "400";
}

/** Simples Nacional with ICMS credit for the buyer (CSOSN 101). */
export interface IcmsSimplesCredit extends IcmsBase {
  readonly csosn: "101";
  readonly creditRate: number;
}

/** Simples Nacional, ICMS-ST withheld earlier (CSOSN 500). */
export interface IcmsSimplesRetained extends IcmsBase {
  readonly csosn: "500";
  readonly retained?: RetainedSt;
}

/** Simples Nacional, other (CSOSN 900), optionally with own ICMS. */
export interface IcmsSimplesOther extends IcmsBase {
  readonly csosn: "900";
  readonly rate?: number;
  readonly baseReduction?: number;
}

/** Normal regime (CRT 2 or 3), fully taxed (CST 00). */
export interface IcmsTaxed extends IcmsBase {
  readonly cst: "00";
  readonly rate: number;
}

/** Normal regime with base reduction (CST 20); `baseReduction` in percent. */
export interface IcmsReduced extends IcmsBase {
  readonly cst: "20";
  readonly rate: number;
  readonly baseReduction: number;
}

/** Normal regime exempt (40), not taxed (41) or suspended (50). */
export interface IcmsExempt extends IcmsBase {
  readonly cst: "40" | "41" | "50";
}

/** Normal regime, ICMS-ST withheld earlier (CST 60). */
export interface IcmsRetained extends IcmsBase {
  readonly cst: "60";
  readonly retained?: RetainedSt;
}

/** Normal regime, other (CST 90), optionally with own ICMS. */
export interface IcmsOther extends IcmsBase {
  readonly cst: "90";
  readonly rate?: number;
  readonly baseReduction?: number;
}

export type Icms =
  | IcmsSimples
  | IcmsSimplesCredit
  | IcmsSimplesRetained
  | IcmsSimplesOther
  | IcmsTaxed
  | IcmsReduced
  | IcmsExempt
  | IcmsRetained
  | IcmsOther;

/** IBS, CBS and Simples Nacional rates of an item, in percent. */
export interface IbsCbsRates {
  /** `pIBSUF`. */
  readonly state: number;
  /** `pIBSMun`. */
  readonly city: number;
  /** `pCBS`. */
  readonly cbs: number;
}

/**
 * Tax reform group (`IBSCBS`, NT 2025.002). `cst` and `classification`
 * (`cClassTrib`) come from the official classification table and must agree
 * (rejection 1024).
 */
export interface IbsCbs {
  /** 3 digits, e.g. "000" for full taxation. */
  readonly cst: string;
  /** `cClassTrib`, 6 digits, e.g. "000001". */
  readonly classification: string;
  /** Regular regime rates (`gIBSCBS`). Omit for CSTs without the group. */
  readonly rates?: IbsCbsRates;
  /** Simples Nacional amounts (`gTribSN`, NT 2026.005). */
  readonly simples?: { readonly ibsRate?: number; readonly cbsRate: number };
}

/**
 * PIS/COFINS by CST: 01/02 taxed at `rate` percent of the item value,
 * 04-09 not taxed, 49-99 other (zero unless `rate` is given).
 */
export interface PisCofins {
  readonly cst: string;
  readonly rate?: number;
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
  /**
   * Line total (`vProd`) when the seller fixes it instead of quantity x price,
   * e.g. the price printed on a scale label. `qCom` is then derived from it, so
   * the document stays consistent (SEFAZ rule 629).
   */
  readonly totalCents?: number;
  readonly discountCents?: number;
  /**
   * Taxable unit (`uTrib`/`qTrib`) when it differs from the commercial one,
   * e.g. a box of 12 sold as "CX" but taxed per "UN".
   */
  readonly taxUnit?: {
    readonly unit: string;
    /** Up to 4 decimal places. */
    readonly quantity: number;
    /** GTIN of the taxable unit, when different. */
    readonly gtin?: string;
  };
  readonly icms: Icms;
  readonly pis: PisCofins;
  readonly cofins: PisCofins;
  readonly ibsCbs?: IbsCbs;
  /**
   * `cAtivSN` (NT 2026.005), Simples Nacional activity: 01-04 per annex,
   * 90 non-taxable. Only for Simples issuers or pending options.
   */
  readonly simplesActivity?: "01" | "02" | "03" | "04" | "90";
  /** DIFAL on interstate sales to non-contributors (NF-e). */
  readonly destinationIcms?: DestinationIcms;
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

/** Recipient of an NF-e (model 55). */
export interface Recipient {
  /** CPF (11 digits) or CNPJ (14 digits). */
  readonly taxId: string;
  readonly name: string;
  readonly address?: Address;
  /**
   * `indIEDest`: 1 ICMS contributor (requires `stateRegistration`),
   * 2 exempt contributor, 9 non-contributor. Defaults to 1 with a
   * registration, 9 otherwise.
   */
  readonly stateRegistrationIndicator?: 1 | 2 | 9;
  readonly stateRegistration?: string;
  readonly email?: string;
}

/**
 * ICMS due to the destination state (DIFAL, `ICMSUFDest`) on interstate
 * sales to non-contributor final consumers. Rates in percent.
 */
export interface DestinationIcms {
  /** `pICMSUFDest`: internal rate of the destination state. */
  readonly internalRate: number;
  /** `pICMSInter`: 4 (imported), 7 or 12. */
  readonly interstateRate: 4 | 7 | 12;
  /** `pFCPUFDest`: poverty fund rate of the destination state. */
  readonly fcpRate?: number;
  /** `vBCUFDest`; defaults to the item net value. */
  readonly baseCents?: number;
}

/** NF-e purpose (`finNFe`): 1 normal, 2 complementary, 3 adjustment, 4 return of goods. */
export type Purpose = 1 | 2 | 3 | 4;

/** Business invoice (NF-e, model 55). */
export interface Invoice {
  readonly issuer: Issuer;
  readonly recipient: Recipient;
  readonly series: number;
  readonly number: number;
  readonly issuedAt: Date;
  readonly items: readonly Item[];
  readonly payments: readonly Payment[];
  readonly changeCents?: number;
  /** `natOp`. Defaults to "VENDA". */
  readonly operation?: string;
  readonly additionalInfo?: string;
  /** `tpNF`: "out" (default) for sales, "in" for goods coming back, e.g. returns. */
  readonly direction?: "out" | "in";
  readonly purpose?: Purpose;
  /** Access keys of referenced documents (`refNFe`), e.g. the sale being returned. */
  readonly references?: readonly string[];
  /** `indFinal`. Defaults to false. */
  readonly finalConsumer?: boolean;
  /** `indPres`: 1 in person (default), 2 internet, 3 phone, 4 delivery, 9 other, 0 n/a. */
  readonly presence?: 0 | 1 | 2 | 3 | 4 | 5 | 9;
  /** `modFrete`: 0 issuer, 1 recipient, 2 third party, 9 no freight (default). */
  readonly freightMode?: 0 | 1 | 2 | 3 | 4 | 9;
}

/**
 * Contingency emission: `svc-an` / `svc-rs` (NF-e, tpEmis 6/7) or
 * `offline` (NFC-e, tpEmis 9).
 */
export interface Contingency {
  readonly type: "svc-an" | "svc-rs" | "offline";
  /** `dhCont`: when the contingency started. */
  readonly since: Date;
  /** `xJust`: 15 to 256 characters. */
  readonly reason: string;
}

export interface CscToken {
  /** CSC id (`idToken`), as registered at the SEFAZ. */
  readonly id: string;
  readonly secret: string;
}
