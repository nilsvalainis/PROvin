import { formatLvCalendarDay, rigaClockHour } from "@/lib/admin-riga-calendar";
import { MORNING_PEEKS_UNAVAILABLE_LINE, morningOverdueItems, type MorningQueueItem, type MorningSummary } from "@/lib/admin-morning-summary";
import { formatAdminCostPercent, formatAdminCostUsd, shortCostLabel, type CostAlert } from "@/lib/admin-costs";
import { morningSummaryEmailHtml } from "@/lib/email/html-templates";
import { morningCheckLineText } from "@/lib/morning-check-line";
import { bearerMatchesAnySecret } from "@/lib/cron-bearer";

/** Vercel Cron ir UTC: 05:00 = 08:00 EEST, 06:00 = 08:00 EET. Handleris sūta tikai Rīgas 08:00. */
export const MORNING_SUMMARY_CRON_UTC_SCHEDULE = "0 5,6 * * *";
export const MORNING_SUMMARY_RIGA_HOUR = 8;
export const MORNING_SUMMARY_EMAIL_LIST_CAP = 8;
export const WEEKLY_NUMBERS_TITLE = "Pagājusī nedēļa";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isMorningSummarySendSlot(nowMs: number): boolean {
  return rigaClockHour(nowMs) === MORNING_SUMMARY_RIGA_HOUR;
}

export function parseMorningSummaryRecipients(raw: string | undefined | null): string[] {
  return (raw ?? "")
    .split(/[,;]+/)
    .map((s) => s.trim())
    .filter((s) => EMAIL_RE.test(s));
}

/** Tikai `MORNING_SUMMARY_TO`. Bez noklusējuma adreses. */
export function getMorningSummaryRecipients(raw?: string | null): string[] {
  return parseMorningSummaryRecipients(raw ?? process.env.MORNING_SUMMARY_TO);
}

export function authorizeMorningSummaryCron(
  authorization: string | null | undefined,
  secret: string | undefined = process.env.CRON_SECRET,
): { ok: true } | { ok: false; status: number; error: string } {
  const expected = secret?.trim() ?? "";
  if (!expected) return { ok: false, status: 503, error: "missing_cron_secret" };
  const auth = authorization?.trim() ?? "";
  if (!auth) return { ok: false, status: 401, error: "missing_authorization" };
  if (!bearerMatchesAnySecret(auth, [expected])) return { ok: false, status: 403, error: "forbidden" };
  return { ok: true };
}

function itemLine(item: MorningQueueItem): { title: string; detail: string } {
  const detail = item.deadlineLabel ?? (item.isNew ? "Jauns" : item.unanswered ? "Neatbildēts" : "Atvērts");
  return { title: item.product ? `${item.product} · ${item.title}` : item.title, detail };
}

function capLines(items: readonly MorningQueueItem[]): { title: string; detail: string }[] {
  return items.slice(0, MORNING_SUMMARY_EMAIL_LIST_CAP).map(itemLine);
}

function costAlertDetail(row: CostAlert): string {
  const limit = row.limitUsd != null ? `${formatAdminCostUsd(row.usd)} / ${formatAdminCostUsd(row.limitUsd)}` : formatAdminCostUsd(row.usd);
  return `${formatAdminCostPercent(row.percent)}, ${limit}`;
}

function costAlertLine(row: CostAlert): string {
  return `${shortCostLabel(row.source)}: ${costAlertDetail(row)}`;
}

export function buildMorningSummaryEmailSubject(summary: MorningSummary, nowMs: number): string {
  const dateLabel = formatLvCalendarDay(nowMs);
  if (summary.counts.overdue > 0) {
    return `PROVIN: rīta kopsavilkums, ${dateLabel}, ${summary.counts.overdue} nokavēti`;
  }
  return `PROVIN: rīta kopsavilkums, ${dateLabel}`;
}

/** Adrese pasūtījumu saitēm (tā pati, kas kopsavilkuma lapai). */
function linkOrigin(pageUrl: string): string {
  return new URL(pageUrl).origin;
}

export function buildMorningSummaryEmailText(
  summary: MorningSummary,
  opts: { pageUrl: string; nowMs: number },
): string {
  const dateLabel = formatLvCalendarDay(opts.nowMs);
  const { counts } = summary;
  const lines = [
    "Rīta kopsavilkums",
    dateLabel,
    "",
    `Atvērti: ${counts.open}`,
    `Steidzami: ${counts.urgent}`,
    `Nokavēti: ${counts.overdue}`,
    `Atvērtie auditi: ${counts.openAudits} · ātrie vērtējumi: ${counts.openPeeks} · jauni pēdējās 24 h: ${counts.newPeeksLast24h}`,
  ];

  const pushSection = (title: string, items: readonly MorningQueueItem[]) => {
    if (items.length === 0) return;
    lines.push("", title);
    for (const item of items.slice(0, MORNING_SUMMARY_EMAIL_LIST_CAP)) {
      const row = itemLine(item);
      lines.push(`${row.title}: ${row.detail}`);
    }
    if (items.length > MORNING_SUMMARY_EMAIL_LIST_CAP) {
      lines.push(`un vēl ${items.length - MORNING_SUMMARY_EMAIL_LIST_CAP}`);
    }
  };

  const origin = linkOrigin(opts.pageUrl);
  if (summary.moneyLine) lines.push("", morningCheckLineText(summary.moneyLine, origin));
  if (summary.invoiceLine) lines.push("", morningCheckLineText(summary.invoiceLine, origin));
  if (summary.weeklyLines?.length) {
    lines.push("", WEEKLY_NUMBERS_TITLE, ...summary.weeklyLines.map((l) => morningCheckLineText(l, origin)));
  }

  // Nokavētos rāda visus, katru rītu, kamēr nav pabeigti - bez saraksta griestiem.
  const overdue = morningOverdueItems(summary);
  if (overdue.length > 0) {
    lines.push("", `Nokavētie (${overdue.length})`, ...overdue.map(itemLine).map((row) => `${row.title}: ${row.detail}`));
  }
  pushSection("Šodienas termiņi", summary.dueTodayAudits);
  pushSection("Jauni ātrie vērtējumi (24 h)", summary.newPeeksLast24h);

  if (summary.peeksUnavailable) lines.push("", MORNING_PEEKS_UNAVAILABLE_LINE);
  if (
    !summary.peeksUnavailable &&
    overdue.length + summary.dueTodayAudits.length + summary.newPeeksLast24h.length ===
    0
  ) {
    lines.push("", "Nokavētu pasūtījumu nav, un pēdējās 24 h nav jaunu vērtējumu.");
  }

  if (summary.offsiteBackupLine) lines.push("", summary.offsiteBackupLine);

  const failing = summary.failingSources ?? [];
  if (failing.length > 0) {
    lines.push("", "Datu avoti ar kļūdām 3 reizes pēc kārtas (pārbaudi piekļuvi):");
    for (const row of failing.slice(0, MORNING_SUMMARY_EMAIL_LIST_CAP)) {
      const detail = row.msg ? `${row.streak} reizes pēc kārtas, ${row.msg}` : `${row.streak} reizes pēc kārtas`;
      lines.push(`${row.id}: ${detail}`);
    }
  }

  const costs = summary.costAlerts ?? [];
  if (costs.length > 0) {
    lines.push("", "Izmaksas");
    for (const row of costs.slice(0, MORNING_SUMMARY_EMAIL_LIST_CAP)) {
      lines.push(costAlertLine(row));
    }
  }

  const vinScan = summary.vinScanLines ?? [];
  if (vinScan.length > 0) lines.push("", ...vinScan);

  if (summary.dealerShadowLine) lines.push("", summary.dealerShadowLine);

  lines.push("", "Atvērt kopsavilkumu:", opts.pageUrl);
  return lines.join("\n");
}

export function buildMorningSummaryEmail(
  summary: MorningSummary,
  opts: { pageUrl: string; nowMs: number },
): { subject: string; text: string; html: string } {
  const dateLabel = formatLvCalendarDay(opts.nowMs);
  const html = morningSummaryEmailHtml({
    dateLabel,
    pageUrl: opts.pageUrl,
    open: summary.counts.open,
    urgent: summary.counts.urgent,
    overdue: summary.counts.overdue,
    openAudits: summary.counts.openAudits,
    openPeeks: summary.counts.openPeeks,
    newPeeksLast24h: summary.counts.newPeeksLast24h,
    overdueItems: morningOverdueItems(summary).map(itemLine),
    dueTodayAudits: capLines(summary.dueTodayAudits),
    newPeeks: capLines(summary.newPeeksLast24h),
    failingSources: (summary.failingSources ?? []).slice(0, MORNING_SUMMARY_EMAIL_LIST_CAP).map((row) => ({
      title: row.id,
      detail: row.msg ? `${row.streak} reizes pēc kārtas, ${row.msg}` : `${row.streak} reizes pēc kārtas`,
    })),
    costAlerts: (summary.costAlerts ?? []).slice(0, MORNING_SUMMARY_EMAIL_LIST_CAP).map((row) => ({
      title: shortCostLabel(row.source),
      detail: costAlertDetail(row),
    })),
    dealerShadowLine: summary.dealerShadowLine ?? null,
    vinScanLines: summary.vinScanLines ?? [],
    offsiteBackupLine: summary.offsiteBackupLine ?? null,
    linkOrigin: linkOrigin(opts.pageUrl),
    moneyLine: summary.moneyLine ?? null,
    invoiceLine: summary.invoiceLine ?? null,
    weekly: { title: WEEKLY_NUMBERS_TITLE, lines: summary.weeklyLines ?? [] },
    peeksUnavailableLine: summary.peeksUnavailable ? MORNING_PEEKS_UNAVAILABLE_LINE : null,
  });
  return {
    subject: buildMorningSummaryEmailSubject(summary, opts.nowMs),
    text: buildMorningSummaryEmailText(summary, opts),
    html,
  };
}

export function morningSummaryAdminUrl(origin: string): string {
  return `${origin.replace(/\/$/, "")}/admin/kopsavilkums`;
}
