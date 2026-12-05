/**
 * Apstiprinājuma e-pasts ar «Steidzami» piepirkumu: «Steidzami · +19,99 €» un «Gatavs: šodien līdz 24:00».
 */
import { rigaParts, type UrgentPhase, type UrgentProduct } from "@/lib/urgent-order";
import { formatUrgentEur, getUrgentCopy, urgentReadyLabel } from "@/lib/urgent-order-copy";

export type UrgentEmailInput = { product: UrgentProduct; phase: UrgentPhase | null; priceCents: number; deadlineIso: string };

function deadlineFallback(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return "-";
  const p = rigaParts(ms);
  const two = (n: number) => String(n).padStart(2, "0");
  return `${two(p.d)}.${two(p.m)}.${p.y} ${two(p.h)}:${two(p.mi)}`;
}

export function urgentPaymentEmailLines(u: UrgentEmailInput, lang: string): { label: string; value: string }[] {
  const c = getUrgentCopy(lang);
  return [
    { label: c.emailUrgentLabel, value: `+${formatUrgentEur(u.priceCents, lang)}` },
    { label: c.emailReadyLabel, value: u.phase ? urgentReadyLabel(u.product, u.phase, lang) : deadlineFallback(u.deadlineIso) },
  ];
}

/** Teksta versijā rindas aiz summas rindas (vai beigās, ja summas rinda nav atrasta). */
export function insertUrgentTextLines(
  text: string,
  amountLine: string,
  lines: readonly { label: string; value: string }[],
): string {
  if (lines.length === 0) return text;
  const [first, ...rest] = lines;
  const add = [`${first!.label} · ${first!.value}`, ...rest.map((l) => `${l.label}: ${l.value}`)];
  const rows = text.split("\n");
  const idx = rows.findIndex((r) => amountLine && r.includes(amountLine));
  if (idx < 0) return [...rows, "", ...add].join("\n");
  rows.splice(idx + 1, 0, ...add);
  return rows.join("\n");
}
