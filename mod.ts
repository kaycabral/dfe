/**
 * Brazilian electronic fiscal documents (DF-e) for TypeScript.
 *
 * Builds, signs and transmits NFC-e (model 65) with no native dependencies,
 * running on Deno, Supabase Edge Functions and other WebCrypto runtimes.
 *
 * @module
 */

export { buildAccessKey, checkDigit, isValidAccessKey } from "./src/access-key.ts";
export {
  assertValidAt,
  type Certificate,
  CertificateError,
  loadCertificate,
} from "./src/certificate.ts";
export {
  createFakeSefaz,
  createTestCertificate,
  type FakeInboundInvoice,
  type FakeRegistry,
  type FakeRejection,
  type FakeSefazOptions,
} from "./src/fake.ts";
export { ICP_BRASIL_ROOT_V10, SEFAZ_CA_CERTIFICATES } from "./src/ca.ts";
export { createDenoFetch } from "./src/deno.ts";
export { lineTotalCents } from "./src/line-total.ts";
export { createRelayFetch, FiscalRelayError, type RelayFetchOptions } from "./src/relay.ts";
export {
  type ConsumerLookup,
  consumerLookup,
  type ContingencyAuthorizer,
  contingencyAuthorizer,
  contingencyServiceUrl,
  isState,
  type Model,
  nationalServiceUrl,
  type Service,
  serviceUrl,
  type State,
  stateByCode,
  type StateInfo,
  stateInfo,
  STATES,
  UnsupportedStateError,
} from "./src/states.ts";
export {
  hasRegistryService,
  lookupRegistry,
  parseRegistryResponse,
  REGISTRY_STATES,
  type RegistryAddress,
  type RegistryEntry,
  type RegistryLookupOptions,
  type RegistryQuery,
  registryRequest,
  type RegistryResult,
  registryServiceUrl,
} from "./src/registry.ts";
export { describeError, type Fetch, isTransportFailure, SefazHttpError } from "./src/transport.ts";
export {
  buildConsumerInvoice,
  buildInvoice,
  type BuildOptions,
  type BuiltDocument,
  type BuiltInvoice,
} from "./src/nfce/build.ts";
export {
  attachProtocol,
  type AuthorizationResult,
  type CancellationResult,
  type EventResult,
  type InvoiceAuthorizationResult,
  isAuthorizedCode,
  isNumberUnavailableCode,
  NfceClient,
  type NfceClientOptions,
  NfeClient,
  type NfeClientOptions,
  type ProtocolQueryResult,
  type SefazStatus,
  type VoidingResult,
} from "./src/nfce/client.ts";
export {
  cancellationEvent,
  CORRECTION_TERMS,
  correctionEvent,
  eventBatch,
  type VoidingInput,
  voidingRequest,
} from "./src/nfce/events.ts";
export {
  type DanfeLogo,
  type DanfeOptions,
  type DanfePromo,
  renderDanfe,
} from "./src/nfce/danfe.ts";
export { renderDanfeA4 } from "./src/nfce/danfe-a4.ts";
export {
  parseScaleLabel,
  type ScaleLabel,
  type ScaleLabelLayout,
  weightFromPrice,
} from "./src/nfce/scale.ts";
export { code128cSvg } from "./src/nfce/barcode.ts";
export { qrCodeUrl, type QrCodeVersion } from "./src/nfce/qrcode.ts";
export type * from "./src/nfce/types.ts";
export { isValidStateRegistration, STATE_REGISTRATION_STATES } from "./src/state-registration.ts";
export { IBS_CBS_RATES_2026 } from "./src/nfce/ibs-cbs.ts";
export {
  assertClassification,
  type Classification,
  classification,
  CLASSIFICATION_TABLE_VERSION,
  type ClassificationDocument,
  ClassificationError,
  CLASSIFICATIONS,
  classificationsFor,
  TAX_SITUATIONS,
  type TaxSituation,
  taxSituation,
} from "./src/nfce/classification.ts";
export {
  buildDps,
  buildEventRequest,
  dpsId,
  NFSE_NAMESPACE,
  type NfseAddress,
  type NfseEnvironment,
  type NfseEvent,
  type NfseIbsCbs,
  type NfseParty,
  type NfseProvider,
  type ServiceInvoice,
} from "./src/nfse/dps.ts";
export {
  gunzipBase64,
  gzipBase64,
  NfseClient,
  type NfseClientOptions,
  type NfseEventResult,
  type NfseIssueResult,
  type NfseMessage,
} from "./src/nfse/client.ts";
export {
  type MunicipalAgreement,
  type MunicipalRate,
  type MunicipalService,
  NfseParametersClient,
  NfseParametersError,
  type NfseParametersOptions,
} from "./src/nfse/parameters.ts";
export {
  type DistributedDocument,
  DISTRIBUTION_BLOCKED,
  DISTRIBUTION_FOUND,
  DISTRIBUTION_NOTHING_FOUND,
  DistributionClient,
  type DistributionOptions,
  type DistributionParty,
  distributionRequest,
  type DistributionResult,
  type FullInvoice,
  type InvoiceEvent,
  type InvoiceItem,
  type InvoiceSummary,
  isDistributionDrained,
  type OtherDocument,
  parseDistributionResponse,
  parseDocument,
  parseFullInvoice,
  validGtin,
} from "./src/nfe/distribution.ts";
export {
  type Manifestation,
  type ManifestationBatchResult,
  ManifestationClient,
  type ManifestationClientOptions,
  manifestationEvent,
  type ManifestationInput,
  type ManifestationResult,
  MANIFESTATIONS,
  MAX_EVENTS_PER_BATCH,
  NATIONAL_BODY,
  parseManifestationResponse,
} from "./src/nfe/manifestation.ts";
