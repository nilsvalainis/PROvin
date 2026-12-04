/**
 * Admin AI maršrutu kļūdas: detaļa tikai servera logā, klients redz tikai `error` kodu.
 */

const SECRET_IN_LOG =
  /(sk-[a-zA-Z0-9_-]{8,}|Bearer\s+\S+|GROQ_API_KEY|ANTHROPIC_API_KEY|GEMINI_API_KEY)/gi;

export function redactSecretsForLog(text: string): string {
  return text.replace(SECRET_IN_LOG, "[redacted]");
}

export function adminAiErrorMessage(e: unknown): string {
  return e instanceof Error ? e.message : String(e ?? "unknown");
}

/** Žurnāls ar pilnu ziņu (bez atslēgu); atgriež kļūdas kodu / message pārbaudēm. */
export function logAdminAiRouteError(logPrefix: string, e: unknown): string {
  const msg = adminAiErrorMessage(e);
  console.error(logPrefix, redactSecretsForLog(msg));
  return msg;
}

/** Atgriež tikai klientam drošu `error` kodu; `knownClientErrors` = kļūdas kods → HTTP statuss. */
export function adminAiRouteCatchResult(
  logPrefix: string,
  e: unknown,
  knownClientErrors?: Readonly<Record<string, number>>,
): { error: string; status: number } {
  const msg = logAdminAiRouteError(logPrefix, e);
  const known = knownClientErrors?.[msg];
  if (known !== undefined) return { error: msg, status: known };
  return { error: "generation_failed", status: 502 };
}