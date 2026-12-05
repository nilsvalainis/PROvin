/**
 * «Steidzami» piepirkums (Nils 05.12, makets 3c): termiņi Rīgas laikā, cenas, iestatījumi, Stripe metadata.
 * Tīra loģika (bez servera atkarībām) - lieto checkout, cron, admin un mājas lapa.
 *
 * - PROVIN audits +19,99 €: līdz robežlaikam «Šodien līdz 24:00», pēc - «24 h laikā» (no 13.12.2026 «Rīt līdz 12:00»; standarts 24-72 h).
 * - Dīlera dati +4,99 €: līdz robežlaikam «1-6 h laikā», pēc - «Rīt līdz 12:00» (standarts līdz 24 h).
 * Termiņu nosaka serveris pasūtījuma brīdī un saglabā Stripe metadata (`urgentDeadlineIso`).
 */

export type UrgentProduct = "audits" | "dealer";
/**
 * «early» - pirms robežlaika (noklusējums 18:00 Rīgā), «late» - pēc tā.
 * «lateNoon» - tikai AUDITAM pēc robežlaika no URGENT_AUDIT_LATE_NOON_FROM_ISO: termiņš «Rīt līdz 12:00».
 */
export type UrgentPhase = "early" | "late" | "lateNoon";

/**
 * PAGAIDU (Nils komandējumā līdz 13.12.2026): līdz šim brīdim audita steidzamais pēc robežlaika paliek «24 h laikā»;
 * no 2026-12-13 00:00 Rīgā (= 2026-12-12T22:00:00Z) kļūst «Rīt līdz 12:00» (nākamās dienas 12:00 Rīgā).
 * Dīlera datiem nemainās. Pēc 13.12 konstanti var atstāt (ir nekaitīga) vai izņemt.
 */
export const URGENT_AUDIT_LATE_NOON_FROM_ISO = "2026-12-12T22:00:00Z";
const URGENT_AUDIT_LATE_NOON_FROM_MS = Date.parse(URGENT_AUDIT_LATE_NOON_FROM_ISO);

export function isUrgentPhase(v: unknown): v is UrgentPhase {
  return v === "early" || v === "late" || v === "lateNoon";
}

export const URGENT_PRICE_CENTS: Record<UrgentProduct, number> = {
  audits: 1999,
  dealer: 499,
};

export type UrgentSettings = {
  /** Izslēgts - mājas lapā opcija nav redzama, checkout to noraida. */
  enabled: boolean;
  /** Robežlaiks Rīgā «HH:MM». */
  cutoff: string;
  /** Steidzamo AUDITU dienas limits (Rīgas diena). Dīlera datiem limita nav. */
  auditDailyLimit: number;
  /**
   * Automātiska piemaksas atmaksa, ja termiņš nokavēts. Noklusējums IZSLĒGTS, līdz Nils pārbauda.
   * Izslēgtā stāvoklī cron tikai saskaita kandidātus (neko neatmaksā).
   */
  autoRefund: boolean;
};

export const URGENT_DEFAULT_SETTINGS: UrgentSettings = {
  enabled: true,
  cutoff: "18:00",
  auditDailyLimit: 5,
  autoRefund: false,
};

const CUTOFF_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;
export const URGENT_AUDIT_LIMIT_MAX = 50;

export function parseUrgentSettings(raw: unknown): UrgentSettings {
  const o = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const cutoff = typeof o.cutoff === "string" && CUTOFF_RE.test(o.cutoff.trim()) ? o.cutoff.trim() : URGENT_DEFAULT_SETTINGS.cutoff;
  const limitNum = typeof o.auditDailyLimit === "number" ? o.auditDailyLimit : Number(o.auditDailyLimit);
  const auditDailyLimit =
    Number.isFinite(limitNum) && limitNum >= 0
      ? Math.min(URGENT_AUDIT_LIMIT_MAX, Math.floor(limitNum))
      : URGENT_DEFAULT_SETTINGS.auditDailyLimit;
  return {
    enabled: typeof o.enabled === "boolean" ? o.enabled : URGENT_DEFAULT_SETTINGS.enabled,
    cutoff,
    auditDailyLimit,
    autoRefund: o.autoRefund === true,
  };
}

/** Stingrā pārbaude admin saglabāšanai (kļūda - latviski). */
export function validateUrgentSettingsInput(raw: unknown): { ok: true; settings: UrgentSettings } | { ok: false; error: string } {
  if (!raw || typeof raw !== "object") return { ok: false, error: "Nederīgi dati." };
  const o = raw as Record<string, unknown>;
  if (typeof o.cutoff !== "string" || !CUTOFF_RE.test(o.cutoff.trim())) {
    return { ok: false, error: "Robežlaiks jāieraksta formātā HH:MM (piem. 18:00)." };
  }
  const limit = typeof o.auditDailyLimit === "number" ? o.auditDailyLimit : Number(o.auditDailyLimit);
  if (!Number.isInteger(limit) || limit < 0 || limit > URGENT_AUDIT_LIMIT_MAX) {
    return { ok: false, error: `Dienas limits - vesels skaitlis no 0 līdz ${URGENT_AUDIT_LIMIT_MAX}.` };
  }
  return {
    ok: true,
    settings: { enabled: o.enabled === true, cutoff: o.cutoff.trim(), auditDailyLimit: limit, autoRefund: o.autoRefund === true },
  };
}

/* ------------------------------------------------------------------ */
/* Rīgas laiks                                                         */
/* ------------------------------------------------------------------ */

const RIGA_TZ = "Europe/Riga";
const RIGA_FMT = new Intl.DateTimeFormat("en-GB", {
  timeZone: RIGA_TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

export type RigaParts = { y: number; m: number; d: number; h: number; mi: number; s: number };

export function rigaParts(ms: number): RigaParts {
  const map: Record<string, number> = {};
  for (const p of RIGA_FMT.formatToParts(new Date(ms))) {
    if (p.type !== "literal") map[p.type] = Number(p.value);
  }
  return { y: map.year!, m: map.month!, d: map.day!, h: map.hour! % 24, mi: map.minute!, s: map.second! };
}

function rigaOffsetMs(ms: number): number {
  const p = rigaParts(ms);
  return Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi, p.s) - Math.floor(ms / 1000) * 1000;
}

/** Rīgas sienas pulksteņa laiks -> UTC ms (pareizi ziemā UTC+2 un vasarā UTC+3; diena var «pārplūst»). */
export function rigaWallTimeToUtcMs(y: number, m: number, d: number, h: number, mi: number): number {
  const guess = Date.UTC(y, m - 1, d, h, mi);
  const off1 = rigaOffsetMs(guess);
  let ms = guess - off1;
  const off2 = rigaOffsetMs(ms);
  if (off2 !== off1) ms = guess - off2;
  return ms;
}

/** Rīgas dienas sākums (00:00) UTC ms. */
export function rigaDayStartMs(nowMs: number): number {
  const p = rigaParts(nowMs);
  return rigaWallTimeToUtcMs(p.y, p.m, p.d, 0, 0);
}

function cutoffMinutes(cutoff: string): number {
  const m = CUTOFF_RE.exec(cutoff.trim());
  if (!m) return 18 * 60;
  return Number(m[1]) * 60 + Number(m[2]);
}

export function urgentPhaseAt(nowMs: number, cutoff: string, product: UrgentProduct = "dealer"): UrgentPhase {
  const p = rigaParts(nowMs);
  if (p.h * 60 + p.mi < cutoffMinutes(cutoff)) return "early";
  return product === "audits" && nowMs >= URGENT_AUDIT_LATE_NOON_FROM_MS ? "lateNoon" : "late";
}

const HOUR_MS = 60 * 60 * 1000;

/** Solītais termiņš (UTC ms). */
export function urgentDeadlineMs(product: UrgentProduct, phase: UrgentPhase, nowMs: number): number {
  const p = rigaParts(nowMs);
  if (product === "audits") {
    // «Šodien līdz 24:00» = nākamās Rīgas dienas 00:00.
    if (phase === "early") return rigaWallTimeToUtcMs(p.y, p.m, p.d + 1, 0, 0);
    // «lateNoon» (no 13.12): rīt līdz 12:00; pirms tam «24 h laikā».
    return phase === "lateNoon" ? rigaWallTimeToUtcMs(p.y, p.m, p.d + 1, 12, 0) : nowMs + 24 * HOUR_MS;
  }
  // Dīlera dati: «1-6 h laikā» (līdz 6 h) vai «Rīt līdz 12:00».
  return phase === "early" ? nowMs + 6 * HOUR_MS : rigaWallTimeToUtcMs(p.y, p.m, p.d + 1, 12, 0);
}

export type UrgentQuote = {
  product: UrgentProduct;
  phase: UrgentPhase;
  priceCents: number;
  deadlineIso: string;
};

export function urgentQuote(product: UrgentProduct, nowMs: number, settings: Pick<UrgentSettings, "cutoff">): UrgentQuote {
  const phase = urgentPhaseAt(nowMs, settings.cutoff, product);
  return {
    product,
    phase,
    priceCents: URGENT_PRICE_CENTS[product],
    deadlineIso: new Date(urgentDeadlineMs(product, phase, nowMs)).toISOString(),
  };
}

export type UrgentAvailabilityInput = {
  settings: UrgentSettings;
  /** Šodien (Rīgas diena) apmaksāto steidzamo auditu skaits. */
  auditsToday: number;
  nowMs: number;
};

/** Kas šobrīd pieejams: null - opciju NERĀDA (izslēgts vai limits pilns). */
export function urgentAvailability(input: UrgentAvailabilityInput): Record<UrgentProduct, UrgentQuote | null> {
  const { settings, auditsToday, nowMs } = input;
  if (!settings.enabled) return { audits: null, dealer: null };
  const auditsOpen = auditsToday < settings.auditDailyLimit;
  return {
    audits: auditsOpen ? urgentQuote("audits", nowMs, settings) : null,
    dealer: urgentQuote("dealer", nowMs, settings),
  };
}

/** Testa cenu plāns -> steidzamības produkts (MINI un citiem nav). */
export function urgentProductForPlanId(planId: string): UrgentProduct | null {
  const id = planId.trim();
  if (id === "premium" || id === "audits") return "audits";
  if (id === "dealer") return "dealer";
  return null;
}

/* ------------------------------------------------------------------ */
/* Stripe metadata                                                     */
/* ------------------------------------------------------------------ */

export const URGENT_METADATA_KEYS = ["urgent", "urgentDeadlineIso", "urgentPriceCents", "urgentPhase"] as const;

export function urgentStripeMetadata(q: UrgentQuote): Record<(typeof URGENT_METADATA_KEYS)[number], string> {
  return {
    urgent: "1",
    urgentDeadlineIso: q.deadlineIso,
    urgentPriceCents: String(q.priceCents),
    urgentPhase: q.phase,
  };
}

export type UrgentOrderInfo = { deadlineIso: string; priceCents: number; phase: UrgentPhase | null };

export function parseUrgentMetadata(meta: Record<string, string | undefined> | null | undefined): UrgentOrderInfo | null {
  if (!meta || meta.urgent !== "1") return null;
  const deadlineIso = (meta.urgentDeadlineIso ?? "").trim();
  const ms = Date.parse(deadlineIso);
  const cents = Number(meta.urgentPriceCents);
  if (!Number.isFinite(ms) || !Number.isInteger(cents) || cents <= 0 || cents > 10_000) return null;
  const phase = isUrgentPhase(meta.urgentPhase) ? meta.urgentPhase : null;
  return { deadlineIso: new Date(ms).toISOString(), priceCents: cents, phase };
}

/* ------------------------------------------------------------------ */
/* Atmaksas lēmums                                                     */
/* ------------------------------------------------------------------ */

/** Pēc termiņa cron skatās vēl 7 dienas (vecākus neaiztiek). */
export const URGENT_REFUND_LOOKBACK_MS = 7 * 24 * HOUR_MS;

export type UrgentRefundDecision =
  | { kind: "wait" }
  | { kind: "on_time" }
  | { kind: "skip"; reason: "too_old" | "already_refunded" | "reversed" | "inactive_record" }
  | { kind: "refund"; amountCents: number };

/**
 * Vai atmaksāt piemaksu: termiņš pagājis un līdz termiņam nav neviena «nosūtīts klientam» pierādījuma
 * (atskaites sūtījums, dīlera/audita sūtījuma atzīme vai «Izpildīts»).
 */
export function decideUrgentRefund(args: {
  urgent: UrgentOrderInfo;
  nowMs: number;
  /** Visi zināmie piegādes brīži (ISO). */
  deliveredAtIsos: readonly (string | null | undefined)[];
  /** Jau eksistē sekmīgs urgent atmaksas ieraksts. */
  alreadyRecorded: boolean;
  fullyReversed?: boolean;
}): UrgentRefundDecision {
  const deadline = Date.parse(args.urgent.deadlineIso);
  if (args.alreadyRecorded) return { kind: "skip", reason: "already_refunded" };
  if (args.nowMs <= deadline) return { kind: "wait" };
  const onTime = args.deliveredAtIsos.some((iso) => {
    const t = Date.parse(iso ?? "");
    return Number.isFinite(t) && t <= deadline;
  });
  if (onTime) return { kind: "on_time" };
  if (args.fullyReversed) return { kind: "skip", reason: "reversed" };
  if (args.nowMs - deadline > URGENT_REFUND_LOOKBACK_MS) return { kind: "skip", reason: "too_old" };
  return { kind: "refund", amountCents: args.urgent.priceCents };
}

export function urgentRefundIdempotencyKey(sessionId: string): string {
  return `provin-urgent-refund-${sessionId}`;
}

/** «03:12:40» līdz termiņam; pēc termiņa - null. */
export function formatUrgentCountdown(deadlineIso: string, nowMs: number): string | null {
  const left = Date.parse(deadlineIso) - nowMs;
  if (!Number.isFinite(left) || left <= 0) return null;
  const total = Math.floor(left / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return [h, m, s].map((x) => String(x).padStart(2, "0")).join(":");
}

/** Steidzamie aktīvie pasūtījumi saraksta augšā: tuvākais termiņš pirmais. */
export function compareUrgentFirst(
  a: { urgentDeadlineIso?: string | null },
  b: { urgentDeadlineIso?: string | null },
): number {
  const ta = a.urgentDeadlineIso ? Date.parse(a.urgentDeadlineIso) : NaN;
  const tb = b.urgentDeadlineIso ? Date.parse(b.urgentDeadlineIso) : NaN;
  const ua = Number.isFinite(ta);
  const ub = Number.isFinite(tb);
  if (ua && ub) return ta - tb;
  if (ua) return -1;
  if (ub) return 1;
  return 0;
}
