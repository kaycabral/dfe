/**
 * Access key ("chave de acesso"): the 44-digit identifier of an NF-e/NFC-e.
 *
 * Layout: cUF(2) AAMM(4) CNPJ(14) mod(2) serie(3) nNF(9) tpEmis(1) cNF(8) cDV(1)
 */

export interface AccessKeyParts {
  /** IBGE state code, e.g. 13 for AM. */
  readonly stateCode: number;
  /** Local issue date-time (`dhEmi`), e.g. 2026-12-08T10:00:00-04:00. */
  readonly issuedAt: string;
  /** Issuer CNPJ, digits only. */
  readonly cnpj: string;
  /** Document model: 55 (NF-e) or 65 (NFC-e). */
  readonly model: 55 | 65;
  readonly series: number;
  readonly number: number;
  /** `tpEmis`: 1 normal, 9 NFC-e offline contingency. */
  readonly emissionType: number;
  /** `cNF`: 8 random digits chosen by the issuer. */
  readonly randomCode: string;
}

export function buildAccessKey(parts: AccessKeyParts): string {
  const yymm = parts.issuedAt.slice(2, 4) + parts.issuedAt.slice(5, 7);
  const body = [
    pad(parts.stateCode, 2),
    yymm,
    digits(parts.cnpj, 14, "cnpj"),
    pad(parts.model, 2),
    pad(parts.series, 3),
    pad(parts.number, 9),
    pad(parts.emissionType, 1),
    digits(parts.randomCode, 8, "randomCode"),
  ].join("");
  return body + checkDigit(body);
}

/** Modulo-11 check digit with weights 2..9 applied right to left. */
export function checkDigit(body: string): number {
  let sum = 0;
  let weight = 2;
  for (let i = body.length - 1; i >= 0; i--) {
    sum += Number(body[i]) * weight;
    weight = weight === 9 ? 2 : weight + 1;
  }
  const rest = sum % 11;
  return rest < 2 ? 0 : 11 - rest;
}

export function isValidAccessKey(key: string): boolean {
  return /^\d{44}$/.test(key) &&
    checkDigit(key.slice(0, 43)) === Number(key[43]);
}

/** Random `cNF`, never equal to the document number (SEFAZ rejects that). */
export function randomCode(documentNumber: number): string {
  const forbidden = pad(documentNumber % 100_000_000, 8);
  for (;;) {
    const [value] = crypto.getRandomValues(new Uint32Array(1));
    const code = pad(value % 100_000_000, 8);
    if (code !== forbidden) return code;
  }
}

function pad(value: number, length: number): string {
  const text = String(value);
  if (!Number.isInteger(value) || value < 0 || text.length > length) {
    throw new RangeError(`Expected up to ${length} digits, got ${value}`);
  }
  return text.padStart(length, "0");
}

function digits(value: string, length: number, field: string): string {
  if (!new RegExp(`^\\d{${length}}$`).test(value)) {
    throw new RangeError(`${field} must have exactly ${length} digits`);
  }
  return value;
}
