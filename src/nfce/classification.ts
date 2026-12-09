import { CLASSIFICATION_DATA, CLASSIFICATION_TABLE_VERSION } from "./classification-data.ts";

export { CLASSIFICATION_TABLE_VERSION };

/** Document where a classification may be used. */
export type ClassificationDocument = "nfe" | "nfce" | "nfse";

export interface TaxSituation {
  /** CST-IBS/CBS, 3 digits. */
  readonly cst: string;
  readonly description: string;
  /** Whether `gIBSCBS` (rates and amounts) is required. */
  readonly regular: boolean;
  /** Whether `gIBSCBSMono` (monophasic fuels) applies. */
  readonly monophasic: boolean;
  /** Whether the rate reduction group `gRed` is required. */
  readonly reduction: boolean;
  /** Whether the deferral group `gDif` applies. */
  readonly deferral: boolean;
}

export interface Classification {
  /** `cClassTrib`, 6 digits; the first 3 are the CST. */
  readonly code: string;
  readonly cst: string;
  readonly name: string;
  readonly rateType: string;
  /** Rate reductions in percent (`pRedIBS`, `pRedCBS`). */
  readonly ibsReduction: number;
  readonly cbsReduction: number;
  readonly regularGroup: boolean;
  readonly presumedCredit: boolean;
  readonly nfe: boolean;
  readonly nfce: boolean;
  readonly nfse: boolean;
  /** ISO dates (`dIniVig`, `dFimVig`). */
  readonly validFrom: string | null;
  readonly validTo: string | null;
}

export const TAX_SITUATIONS: readonly TaxSituation[] = CLASSIFICATION_DATA.csts;
export const CLASSIFICATIONS: readonly Classification[] = CLASSIFICATION_DATA.classifications;

const BY_CST = new Map(TAX_SITUATIONS.map((situation) => [situation.cst, situation]));
const BY_CODE = new Map(CLASSIFICATIONS.map((entry) => [entry.code, entry]));

export function taxSituation(cst: string): TaxSituation | undefined {
  return BY_CST.get(cst);
}

export function classification(code: string): Classification | undefined {
  return BY_CODE.get(code);
}

function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Classifications allowed in `document` and in force on `on`. */
export function classificationsFor(
  document: ClassificationDocument,
  on: Date = new Date(),
): Classification[] {
  const day = isoDate(on);
  return CLASSIFICATIONS.filter((entry) =>
    entry[document] && (!entry.validFrom || entry.validFrom <= day) &&
    (!entry.validTo || entry.validTo >= day)
  );
}

export class ClassificationError extends Error {
  override name = "ClassificationError";
}

/**
 * Checks a CST + cClassTrib pair against the official table (rejection 1024
 * for mismatches): known codes, matching prefix, allowed document and validity.
 */
export function assertClassification(
  cst: string,
  code: string,
  document: ClassificationDocument,
  on: Date,
): Classification {
  const entry = classification(code);
  if (!entry) throw new ClassificationError(`Unknown cClassTrib ${code}`);
  if (!taxSituation(cst)) throw new ClassificationError(`Unknown IBS/CBS CST ${cst}`);
  if (entry.cst !== cst) {
    throw new ClassificationError(`cClassTrib ${code} does not belong to CST ${cst}`);
  }
  if (!entry[document]) {
    throw new ClassificationError(`cClassTrib ${code} is not allowed in ${document}`);
  }
  const day = isoDate(on);
  if ((entry.validFrom && entry.validFrom > day) || (entry.validTo && entry.validTo < day)) {
    throw new ClassificationError(`cClassTrib ${code} is not in force on ${day}`);
  }
  return entry;
}
