import { ENDPOINTS } from "./endpoints.ts";
import type { Environment } from "./nfce/types.ts";

/** Fiscal document model: NF-e (55) or NFC-e (65). */
export type Model = "nfe" | "nfce";

/** Web services every authorizer exposes, layout 4.00. */
export type Service =
  | "authorization"
  | "authorizationResult"
  | "protocolQuery"
  | "status"
  | "event"
  | "numberVoiding";

/** Two-letter state (UF), e.g. "AM". */
export type State = keyof typeof ENDPOINTS.states;

/** Every state, in alphabetical order. */
export const STATES = Object.keys(ENDPOINTS.states).sort() as State[];

/** NF-e contingency authorizers (model 55 only; NFC-e contingency is offline). */
export type ContingencyAuthorizer = keyof typeof ENDPOINTS.contingency;

export interface StateInfo {
  readonly state: State;
  /** IBGE state code (`cUF`). */
  readonly code: number;
  /** UTC offset of the capital's local time, in minutes (no DST since 2019). */
  readonly utcOffsetMinutes: number;
  /** Who authorizes each model for this state: its own SEFAZ, SVRS or SVAN. */
  readonly authorizers: Readonly<Record<Model, string>>;
}

export class UnsupportedStateError extends Error {
  override name = "UnsupportedStateError";
  constructor(readonly state: string) {
    super(`Unknown state ${state}`);
  }
}

export function isState(value: string): value is State {
  return Object.hasOwn(ENDPOINTS.states, value);
}

export function stateInfo(state: string): StateInfo {
  if (!isState(state)) throw new UnsupportedStateError(state);
  const entry = ENDPOINTS.states[state];
  return {
    state,
    code: entry.code,
    utcOffsetMinutes: entry.utcOffsetMinutes,
    authorizers: { nfe: entry.nfe.authorizer, nfce: entry.nfce.authorizer },
  };
}

/** The state that owns an IBGE state code, e.g. 13 → "AM". */
export function stateByCode(code: number): State {
  const state = STATES.find((uf) => ENDPOINTS.states[uf].code === code);
  if (!state) throw new UnsupportedStateError(String(code));
  return state;
}

type ServiceTable = Readonly<Record<Service, string>>;
type AuthorizerTable = Readonly<
  Partial<Record<Model, Readonly<Record<Environment, ServiceTable>>>>
>;

/** URL of a web service of the authorizer serving `state` for `model`. */
export function serviceUrl(
  state: string,
  model: Model,
  environment: Environment,
  service: Service,
): string {
  const authorizer = stateInfo(state).authorizers[model];
  const authorizers: Readonly<Record<string, AuthorizerTable>> = ENDPOINTS.authorizers;
  const table = authorizers[authorizer]?.[model];
  if (!table) throw new UnsupportedStateError(state);
  return table[environment][service];
}

export interface ConsumerLookup {
  /** Base URL of the NFC-e QR Code, without the `p` parameter. */
  readonly qrCodeUrl: string;
  /** Public lookup URL printed on the DANFE (`urlChave`). */
  readonly lookupUrl: string;
}

/** NFC-e consultation URLs. They belong to the state even when SVRS authorizes. */
export function consumerLookup(state: string, environment: Environment): ConsumerLookup {
  const { state: uf } = stateInfo(state);
  const nfce = ENDPOINTS.states[uf].nfce;
  return { qrCodeUrl: nfce.qrCodeUrl[environment], lookupUrl: nfce.lookupUrl[environment] };
}

/** The SVC (NF-e contingency) authorizer a state falls back to. */
export function contingencyAuthorizer(state: string): ContingencyAuthorizer {
  const { state: uf } = stateInfo(state);
  const names = Object.keys(ENDPOINTS.contingency) as ContingencyAuthorizer[];
  const name = names.find((candidate) =>
    (ENDPOINTS.contingency[candidate].states as readonly string[]).includes(uf)
  );
  if (!name) throw new UnsupportedStateError(state);
  return name;
}

/** URL of a web service of an SVC contingency authorizer (NF-e only, no voiding). */
export function contingencyServiceUrl(
  authorizer: ContingencyAuthorizer,
  environment: Environment,
  service: Exclude<Service, "numberVoiding">,
): string {
  const table: Readonly<Partial<Record<Service, string>>> =
    ENDPOINTS.contingency[authorizer][environment];
  const url = table[service];
  if (!url) throw new Error(`${authorizer} has no ${service} service`);
  return url;
}

/** Ambiente Nacional services: recipient events and DF-e distribution. */
export function nationalServiceUrl(
  environment: Environment,
  service: "event" | "distribution",
): string {
  return ENDPOINTS.national[environment][service];
}
