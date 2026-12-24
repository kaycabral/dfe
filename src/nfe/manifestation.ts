import type { Certificate } from "../certificate.ts";
import { formatDateTime } from "../datetime.ts";
import { NFE_NAMESPACE } from "../nfce/build.ts";
import { eventBatch } from "../nfce/events.ts";
import type { Environment } from "../nfce/types.ts";
import { signElement } from "../signature.ts";
import { nationalServiceUrl } from "../states.ts";
import { callSoap, type Fetch } from "../transport.ts";
import { blocksOf, el, serialize, textOf } from "../xml.ts";

/**
 * Recipient manifestation events (manifestação do destinatário, NT 2012.002 and
 * NT 2014.002), registered at the Ambiente Nacional (`cOrgao` 91).
 */

/** Ambiente Nacional body code. */
export const NATIONAL_BODY = 91;
/** Most events per `envEvento` batch. */
export const MAX_EVENTS_PER_BATCH = 20;

export const MANIFESTATIONS = {
  /** Ciência da Operação: acknowledges the invoice exists; unlocks the full XML. */
  awareness: { type: "210210", description: "Ciencia da Operacao" },
  /** Confirmação da Operação. */
  confirmation: { type: "210200", description: "Confirmacao da Operacao" },
  /** Desconhecimento da Operação. */
  unknown: { type: "210220", description: "Desconhecimento da Operacao" },
  /** Operação não Realizada (needs a 15 to 255 character reason). */
  notPerformed: { type: "210240", description: "Operacao nao Realizada" },
} as const;

export type Manifestation = keyof typeof MANIFESTATIONS;

export interface ManifestationInput {
  readonly accessKey: string;
  /** CNPJ (or CPF) of the recipient registering the event. */
  readonly recipient: string;
  readonly manifestation: Manifestation;
  readonly environment: Environment;
  readonly certificate: Certificate;
  /** Required for `notPerformed`. */
  readonly reason?: string;
  readonly at?: Date;
  /** UTC offset of the recipient, in minutes; defaults to Brasília (-180). */
  readonly utcOffsetMinutes?: number;
}

/** Signed manifestation event (`evento` 1.00, `nSeqEvento` 1). */
export async function manifestationEvent(input: ManifestationInput): Promise<string> {
  if (!/^\d{44}$/.test(input.accessKey)) throw new Error("Invalid access key");
  if (input.accessKey.slice(20, 22) !== "55") {
    throw new Error("Recipient manifestation exists for NF-e (model 55) only");
  }
  const author = input.recipient.length === 11
    ? el("CPF", input.recipient)
    : /^\d{14}$/.test(input.recipient)
    ? el("CNPJ", input.recipient)
    : null;
  if (!author) throw new Error("The recipient needs a CNPJ (14 digits) or a CPF (11 digits)");
  const { type, description } = MANIFESTATIONS[input.manifestation];
  let reason: string | undefined;
  if (input.manifestation === "notPerformed") {
    reason = input.reason?.trim() ?? "";
    if (reason.length < 15 || reason.length > 255) {
      throw new RangeError("Reason must have 15 to 255 characters");
    }
  }
  const infEvento = el(
    "infEvento",
    { Id: `ID${type}${input.accessKey}01` },
    el("cOrgao", NATIONAL_BODY),
    el("tpAmb", input.environment === "production" ? 1 : 2),
    author,
    el("chNFe", input.accessKey),
    el("dhEvento", formatDateTime(input.at ?? new Date(), input.utcOffsetMinutes ?? -180)),
    el("tpEvento", type),
    el("nSeqEvento", 1),
    el("verEvento", "1.00"),
    el(
      "detEvento",
      { versao: "1.00" },
      el("descEvento", description),
      reason ? el("xJust", reason) : null,
    ),
  );
  const signature = await signElement(infEvento, NFE_NAMESPACE, input.certificate);
  return serialize(el("evento", { xmlns: NFE_NAMESPACE, versao: "1.00" }, infEvento, signature));
}

export interface ManifestationResult {
  readonly accessKey: string;
  /**
   * `registered` (135/136), `duplicate` (573: already registered before) or
   * `rejected`.
   */
  readonly status: "registered" | "duplicate" | "rejected";
  readonly code: number;
  readonly message: string;
  readonly protocol?: string;
  readonly registeredAt?: string;
  /** `procEventoNFe` when registered. */
  readonly xml?: string;
}

export interface ManifestationBatchResult {
  /** Batch `cStat` (128: processed). */
  readonly code: number;
  readonly message: string;
  readonly results: readonly ManifestationResult[];
}

const REGISTERED = new Set([135, 136]);
const DUPLICATE = 573;

export interface ManifestationClientOptions {
  readonly environment: Environment;
  readonly certificate: Certificate;
  readonly fetch: Fetch;
  /** CNPJ (or CPF) of the recipient. */
  readonly recipient: string;
  readonly utcOffsetMinutes?: number;
  readonly timeoutMs?: number;
}

/** Sends recipient manifestations to the Ambiente Nacional. */
export class ManifestationClient {
  constructor(private readonly options: ManifestationClientOptions) {}

  /**
   * Registers one manifestation for up to 20 access keys in a single batch.
   * Keys repeated in the list are sent once.
   */
  async manifest(
    accessKeys: readonly string[],
    manifestation: Manifestation = "awareness",
    extra: { readonly reason?: string; readonly at?: Date } = {},
  ): Promise<ManifestationBatchResult> {
    const keys = [...new Set(accessKeys)];
    if (keys.length === 0) throw new RangeError("No access key to manifest");
    if (keys.length > MAX_EVENTS_PER_BATCH) {
      throw new RangeError(`At most ${MAX_EVENTS_PER_BATCH} events per batch`);
    }
    const events = new Map<string, string>();
    for (const accessKey of keys) {
      events.set(
        accessKey,
        await manifestationEvent({
          accessKey,
          manifestation,
          recipient: this.options.recipient,
          environment: this.options.environment,
          certificate: this.options.certificate,
          utcOffsetMinutes: this.options.utcOffsetMinutes,
          ...extra,
        }),
      );
    }
    const response = await callSoap(
      this.options.fetch,
      nationalServiceUrl(this.options.environment, "event"),
      { service: "NFeRecepcaoEvento4", operation: "nfeRecepcaoEvento" },
      eventBatch(batchId(), [...events.values()]),
      this.options.timeoutMs,
    );
    return parseManifestationResponse(response, events);
  }
}

/** Parses `retEnvEvento`, matching each `retEvento` to the signed event sent. */
export function parseManifestationResponse(
  response: string,
  events: ReadonlyMap<string, string>,
): ManifestationBatchResult {
  const answer = blocksOf(response, "retEnvEvento")[0] ?? response;
  const header = answer.replace(/<(?:[\w-]+:)?retEvento[\s>][\s\S]*<\/(?:[\w-]+:)?retEvento>/, "");
  const byKey = new Map<string, ManifestationResult>();
  for (const block of blocksOf(answer, "retEvento")) {
    const accessKey = textOf(block, "chNFe") ?? "";
    const code = Number(textOf(block, "cStat"));
    const event = events.get(accessKey);
    const registered = REGISTERED.has(code);
    byKey.set(accessKey, {
      accessKey,
      status: registered ? "registered" : code === DUPLICATE ? "duplicate" : "rejected",
      code,
      message: textOf(block, "xMotivo") ?? "",
      protocol: textOf(block, "nProt"),
      registeredAt: textOf(block, "dhRegEvento"),
      xml: registered && event
        ? `<procEventoNFe xmlns="${NFE_NAMESPACE}" versao="1.00">${event}${
          block.replace(/<(\/?)[\w-]+:/g, "<$1")
        }</procEventoNFe>`
        : undefined,
    });
  }
  const code = Number(textOf(header, "cStat"));
  const message = textOf(header, "xMotivo") ?? "";
  const results = [...events.keys()].map((accessKey) =>
    byKey.get(accessKey) ?? { accessKey, status: "rejected" as const, code, message }
  );
  return { code, message, results };
}

function batchId(): string {
  return String(Date.now()).padStart(15, "0").slice(-15);
}
