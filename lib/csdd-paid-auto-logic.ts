import { isEcsddPlate, paidReportPlateCandidates, pickPaidReportPlate } from "@/lib/ecsdd-paid-logic";
import { isValidPlateNumber, normalizePlateNumber } from "@/lib/order-field-validation";

/**
 * Automātiskā CSDD maksas izziņa (1,50 €) apmaksātam AUDITS pasūtījumam - tīrā loģika (testējama bez servera).
 *
 * Plūsma: queued -> (e.csdd sesija aktīva, diena, zem griestiem) sms-link + "Sūtīt automātiski" e-pasts -> sms_sent
 * -> ik 30 s paid-report līdz 30 min -> found (ielasīts CSDD blokā) | awaiting_payment ("gaida apmaksu", SMS vairs nesūta).
 * Viena SMS uz pasūtījumu: `smsStartedAt` tiek ierakstīts PIRMS e-pasta, tāpēc pēc kļūmes SMS netiek sūtīta otrreiz.
 */

export type CsddPaidAutoState =
  /** Gaida nākamo soli (arī naktī, pēc dienas griestiem, kamēr e.csdd sesija nav aktīva). */
  | "queued"
  /** SMS e-pasts Īsceļam nosūtīts; gaida apmaksāto izziņu. */
  | "sms_sent"
  /** Izziņa saņemta. `appliedAt` - ielasīta CSDD blokā. */
  | "found"
  /** 30 min pagāja bez izziņas: "gaida apmaksu" (SMS otrreiz nesūta). */
  | "awaiting_payment"
  /**
   * 17.12: SMS nosūtīta, bet izziņu gaidot e.csdd sesija beigusies - push Nilam; aptauja ik 5 min, līdz sesija atkal
   * aktīva (tad - jauns 30 min logs) vai 24 h («gaida apmaksu»). Agrāk klusi palika «sms_sent».
   */
  | "needs_login"
  /** Gala kļūda (numurs e.csdd nav atrasts, nav pogas, nav konfigurēts u.c.). */
  | "error"
  /** Pasūtījumam nav LV numura - izziņu neprasa (adminā "nav LV numura"). Ja numurs parādās vēlāk, rinda to pārņem. */
  | "no_plate";

export type CsddPaidAutoDefer = "night" | "daily_cap" | "login" | "retry";

export type CsddPaidAutoJob = {
  sessionId: string;
  /** Tukšs tikai stāvoklī "no_plate". */
  plate: string;
  /** 17.12: pirmais numurs, kuram e.csdd nerādīja izziņas pogu (tad lietots `plate`, piem. tranzīta). */
  plateFallbackFrom?: string;
  state: CsddPaidAutoState;
  /** Produkts (adminam / uzskaitei): AUDITS vai B2B (PROVIN Business). Vecajiem darbiem nav = audit. */
  product?: CsddPaidAutoProductKind;
  createdAt: string;
  updatedAt: string;
  /** Agrākais brīdis nākamajam solim (queued). */
  nextAttemptAt?: string;
  deferReason?: CsddPaidAutoDefer;
  /** Kad sākta SMS sūtīšana (ierakstīts pirms e-pasta) - no šī brīža SMS vairs nekad nesūta. */
  smsStartedAt?: string;
  smsSentAt?: string;
  /** Gaidīšanas loga sākums (SMS vai admina "Pārbaudīt vēlreiz"). */
  pollStartedAt?: string;
  lastPollAt?: string;
  polls?: number;
  foundAt?: string;
  paidAt?: string;
  /** Izziņas teksts (CSDD formāts) - ja ielasīšana blokā neizdevās, admin to ievieto pats. */
  rawText?: string;
  appliedAt?: string;
  /** Relejs nospieda "Nosūtīt uz reģistrēto epastu" (PDF arhīvam). */
  pdfEmailAt?: string;
  /** PDF saņemts no info@provin.lv (Apps Script) un saglabāts Dropbox. */
  pdfReceivedAt?: string;
  pdfPath?: string;
  /** Push Nilam par e.csdd sesiju (viens uz darbu). */
  loginPushAt?: string;
  /** Kad, gaidot izziņu, e.csdd sesija bija beigusies (stāvoklis `needs_login`). */
  loginNeededAt?: string;
  attempts?: number;
  /** Īsa kļūda vai iemesls (adminam). */
  error?: string;
  /** Īslaicīga noma pret paralēlu palaišanu (webhook + cron). */
  leaseId?: string;
  leaseUntil?: string;
  /**
   * Nils SMS nosūtīja ar pogu (ne automātika): serveris tikai gaida izziņu un ielasa to - arī ja admin lapa aizvērta.
   * Strādā arī ar izslēgtu `CSDD_PAID_AUTO_ENABLED` (SMS netiek sūtīta nekad).
   */
  manual?: boolean;
};

export const CSDD_PAID_POLL_INTERVAL_MS = 30_000;
export const CSDD_PAID_POLL_TOTAL_MS = 30 * 60_000;
export const CSDD_PAID_LEASE_MS = 2 * 60_000;
export const CSDD_PAID_MAX_ATTEMPTS = 3;
export const CSDD_PAID_RETRY_MS = 5 * 60_000;
/** Cik ilgi gaidīt e.csdd sesiju, pirms darbs kļūst par kļūdu (rīts + darba diena). */
export const CSDD_PAID_LOGIN_WAIT_MS = 24 * 60 * 60_000;
/** Pogas SMS: serveris sāk aptaujāt pēc admin lapas 10 min loga (lai abi neaptaujā vienlaikus). */
export const CSDD_PAID_MANUAL_SERVER_DELAY_MS = 10 * 60_000;

/** `CSDD_PAID_AUTO_ENABLED` - noklusējums izslēgts. */
export function csddPaidAutoEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return /^(1|true|yes|on)$/i.test((env.CSDD_PAID_AUTO_ENABLED ?? "").trim());
}

/** `CSDD_PAID_AUTO_DAILY_MAX` - noklusējums 10, 0 = neviena. */
export function csddPaidAutoDailyMax(env: Record<string, string | undefined> = process.env): number {
  const raw = (env.CSDD_PAID_AUTO_DAILY_MAX ?? "").trim();
  if (!raw) return 10;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) && n >= 0 ? Math.min(n, 200) : 10;
}

/**
 * `CSDD_PAID_AUTO_B2B_ENABLED=0` - B2B (PROVIN Business) izslēgts, AUDITS paliek. Noklusējums: B2B iet kopā ar
 * `CSDD_PAID_AUTO_ENABLED` (Nils 24.11: "A + B2B atskaitēm arī" - viens slēdzis), šis ir tikai avārijas izslēdzējs.
 */
export function csddPaidAutoB2bEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return !/^(0|false|no|off)$/i.test((env.CSDD_PAID_AUTO_B2B_ENABLED ?? "").trim());
}

/** "audit" - PROVIN AUDITS; "b2b" - PROVIN Business (privātā saite 69,99 € vai B2B partnera konts). */
export type CsddPaidAutoProductKind = "audit" | "b2b";

/**
 * Kuriem pasūtījumiem automātiskā izziņa:
 *  - Stripe AUDITS (`checkout_line` audit/premium; vecās sesijas bez lauka = audit), arī klienta saite;
 *  - Stripe PROVIN Business (`checkout_line=business`, privātā saite / bez fulfillment) - B2B;
 *  - B2B partnera konta pasūtījums (`channel: "b2b_partner"`, kredīts vai maks) ar plānu `business` - B2B.
 * NE dīlera dati (arī partneru RAW/PRO - dīlera PDF CSDD sadaļas nav), NE MINI, NE SELECT, NE B2B paka / maka
 * papildinājums / Telegram / augšpārdošana.
 */
export function csddPaidAutoProductKind(args: {
  checkoutLine?: string | null;
  fulfillment?: string | null;
  isDealerData?: boolean;
  isTelegram?: boolean;
  channel?: "stripe" | "b2b_partner";
}): CsddPaidAutoProductKind | null {
  const line = (args.checkoutLine ?? "").trim().toLowerCase();
  if (args.isDealerData || args.isTelegram) return null;
  if (args.channel === "b2b_partner") return line === "business" ? "b2b" : null;
  // Parasts pasūtījums vai klienta / Business saite; B2B paka / maks / augšpārdošana / manuālā maksājuma saite - nē.
  if (!["", "client_link", "business_link"].includes((args.fulfillment ?? "").trim().toLowerCase())) return null;
  if (line === "audit" || line === "premium" || line === "audits") return "audit";
  if (line === "business") return "b2b";
  return null;
}

export function csddPaidAutoProductEligible(args: Parameters<typeof csddPaidAutoProductKind>[0]): boolean {
  return csddPaidAutoProductKind(args) !== null;
}

/**
 * Demo / testa pasūtījumi naudu netērē. Atļauti tikai īsti PROVIN pasūtījumi: Stripe `cs_*` (livemode) un
 * `manual_order_*` (B2B partnera konts). Viss pārējais - admin paraugi (`demo_order_*`), IRISS B2B demo
 * (demo.provin.lv `ord_*`, atsevišķa krātuve), Stripe testa režīms (`livemode=false`) vai `isDemo` - nē.
 */
export function csddPaidAutoIsDemo(sessionId: string, args: { isDemo?: boolean; livemode?: boolean | null } = {}): boolean {
  if (args.isDemo === true || args.livemode === false) return true;
  const id = sessionId.trim();
  return !(id.startsWith("cs_") || id.startsWith("manual_order_"));
}

/**
 * LV numurzīme maksas izziņai (e.csdd tikai LV reģistrētiem auto). CSDD reģistra numurs (API atrada = LV) un CSDD
 * bloka «Reģistrācijas numurs» var būt arī personalizēts; klienta ievadītam numuram jāatbilst LV formātam (2-3 burti
 * + cipari). 17.12 (Urus): tranzīta numurs («QZ99») tikai, ja cita numura nav - SMS jāsūta ar reģistrācijas
 * apliecības numuru («9Z»).
 */
export function csddPaidAutoPlate(args: {
  registryPlate?: string | null;
  formPlate?: string | null;
  enteredPlates?: Array<string | null | undefined>;
}): string | null {
  const registry = [args.registryPlate, args.formPlate].map((x) => normalizePlateNumber(x ?? "")).filter((p) => p && isEcsddPlate(p));
  const entered = (args.enteredPlates ?? []).map((x) => normalizePlateNumber(x ?? "")).filter((p) => p && isValidPlateNumber(p));
  return pickPaidReportPlate([...registry, ...entered], () => true);
}

/** Visi derīgie numuri secībā (ne-tranzīta pirms tranzīta) - ja pirmajam e.csdd nerāda izziņas pogu, nākamais. */
export function csddPaidAutoPlateCandidates(args: {
  registryPlate?: string | null;
  formPlate?: string | null;
  enteredPlates?: Array<string | null | undefined>;
}): string[] {
  const registry = [args.registryPlate, args.formPlate].map((x) => normalizePlateNumber(x ?? "")).filter((p) => p && isEcsddPlate(p));
  const entered = (args.enteredPlates ?? []).map((x) => normalizePlateNumber(x ?? "")).filter((p) => p && isValidPlateNumber(p));
  return paidReportPlateCandidates([...registry, ...entered], () => true);
}

function rigaMinutes(ms: number): number {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Riga", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(
    new Date(ms),
  );
  const h = Number(parts.find((p) => p.type === "hour")?.value ?? "0");
  const m = Number(parts.find((p) => p.type === "minute")?.value ?? "0");
  return (h % 24) * 60 + m;
}

/** Nakts Rīgā 23:00-07:30: SMS nesūta (atliek uz rītu). */
export function isRigaNight(ms: number): boolean {
  const min = rigaMinutes(ms);
  return min >= 23 * 60 || min < 7 * 60 + 30;
}

/** Nākamais brīdis, kad Rīgā vairs nav nakts (07:30), minūtes precizitātē; DST droši. */
export function nextRigaMorning(ms: number): number {
  let t = Math.ceil(ms / 60_000) * 60_000;
  for (let i = 0; i < 24 * 12 && isRigaNight(t); i++) t += 5 * 60_000;
  // Precīzi uz pirmo dienas minūti (atpakaļ līdz 4 min).
  for (let i = 0; i < 4 && !isRigaNight(t - 60_000); i++) t -= 60_000;
  return t;
}

/** Rīgas kalendārā diena "YYYY-MM-DD" (dienas griestiem). */
export function rigaDayKey(ms: number): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Riga", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(
    new Date(ms),
  );
  const g = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${g("year")}-${g("month")}-${g("day")}`;
}

/** Nākamās Rīgas dienas rīts (pēc griestiem). */
export function nextRigaDayMorning(ms: number): number {
  const today = rigaDayKey(ms);
  let t = ms;
  for (let i = 0; i < 30 && rigaDayKey(t) === today; i++) t += 60 * 60_000;
  return nextRigaMorning(t);
}

const ms = (iso?: string) => {
  const t = Date.parse(iso ?? "");
  return Number.isFinite(t) ? t : 0;
};

export type CsddPaidAutoAction =
  | { kind: "none" }
  | { kind: "wait"; until: number }
  | { kind: "defer"; reason: "night" | "daily_cap"; until: number }
  | { kind: "request_sms" }
  | { kind: "poll" }
  | { kind: "expire" }
  | { kind: "apply" };

/** Ko darīt ar darbu tagad. `dailyCount` - šodien jau sāktās SMS. */
export function decideCsddPaidAutoAction(job: CsddPaidAutoJob, now: number, opts: { dailyCount: number; dailyMax: number }): CsddPaidAutoAction {
  if (ms(job.leaseUntil) > now) return { kind: "wait", until: ms(job.leaseUntil) };
  switch (job.state) {
    case "queued": {
      // Pēc kļūmes SMS sūtīšanas vidū: nekad nesūta otrreiz, tikai gaida izziņu.
      if (job.smsStartedAt) return { kind: "poll" };
      if (ms(job.nextAttemptAt) > now) return { kind: "wait", until: ms(job.nextAttemptAt) };
      if (isRigaNight(now)) return { kind: "defer", reason: "night", until: nextRigaMorning(now) };
      if (opts.dailyCount >= opts.dailyMax) return { kind: "defer", reason: "daily_cap", until: nextRigaDayMorning(now) };
      return { kind: "request_sms" };
    }
    case "sms_sent": {
      // Pogas SMS: pirmās 10 min aptauj admin lapa pati, serveris sāk pēc tam (ja lapa aizvērta vai neatrada).
      if (job.manual && ms(job.nextAttemptAt) > now) return { kind: "wait", until: ms(job.nextAttemptAt) };
      const start = ms(job.pollStartedAt) || ms(job.smsSentAt) || ms(job.smsStartedAt);
      if (now - start > CSDD_PAID_POLL_TOTAL_MS) return { kind: "expire" };
      const next = ms(job.lastPollAt) + CSDD_PAID_POLL_INTERVAL_MS;
      return next > now ? { kind: "wait", until: next } : { kind: "poll" };
    }
    case "needs_login": {
      if (now - (ms(job.loginNeededAt) || ms(job.lastPollAt)) > CSDD_PAID_LOGIN_WAIT_MS) return { kind: "expire" };
      const next = ms(job.lastPollAt) + CSDD_PAID_RETRY_MS;
      return next > now ? { kind: "wait", until: next } : { kind: "poll" };
    }
    case "found":
      return job.appliedAt || !job.rawText ? { kind: "none" } : { kind: "apply" };
    default:
      return { kind: "none" };
  }
}

/** Vai darbs vēl jātur cron indeksā. */
export function csddPaidAutoJobOpen(job: CsddPaidAutoJob): boolean {
  if (job.state === "no_plate") return false;
  if (job.state === "queued" || job.state === "sms_sent" || job.state === "needs_login") return true;
  return job.state === "found" && !job.appliedAt && Boolean(job.rawText);
}

const STATE_LV: Record<CsddPaidAutoState, string> = {
  queued: "gaida",
  sms_sent: "Komanda nosūtīta uz telefonu - gaida izziņu",
  found: "izziņa saņemta",
  awaiting_payment: "gaida apmaksu",
  needs_login: "e.csdd sesija beigusies - pieslēdz e.csdd, izziņu gaida",
  error: "kļūda",
  no_plate: "nav LV numura",
};

const DEFER_LV: Record<CsddPaidAutoDefer, string> = {
  night: "naktī nesūta - no rīta 07:30",
  daily_cap: "dienas griesti sasniegti - rīt",
  login: "gaida e.csdd pieslēgšanos",
  retry: "atkārtos pēc 5 min",
};

/** Īss statuss adminam. */
export function csddPaidAutoStatusLv(job: CsddPaidAutoJob): string {
  let s = STATE_LV[job.state];
  if (job.state === "queued" && job.deferReason) s = DEFER_LV[job.deferReason];
  if (job.state === "found") s = job.appliedAt ? "izziņa ielasīta CSDD blokā" : "izziņa saņemta, jāievieto";
  return job.error && (job.state === "error" || job.state === "queued") ? `${s} (${job.error})` : s;
}

export function normalizeCsddPaidAutoJob(raw: unknown, sessionId: string): CsddPaidAutoJob | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const states: CsddPaidAutoState[] = ["queued", "sms_sent", "found", "awaiting_payment", "needs_login", "error", "no_plate"];
  const state = states.includes(o.state as CsddPaidAutoState) ? (o.state as CsddPaidAutoState) : null;
  const plate = typeof o.plate === "string" ? normalizePlateNumber(o.plate) : "";
  // Bez numura drīkst būt tikai "no_plate" (tas nekad nesūta SMS).
  if (!state || (!plate && state !== "no_plate")) return null;
  const out: CsddPaidAutoJob = {
    sessionId,
    plate,
    state,
    createdAt: typeof o.createdAt === "string" ? o.createdAt : new Date(0).toISOString(),
    updatedAt: typeof o.updatedAt === "string" ? o.updatedAt : new Date(0).toISOString(),
  };
  const strKeys = [
    "nextAttemptAt",
    "smsStartedAt",
    "smsSentAt",
    "pollStartedAt",
    "lastPollAt",
    "foundAt",
    "paidAt",
    "appliedAt",
    "loginPushAt",
    "loginNeededAt",
    "pdfEmailAt",
    "pdfReceivedAt",
    "pdfPath",
    "error",
    "leaseId",
    "leaseUntil",
  ] as const;
  for (const k of strKeys) if (typeof o[k] === "string" && o[k]) (out as Record<string, unknown>)[k] = String(o[k]).slice(0, 200);
  if (typeof o.plateFallbackFrom === "string" && o.plateFallbackFrom) out.plateFallbackFrom = normalizePlateNumber(o.plateFallbackFrom).slice(0, 12);
  if (typeof o.rawText === "string" && o.rawText) out.rawText = o.rawText.slice(0, 80_000);
  if (o.deferReason === "night" || o.deferReason === "daily_cap" || o.deferReason === "login" || o.deferReason === "retry") out.deferReason = o.deferReason;
  if (o.product === "audit" || o.product === "b2b") out.product = o.product;
  if (typeof o.polls === "number" && Number.isFinite(o.polls)) out.polls = o.polls;
  if (typeof o.attempts === "number" && Number.isFinite(o.attempts)) out.attempts = o.attempts;
  if (o.manual === true) out.manual = true;
  return out;
}

/**
 * Admin pogas SMS (Nils sūta un maksā pats): servera gaidīšana uz izziņu. Pēc tās darbs nekad vairs nesūta SMS
 * (`smsStartedAt`). Neaiztiek vēl neievietotu atrastu izziņu. null - nemainīt.
 */
export function startCsddPaidManualWatch(
  cur: CsddPaidAutoJob | null,
  args: { sessionId: string; plate: string; nowIso: string },
): CsddPaidAutoJob | null {
  const plate = normalizePlateNumber(args.plate);
  if (!plate) return null;
  if (cur && cur.state === "found" && !cur.appliedAt && cur.rawText) return null;
  const base: CsddPaidAutoJob = cur ? { ...cur } : { sessionId: args.sessionId, plate, state: "sms_sent", createdAt: args.nowIso, updatedAt: args.nowIso };
  const next: CsddPaidAutoJob = {
    ...base,
    sessionId: args.sessionId,
    plate,
    state: "sms_sent",
    manual: true,
    smsStartedAt: cur?.smsStartedAt ?? args.nowIso,
    smsSentAt: args.nowIso,
    pollStartedAt: args.nowIso,
    nextAttemptAt: new Date(Date.parse(args.nowIso) + CSDD_PAID_MANUAL_SERVER_DELAY_MS).toISOString(),
    updatedAt: args.nowIso,
  };
  for (const k of ["lastPollAt", "polls", "error", "deferReason", "rawText", "foundAt", "paidAt", "appliedAt", "leaseId", "leaseUntil"] as const) {
    delete next[k];
  }
  return next;
}

/** Admin lapa pati atrada un ievietoja izziņu: pogas gaidīšanu aizver (serveris vairs neaptaujā). */
export function closeCsddPaidManualWatch(cur: CsddPaidAutoJob | null, nowIso: string): CsddPaidAutoJob | null {
  if (!cur || !cur.manual || cur.state !== "sms_sent") return null;
  const next: CsddPaidAutoJob = { ...cur, state: "found", foundAt: nowIso, appliedAt: nowIso, updatedAt: nowIso };
  delete next.leaseId;
  delete next.leaseUntil;
  return next;
}

/** Ar izslēgtu automātiku cron apstrādā tikai pogas gaidīšanas darbus (tie nekad nesūta SMS). */
export function csddPaidAutoJobRunnable(job: CsddPaidAutoJob, autoEnabled: boolean): boolean {
  return autoEnabled || job.manual === true;
}
