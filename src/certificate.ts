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
  const { key, certificates } = (await readPbes2(pfx, password)) ??
    readWithForge(pfx, password);
  if (!key) throw new CertificateError("Certificate has no private key");

  const certificate = leafCertificate(certificates, key);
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

interface Contents {
  key: forge.pki.rsa.PrivateKey | undefined;
  certificates: forge.pki.Certificate[];
}

/** Legacy path: node-forge handles PKCS#12 PBE (3DES, RC2) and verifies the MAC. */
function readWithForge(pfx: Uint8Array, password: string): Contents {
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
  const bags = (type: string) => p12.getBags({ bagType: type })[type] ?? [];
  const key = bags(forge.pki.oids.pkcs8ShroudedKeyBag)[0]?.key ??
    bags(forge.pki.oids.keyBag)[0]?.key;
  return {
    key: key as forge.pki.rsa.PrivateKey | undefined,
    certificates: bags(forge.pki.oids.certBag)
      .map((bag) => bag.cert)
      .filter((cert): cert is forge.pki.Certificate => Boolean(cert)),
  };
}

const OID = {
  data: "1.2.840.113549.1.7.1",
  encryptedData: "1.2.840.113549.1.7.6",
  pbes2: "1.2.840.113549.1.5.13",
  pbkdf2: "1.2.840.113549.1.5.12",
  keyBag: "1.2.840.113549.1.12.10.1.1",
  shroudedKeyBag: "1.2.840.113549.1.12.10.1.2",
  certBag: "1.2.840.113549.1.12.10.1.3",
  x509Certificate: "1.2.840.113549.1.9.22.1",
};

const PRF: Record<string, string> = {
  "1.2.840.113549.2.7": "SHA-1",
  "1.2.840.113549.2.9": "SHA-256",
  "1.2.840.113549.2.10": "SHA-384",
  "1.2.840.113549.2.11": "SHA-512",
};

const AES_CBC: Record<string, number> = {
  "2.16.840.1.101.3.4.1.2": 128,
  "2.16.840.1.101.3.4.1.22": 192,
  "2.16.840.1.101.3.4.1.42": 256,
};

class NotPbes2 extends Error {}

/**
 * PBES2 path (PBKDF2 + AES-CBC, what NSS/Chrome and OpenSSL 3 export), decrypted
 * with native WebCrypto: node-forge runs PBKDF2 in pure JS, which takes seconds
 * at 600,000 iterations. The PKCS#12 MAC is not verified here, since its KDF
 * (RFC 7292 Appendix B) has no native implementation; the password is proven by
 * the AES-CBC padding and the ASN.1 of every decrypted bag instead. Returns
 * `undefined` when any part uses another scheme, to fall back to node-forge.
 */
async function readPbes2(
  pfx: Uint8Array,
  password: string,
): Promise<Contents | undefined> {
  let safes: forge.asn1.Asn1[];
  try {
    const root = children(forge.asn1.fromDer(forge.util.binary.raw.encode(pfx)));
    const authSafe = children(root[1]);
    if (oid(authSafe[0]) !== OID.data) return undefined;
    safes = children(parse(octets(children(authSafe[1])[0])));
  } catch {
    return undefined;
  }

  const contents: Contents = { key: undefined, certificates: [] };
  try {
    for (const safe of safes) {
      const [type, content] = children(safe);
      let bags: forge.asn1.Asn1[];
      if (oid(type) === OID.data) {
        bags = children(parse(octets(children(content)[0])));
      } else if (oid(type) === OID.encryptedData) {
        const info = children(children(children(content)[0])[1]);
        bags = children(parse(await decrypt(info[1], octets(info[2]), password)));
      } else {
        return undefined;
      }
      for (const bag of bags) {
        const [id, value] = children(bag);
        const inner = children(value)[0];
        if (oid(id) === OID.shroudedKeyBag) {
          const [algorithm, data] = children(inner);
          contents.key ??= privateKey(parse(await decrypt(algorithm, octets(data), password)));
        } else if (oid(id) === OID.keyBag) {
          contents.key ??= privateKey(inner);
        } else if (oid(id) === OID.certBag) {
          const [certId, certValue] = children(inner);
          if (oid(certId) !== OID.x509Certificate) continue;
          contents.certificates.push(
            forge.pki.certificateFromAsn1(parse(octets(children(certValue)[0]))),
          );
        }
      }
    }
  } catch (error) {
    if (error instanceof NotPbes2) return undefined;
    throw new CertificateError("Invalid certificate password");
  }
  return contents;
}

async function decrypt(
  algorithm: forge.asn1.Asn1,
  data: string,
  password: string,
): Promise<string> {
  const [scheme, params] = children(algorithm);
  if (oid(scheme) !== OID.pbes2) throw new NotPbes2();
  const [kdf, cipher] = children(params);
  const [kdfId, kdfParams] = children(kdf);
  const [cipherId, iv] = children(cipher);
  const length = AES_CBC[oid(cipherId)];
  if (oid(kdfId) !== OID.pbkdf2 || !length) throw new NotPbes2();

  const [salt, iterations, ...rest] = children(kdfParams);
  const prfAlgorithm = rest.find((node) => node.type === forge.asn1.Type.SEQUENCE);
  const hash = prfAlgorithm ? PRF[oid(children(prfAlgorithm)[0])] : "SHA-1";
  if (!hash) throw new NotPbes2();

  const material = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  const key = await crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: binaryToBytes(octets(salt)),
      iterations: forge.asn1.derToInteger(String(iterations.value)),
      hash,
    },
    material,
    { name: "AES-CBC", length },
    false,
    ["decrypt"],
  );
  const plain = await crypto.subtle.decrypt(
    { name: "AES-CBC", iv: binaryToBytes(octets(iv)) },
    key,
    binaryToBytes(data),
  );
  return forge.util.binary.raw.encode(new Uint8Array(plain));
}

function privateKey(info: forge.asn1.Asn1): forge.pki.rsa.PrivateKey {
  return forge.pki.privateKeyFromAsn1(info) as forge.pki.rsa.PrivateKey;
}

function parse(der: string): forge.asn1.Asn1 {
  return forge.asn1.fromDer(der);
}

function children(node: forge.asn1.Asn1): forge.asn1.Asn1[] {
  if (!Array.isArray(node.value)) throw new Error("Expected a constructed ASN.1 value");
  return node.value;
}

function oid(node: forge.asn1.Asn1): string {
  return forge.asn1.derToOid(String(node.value));
}

/** OCTET STRING contents, joining BER constructed segments. */
function octets(node: forge.asn1.Asn1): string {
  return Array.isArray(node.value) ? node.value.map(octets).join("") : node.value;
}

/** The certificate whose public key matches the private key. */
function leafCertificate(
  certificates: forge.pki.Certificate[],
  key: forge.pki.rsa.PrivateKey,
): forge.pki.Certificate {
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
