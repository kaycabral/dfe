import type { Certificate } from "../certificate.ts";
import { formatDateTime } from "../datetime.ts";
import { signElement } from "../signature.ts";
import { stateByCode, stateInfo } from "../states.ts";
import { el, serialize } from "../xml.ts";
import { NFE_NAMESPACE } from "./build.ts";
import type { Environment } from "./types.ts";

/** Fixed usage conditions of the CC-e (`xCondUso`, schema e110110 v1.00). */
export const CORRECTION_TERMS =
  "A Carta de Correcao e disciplinada pelo paragrafo 1o-A do art. 7o do Convenio S/N, de 15 de " +
  "dezembro de 1970 e pode ser utilizada para regularizacao de erro ocorrido na emissao de " +
  "documento fiscal, desde que o erro nao esteja relacionado com: I - as variaveis que " +
  "determinam o valor do imposto tais como: base de calculo, aliquota, diferenca de preco, " +
  "quantidade, valor da operacao ou da prestacao; II - a correcao de dados cadastrais que " +
  "implique mudanca do remetente ou do destinatario; III - a data de emissao ou de saida.";

interface EventBase {
  readonly accessKey: string;
  readonly environment: Environment;
  readonly certificate: Certificate;
  readonly at?: Date;
}

function textBetween(value: string, min: number, max: number, field: string): string {
  const trimmed = value.trim();
  if (trimmed.length < min || trimmed.length > max) {
    throw new RangeError(`${field} must have ${min} to ${max} characters`);
  }
  return trimmed;
}

async function signedEvent(
  base: EventBase,
  type: string,
  sequence: number,
  details: ReturnType<typeof el>,
): Promise<string> {
  const state = stateInfo(stateByCode(Number(base.accessKey.slice(0, 2))));
  const infEvento = el(
    "infEvento",
    { Id: `ID${type}${base.accessKey}${String(sequence).padStart(2, "0")}` },
    el("cOrgao", state.code),
    el("tpAmb", base.environment === "production" ? 1 : 2),
    el("CNPJ", base.accessKey.slice(6, 20)),
    el("chNFe", base.accessKey),
    el("dhEvento", formatDateTime(base.at ?? new Date(), state.utcOffsetMinutes)),
    el("tpEvento", type),
    el("nSeqEvento", sequence),
    el("verEvento", "1.00"),
    details,
  );
  const signature = await signElement(infEvento, NFE_NAMESPACE, base.certificate);
  return serialize(el("evento", { xmlns: NFE_NAMESPACE, versao: "1.00" }, infEvento, signature));
}

/** Signed cancellation event (110111). */
export async function cancellationEvent(
  input: EventBase & { readonly protocol: string; readonly reason: string },
): Promise<string> {
  const reason = textBetween(input.reason, 15, 255, "Cancellation reason");
  return await signedEvent(
    input,
    "110111",
    1,
    el(
      "detEvento",
      { versao: "1.00" },
      el("descEvento", "Cancelamento"),
      el("nProt", input.protocol),
      el("xJust", reason),
    ),
  );
}

/**
 * Signed correction letter (CC-e, event 110110, NF-e only). Each new letter
 * replaces the previous ones, so `sequence` grows from 1 to 20.
 */
export async function correctionEvent(
  input: EventBase & { readonly sequence: number; readonly correction: string },
): Promise<string> {
  if (input.accessKey.slice(20, 22) !== "55") {
    throw new Error("The correction letter (CC-e) exists for NF-e (model 55) only");
  }
  if (!Number.isInteger(input.sequence) || input.sequence < 1 || input.sequence > 20) {
    throw new RangeError("CC-e sequence must be between 1 and 20");
  }
  const correction = textBetween(input.correction, 15, 1000, "Correction text");
  return await signedEvent(
    input,
    "110110",
    input.sequence,
    el(
      "detEvento",
      { versao: "1.00" },
      el("descEvento", "Carta de Correcao"),
      el("xCorrecao", correction),
      el("xCondUso", CORRECTION_TERMS),
    ),
  );
}

/** Wraps signed events into the `envEvento` batch sent to the SEFAZ. */
export function eventBatch(batchId: string, events: readonly string[]): string {
  return `<envEvento xmlns="${NFE_NAMESPACE}" versao="1.00"><idLote>${batchId}</idLote>${
    events.join("")
  }</envEvento>`;
}

export interface VoidingInput {
  readonly cnpj: string;
  /** Two-letter state of the issuer. */
  readonly state: string;
  readonly model: 55 | 65;
  readonly series: number;
  readonly firstNumber: number;
  readonly lastNumber: number;
  /** 15 to 255 characters. */
  readonly reason: string;
  readonly environment: Environment;
  readonly certificate: Certificate;
  /** Year of the numbers being voided; defaults to the current year. */
  readonly year?: number;
}

/** Signed request to void (inutilizar) an unused number range (`inutNFe` 4.00). */
export async function voidingRequest(input: VoidingInput): Promise<string> {
  const reason = textBetween(input.reason, 15, 255, "Voiding reason");
  if (!/^\d{14}$/.test(input.cnpj)) throw new Error("Voiding requires the issuer CNPJ");
  if (input.series < 0 || input.series > 999) throw new RangeError("Invalid series");
  if (input.firstNumber < 1 || input.lastNumber > 999_999_999) {
    throw new RangeError("Numbers must be between 1 and 999999999");
  }
  if (input.lastNumber < input.firstNumber) {
    throw new RangeError("The last number must not be lower than the first");
  }
  const state = stateInfo(input.state);
  const year = String((input.year ?? new Date().getFullYear()) % 100).padStart(2, "0");
  const id = `ID${state.code}${year}${input.cnpj}${input.model}${
    String(input.series).padStart(3, "0")
  }${String(input.firstNumber).padStart(9, "0")}${String(input.lastNumber).padStart(9, "0")}`;
  const infInut = el(
    "infInut",
    { Id: id },
    el("tpAmb", input.environment === "production" ? 1 : 2),
    el("xServ", "INUTILIZAR"),
    el("cUF", state.code),
    el("ano", year),
    el("CNPJ", input.cnpj),
    el("mod", input.model),
    el("serie", input.series),
    el("nNFIni", input.firstNumber),
    el("nNFFin", input.lastNumber),
    el("xJust", reason),
  );
  const signature = await signElement(infInut, NFE_NAMESPACE, input.certificate);
  return serialize(el("inutNFe", { xmlns: NFE_NAMESPACE, versao: "4.00" }, infInut, signature));
}
