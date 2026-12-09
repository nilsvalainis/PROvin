/**
 * API maršrutu kļūdu apstrāde: žurnāls serverī, klientam tikai stabilas kļūdu pogas.
 */

export function routeErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/** Vai kļūda, visticamāk, ir no `req.json()` / JSON.parse. */
export function isLikelyJsonParseError(err: unknown): boolean {
  if (err instanceof SyntaxError) return true;
  if (err instanceof Error) {
    return /JSON|Unexpected token|Unexpected end/i.test(err.message);
  }
  return false;
}

/** Pieraksta pilnu kļūdu Vercel logos (ar stack, ja ir). */
export function logRouteError(tag: string, err: unknown, extra?: Record<string, unknown>): void {
  const msg = routeErrorMessage(err);
  const stack = err instanceof Error ? err.stack : undefined;
  if (extra && Object.keys(extra).length > 0) {
    console.error(`[${tag}]`, { ...extra, message: msg, stack });
    return;
  }
  console.error(`[${tag}]`, msg, stack ?? "");
}

/**
 * Ja store/metode met ar zināmu kodu `Error.message`, atgriež to; citādi `fallback` (nevis DB/ceļu teksts).
 */
export function allowlistedThrownCode(message: string, allowed: readonly string[], fallback: string): string {
  const m = message.trim();
  return allowed.includes(m) ? m : fallback;
}