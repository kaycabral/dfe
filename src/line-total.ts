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

/**
 * `qCom` and `vUnCom` of a line. A fixed total sets the quantity to the finest
 * weight that yields it at the unit price; when four decimals are too coarse for
 * that (expensive goods), the unit price absorbs the rest with ten decimals.
 */
export function commercialAmounts(
  item: {
    readonly quantity: number;
    readonly unitPriceCents: number;
    readonly totalCents?: number;
  },
): { quantity: string; unitPrice: string } {
  const listed = (item.unitPriceCents / 100).toFixed(2);
  if (item.totalCents === undefined || item.unitPriceCents <= 0) {
    return { quantity: item.quantity.toFixed(4), unitPrice: listed };
  }
  const units = Math.max(1, Math.round((item.totalCents * QUANTITY_SCALE) / item.unitPriceCents));
  const quantity = (units / QUANTITY_SCALE).toFixed(4);
  const exact = lineTotalCents(units / QUANTITY_SCALE, item.unitPriceCents) === item.totalCents;
  return {
    quantity,
    unitPrice: exact ? listed : ((item.totalCents * QUANTITY_SCALE) / units / 100).toFixed(10),
  };
}
