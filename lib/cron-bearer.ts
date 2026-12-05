import { timingSafeEqual } from "node:crypto";

/** `Authorization: Bearer <secret>` pret vienu vai vairākiem noslēpumiem, konstantā laikā. */
export function bearerMatchesAnySecret(
  authorization: string | null | undefined,
  secrets: readonly (string | null | undefined)[],
): boolean {
  const auth = authorization?.trim() ?? "";
  if (!auth.startsWith("Bearer ")) return false;
  const presented = Buffer.from(auth.slice("Bearer ".length), "utf8");
  let ok = false;
  for (const raw of secrets) {
    const secret = raw?.trim() ?? "";
    if (!secret) continue;
    const expected = Buffer.from(secret, "utf8");
    if (expected.length === presented.length && timingSafeEqual(expected, presented)) ok = true;
  }
  return ok;
}

/** Cron vārti: `Authorization: Bearer` pret CRON_SECRET (Vercel Cron to sūta) vai citiem dotajiem noslēpumiem. */
export function cronSecretGate(
  authorization: string | null | undefined,
  secrets: readonly (string | null | undefined)[] = [process.env.CRON_SECRET],
): { ok: true } | { ok: false; status: number; error: string } {
  const list = secrets.map((s) => s?.trim() ?? "").filter(Boolean);
  if (list.length === 0) return { ok: false, status: 503, error: "missing_cron_secret" };
  const auth = authorization?.trim() ?? "";
  if (!auth) return { ok: false, status: 401, error: "missing_authorization" };
  return bearerMatchesAnySecret(auth, list) ? { ok: true } : { ok: false, status: 403, error: "forbidden" };
}

export type CronScheduledGateResult =
  | { ok: false; status: number; error: string }
  | { ok: true; execute: true }
  | { ok: true; skipped: "non-production" };

/**
 * Vai drīkst veikt cron blakus efektus (rakstīt, sūtīt, ārējie izsaukumi).
 * Preview (`VERCEL_ENV=preview`) - nē. Lokāli / testos (bez preview) - jā, ja nav CRON_ALLOW_NON_PRODUCTION=0.
 * Tests var piespiest izpildi uz preview ar `CRON_ALLOW_NON_PRODUCTION=1`.
 */
export function cronAllowsScheduledSideEffects(
  env: Record<string, string | undefined> = process.env,
): boolean {
  if (env.CRON_ALLOW_NON_PRODUCTION === "1") return true;
  if (env.CRON_ALLOW_NON_PRODUCTION === "0") return false;
  return env.VERCEL_ENV?.trim() !== "preview";
}

/** Auth + preview aizsardzība: pēc veiksmīga Bearer, preview atgriež `skipped: non-production`. */
export function cronScheduledGate(
  authorization: string | null | undefined,
  secrets: readonly (string | null | undefined)[] = [process.env.CRON_SECRET],
  env: Record<string, string | undefined> = process.env,
): CronScheduledGateResult {
  const authGate = cronSecretGate(authorization, secrets);
  if (!authGate.ok) return authGate;
  if (!cronAllowsScheduledSideEffects(env)) {
    return { ok: true, skipped: "non-production" };
  }
  return { ok: true, execute: true };
}
