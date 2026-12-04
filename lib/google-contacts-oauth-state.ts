import { createHmac, timingSafeEqual } from "node:crypto";

import { resolveAdminSessionSecret } from "@/lib/admin-session-token";

const MIN_SECRET_LEN = 16;

/** OAuth `state` parakstam der tikai konfigurēts ADMIN_SECRET (≥ 16); bez „dev” rezerves produkcijā. */
export function resolveGoogleContactsOauthStateSecret(env: NodeJS.ProcessEnv = process.env): string {
  const s = resolveAdminSessionSecret(env);
  return s.length >= MIN_SECRET_LEN ? s : "";
}

export function signGoogleContactsOauthState(nonce: string, env: NodeJS.ProcessEnv = process.env): string | null {
  const secret = resolveGoogleContactsOauthStateSecret(env);
  if (!secret) return null;
  const sig = createHmac("sha256", secret).update(nonce).digest("hex");
  return `${nonce}.${sig}`;
}

export function verifyGoogleContactsOauthState(
  cookieVal: string,
  queryState: string,
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  if (!cookieVal || cookieVal !== queryState) return false;
  const parts = cookieVal.split(".");
  if (parts.length !== 2) return false;
  const [nonce, sig] = parts;
  const secret = resolveGoogleContactsOauthStateSecret(env);
  if (!secret || !nonce || !sig) return false;
  const expected = createHmac("sha256", secret).update(nonce).digest("hex");
  try {
    const a = Buffer.from(sig, "hex");
    const b = Buffer.from(expected, "hex");
    return a.length === b.length && timingSafeEqual(a, b);
  } catch {
    return false;
  }
}