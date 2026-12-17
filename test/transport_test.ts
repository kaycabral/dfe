import { assert, assertEquals } from "@std/assert";
import { isNumberUnavailableCode } from "../src/nfce/client.ts";
import { describeError, isTransportFailure, SefazHttpError } from "../src/transport.ts";

Deno.test("transport: network failures from fetch count as transport failures", () => {
  const tls = new TypeError(
    "error sending request for url (https://hom.svc.fazenda.gov.br/NFeAutorizacao4): client error (Connect)",
    { cause: new Error("peer misbehaved: renegotiation is not supported") },
  );
  assert(isTransportFailure(tls));
  assert(isTransportFailure(new DOMException("Signal timed out.", "TimeoutError")));
  assert(isTransportFailure(new SefazHttpError(503, "")));
  assert(isTransportFailure(new Error("wrapped", { cause: new TypeError("fetch failed") })));
  const reset = new Error("reset");
  reset.name = "ConnectionReset";
  assert(isTransportFailure(reset));
});

Deno.test("transport: bugs and bad input are not transport failures", () => {
  assert(!isTransportFailure(new TypeError("Cannot read properties of undefined (reading 'x')")));
  assert(!isTransportFailure(new SefazHttpError(400, "")));
  assert(!isTransportFailure(new RangeError("DPS number must be a positive integer")));
  assert(!isTransportFailure("boom"));
  assert(!isTransportFailure(null));
});

Deno.test("transport: describes the cause chain without long digit runs", () => {
  const error = new TypeError("error sending request", {
    cause: new Error("Invalid CPF/CNPJ: 12345678901"),
  });
  assertEquals(
    describeError(error),
    "TypeError: error sending request <- Error: Invalid CPF/CNPJ: [digits]",
  );
  assertEquals(describeError("x"), "non-error: string");
  assertEquals(describeError(new Error("a".repeat(20)), 10), "Error: aaa...");
});

Deno.test("nfce: 206 and 539 mean the number is gone, other codes do not", () => {
  assert(isNumberUnavailableCode(206));
  assert(isNumberUnavailableCode(539));
  assert(!isNumberUnavailableCode(100));
  assert(!isNumberUnavailableCode(204));
});
