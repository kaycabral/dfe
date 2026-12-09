import { el, type XmlElement } from "../xml.ts";
import type { Icms, PisCofins, RetainedSt, TaxRegime } from "./types.ts";

/** Tax amounts of one item, summed into `ICMSTot`. */
export interface ItemTaxes {
  readonly icmsBaseCents: number;
  readonly icmsCents: number;
  readonly pisCents: number;
  readonly cofinsCents: number;
  readonly elements: readonly XmlElement[];
}

/** Value of `rate` percent of `baseCents`, rounded half up; rates have up to 4 decimals. */
export function percentOf(baseCents: number, rate: number): number {
  return Math.round((baseCents * Math.round(rate * 10000)) / 1_000_000);
}

export function money(cents: number): string {
  return (cents / 100).toFixed(2);
}

function rate(value: number): string {
  return value.toFixed(4);
}

const SIMPLES_REGIMES: ReadonlySet<TaxRegime> = new Set([1, 4]);

/** CRT 1 (Simples) and 4 (MEI) use CSOSN; CRT 2 and 3 use CST (SEFAZ rules 590/591). */
export function assertIcmsMatchesRegime(icms: Icms, regime: TaxRegime, item: string): void {
  const simples = SIMPLES_REGIMES.has(regime);
  if ("csosn" in icms && !simples) {
    throw new Error(`Item ${item}: CSOSN requires a Simples Nacional or MEI issuer (CRT 1 or 4)`);
  }
  if ("cst" in icms && simples) {
    throw new Error(`Item ${item}: ICMS CST requires a normal regime issuer (CRT 2 or 3)`);
  }
}

function retainedElements(retained: RetainedSt | undefined): XmlElement[] {
  if (!retained) return [];
  const elements = [
    el("vBCSTRet", money(retained.baseCents)),
    el("pST", rate(retained.rate)),
  ];
  if (retained.substituteCents !== undefined) {
    elements.push(el("vICMSSubstituto", money(retained.substituteCents)));
  }
  elements.push(el("vICMSSTRet", money(retained.amountCents)));
  return elements;
}

interface IcmsResult {
  readonly element: XmlElement;
  readonly baseCents: number;
  readonly amountCents: number;
}

function ownIcms(
  group: string,
  head: XmlElement[],
  netCents: number,
  icmsRate: number,
  baseReduction: number | undefined,
): IcmsResult {
  const baseCents = baseReduction === undefined
    ? netCents
    : netCents - percentOf(netCents, baseReduction);
  const amountCents = percentOf(baseCents, icmsRate);
  const element = el(
    group,
    ...head,
    el("modBC", 3),
    baseReduction !== undefined && group === "ICMS20" && el("pRedBC", rate(baseReduction)),
    el("vBC", money(baseCents)),
    baseReduction !== undefined && group !== "ICMS20" && el("pRedBC", rate(baseReduction)),
    el("pICMS", rate(icmsRate)),
    el("vICMS", money(amountCents)),
  );
  return { element, baseCents, amountCents };
}

const NONE = { baseCents: 0, amountCents: 0 };

function icmsGroup(icms: Icms, netCents: number): IcmsResult {
  const orig = el("orig", icms.origin ?? 0);
  if ("csosn" in icms) {
    const head = [orig, el("CSOSN", icms.csosn)];
    switch (icms.csosn) {
      case "101":
        return {
          ...NONE,
          element: el(
            "ICMSSN101",
            ...head,
            el("pCredSN", rate(icms.creditRate)),
            el("vCredICMSSN", money(percentOf(netCents, icms.creditRate))),
          ),
        };
      case "500":
        return { ...NONE, element: el("ICMSSN500", ...head, ...retainedElements(icms.retained)) };
      case "900": {
        if (icms.rate === undefined) return { ...NONE, element: el("ICMSSN900", ...head) };
        return ownIcms("ICMSSN900", head, netCents, icms.rate, icms.baseReduction);
      }
      default:
        return { ...NONE, element: el("ICMSSN102", ...head) };
    }
  }
  const head = [orig, el("CST", icms.cst)];
  switch (icms.cst) {
    case "00":
      return ownIcms("ICMS00", head, netCents, icms.rate, undefined);
    case "20":
      return ownIcms("ICMS20", head, netCents, icms.rate, icms.baseReduction);
    case "60":
      return { ...NONE, element: el("ICMS60", ...head, ...retainedElements(icms.retained)) };
    case "90":
      return icms.rate === undefined
        ? { ...NONE, element: el("ICMS90", ...head) }
        : ownIcms("ICMS90", head, netCents, icms.rate, icms.baseReduction);
    default:
      return { ...NONE, element: el("ICMS40", ...head) };
  }
}

const NON_TAXED_CST = new Set(["04", "05", "06", "07", "08", "09"]);
const RATED_CST = new Set(["01", "02"]);

function pisCofinsGroup(
  tax: "PIS" | "COFINS",
  { cst, rate: taxRate }: PisCofins,
  netCents: number,
): { element: XmlElement; amountCents: number } {
  if (NON_TAXED_CST.has(cst)) {
    return { element: el(tax, el(`${tax}NT`, el("CST", cst))), amountCents: 0 };
  }
  const rated = RATED_CST.has(cst);
  if (!rated && !(Number(cst) >= 49 && Number(cst) <= 99)) {
    throw new Error(`${tax} CST ${cst} is not supported`);
  }
  if (rated && taxRate === undefined) throw new Error(`${tax} CST ${cst} requires a rate`);
  const applied = taxRate ?? 0;
  const baseCents = taxRate === undefined ? 0 : netCents;
  const amountCents = percentOf(baseCents, applied);
  const element = el(
    tax,
    el(
      rated ? `${tax}Aliq` : `${tax}Outr`,
      el("CST", cst),
      el("vBC", money(baseCents)),
      el(`p${tax}`, rate(applied)),
      el(`v${tax}`, money(amountCents)),
    ),
  );
  return { element, amountCents };
}

/** Builds the `imposto` children of an item whose net value is `netCents`. */
export function itemTaxes(
  item: { icms: Icms; pis: PisCofins; cofins: PisCofins },
  netCents: number,
): ItemTaxes {
  const icms = icmsGroup(item.icms, netCents);
  const pis = pisCofinsGroup("PIS", item.pis, netCents);
  const cofins = pisCofinsGroup("COFINS", item.cofins, netCents);
  return {
    icmsBaseCents: icms.baseCents,
    icmsCents: icms.amountCents,
    pisCents: pis.amountCents,
    cofinsCents: cofins.amountCents,
    elements: [el("ICMS", icms.element), pis.element, cofins.element],
  };
}
