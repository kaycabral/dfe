import { assert, assertEquals, assertMatch, assertThrows } from "@std/assert";
import { buildConsumerInvoice } from "../src/nfce/build.ts";
import {
  consumerLookup,
  contingencyAuthorizer,
  contingencyServiceUrl,
  nationalServiceUrl,
  type Service,
  serviceUrl,
  stateByCode,
  stateInfo,
  STATES,
  UnsupportedStateError,
} from "../src/states.ts";
import { certificate, invoice } from "./helpers.ts";

const SERVICES: Service[] = [
  "authorization",
  "authorizationResult",
  "protocolQuery",
  "status",
  "event",
  "numberVoiding",
];

Deno.test("states: all 27 states with unique IBGE codes", () => {
  assertEquals(STATES.length, 27);
  const codes = STATES.map((state) => stateInfo(state).code);
  assertEquals(new Set(codes).size, 27);
  for (const state of STATES) assertEquals(stateByCode(stateInfo(state).code), state);
});

Deno.test("states: every state resolves every service of both models over https", () => {
  for (const state of STATES) {
    for (const model of ["nfe", "nfce"] as const) {
      for (const environment of ["production", "homologation"] as const) {
        for (const service of SERVICES) {
          assertMatch(serviceUrl(state, model, environment, service), /^https:\/\/[^\s]+$/);
        }
      }
    }
  }
});

Deno.test("states: production and homologation never share an authorization endpoint", () => {
  for (const state of STATES) {
    for (const model of ["nfe", "nfce"] as const) {
      assert(
        serviceUrl(state, model, "production", "authorization") !==
          serviceUrl(state, model, "homologation", "authorization"),
        `${state} ${model}`,
      );
    }
  }
});

Deno.test("states: authorizers per model", () => {
  assertEquals(stateInfo("AM").authorizers, { nfe: "AM", nfce: "AM" });
  assertEquals(stateInfo("BA").authorizers, { nfe: "BA", nfce: "SVRS" });
  assertEquals(stateInfo("MA").authorizers, { nfe: "SVAN", nfce: "SVRS" });
  assertEquals(stateInfo("PI").authorizers, { nfe: "SVRS", nfce: "SVRS" });
  assertMatch(serviceUrl("PI", "nfce", "production", "authorization"), /svrs\.rs\.gov\.br/);
});

Deno.test("states: NFC-e lookup URLs belong to the state, even under SVRS", () => {
  for (const state of STATES) {
    for (const environment of ["production", "homologation"] as const) {
      const lookup = consumerLookup(state, environment);
      assert(lookup.qrCodeUrl.length > 0 && lookup.lookupUrl.length > 0, state);
    }
  }
  assertMatch(consumerLookup("PI", "production").qrCodeUrl, /sefaz\.pi\.gov\.br/);
  assertEquals(
    consumerLookup("AM", "homologation").qrCodeUrl,
    "https://sistemas.sefaz.am.gov.br/nfceweb-hom/consultarNFCe.jsp",
  );
});

Deno.test("states: local time offsets", () => {
  assertEquals(stateInfo("AC").utcOffsetMinutes, -300);
  assertEquals(stateInfo("AM").utcOffsetMinutes, -240);
  assertEquals(stateInfo("MT").utcOffsetMinutes, -240);
  assertEquals(stateInfo("SP").utcOffsetMinutes, -180);
});

Deno.test("states: NF-e contingency authorizer covers every state", () => {
  for (const state of STATES) {
    const authorizer = contingencyAuthorizer(state);
    assertMatch(contingencyServiceUrl(authorizer, "production", "authorization"), /^https:\/\//);
  }
  assertEquals(contingencyAuthorizer("AM"), "SVC-RS");
  assertEquals(contingencyAuthorizer("SP"), "SVC-AN");
  assertMatch(nationalServiceUrl("production", "event"), /nfe\.fazenda\.gov\.br/);
});

Deno.test("states: unknown state", () => {
  assertThrows(() => stateInfo("XX"), UnsupportedStateError);
  assertThrows(() => stateByCode(99), UnsupportedStateError);
});

Deno.test("states: builds an NFC-e for another state", async () => {
  const issuer = {
    ...invoice.issuer,
    stateRegistration: "110042490114",
    address: {
      ...invoice.issuer.address,
      cityCode: "3550308",
      cityName: "Sao Paulo",
      state: "SP",
      postalCode: "01310100",
    },
  };
  const built = await buildConsumerInvoice({ ...invoice, issuer }, {
    environment: "homologation",
    certificate,
    software: { name: "dfe", version: "0.1.0" },
  });
  assert(built.accessKey.startsWith("35"));
  assertEquals(built.qrCodeUrl.split("?")[0], consumerLookup("SP", "homologation").qrCodeUrl);
  assertMatch(built.xml, /<dhEmi>[^<]+-03:00<\/dhEmi>/);
});
