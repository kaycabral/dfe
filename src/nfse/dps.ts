import type { Certificate } from "../certificate.ts";
import { formatDateTime } from "../datetime.ts";
import { signElement } from "../signature.ts";
import { el, serialize, type XmlElement } from "../xml.ts";

export const NFSE_NAMESPACE = "http://www.sped.fazenda.gov.br/nfse";
export const NFSE_VERSION = "1.02";

export type NfseEnvironment = "production" | "restricted";

export interface NfseAddress {
  /** IBGE municipality code, 7 digits. */
  readonly cityCode: string;
  readonly zipCode: string;
  readonly street: string;
  readonly number: string;
  readonly complement?: string;
  readonly district: string;
}

export interface NfseParty {
  /** CNPJ (14) or CPF (11). */
  readonly taxId: string;
  readonly name?: string;
  readonly municipalRegistration?: string;
  readonly address?: NfseAddress;
  readonly phone?: string;
  readonly email?: string;
}

export interface NfseProvider extends NfseParty {
  /** 1 not opted, 2 MEI, 3 ME/EPP in the Simples Nacional. */
  readonly simples: 1 | 2 | 3;
  /** Simples Nacional calculation regime for ME/EPP (`regApTribSN`). */
  readonly simplesRegime?: 1 | 2 | 3;
  /** Special municipal regime, 0 none. */
  readonly specialRegime?: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 9;
}

/** IBS/CBS group of the DPS (NT SE/CGNFS-e 009); values are computed by the Sefin. */
export interface NfseIbsCbs {
  /** `cIndOp`, 6 digits (Anexo VII). */
  readonly operationCode: string;
  /** Personal use or consumption (`indFinal`). */
  readonly finalConsumer: boolean;
  /** CST of IBS/CBS, 3 digits. */
  readonly cst: string;
  /** `cClassTrib`, 6 digits. */
  readonly classification: string;
}

export interface ServiceInvoice {
  readonly environment: NfseEnvironment;
  /** DPS series, up to 5 digits. */
  readonly series: string;
  readonly number: number;
  readonly issuedAt: Date;
  /** Competence date; defaults to the issue date. */
  readonly competence?: Date;
  /** UTC offset of the issuer in minutes, e.g. -240 for Manaus. */
  readonly utcOffsetMinutes: number;
  /** IBGE code of the issuing municipality. */
  readonly cityCode: string;
  readonly provider: NfseProvider;
  readonly customer?: NfseParty;
  readonly service: {
    /** `cTribNac`: LC 116 item, subitem and national split, 6 digits. */
    readonly nationalCode: string;
    readonly municipalCode?: string;
    /** NBS, 9 digits. */
    readonly nbs?: string;
    readonly description: string;
    /** IBGE code where the service was provided; defaults to the issuing city. */
    readonly cityCode?: string;
  };
  readonly amountCents: number;
  readonly unconditionalDiscountCents?: number;
  /** ISSQN rate in percent (e.g. 2.5); omit when the municipality defines it. */
  readonly issRate?: number;
  /** ISSQN withheld by the customer. */
  readonly issWithheld?: boolean;
  /** Approximate Simples Nacional tax rate in percent, required for ME/EPP. */
  readonly simplesTaxRate?: number;
  readonly ibsCbs?: NfseIbsCbs;
  /** Replaces a previous NFS-e (`subst`). */
  readonly replaces?: {
    readonly accessKey: string;
    readonly reason: "01" | "02" | "03" | "04" | "05" | "99";
    readonly description?: string;
  };
  readonly software: { readonly name: string; readonly version: string };
}

function money(cents: number): string {
  return (cents / 100).toFixed(2);
}

function date(value: Date, offsetMinutes: number): string {
  return formatDateTime(value, offsetMinutes).slice(0, 10);
}

function taxIdElement(taxId: string): XmlElement {
  if (/^\d{14}$/.test(taxId)) return el("CNPJ", taxId);
  if (/^\d{11}$/.test(taxId)) return el("CPF", taxId);
  throw new Error(`Invalid CPF/CNPJ: ${taxId}`);
}

function addressElement(address: NfseAddress): XmlElement {
  return el(
    "end",
    el("endNac", el("cMun", address.cityCode), el("CEP", address.zipCode)),
    el("xLgr", address.street),
    el("nro", address.number),
    address.complement ? el("xCpl", address.complement) : null,
    el("xBairro", address.district),
  );
}

function partyChildren(party: NfseParty): (XmlElement | null)[] {
  return [
    taxIdElement(party.taxId),
    party.municipalRegistration ? el("IM", party.municipalRegistration) : null,
    party.name ? el("xNome", party.name) : null,
    party.address ? addressElement(party.address) : null,
    party.phone ? el("fone", party.phone) : null,
    party.email ? el("email", party.email) : null,
  ];
}

/** DPS identifier: "DPS" + city (7) + tax id type (1) + tax id (14) + series (5) + number (15). */
export function dpsId(
  invoice: Pick<ServiceInvoice, "cityCode" | "provider" | "series" | "number">,
): string {
  const taxId = invoice.provider.taxId;
  const type = taxId.length === 14 ? "2" : "1";
  return `DPS${invoice.cityCode}${type}${taxId.padStart(14, "0")}${
    invoice.series.padStart(5, "0")
  }${String(invoice.number).padStart(15, "0")}`;
}

function validate(invoice: ServiceInvoice): void {
  if (!/^\d{7}$/.test(invoice.cityCode)) throw new Error("Invalid IBGE city code");
  if (!/^\d{1,5}$/.test(invoice.series)) throw new Error("DPS series must have up to 5 digits");
  if (!Number.isInteger(invoice.number) || invoice.number < 1) {
    throw new RangeError("DPS number must be a positive integer");
  }
  if (!/^\d{6}$/.test(invoice.service.nationalCode)) {
    throw new Error("cTribNac must have 6 digits");
  }
  if (invoice.service.nbs && !/^\d{9}$/.test(invoice.service.nbs)) {
    throw new Error("NBS must have 9 digits");
  }
  if (!(invoice.amountCents > 0)) throw new RangeError("Service amount must be positive");
  if (invoice.provider.simples === 3 && invoice.simplesTaxRate === undefined) {
    throw new Error("Simples Nacional ME/EPP must inform the approximate tax rate");
  }
  if (invoice.ibsCbs) {
    if (!/^\d{6}$/.test(invoice.ibsCbs.operationCode)) throw new Error("cIndOp must have 6 digits");
    if (!/^\d{3}$/.test(invoice.ibsCbs.cst)) throw new Error("IBS/CBS CST must have 3 digits");
    if (!/^\d{6}$/.test(invoice.ibsCbs.classification)) {
      throw new Error("cClassTrib must have 6 digits");
    }
    if (invoice.provider.simples === 2) throw new Error("MEI does not inform IBS/CBS");
  }
  if (
    invoice.replaces && !/^\d{9}[0-9A-Z]{14}\d{22}[0-9A-Z]{4}\d$/.test(invoice.replaces.accessKey)
  ) {
    throw new Error("Invalid NFS-e access key to replace");
  }
}

/** Builds and signs the DPS (Declaração de Prestação de Serviço), layout 1.02. */
export async function buildDps(
  invoice: ServiceInvoice,
  certificate: Certificate,
): Promise<{ readonly id: string; readonly xml: string }> {
  validate(invoice);
  const id = dpsId(invoice);
  const offset = invoice.utcOffsetMinutes;
  const provider = invoice.provider;
  const ibsCbs = invoice.ibsCbs;

  const totalTaxes = provider.simples === 3
    ? el("totTrib", el("pTotTribSN", invoice.simplesTaxRate!.toFixed(2)))
    : el("totTrib", el("indTotTrib", 0));

  const infDPS = el(
    "infDPS",
    { Id: id },
    el("tpAmb", invoice.environment === "production" ? 1 : 2),
    el("dhEmi", formatDateTime(invoice.issuedAt, offset)),
    el("verAplic", `${invoice.software.name} ${invoice.software.version}`.slice(0, 20)),
    el("serie", invoice.series),
    el("nDPS", invoice.number),
    el("dCompet", date(invoice.competence ?? invoice.issuedAt, offset)),
    el("tpEmit", 1),
    el("finNFSe", 0),
    el("cLocEmi", invoice.cityCode),
    invoice.replaces
      ? el(
        "subst",
        el("chSubstda", invoice.replaces.accessKey),
        el("cMotivo", invoice.replaces.reason),
        invoice.replaces.description ? el("xMotivo", invoice.replaces.description) : null,
      )
      : null,
    el(
      "prest",
      ...partyChildren({ ...provider, name: undefined, address: undefined }),
      el(
        "regTrib",
        el("opSimpNac", provider.simples),
        provider.simples === 3 && provider.simplesRegime
          ? el("regApTribSN", provider.simplesRegime)
          : null,
        el("regEspTrib", provider.specialRegime ?? 0),
      ),
    ),
    invoice.customer ? el("toma", ...partyChildren(invoice.customer)) : null,
    el("indDest", 0),
    el(
      "serv",
      el(
        "locPrest",
        el("cLocPrestacao", invoice.service.cityCode ?? invoice.cityCode),
      ),
      el(
        "cServ",
        el("cTribNac", invoice.service.nationalCode),
        invoice.service.municipalCode ? el("cTribMun", invoice.service.municipalCode) : null,
        invoice.service.nbs ? el("cNBS", invoice.service.nbs) : null,
        el("xDescServ", invoice.service.description),
      ),
    ),
    el(
      "valores",
      el("vServPrest", el("vServ", money(invoice.amountCents))),
      invoice.unconditionalDiscountCents
        ? el(
          "vDescCondIncond",
          el("vDescIncond", money(invoice.unconditionalDiscountCents)),
        )
        : null,
      el(
        "trib",
        el(
          "tribMun",
          el("tribISSQN", 1),
          el("tpRetISSQN", invoice.issWithheld ? 2 : 1),
          invoice.issRate !== undefined ? el("pAliq", invoice.issRate.toFixed(2)) : null,
        ),
        totalTaxes,
      ),
    ),
    ibsCbs
      ? el(
        "IBSCBS",
        el("indFinal", ibsCbs.finalConsumer ? 1 : 0),
        el("cIndOp", ibsCbs.operationCode),
        el(
          "valores",
          el("trib", el("CST", ibsCbs.cst), el("cClassTrib", ibsCbs.classification)),
        ),
      )
      : null,
  );
  const signature = await signElement(infDPS, NFSE_NAMESPACE, certificate);
  return {
    id,
    xml: serialize(
      el("DPS", { xmlns: NFSE_NAMESPACE, versao: NFSE_VERSION }, infDPS, signature),
    ),
  };
}

export type NfseEvent =
  | { readonly type: "cancellation"; readonly reason: 1 | 2 | 9; readonly description: string }
  | {
    readonly type: "replacement";
    readonly reason: "01" | "02" | "03" | "04" | "05" | "99";
    readonly description?: string;
    readonly replacementKey: string;
  };

/** Builds and signs an event request (`pedRegEvento`) for an NFS-e. */
export async function buildEventRequest(input: {
  readonly accessKey: string;
  readonly authorTaxId: string;
  readonly event: NfseEvent;
  readonly environment: NfseEnvironment;
  readonly utcOffsetMinutes: number;
  readonly certificate: Certificate;
  readonly software: { readonly name: string; readonly version: string };
  readonly at?: Date;
}): Promise<string> {
  const event = input.event;
  const description = event.description?.trim();
  if (description !== undefined && (description.length < 15 || description.length > 255)) {
    throw new RangeError("Event description must have 15 to 255 characters");
  }
  if (event.type === "cancellation" && description === undefined) {
    throw new Error("Cancellation needs a description");
  }
  const type = event.type === "cancellation" ? "101101" : "105102";
  const author = taxIdElement(input.authorTaxId);
  const details = event.type === "cancellation"
    ? el(
      "e101101",
      el("xDesc", "Cancelamento de NFS-e"),
      el("cMotivo", event.reason),
      el("xMotivo", description!),
    )
    : el(
      "e105102",
      el("xDesc", "Cancelamento de NFS-e por Substituição"),
      el("cMotivo", event.reason),
      description ? el("xMotivo", description) : null,
      el("chSubstituta", event.replacementKey),
    );
  const infPedReg = el(
    "infPedReg",
    { Id: `PRE${input.accessKey}${type}` },
    el("tpAmb", input.environment === "production" ? 1 : 2),
    el("verAplic", `${input.software.name} ${input.software.version}`.slice(0, 20)),
    el("dhEvento", formatDateTime(input.at ?? new Date(), input.utcOffsetMinutes)),
    el(author.name === "CNPJ" ? "CNPJAutor" : "CPFAutor", input.authorTaxId),
    el("chNFSe", input.accessKey),
    details,
  );
  const signature = await signElement(infPedReg, NFSE_NAMESPACE, input.certificate);
  return serialize(
    el("pedRegEvento", { xmlns: NFSE_NAMESPACE, versao: NFSE_VERSION }, infPedReg, signature),
  );
}
