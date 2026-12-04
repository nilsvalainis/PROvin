import "server-only";

import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { isSafeB2bPartnerId } from "@/lib/b2b-partner-account";
import { isB2bPartnerSessionTokenLive, revokeSignedSessionToken } from "@/lib/server-session-revocation";

const COOKIE_NAME = "provin_b2b_partner";
const TOKEN_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const DEV_FALLBACK_SECRET = "provin-local-dev-secret-min-16-chars";

export type B2bPartnerServerSession = {
  partnerId: string;
  email: string;
  /**
   * Paroles versija (īss hash no `passwordHash`). Pēc paroles maiņas vai atiestatīšanas
   * vecās sīkdatnes vairs neder. Sīkdatnēm pirms šī lauka tā nav (derīgas līdz `exp`).
   */
  pv?: string;
};

/** Paroles versija sesijai: neatklāj hash, tikai salīdzināšanai. */
export function b2bPartnerPasswordVersion(passwordHash: string): string {
  return createHash("sha256").update(`b2b-partner-pv:${passwordHash}`).digest("hex").slice(0, 16);
}

/** Vai sesija atbilst partnera pašreizējai parolei (`pv` nav = veca sīkdatne, pieņem). */
export function isB2bPartnerSessionPasswordCurrent(
  session: Pick<B2bPartnerServerSession, "pv">,
  passwordHash: string,
): boolean {
  if (!session.pv) return true;
  return session.pv === b2bPartnerPasswordVersion(passwordHash);
}

export function resolveB2bPartnerSessionSecret(env: NodeJS.ProcessEnv = process.env): string {
  const dedicated = env.B2B_PARTNER_SESSION_SECRET?.trim() ?? "";
  if (dedicated) return dedicated;
  if (env.NODE_ENV !== "production") return DEV_FALLBACK_SECRET;
  return "";
}

function resolveSecret(): string {
  return resolveB2bPartnerSessionSecret();
}

function signSession(session: B2bPartnerServerSession): string {
  const secret = resolveSecret();
  if (!secret) throw new Error("B2B partner session secret nav iestatīts");
  const exp = Date.now() + TOKEN_MAX_AGE_MS;
  const payload = Buffer.from(
    JSON.stringify({
      partnerId: session.partnerId,
      email: session.email,
      ...(session.pv ? { pv: session.pv } : {}),
      exp,
    }),
    "utf8",
  ).toString("base64url");
  const sig = createHmac("sha256", secret).update(payload).digest("hex");
  return `${payload}.${sig}`;
}

type ParsedB2bPartnerSession = B2bPartnerServerSession & { exp: number };

function readSessionFromToken(token: string): ParsedB2bPartnerSession | null {
  const secret = resolveSecret();
  if (!secret) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  try {
    const expected = createHmac("sha256", secret).update(payload).digest("hex");
    const a = Buffer.from(sig, "hex");
    const b = Buffer.from(expected, "hex");
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
    const data = JSON.parse(Buffer.from(payload, "base64url").toString()) as {
      partnerId?: unknown;
      email?: unknown;
      pv?: unknown;
      exp?: unknown;
    };
    if (typeof data.exp !== "number" || data.exp <= Date.now()) return null;
    const partnerId = typeof data.partnerId === "string" ? data.partnerId.trim() : "";
    const email = typeof data.email === "string" ? data.email.trim() : "";
    if (!isSafeB2bPartnerId(partnerId) || !email.includes("@")) return null;
    const pv = typeof data.pv === "string" && /^[0-9a-f]{16}$/.test(data.pv) ? data.pv : undefined;
    const base = pv ? { partnerId, email, pv } : { partnerId, email };
    return { ...base, exp: data.exp };
  } catch {
    return null;
  }
}

export async function readB2bPartnerServerSession(): Promise<B2bPartnerServerSession | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  if (!token) return null;
  const parsed = readSessionFromToken(token);
  if (!parsed) return null;
  if (!(await isB2bPartnerSessionTokenLive(token, parsed))) return null;
  const { partnerId, email, pv } = parsed;
  return pv ? { partnerId, email, pv } : { partnerId, email };
}

export async function readB2bPartnerServerEmail(): Promise<string | null> {
  const session = await readB2bPartnerServerSession();
  return session?.email ?? null;
}

export async function writeB2bPartnerServerSession(session: {
  partnerId: string;
  email: string;
  passwordHash: string;
}): Promise<void> {
  const cookieStore = await cookies();
  const token = signSession({
    partnerId: session.partnerId,
    email: session.email,
    pv: b2bPartnerPasswordVersion(session.passwordHash),
  });
  cookieStore.set(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: Math.floor(TOKEN_MAX_AGE_MS / 1000),
    secure: process.env.NODE_ENV === "production",
  });
}

export async function clearB2bPartnerServerSession(): Promise<void> {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  if (token) {
    const parsed = readSessionFromToken(token);
    if (parsed) await revokeSignedSessionToken(token, parsed.exp).catch(() => undefined);
  }
  cookieStore.delete(COOKIE_NAME);
}
