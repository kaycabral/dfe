import type { Certificate } from "./certificate.ts";
import { el, serialize, type XmlElement } from "./xml.ts";

const DSIG = "http://www.w3.org/2000/09/xmldsig#";
const C14N = "http://www.w3.org/TR/2001/REC-xml-c14n-20010315";
const ENVELOPED = `${DSIG}enveloped-signature`;
const RSA_SHA1 = `${DSIG}rsa-sha1`;
const SHA1 = `${DSIG}sha1`;

/**
 * Creates the enveloped XMLDSig `<Signature>` for an element carrying an `Id`
 * attribute, as required by the national fiscal layouts.
 *
 * `inheritedNamespace` is the default namespace in scope for the element
 * (declared on its parent); C14N of a document subset carries it along.
 */
export async function signElement(
  element: XmlElement,
  inheritedNamespace: string,
  certificate: Certificate,
): Promise<XmlElement> {
  const id = element.attributes?.Id;
  if (!id) throw new Error(`<${element.name}> has no Id attribute to sign`);

  const canonicalElement = serialize({
    ...element,
    attributes: { xmlns: inheritedNamespace, ...element.attributes },
  });
  const digest = base64(await sha1(canonicalElement));

  const signedInfo = el(
    "SignedInfo",
    el("CanonicalizationMethod", { Algorithm: C14N }),
    el("SignatureMethod", { Algorithm: RSA_SHA1 }),
    el(
      "Reference",
      { URI: `#${id}` },
      el(
        "Transforms",
        el("Transform", { Algorithm: ENVELOPED }),
        el("Transform", { Algorithm: C14N }),
      ),
      el("DigestMethod", { Algorithm: SHA1 }),
      el("DigestValue", digest),
    ),
  );

  const canonicalSignedInfo = serialize({
    ...signedInfo,
    attributes: { xmlns: DSIG },
  });
  const signatureValue = base64(
    await crypto.subtle.sign(
      "RSASSA-PKCS1-v1_5",
      certificate.signingKey,
      utf8(canonicalSignedInfo),
    ),
  );

  return el(
    "Signature",
    { xmlns: DSIG },
    signedInfo,
    el("SignatureValue", signatureValue),
    el(
      "KeyInfo",
      el("X509Data", el("X509Certificate", certificate.certificateBase64)),
    ),
  );
}

const encoder = new TextEncoder();

export function utf8(text: string): Uint8Array<ArrayBuffer> {
  return encoder.encode(text) as Uint8Array<ArrayBuffer>;
}

export async function sha1(text: string): Promise<ArrayBuffer> {
  return await crypto.subtle.digest("SHA-1", utf8(text));
}

export function base64(buffer: ArrayBuffer): string {
  let binary = "";
  for (const byte of new Uint8Array(buffer)) binary += String.fromCharCode(byte);
  return btoa(binary);
}

export function hex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer), (b) => b.toString(16).padStart(2, "0"))
    .join("");
}
