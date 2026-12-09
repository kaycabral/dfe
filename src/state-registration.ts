/**
 * Inscrição Estadual (state registration) check digits for every state,
 * following the Sintegra specification ("Conferência de Inscrições
 * Estaduais") and cross-checked with ACBr's validator. Where the two
 * disagree, the more permissive rule wins: rejecting a real registration
 * blocks a sale, while a typo still fails its check digit.
 */

type Digits = readonly number[];

function digitsOf(value: string): Digits {
  return [...value].map(Number);
}

function weighted(digits: Digits, weights: Digits): number {
  return digits.reduce((total, digit, index) => total + digit * weights[index], 0);
}

/** Weights 2..9 repeating, from the rightmost digit leftwards. */
function cyclicWeights(length: number): number[] {
  return Array.from({ length }, (_, index) => ((length - 1 - index) % 8) + 2);
}

/** Modulus 11 check digit: 11 minus the remainder, with 10 and 11 becoming 0. */
function mod11(digits: Digits, weights: Digits = cyclicWeights(digits.length)): number {
  const digit = 11 - (weighted(digits, weights) % 11);
  return digit >= 10 ? 0 : digit;
}

function descending(from: number, length: number): number[] {
  return Array.from({ length }, (_, index) => from - index);
}

function withSingleCheckDigit(digits: Digits, expected: number): boolean {
  return digits[digits.length - 1] === expected;
}

function twoDigitsMod11(digits: Digits, bodyLength: number): boolean {
  const body = digits.slice(0, bodyLength);
  const first = mod11(body);
  const second = mod11([...body, first]);
  return digits[bodyLength] === first && digits[bodyLength + 1] === second;
}

function standardNine(digits: Digits, prefixes?: readonly string[]): boolean {
  if (digits.length !== 9) return false;
  if (prefixes && !prefixes.includes(digits.slice(0, 2).join(""))) return false;
  return withSingleCheckDigit(digits, mod11(digits.slice(0, 8)));
}

function bahia(digits: Digits): boolean {
  const length = digits.length;
  if (length !== 8 && length !== 9) return false;
  const selector = length === 8 ? digits[0] : digits[1];
  const modulus = [0, 1, 2, 3, 4, 5, 8].includes(selector) ? 10 : 11;
  const check = (body: Digits) => {
    const remainder = weighted(body, descending(body.length + 1, body.length)) % modulus;
    if (modulus === 10) return remainder === 0 ? 0 : 10 - remainder;
    return remainder <= 1 ? 0 : 11 - remainder;
  };
  const body = digits.slice(0, length - 2);
  const second = check(body);
  const first = check([...body, second]);
  return digits[length - 2] === first && digits[length - 1] === second;
}

function minasGerais(digits: Digits): boolean {
  if (digits.length !== 13) return false;
  const padded = [...digits.slice(0, 3), 0, ...digits.slice(3, 11)];
  const sumOfDigits = padded
    .map((digit, index) => String(digit * (index % 2 === 0 ? 1 : 2)))
    .join("")
    .split("")
    .reduce((total, char) => total + Number(char), 0);
  const first = (10 - (sumOfDigits % 10)) % 10;
  const remainder =
    weighted([...digits.slice(0, 11), first], [3, 2, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2]) %
    11;
  const second = remainder <= 1 ? 0 : 11 - remainder;
  return digits[11] === first && digits[12] === second;
}

function amapa(digits: Digits): boolean {
  if (digits.length !== 9 || digits[0] !== 0 || digits[1] !== 3) return false;
  const base = Number(digits.slice(0, 8).join(""));
  const [p, d] = base >= 3000001 && base <= 3017000
    ? [5, 0]
    : base >= 3017001 && base <= 3019022
    ? [9, 1]
    : [0, 0];
  const value = 11 - ((p + weighted(digits.slice(0, 8), cyclicWeights(8))) % 11);
  const expected = value === 10 ? 0 : value === 11 ? d : value;
  return withSingleCheckDigit(digits, expected);
}

function goias(digits: Digits): boolean {
  if (digits.length !== 9) return false;
  const prefix = digits[0] * 10 + digits[1];
  if (!(prefix === 10 || prefix === 11 || (prefix >= 20 && prefix <= 29))) return false;
  const remainder = weighted(digits.slice(0, 8), cyclicWeights(8)) % 11;
  const base = Number(digits.slice(0, 8).join(""));
  const expected = remainder === 0
    ? 0
    : remainder === 1
    ? (base >= 10103105 && base <= 10119997 ? 1 : 0)
    : 11 - remainder;
  return withSingleCheckDigit(digits, expected);
}

function pernambuco(digits: Digits): boolean {
  if (digits.length === 9) return twoDigitsMod11(digits, 7);
  if (digits.length !== 14) return false;
  const value = 11 - (weighted(digits.slice(0, 13), [5, 4, 3, 2, 1, 9, 8, 7, 6, 5, 4, 3, 2]) % 11);
  return withSingleCheckDigit(digits, value > 9 ? value - 10 : value);
}

function parana(digits: Digits): boolean {
  if (digits.length !== 10) return false;
  const first = mod11(digits.slice(0, 8), [3, 2, 7, 6, 5, 4, 3, 2]);
  const second = mod11([...digits.slice(0, 8), first], [4, 3, 2, 7, 6, 5, 4, 3, 2]);
  return digits[8] === first && digits[9] === second;
}

function rioDeJaneiro(digits: Digits): boolean {
  if (digits.length !== 8) return false;
  const remainder = weighted(digits.slice(0, 7), [2, 7, 6, 5, 4, 3, 2]) % 11;
  return withSingleCheckDigit(digits, remainder <= 1 ? 0 : 11 - remainder);
}

/** Times-ten modulus 11, used by AL and RN. */
function timesTen(digits: Digits): number {
  const body = digits.slice(0, -1);
  const remainder = (weighted(body, descending(body.length + 1, body.length)) * 10) % 11;
  return remainder === 10 ? 0 : remainder;
}

function rondonia(digits: Digits): boolean {
  if (digits.length === 9) {
    const value = 11 - (weighted(digits.slice(3, 8), [6, 5, 4, 3, 2]) % 11);
    return withSingleCheckDigit(digits, value >= 10 ? value - 10 : value);
  }
  if (digits.length !== 14) return false;
  const value = 11 - (weighted(digits.slice(0, 13), cyclicWeights(13)) % 11);
  return withSingleCheckDigit(digits, value >= 10 ? value - 10 : value);
}

function saoPaulo(value: string, digits: Digits): boolean {
  if (digits.length !== 12) return false;
  const first = weighted(digits.slice(0, 8), [1, 3, 4, 5, 6, 7, 8, 10]) % 11 % 10;
  if (digits[8] !== first) return false;
  if (value.startsWith("P")) return true;
  const second = weighted(digits.slice(0, 11), [3, 2, 10, 9, 8, 7, 6, 5, 4, 3, 2]) % 11 % 10;
  return digits[11] === second;
}

function tocantins(digits: Digits): boolean {
  if (digits.length === 9) return withSingleCheckDigit(digits, mod11(digits.slice(0, 8)));
  if (digits.length !== 11) return false;
  if (!["01", "02", "03", "99"].includes(digits.slice(2, 4).join(""))) return false;
  return withSingleCheckDigit(digits, mod11([...digits.slice(0, 2), ...digits.slice(4, 10)]));
}

const RULES: Readonly<Record<string, (digits: Digits, value: string) => boolean>> = {
  AC: (d) => d.length === 13 && d[0] === 0 && d[1] === 1 && twoDigitsMod11(d, 11),
  AL: (d) => d.length === 9 && d[0] === 2 && d[1] === 4 && withSingleCheckDigit(d, timesTen(d)),
  AM: (d) => standardNine(d),
  AP: amapa,
  BA: bahia,
  CE: (d) => standardNine(d),
  DF: (d) => d.length === 13 && d[0] === 0 && (d[1] === 7 || d[1] === 8) && twoDigitsMod11(d, 11),
  ES: (d) => standardNine(d),
  GO: goias,
  MA: (d) => standardNine(d, ["12"]),
  MG: minasGerais,
  MS: (d) => standardNine(d, ["28", "50"]),
  MT: (d) => {
    if (d.length > 11) return false;
    const padded = [...Array(11 - d.length).fill(0), ...d];
    return withSingleCheckDigit(padded, mod11(padded.slice(0, 10)));
  },
  PA: (d) => standardNine(d, ["15", "75", "76", "77", "78", "79"]),
  PB: (d) => standardNine(d),
  PE: pernambuco,
  PI: (d) => standardNine(d),
  PR: parana,
  RJ: rioDeJaneiro,
  RN: (d) =>
    (d.length === 9 || d.length === 10) && d[0] === 2 && d[1] === 0 &&
    withSingleCheckDigit(d, timesTen(d)),
  RO: rondonia,
  RR: (d) =>
    d.length === 9 && d[0] === 2 && d[1] === 4 &&
    withSingleCheckDigit(d, weighted(d.slice(0, 8), [1, 2, 3, 4, 5, 6, 7, 8]) % 9),
  RS: (d) => d.length === 10 && withSingleCheckDigit(d, mod11(d.slice(0, 9))),
  SC: (d) => standardNine(d),
  SE: (d) => standardNine(d),
  SP: (d, value) => saoPaulo(value, d),
  TO: tocantins,
};

/** States with a known check-digit rule. */
export const STATE_REGISTRATION_STATES = Object.keys(RULES).sort();

/**
 * Whether `value` is a valid Inscrição Estadual for `state`. Punctuation is
 * ignored; "ISENTO" is not a registration (use `indIEDest` = 2 instead).
 */
export function isValidStateRegistration(state: string, value: string): boolean {
  const rule = RULES[state.toUpperCase()];
  if (!rule) throw new Error(`Unknown state ${state}`);
  const normalized = value.trim().toUpperCase();
  if (!/^P?[\d.\-/\s]+$/.test(normalized)) return false;
  if (normalized.startsWith("P") && state.toUpperCase() !== "SP") return false;
  const digits = digitsOf(normalized.replace(/\D/g, ""));
  if (digits.length === 0) return false;
  return rule(digits, normalized);
}
