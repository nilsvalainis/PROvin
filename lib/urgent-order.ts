/**
 * «Steidzami» piemaksa: termiņi Rīgas laikā, cenas, iestatījumi, Stripe metadata.
 * Tīra loģika (bez servera atkarībām) - lieto checkout, cron, admin un mājas lapa.
 *
 * Noteikumi (Nils 30.12, makets v7):
 * - PROVIN audits +19,99 € (parasti 24-72 h): līdz robežlaikam (18:00) - tās pašas dienas 24:00, pēc tam - 24 h no pasūtījuma.
 * - Dīlera dati +3,49 € (parasti līdz 36 h): 6 h no pasūtījuma; 22:00-09:00 opcijas nav.
 * Termiņu nosaka serveris pasūtījuma brīdī un saglabā Stripe metadata (`urgentDeadlineIso`); teksts vienmēr tiek
 * veidots no paša termiņa (`urgentDeadlineView`), nevis no fāzes.
 */

export type UrgentProduct = "audits" | "dealer";
/** «early» - līdz robežlaikam, «late» - pēc tā. «lateNoon» («Rīt līdz 12:00») ir tikai pasūtījumos līdz 30.12.2026. */
export type UrgentPhase = "early" | "late" | "lateNoon";

export function isUrgentPhase(v: unknown): v is UrgentPhase {
  return v === "early" || v === "late" || v === "lateNoon";
}

export const URGENT_PRICE_CENTS: Record<UrgentProduct, number> = {
  audits: 1999,
  dealer: 349,
};

export type UrgentSettings = {
  /** Izslēgts - mājas lapā opcija nav redzama, checkout to noraida. */
  enabled: boolean;
  /** Robežlaiks Rīgā «HH:MM». */
  cutoff: string;
  /** Steidzamo AUDITU dienas limits (Rīgas diena). Dīlera datiem limita nav. */
  auditDailyLimit: number;
  /**
   * Automātiska piemaksas atmaksa, ja termiņš nokavēts (Nils 30.12: ieslēgta). Attiecas tikai uz pasūtījumiem ar
   * `urgentTerms` atzīmi - vecākus neaiztiek. Adminā saglabāta vērtība ir noteicošā.
   */
  autoRefund: boolean;
};

export const URGENT_DEFAULT_SETTINGS: UrgentSettings = {
  enabled: true,
  cutoff: "18:00",
  auditDailyLimit: 5,
  autoRefund: true,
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
    autoRefund: typeof o.autoRefund === "boolean" ? o.autoRefund : URGENT_DEFAULT_SETTINGS.autoRefund,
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

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;

export const URGENT_DEALER_HOURS = 6;
/** Dīlera steidzamo pieņem no 09:00 (ieskaitot) līdz 22:00 (neieskaitot) Rīgas laikā. */
export const URGENT_DEALER_FROM_HOUR = 9;
export const URGENT_DEALER_TO_HOUR = 22;

/** Klients redz HH:MM - termiņu noapaļo uz augšu līdz pilnai minūtei, lai rādītais un saglabātais sakrīt. */
function ceilMinute(ms: number): number {
  return Math.ceil(ms / MINUTE_MS) * MINUTE_MS;
}

export type UrgentQuote = {
  product: UrgentProduct;
  phase: UrgentPhase;
  priceCents: number;
  deadlineIso: string;
};

/** `null` - šajā brīdī steidzamo nepieņem (dīlera dati naktī). */
export function urgentQuote(product: UrgentProduct, nowMs: number, settings: Pick<UrgentSettings, "cutoff">): UrgentQuote | null {
  const p = rigaParts(nowMs);
  let phase: UrgentPhase = "early";
  let deadline: number;
  if (product === "dealer") {
    if (p.h < URGENT_DEALER_FROM_HOUR || p.h >= URGENT_DEALER_TO_HOUR) return null;
    deadline = ceilMinute(nowMs + URGENT_DEALER_HOURS * HOUR_MS);
  } else if (p.h * 60 + p.mi < cutoffMinutes(settings.cutoff)) {
    // «Šodien līdz 24:00» = nākamās Rīgas dienas 00:00.
    deadline = rigaWallTimeToUtcMs(p.y, p.m, p.d + 1, 0, 0);
  } else {
    phase = "late";
    deadline = ceilMinute(nowMs + 24 * HOUR_MS);
  }
  return { product, phase, priceCents: URGENT_PRICE_CENTS[product], deadlineIso: new Date(deadline).toISOString() };
}

/** Kamēr klients raksta VIN un e-pastu, dīlera / vakara termiņš aizslīd par dažām minūtēm - rādīto vēl pieņem. */
export const URGENT_SHOWN_TOLERANCE_MS = 10 * MINUTE_MS;

/**
 * Klients maksā par to termiņu, ko redzēja. Ja rādītais ir par dažām minūtēm agrāks nekā servera aprēķins, der rādītais
 * (solām agrāk, nekad vēlāk). Citādi `null` - klientam jāparāda jaunais termiņš, un viņš apstiprina vēlreiz.
 */
export function acceptShownUrgentQuote(quote: UrgentQuote, shownDeadlineIso: unknown): UrgentQuote | null {
  const shown = typeof shownDeadlineIso === "string" ? Date.parse(shownDeadlineIso) : NaN;
  const slip = Date.parse(quote.deadlineIso) - shown;
  if (!(slip >= 0 && slip <= URGENT_SHOWN_TOLERANCE_MS)) return null;
  return { ...quote, deadlineIso: new Date(shown).toISOString() };
}

/** Stripe lapa ar steidzamo termiņu der ~30 min (Stripe minimums), lai klients nesamaksā par termiņu, kas jau gandrīz pagājis. */
export function urgentCheckoutExpiresAt(nowMs: number): number {
  return Math.floor(nowMs / 1000) + 31 * 60;
}

export type UrgentDeadlineView = { day: "today" | "tomorrow" | "date"; time: string; date: string };

/** Kā termiņu nosaukt attiecībā pret `refMs` (Rīgas diena): pusnakts pieder iepriekšējai dienai kā «24:00». */
export function urgentDeadlineView(deadlineIso: string, refMs: number): UrgentDeadlineView | null {
  const ms = Date.parse(deadlineIso);
  if (!Number.isFinite(ms)) return null;
  const two = (n: number) => String(n).padStart(2, "0");
  const at = rigaParts(ms);
  const midnight = at.h === 0 && at.mi === 0;
  const day = midnight ? rigaParts(ms - 1) : at;
  const ref = rigaParts(refMs);
  const diff = (Date.UTC(day.y, day.m - 1, day.d) - Date.UTC(ref.y, ref.m - 1, ref.d)) / (24 * HOUR_MS);
  return {
    day: diff === 0 ? "today" : diff === 1 ? "tomorrow" : "date",
    time: midnight ? "24:00" : `${two(at.h)}:${two(at.mi)}`,
    date: `${two(day.d)}.${two(day.m)}.`,
  };
}

export type UrgentAvailabilityInput = {
  settings: UrgentSettings;
  /** Šodien (Rīgas diena) apmaksāto steidzamo auditu skaits. */
  auditsToday: number;
  nowMs: number;
};

export type UrgentOpen = Record<UrgentProduct, boolean>;

/** Vai opcija šodien vispār atvērta (slēdzis, auditu dienas limits). Diennakts laiku dīlera datiem pārbauda `urgentQuote`. */
export function urgentOpenToday(input: Pick<UrgentAvailabilityInput, "settings" | "auditsToday">): UrgentOpen {
  const { settings, auditsToday } = input;
  return { audits: settings.enabled && auditsToday < settings.auditDailyLimit, dealer: settings.enabled };
}

/** Kas šobrīd pieejams: null - opciju NERĀDA (izslēgts, limits pilns vai dīlera datiem nakts). */
export function urgentAvailability(input: UrgentAvailabilityInput): Record<UrgentProduct, UrgentQuote | null> {
  const open = urgentOpenToday(input);
  return {
    audits: open.audits ? urgentQuote("audits", input.nowMs, input.settings) : null,
    dealer: open.dealer ? urgentQuote("dealer", input.nowMs, input.settings) : null,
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

export const URGENT_METADATA_KEYS = ["urgent", "urgentDeadlineIso", "urgentPriceCents", "urgentPhase", "urgentTerms"] as const;

/**
 * Pasūtījumi pēc 30.12.2026 noteikumiem. Tikai šos drīkst atmaksāt automātiski: vecajos klientam rādīja citu termiņu
 * un automātika bija izslēgta.
 */
export const URGENT_TERMS_VERSION = "2";

export function urgentStripeMetadata(q: UrgentQuote): Record<(typeof URGENT_METADATA_KEYS)[number], string> {
  return {
    urgent: "1",
    urgentDeadlineIso: q.deadlineIso,
    urgentPriceCents: String(q.priceCents),
    urgentPhase: q.phase,
    urgentTerms: URGENT_TERMS_VERSION,
  };
}

export type UrgentOrderInfo = { deadlineIso: string; priceCents: number; phase: UrgentPhase | null; autoRefund: boolean };

export function parseUrgentMetadata(meta: Record<string, string | undefined> | null | undefined): UrgentOrderInfo | null {
  if (!meta || meta.urgent !== "1") return null;
  const deadlineIso = (meta.urgentDeadlineIso ?? "").trim();
  const ms = Date.parse(deadlineIso);
  const cents = Number(meta.urgentPriceCents);
  if (!Number.isFinite(ms) || !Number.isInteger(cents) || cents <= 0 || cents > 10_000) return null;
  const phase = isUrgentPhase(meta.urgentPhase) ? meta.urgentPhase : null;
  return { deadlineIso: new Date(ms).toISOString(), priceCents: cents, phase, autoRefund: meta.urgentTerms === URGENT_TERMS_VERSION };
}

/* ------------------------------------------------------------------ */
/* Atmaksas lēmums                                                     */
/* ------------------------------------------------------------------ */

/** Tik ilgi pēc termiņa vēl gaida: sūtījums var būt aizgājis pēdējā minūtē un vēl tikt ierakstīts. */
export const URGENT_REFUND_GRACE_MS = 10 * MINUTE_MS;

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
  urgent: Pick<UrgentOrderInfo, "deadlineIso" | "priceCents">;
  nowMs: number;
  /** Visi zināmie piegādes brīži (ISO). */
  deliveredAtIsos: readonly (string | null | undefined)[];
  /** Jau eksistē sekmīgs urgent atmaksas ieraksts. */
  alreadyRecorded: boolean;
  fullyReversed?: boolean;
}): UrgentRefundDecision {
  const deadline = Date.parse(args.urgent.deadlineIso);
  if (args.alreadyRecorded) return { kind: "skip", reason: "already_refunded" };
  if (!(args.nowMs > deadline + URGENT_REFUND_GRACE_MS)) return { kind: "wait" };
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
