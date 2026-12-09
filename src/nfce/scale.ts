export interface ScaleLabelLayout {
  /** Digits of the product code after the leading "2" (4 to 6). */
  readonly codeLength: 4 | 5 | 6;
  /** What the 5-digit value carries: total price in cents or weight in grams. */
  readonly value: "price" | "weight";
}

export interface ScaleLabel {
  readonly productCode: string;
  readonly priceCents?: number;
  readonly weightKg?: number;
}

function ean13CheckDigit(first12: string): number {
  const sum = [...first12].reduce(
    (total, digit, index) => total + Number(digit) * (index % 2 === 0 ? 1 : 3),
    0,
  );
  return (10 - (sum % 10)) % 10;
}

/**
 * Reads an in-store scale label (EAN-13 starting with "2"): `2`, product code,
 * filler zeros, 5-digit price or weight, check digit. The product code is not a
 * GTIN, so the item goes out with `cEAN` "SEM GTIN".
 */
export function parseScaleLabel(barcode: string, layout: ScaleLabelLayout): ScaleLabel | null {
  if (!/^2\d{12}$/.test(barcode)) return null;
  if (ean13CheckDigit(barcode.slice(0, 12)) !== Number(barcode[12])) return null;
  const productCode = barcode.slice(1, 1 + layout.codeLength);
  const value = Number(barcode.slice(7, 12));
  return layout.value === "price"
    ? { productCode, priceCents: value }
    : { productCode, weightKg: value / 1000 };
}

/**
 * Quantity (kg, 3 decimals) for a weighed item priced per kg when the label
 * carries only the total price.
 */
export function weightFromPrice(totalCents: number, pricePerKgCents: number): number {
  if (!(pricePerKgCents > 0)) throw new RangeError("Price per kg must be positive");
  return Math.round((totalCents / pricePerKgCents) * 1000) / 1000;
}
