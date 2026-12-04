/**
 * Staff sesijas paroles versija (`pv`). Bez server-only, lai testējams.
 */

import { createHash } from "node:crypto";

/** Īss hash no `passwordHash` (neatklāj hash klientam). */
export function staffPasswordVersion(passwordHash: string): string {
  return createHash("sha256").update(`staff-pv:${passwordHash}`).digest("hex").slice(0, 16);
}

export type StaffPasswordPvUser = {
  passwordHash: string | null;
  /** `undefined` = pārejas periods pēc deploy (nav jāprasa `pv` sīkdatnē). */
  passwordPv?: string | null;
};

/**
 * Vai sīkdatnes `pv` atbilst lietotāja parolei.
 * Ja lietotājam vēl nav `passwordPv` (legacy), pieņem jebkuru sesiju, arī bez `pv` sīkdatnē.
 */
export function isStaffSessionPasswordCurrent(
  cookiePv: string | undefined,
  user: StaffPasswordPvUser,
): boolean {
  if (user.passwordPv === undefined || user.passwordPv === null) {
    return true;
  }
  if (!cookiePv) return false;
  return cookiePv === user.passwordPv;
}

/** Pēc paroles uzstādīšanas vai maiņas ierakstā. */
export function staffPasswordPvForHash(passwordHash: string): string {
  return staffPasswordVersion(passwordHash);
}