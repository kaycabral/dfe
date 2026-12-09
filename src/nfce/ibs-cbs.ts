import { el, type XmlElement } from "../xml.ts";
import {
  assertClassification,
  type ClassificationDocument,
  taxSituation,
} from "./classification.ts";
import { money, percentOf } from "./taxes.ts";
import type { IbsCbs } from "./types.ts";

/**
 * Test-year rates (2026) set by LC 214/2025: CBS 0.9% and state IBS 0.1%.
 * They are informative and not charged; NT 2025.002 requires the group from
 * normal-regime issuers.
 */
export const IBS_CBS_RATES_2026 = { state: 0.1, city: 0, cbs: 0.9 } as const;

export interface ItemIbsCbs {
  readonly element: XmlElement | null;
  readonly baseCents: number;
  readonly stateCents: number;
  readonly cityCents: number;
  readonly cbsCents: number;
  readonly simplesIbsCents: number;
  readonly simplesCbsCents: number;
  readonly hasRegular: boolean;
  readonly hasSimples: boolean;
}

const EMPTY: ItemIbsCbs = {
  element: null,
  baseCents: 0,
  stateCents: 0,
  cityCents: 0,
  cbsCents: 0,
  simplesIbsCents: 0,
  simplesCbsCents: 0,
  hasRegular: false,
  hasSimples: false,
};

function rate(value: number): string {
  return value.toFixed(4);
}

/**
 * Builds the item `IBSCBS` group. `baseCents` is the item value without
 * ICMS, PIS and COFINS, as the transition rules exclude them from the base.
 */
export function itemIbsCbs(
  ibsCbs: IbsCbs | undefined,
  baseCents: number,
  context?: { readonly document: ClassificationDocument; readonly on: Date },
): ItemIbsCbs {
  if (!ibsCbs) return EMPTY;
  if (!/^\d{3}$/.test(ibsCbs.cst)) throw new Error(`Invalid IBS/CBS CST ${ibsCbs.cst}`);
  if (!/^\d{6}$/.test(ibsCbs.classification)) {
    throw new Error(`Invalid cClassTrib ${ibsCbs.classification}`);
  }
  const rates = ibsCbs.rates;
  const entry = context &&
    assertClassification(ibsCbs.cst, ibsCbs.classification, context.document, context.on);
  const situation = context && taxSituation(ibsCbs.cst);
  if (situation?.regular && !rates && !ibsCbs.simples) {
    throw new Error(`IBS/CBS CST ${ibsCbs.cst} requires rates (gIBSCBS)`);
  }
  if (situation && !situation.regular && rates) {
    throw new Error(`IBS/CBS CST ${ibsCbs.cst} does not take rates (gIBSCBS)`);
  }
  const reduce = situation?.reduction && entry;
  const ibsReduction = reduce ? entry.ibsReduction : 0;
  const cbsReduction = reduce ? entry.cbsReduction : 0;
  const effective = (value: number, reduction: number) =>
    Math.round(value * (100 - reduction) * 100) / 10000;
  const stateRate = rates ? effective(rates.state, ibsReduction) : 0;
  const cityRate = rates ? effective(rates.city, ibsReduction) : 0;
  const cbsRate = rates ? effective(rates.cbs, cbsReduction) : 0;
  const stateCents = percentOf(baseCents, stateRate);
  const cityCents = percentOf(baseCents, cityRate);
  const cbsCents = percentOf(baseCents, cbsRate);
  const red = (reduction: number, value: number) =>
    reduce && el("gRed", el("pRedAliq", rate(reduction)), el("pAliqEfet", rate(value)));
  const simples = ibsCbs.simples;
  const simplesIbsCents = simples?.ibsRate === undefined
    ? 0
    : percentOf(baseCents, simples.ibsRate);
  const simplesCbsCents = simples ? percentOf(baseCents, simples.cbsRate) : 0;

  const element = el(
    "IBSCBS",
    el("CST", ibsCbs.cst),
    el("cClassTrib", ibsCbs.classification),
    rates && el(
      "gIBSCBS",
      el("vBC", money(baseCents)),
      el(
        "gIBSUF",
        el("pIBSUF", rate(rates.state)),
        red(ibsReduction, stateRate),
        el("vIBSUF", money(stateCents)),
      ),
      el(
        "gIBSMun",
        el("pIBSMun", rate(rates.city)),
        red(ibsReduction, cityRate),
        el("vIBSMun", money(cityCents)),
      ),
      el("vIBS", money(stateCents + cityCents)),
      el(
        "gCBS",
        el("pCBS", rate(rates.cbs)),
        red(cbsReduction, cbsRate),
        el("vCBS", money(cbsCents)),
      ),
    ),
    simples && el(
      "gTribSN",
      simples.ibsRate !== undefined &&
        el("gIBSSN", el("pIBSSN", rate(simples.ibsRate)), el("vIBSSN", money(simplesIbsCents))),
      el("gCBSSN", el("pCBSSN", rate(simples.cbsRate)), el("vCBSSN", money(simplesCbsCents))),
    ),
  );
  return {
    element,
    baseCents: rates ? baseCents : 0,
    stateCents,
    cityCents,
    cbsCents,
    simplesIbsCents,
    simplesCbsCents,
    hasRegular: rates !== undefined,
    hasSimples: simples !== undefined,
  };
}

/** Builds `IBSCBSTot`, or null when no item carries the group. */
export function ibsCbsTotal(items: readonly ItemIbsCbs[]): XmlElement | null {
  if (!items.some((item) => item.element)) return null;
  const total = (pick: (item: ItemIbsCbs) => number) =>
    money(items.reduce((sum, item) => sum + pick(item), 0));
  const zero = money(0);
  const regular = items.some((item) => item.hasRegular);
  const simples = items.some((item) => item.hasSimples);
  return el(
    "IBSCBSTot",
    el("vBCIBSCBS", total((item) => item.baseCents)),
    regular && el(
      "gIBS",
      el(
        "gIBSUF",
        el("vDif", zero),
        el("vDevTrib", zero),
        el("vIBSUF", total((item) => item.stateCents)),
      ),
      el(
        "gIBSMun",
        el("vDif", zero),
        el("vDevTrib", zero),
        el("vIBSMun", total((item) => item.cityCents)),
      ),
      el("vIBS", total((item) => item.stateCents + item.cityCents)),
      el("vCredPres", zero),
      el("vCredPresCondSus", zero),
    ),
    regular && el(
      "gCBS",
      el("vDif", zero),
      el("vDevTrib", zero),
      el("vCBS", total((item) => item.cbsCents)),
      el("vCredPres", zero),
      el("vCredPresCondSus", zero),
    ),
    simples && el(
      "gTribSN",
      el("vIBSSN", total((item) => item.simplesIbsCents)),
      el("vCBSSN", total((item) => item.simplesCbsCents)),
    ),
  );
}

interface RegimeIssuer {
  readonly taxRegime: 1 | 2 | 3 | 4;
  readonly ibsCbsRegime?: 1 | 2 | 3 | 4;
}

interface RegimeItem {
  readonly code: string;
  readonly ibsCbs?: IbsCbs;
  readonly simplesActivity?: string;
}

/**
 * Filling rules per issuer regime (NT 2026.005, section 2.3): who reports
 * `tpRegimeIBSCBS`, `cAtivSN`, `gIBSCBS` and `gTribSN` (with or without `gIBSSN`).
 */
export function assertReformRegime(issuer: RegimeIssuer, items: readonly RegimeItem[]): void {
  const { taxRegime: crt, ibsCbsRegime: regime } = issuer;
  if (regime === 1 && crt !== 1 && crt !== 2) {
    throw new Error("tpRegimeIBSCBS 1 requires CRT 1 or 2");
  }
  if (regime !== undefined && regime !== 1 && crt !== 3) {
    throw new Error(`tpRegimeIBSCBS ${regime} requires CRT 3`);
  }
  const simplesLike = crt === 1 || crt === 2 || (crt === 3 && regime !== undefined && regime > 1);
  const withReform = items.some((item) => item.ibsCbs);
  const takesSimples = (crt === 1 && regime === undefined) ||
    (crt === 2 && regime === undefined) || (crt === 3 && (regime === 2 || regime === 3));
  const cbsOnly = crt === 2 || regime === 3;
  for (const item of items) {
    const group = item.ibsCbs;
    if (crt === 4 && group) throw new Error(`Item ${item.code}: MEI does not report IBSCBS`);
    if (item.simplesActivity && !simplesLike) {
      throw new Error(`Item ${item.code}: cAtivSN is only for Simples Nacional issuers`);
    }
    if (withReform && simplesLike && !item.simplesActivity) {
      throw new Error(`Item ${item.code}: cAtivSN is required (NT 2026.005)`);
    }
    if (!group?.simples) continue;
    if (!takesSimples) throw new Error(`Item ${item.code}: gTribSN not allowed for this regime`);
    if (cbsOnly && group.simples.ibsRate !== undefined) {
      throw new Error(`Item ${item.code}: gIBSSN not allowed for this regime`);
    }
  }
}
