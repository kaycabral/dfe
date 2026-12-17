/**
 * Taxpayer registry lookup (`NfeConsultaCadastro`, web service
 * CadConsultaCadastro4, layout 2.00): the state registration (Inscrição
 * Estadual), situation and tax regime a state's SEFAZ holds for a CNPJ, CPF
 * or IE. Not every state offers it; SVRS answers for AC, PB, RN and SC.
 * Addresses and SOAP operations follow nfephp-org/sped-nfe, cross-checked
 * with ACBr.
 */

import { NFE_NAMESPACE } from "./nfce/build.ts";
import type { Environment } from "./nfce/types.ts";
import { stateInfo, UnsupportedStateError } from "./states.ts";
import { callSoap, type Fetch } from "./transport.ts";
import { blocksOf, el, serialize, textOf } from "./xml.ts";

/** Address and SOAP operation of one registry web service. */
interface RegistryService {
  readonly url: string;
  readonly operation: "consultaCadastro" | "consultaCadastro4";
}

const SVRS: Readonly<Record<Environment, RegistryService>> = {
  production: {
    url: "https://cad.svrs.rs.gov.br/ws/cadconsultacadastro/cadconsultacadastro4.asmx",
    operation: "consultaCadastro4",
  },
  homologation: {
    url: "https://cad-homologacao.svrs.rs.gov.br/ws/cadconsultacadastro/cadconsultacadastro4.asmx",
    operation: "consultaCadastro4",
  },
};

const REGISTRY_ENDPOINTS: Readonly<
  Record<string, Readonly<Record<Environment, RegistryService>>>
> = {
  AC: SVRS,
  AM: {
    production: {
      url: "https://nfe.sefaz.am.gov.br/services2/services/CadConsultaCadastro4",
      operation: "consultaCadastro4",
    },
    homologation: {
      url: "https://homnfe.sefaz.am.gov.br/services2/services/CadConsultaCadastro4",
      operation: "consultaCadastro",
    },
  },
  BA: {
    production: {
      url: "https://nfe.sefaz.ba.gov.br/webservices/CadConsultaCadastro4/CadConsultaCadastro4.asmx",
      operation: "consultaCadastro",
    },
    homologation: {
      url:
        "https://hnfe.sefaz.ba.gov.br/webservices/CadConsultaCadastro4/CadConsultaCadastro4.asmx",
      operation: "consultaCadastro",
    },
  },
  GO: {
    production: {
      url: "https://nfe.sefaz.go.gov.br/nfe/services/CadConsultaCadastro4",
      operation: "consultaCadastro",
    },
    homologation: {
      url: "https://homolog.sefaz.go.gov.br/nfe/services/CadConsultaCadastro4",
      operation: "consultaCadastro",
    },
  },
  MG: {
    production: {
      url: "https://nfe.fazenda.mg.gov.br/nfe2/services/CadConsultaCadastro4",
      operation: "consultaCadastro4",
    },
    homologation: {
      url: "https://hnfe.fazenda.mg.gov.br/nfe2/services/CadConsultaCadastro4",
      operation: "consultaCadastro4",
    },
  },
  MS: {
    production: {
      url: "https://nfe.sefaz.ms.gov.br/ws/CadConsultaCadastro4",
      operation: "consultaCadastro",
    },
    homologation: {
      url: "https://hom.nfe.sefaz.ms.gov.br/ws/CadConsultaCadastro4",
      operation: "consultaCadastro",
    },
  },
  MT: {
    production: {
      url: "https://nfe.sefaz.mt.gov.br/nfews/v2/services/CadConsultaCadastro4",
      operation: "consultaCadastro",
    },
    homologation: {
      url: "https://homologacao.sefaz.mt.gov.br/nfews/v2/services/CadConsultaCadastro4",
      operation: "consultaCadastro",
    },
  },
  PB: SVRS,
  PE: {
    production: {
      url: "https://nfe.sefaz.pe.gov.br/nfe-service/services/CadConsultaCadastro4",
      operation: "consultaCadastro4",
    },
    homologation: {
      url: "https://nfehomolog.sefaz.pe.gov.br/nfe-service/services/CadConsultaCadastro4",
      operation: "consultaCadastro4",
    },
  },
  PR: {
    production: {
      url: "https://nfe.sefa.pr.gov.br/nfe/CadConsultaCadastro4",
      operation: "consultaCadastro4",
    },
    homologation: {
      url: "https://homologacao.nfe.sefa.pr.gov.br/nfe/CadConsultaCadastro4",
      operation: "consultaCadastro4",
    },
  },
  RN: SVRS,
  RS: {
    production: {
      url: "https://cad.svrs.rs.gov.br/ws/cadconsultacadastro/cadconsultacadastro4.asmx",
      operation: "consultaCadastro4",
    },
    homologation: {
      url: "https://cad.svrs.rs.gov.br/ws/cadconsultacadastro/cadconsultacadastro4.asmx",
      operation: "consultaCadastro4",
    },
  },
  SC: SVRS,
  SP: {
    production: {
      url: "https://nfe.fazenda.sp.gov.br/ws/cadconsultacadastro4.asmx",
      operation: "consultaCadastro",
    },
    homologation: {
      url: "https://homologacao.nfe.fazenda.sp.gov.br/ws/cadconsultacadastro4.asmx",
      operation: "consultaCadastro",
    },
  },
};

/** States whose SEFAZ (or SVRS on its behalf) answers the registry lookup. */
export const REGISTRY_STATES: readonly string[] = Object.keys(REGISTRY_ENDPOINTS).sort();

/** Whether the registry lookup is available for `state`. */
export function hasRegistryService(state: string): boolean {
  return Object.hasOwn(REGISTRY_ENDPOINTS, state);
}

/** URL of the registry lookup for `state`; throws `UnsupportedStateError` when it has none. */
export function registryServiceUrl(state: string, environment: Environment): string {
  return registryService(state, environment).url;
}

function registryService(state: string, environment: Environment): RegistryService {
  const entry = REGISTRY_ENDPOINTS[stateInfo(state).state];
  if (!entry) throw new UnsupportedStateError(state);
  return entry[environment];
}

/** Whom to look up: exactly one of CNPJ, CPF or state registration. */
export type RegistryQuery =
  | { readonly cnpj: string }
  | { readonly cpf: string }
  | { readonly stateRegistration: string };

export interface RegistryAddress {
  readonly street?: string;
  readonly number?: string;
  readonly complement?: string;
  readonly district?: string;
  /** IBGE city code. */
  readonly cityCode?: string;
  readonly cityName?: string;
  readonly postalCode?: string;
}

/** One state registration the SEFAZ holds for the taxpayer (`infCad`). */
export interface RegistryEntry {
  readonly state: string;
  /** `IE`; empty when the taxpayer has none in the state. */
  readonly stateRegistration: string;
  readonly cnpj?: string;
  readonly cpf?: string;
  /** `cSit`: whether the registration may issue documents. */
  readonly enabled: boolean;
  readonly name: string;
  readonly tradeName?: string;
  /** `xRegApur`: tax regime as the state words it, e.g. "SIMPLES NACIONAL". */
  readonly taxRegime?: string;
  /** `CNAE`: main activity. */
  readonly activity?: string;
  /** `dIniAtiv`: activity start date (YYYY-MM-DD). */
  readonly startedAt?: string;
  /** `dUltSit`: date of the last situation change. */
  readonly situationSince?: string;
  /** `dBaixa`: date the registration was closed. */
  readonly closedAt?: string;
  readonly address?: RegistryAddress;
}

export interface RegistryResult {
  /** `cStat`: 111 one registration found, 112 several, other codes found none. */
  readonly code: number;
  readonly message: string;
  readonly entries: readonly RegistryEntry[];
}

export interface RegistryLookupOptions {
  readonly state: string;
  readonly environment: Environment;
  /** `fetch` with mTLS configured with any valid e-CNPJ/e-CPF, e.g. from `createDenoFetch`. */
  readonly fetch: Fetch;
  readonly timeoutMs?: number;
}

const FOUND = new Set([111, 112]);

/** The `ConsCad` request body. */
export function registryRequest(state: string, query: RegistryQuery): string {
  const { state: uf } = stateInfo(state);
  const [tag, value] = "cnpj" in query
    ? ["CNPJ", query.cnpj]
    : "cpf" in query
    ? ["CPF", query.cpf]
    : ["IE", query.stateRegistration];
  return serialize(el(
    "ConsCad",
    { xmlns: NFE_NAMESPACE, versao: "2.00" },
    el("infCons", el("xServ", "CONS-CAD"), el("UF", uf), el(tag, value.replace(/\D/g, ""))),
  ));
}

/** Looks a taxpayer up in a state's registry (CadConsultaCadastro4). */
export async function lookupRegistry(
  query: RegistryQuery,
  options: RegistryLookupOptions,
): Promise<RegistryResult> {
  const { url, operation } = registryService(options.state, options.environment);
  const response = await callSoap(
    options.fetch,
    url,
    { service: "CadConsultaCadastro4", operation },
    registryRequest(options.state, query),
    options.timeoutMs,
  );
  return parseRegistryResponse(response);
}

/** Reads a `retConsCad`. */
export function parseRegistryResponse(xml: string): RegistryResult {
  const header = (blocksOf(xml, "infCons")[0] ?? xml).replace(/<(?:[\w.-]+:)?infCad[\s\S]*/, "");
  const code = Number(textOf(header, "cStat"));
  const entries = FOUND.has(code) ? blocksOf(xml, "infCad").map(parseEntry) : [];
  return { code, message: textOf(header, "xMotivo") ?? "", entries };
}

function parseEntry(block: string): RegistryEntry {
  const ender = blocksOf(block, "ender")[0];
  const own = ender ? block.replace(ender, "") : block;
  const text = (tag: string) => {
    const value = textOf(own, tag)?.trim();
    return value ? value : undefined;
  };
  const address = ender
    ? compact({
      street: textOf(ender, "xLgr")?.trim(),
      number: textOf(ender, "nro")?.trim(),
      complement: textOf(ender, "xCpl")?.trim(),
      district: textOf(ender, "xBairro")?.trim(),
      cityCode: textOf(ender, "cMun")?.trim(),
      cityName: textOf(ender, "xMun")?.trim(),
      postalCode: textOf(ender, "CEP")?.trim(),
    })
    : undefined;
  return {
    state: text("UF") ?? "",
    stateRegistration: text("IE") ?? "",
    enabled: text("cSit") === "1",
    name: text("xNome") ?? "",
    ...compact({
      cnpj: text("CNPJ"),
      cpf: text("CPF"),
      tradeName: text("xFant"),
      taxRegime: text("xRegApur"),
      activity: text("CNAE"),
      startedAt: text("dIniAtiv"),
      situationSince: text("dUltSit"),
      closedAt: text("dBaixa"),
      address,
    }),
  };
}

function compact<T extends object>(value: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(value).filter(([, field]) => field !== undefined && field !== ""),
  ) as Partial<T>;
}
