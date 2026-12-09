import type { Environment } from "./nfce/types.ts";

/** Web services every authorizer exposes for model 65. */
export type Service =
  | "authorization"
  | "authorizationResult"
  | "protocolQuery"
  | "status"
  | "event"
  | "numberVoiding";

export interface StateConfig {
  /** IBGE state code. */
  readonly code: number;
  /** UTC offset of local time, in minutes (no DST in Brazil since 2019). */
  readonly utcOffsetMinutes: number;
  readonly nfce: Readonly<
    Record<
      Environment,
      {
        readonly services: Readonly<Record<Service, string>>;
        /** Base URL for the QR Code (`qrCode`), without the `p` parameter. */
        readonly qrCodeUrl: string;
        /** Public lookup URL printed on the DANFE (`urlChave`). */
        readonly lookupUrl: string;
      }
    >
  >;
}

function nfceServices(host: string): Record<Service, string> {
  const base = `https://${host}/nfce-services/services`;
  return {
    authorization: `${base}/NfeAutorizacao4`,
    authorizationResult: `${base}/NfeRetAutorizacao4`,
    protocolQuery: `${base}/NfeConsulta4`,
    status: `${base}/NfeStatusServico4`,
    event: `${base}/RecepcaoEvento4`,
    numberVoiding: `${base}/NfeInutilizacao4`,
  };
}

/** Supported states. Adding one is a data change: no code paths depend on the state. */
export const STATES = {
  AM: {
    code: 13,
    utcOffsetMinutes: -240,
    nfce: {
      production: {
        services: nfceServices("nfce.sefaz.am.gov.br"),
        qrCodeUrl: "https://sistemas.sefaz.am.gov.br/nfceweb/consultarNFCe.jsp",
        lookupUrl: "www.sefaz.am.gov.br/nfce/consulta",
      },
      homologation: {
        services: nfceServices("homnfce.sefaz.am.gov.br"),
        qrCodeUrl: "https://sistemas.sefaz.am.gov.br/nfceweb-hom/consultarNFCe.jsp",
        lookupUrl: "www.sefaz.am.gov.br/nfce/consulta",
      },
    },
  },
} as const satisfies Record<string, StateConfig>;

export type State = keyof typeof STATES;

export function stateConfig(state: string): StateConfig {
  const config = (STATES as Record<string, StateConfig>)[state];
  if (!config) throw new Error(`State ${state} is not supported yet`);
  return config;
}
