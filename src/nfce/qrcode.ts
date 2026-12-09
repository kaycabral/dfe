import { hex, sha1 } from "../signature.ts";
import type { CscToken } from "./types.ts";

export type QrCodeVersion = 2 | 3;

export interface QrCodeInput {
  readonly baseUrl: string;
  readonly accessKey: string;
  /** `tpAmb`: 1 production, 2 homologation. */
  readonly environmentCode: 1 | 2;
  readonly version: QrCodeVersion;
  /** Required by version 2 only. */
  readonly csc?: CscToken;
}

/**
 * QR Code content for online emission.
 *
 * - v3: `p=key|3|tpAmb`, no secret involved.
 * - v2: `p=key|2|tpAmb|idCSC|hash`, hash = uppercase hex SHA-1 of the
 *   parameters (without hash) concatenated with the CSC secret.
 */
export async function qrCodeUrl(input: QrCodeInput): Promise<string> {
  const { accessKey, environmentCode, version, baseUrl } = input;
  if (version === 3) return `${baseUrl}?p=${accessKey}|3|${environmentCode}`;

  if (!input.csc) throw new Error("QR Code v2 requires a CSC token");
  const params = `${accessKey}|2|${environmentCode}|${Number(input.csc.id)}`;
  const hash = hex(await sha1(params + input.csc.secret)).toUpperCase();
  return `${baseUrl}?p=${params}|${hash}`;
}
