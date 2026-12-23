import "server-only";

/**
 * AI kritiķa mēneša griesti (USD). Pirms izsaukuma rezervē tā AUGŠĒJO cenu (visa ievade + pilni izejas griesti), tāpēc
 * īstais tēriņš vienmēr ir mazāks. Ja skaitītāju nevar nolasīt vai pierakstīt - AI neizsauc.
 */
import { rigaYearMonthKey } from "@/lib/admin-riga-calendar";
import { updateTrainingDoc } from "@/lib/ai-training-doc-store";

export const AI_CRITIC_MONTHLY_USD_CAP_DEFAULT = 5;

/** `AI_CRITIC_MONTHLY_USD_CAP`: 0 - nekad neizsauc; nederīgs vai tukšs - noklusējums. */
export function aiCriticMonthlyCapUsd(env: Record<string, string | undefined> = process.env): number {
  const raw = (env.AI_CRITIC_MONTHLY_USD_CAP ?? "").trim().replace(",", ".");
  const n = raw ? Number(raw) : Number.NaN;
  return Number.isFinite(n) && n >= 0 ? n : AI_CRITIC_MONTHLY_USD_CAP_DEFAULT;
}

export async function reserveAiCriticUsd(usd: number, nowMs = Date.now()): Promise<boolean> {
  const cap = aiCriticMonthlyCapUsd();
  const month = rigaYearMonthKey(nowMs);
  return updateTrainingDoc<boolean>(`ai-training/critic-costs/${month}.json`, (raw) => {
    const spent = typeof raw?.usd === "number" && raw.usd > 0 ? raw.usd : 0;
    const calls = typeof raw?.calls === "number" && raw.calls > 0 ? raw.calls : 0;
    if (spent + usd > cap) return { result: false };
    return { next: { month, usd: spent + usd, calls: calls + 1, updatedAt: new Date(nowMs).toISOString() }, result: true };
  });
}
