import type { Fetch } from "../transport.ts";
import type { NfseEnvironment } from "./dps.ts";

/**
 * ADN "Parâmetros Municipais" API of the NFS-e Padrão Nacional: read-only
 * lookups of what each municipality configured (agreement, ISS rates per
 * service). Any taxpayer certificate (mTLS) can read them.
 *
 * Docs: https://adn.nfse.gov.br/parametrizacao/docs/index.html (production)
 * and https://adn.producaorestrita.nfse.gov.br/parametrizacao/docs/index.html.
 */
const BASE_URLS: Readonly<Record<NfseEnvironment, string>> = {
  production: "https://adn.nfse.gov.br/parametrizacao",
  restricted: "https://adn.producaorestrita.nfse.gov.br/parametrizacao",
};

export interface NfseParametersOptions {
  readonly environment: NfseEnvironment;
  /** `fetch` with mTLS configured with a taxpayer certificate. */
  readonly fetch: Fetch;
  readonly timeoutMs?: number;
}

/** `TipoSimNao`: 1 yes, 0 no, -1 not informed (`null` here). */
type YesNo = boolean | null;

export interface MunicipalAgreement {
  /** Shares its NFS-e with the national data environment (ADN). */
  readonly nationalEnvironment: YesNo;
  /** Uses the national issuer (Sefin Nacional). */
  readonly nationalIssuer: YesNo;
  /** Taxpayers issue through the national standard by default. */
  readonly nationalStandardByDefault: YesNo;
}

export interface MunicipalService {
  /** cTribNac, 6 digits. */
  readonly nationalCode: string;
  /** Municipal breakdown of the service, 3 digits. */
  readonly municipalCode: string;
  readonly description: string;
  /** ISS rate in percent, e.g. 5 for 5%. */
  readonly rate: number;
}

export interface MunicipalRate {
  /** ISS rate in percent; `null` when the municipality set none. */
  readonly rate: number | null;
  /** Whether ISS is due ("Incidencia"). */
  readonly taxable: boolean;
  /** First day of the rate, `YYYY-MM-DD`. */
  readonly from: string;
  /** Last day, `YYYY-MM-DD`, or `null` when open. */
  readonly until: string | null;
}

export class NfseParametersError extends Error {
  override name = "NfseParametersError";
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

const MUNICIPALITY = /^\d{7}$/;
const NATIONAL_CODE = /^\d{6}$/;
const MUNICIPAL_CODE = /^\d{3}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

function yesNo(value: unknown): YesNo {
  if (value === 1) return true;
  if (value === 0) return false;
  return null;
}

function day(value: unknown): string | null {
  return typeof value === "string" && DATE.test(value.slice(0, 10)) ? value.slice(0, 10) : null;
}

function assertInput(pattern: RegExp, value: string, name: string): void {
  if (!pattern.test(value)) throw new RangeError(`invalid ${name}`);
}

/** Read-only client of the ADN municipal parameters. */
export class NfseParametersClient {
  readonly #options: NfseParametersOptions;

  constructor(options: NfseParametersOptions) {
    this.#options = options;
  }

  async #get(path: string): Promise<Record<string, unknown> | null> {
    const response = await this.#options.fetch(`${BASE_URLS[this.#options.environment]}${path}`, {
      method: "GET",
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(this.#options.timeoutMs ?? 15_000),
    });
    const json: unknown = await response.json().catch(() => null);
    const body = json !== null && typeof json === "object" ? json as Record<string, unknown> : {};
    if (response.status === 404) return null;
    if (!response.ok) {
      const message = typeof body.mensagem === "string" ? body.mensagem : response.statusText;
      throw new NfseParametersError(response.status, message);
    }
    return body;
  }

  /** The municipality's agreement with the NFS-e; `null` when it has none. */
  async agreement(municipality: string): Promise<MunicipalAgreement | null> {
    assertInput(MUNICIPALITY, municipality, "municipality");
    const body = await this.#get(`/${municipality}/convenio`);
    const raw = body?.parametrosConvenio;
    if (!raw || typeof raw !== "object") return null;
    const params = raw as Record<string, unknown>;
    return {
      nationalEnvironment: yesNo(params.aderenteAmbienteNacional),
      nationalIssuer: yesNo(params.aderenteEmissorNacional),
      nationalStandardByDefault: yesNo(params.situacaoEmissaoPadraoContribuintesRFB),
    };
  }

  /**
   * Services the municipality parametrized on a date (`YYYY-MM-DD`), with
   * their ISS rates; `null` when it has none.
   */
  async services(municipality: string, date: string): Promise<MunicipalService[] | null> {
    assertInput(MUNICIPALITY, municipality, "municipality");
    assertInput(DATE, date, "date");
    const body = await this.#get(`/${municipality}/${date}/servicos`);
    if (!body || !Array.isArray(body.servicos)) return null;
    return body.servicos.flatMap((item: Record<string, unknown>) => {
      const nationalCode = item.codigoTributacaoNacional;
      const municipalCode = item.codigoTributacaoMunicipal;
      if (typeof nationalCode !== "string" || typeof item.aliquota !== "number") return [];
      return [{
        nationalCode,
        municipalCode: typeof municipalCode === "string" ? municipalCode : "",
        description: typeof item.descricao === "string" ? item.descricao : "",
        rate: item.aliquota,
      }];
    });
  }

  /** Services of one cTribNac on a date; empty when the municipality has none. */
  async servicesOf(
    municipality: string,
    nationalCode: string,
    date: string,
  ): Promise<MunicipalService[]> {
    assertInput(NATIONAL_CODE, nationalCode, "national code");
    const services = await this.services(municipality, date);
    return (services ?? []).filter((service) => service.nationalCode === nationalCode);
  }

  /**
   * ISS rate of a service (cTribNac + municipal breakdown) on a date;
   * `null` when the municipality has none.
   */
  async rate(
    municipality: string,
    nationalCode: string,
    municipalCode: string,
    date: string,
  ): Promise<MunicipalRate | null> {
    assertInput(MUNICIPALITY, municipality, "municipality");
    assertInput(NATIONAL_CODE, nationalCode, "national code");
    assertInput(MUNICIPAL_CODE, municipalCode, "municipal code");
    assertInput(DATE, date, "date");
    const code = `${nationalCode.slice(0, 2)}.${nationalCode.slice(2, 4)}.${
      nationalCode.slice(4, 6)
    }.${municipalCode}`;
    const body = await this.#get(`/${municipality}/${code}/${date}/aliquota`);
    const all = body?.aliquotas;
    if (!all || typeof all !== "object") return null;
    const list = (all as Record<string, unknown>)[code];
    if (!Array.isArray(list)) return null;
    const current = list.find((item: Record<string, unknown>) => {
      const from = day(item.DtIni);
      const until = day(item.DtFim);
      return from !== null && from <= date && (until === null || until >= date);
    }) as Record<string, unknown> | undefined;
    if (!current) return null;
    return {
      rate: typeof current.Aliq === "number" ? current.Aliq : null,
      taxable: current.Incidencia === "SIM",
      from: day(current.DtIni)!,
      until: day(current.DtFim),
    };
  }
}
