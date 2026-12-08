// @ts-types="@types/node-forge"
import forge from "node-forge";

/** An ICP-Brasil A1 certificate loaded in memory, ready to sign and to do mTLS. */
export interface Certificate {
  /** RSA private key for XMLDSig (WebCrypto, RSASSA-PKCS1-v1_5 / SHA-1). */
  readonly signingKey: CryptoKey;
  /** Leaf certificate, DER as base64, for `<X509Certificate>`. */
  readonly certificateBase64: string;
  /** PEM pair for TLS client authentication. */
  readonly certificatePem: string;
  readonly privateKeyPem: string;
  /** Holder CNPJ, digits only, when present in the certificate. */
  readonly cnpj: string | undefined;
  readonly subject: string;
  readonly notBefore: Date;
  readonly notAfter: Date;
}

export class CertificateError extends Error {
  override name = "CertificateError";
}

/** Loads a PKCS#12 (`.pfx`/`.p12`) A1 certificate from memory. */
export async function loadCertificate(
  pfx: Uint8Array,
  password: string,
): Promise<Certificate> {
  let p12: forge.pkcs12.Pkcs12Pfx;
  try {
    const asn1 = forge.asn1.fromDer(forge.util.binary.raw.encode(pfx));
    p12 = forge.pkcs12.pkcs12FromAsn1(asn1, password);
  } catch (error) {
    const message = String(error).toLowerCase();
    throw new CertificateError(
      message.includes("mac") || message.includes("password")
        ? "Invalid certificate password"
        : "Unreadable PKCS#12 certificate",
    );
  }

  const key = firstBag(p12, forge.pki.oids.pkcs8ShroudedKeyBag)?.key ??
    firstBag(p12, forge.pki.oids.keyBag)?.key;
  if (!key) throw new CertificateError("Certificate has no private key");

  const certificate = leafCertificate(p12, key as forge.pki.rsa.PrivateKey);
  const der = forge.asn1.toDer(forge.pki.certificateToAsn1(certificate))
    .getBytes();
  const pkcs8 = forge.asn1.toDer(
    forge.pki.wrapRsaPrivateKey(forge.pki.privateKeyToAsn1(key)),
  ).getBytes();

  const signingKey = await crypto.subtle.importKey(
    "pkcs8",
    binaryToBytes(pkcs8),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-1" },
    false,
    ["sign"],
  );

  const commonName = String(
    certificate.subject.getField("CN")?.value ?? "",
  );
  return {
    signingKey,
    certificateBase64: forge.util.encode64(der),
    certificatePem: forge.pki.certificateToPem(certificate),
    privateKeyPem: forge.pki.privateKeyToPem(key),
    cnpj: /(\d{14})\s*$/.exec(commonName)?.[1],
    subject: commonName,
    notBefore: certificate.validity.notBefore,
    notAfter: certificate.validity.notAfter,
  };
}

export function assertValidAt(certificate: Certificate, instant: Date): void {
  if (instant < certificate.notBefore || instant > certificate.notAfter) {
    throw new CertificateError(
      `Certificate is not valid at ${instant.toISOString()} ` +
        `(valid ${certificate.notBefore.toISOString()} – ` +
        `${certificate.notAfter.toISOString()})`,
    );
  }
}

function firstBag(p12: forge.pkcs12.Pkcs12Pfx, type: string) {
  return p12.getBags({ bagType: type })[type]?.[0];
}

/** The certificate whose public key matches the private key. */
function leafCertificate(
  p12: forge.pkcs12.Pkcs12Pfx,
  key: forge.pki.rsa.PrivateKey,
): forge.pki.Certificate {
  const type = forge.pki.oids.certBag;
  const certificates = (p12.getBags({ bagType: type })[type] ?? [])
    .map((bag) => bag.cert)
    .filter((cert): cert is forge.pki.Certificate => Boolean(cert));
  const leaf = certificates.find((cert) =>
    (cert.publicKey as forge.pki.rsa.PublicKey).n.equals(key.n)
  );
  if (!leaf) throw new CertificateError("Certificate not found in PKCS#12");
  return leaf;
}

function binaryToBytes(binary: string): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}
