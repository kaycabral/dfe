/** Decimal places of `qCom`, the finest quantity the XML carries. */
const QUANTITY_SCALE = 10_000;

/**
 * Line total in cents (`vProd`), rounding half a cent up.
 *
 * The quantity is scaled to an integer first: `0.018 * 1750` is
 * `31.499999999999996` in floating point and would lose the cent.
 */
export function lineTotalCents(quantity: number, unitPriceCents: number): number {
  return Math.round((Math.round(quantity * QUANTITY_SCALE) * unitPriceCents) / QUANTITY_SCALE);
}
