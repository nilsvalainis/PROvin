import { CSDD_FORM_STRUCTURED_FIELDS, type CsddFormFields } from "@/lib/admin-source-blocks";
import { isCsddApiLockedKey } from "@/lib/csdd-field-lock";
import {
  emptyCsddPreviousInspectionBlock,
  previousInspectionBlockHasData,
  type CsddPreviousInspectionBlock,
} from "@/lib/csdd-extended-parse";
import { applyCsddPdfImportToForm } from "@/lib/csdd-paste-parse";
import { isValidVin, normalizePlateNumber, normalizeVin } from "@/lib/order-field-validation";

/**
 * CSDD maksas izziņa (1,50 € ar SMS) - tīrā loģika (klients + serveris): SMS saite, ko meklēt, izziņas ievietošana CSDD blokā.
 * Relejs (`relay/provin-ecsdd`) tikai nolasa e.csdd "Sagatavot īsziņu" saiti; SMS sūta un maksā Nils savā telefonā.
 */

export type EcsddPaidSms = { number: string; body: string };

/** Apple (iPhone / Mac Ziņas) saprot `sms:NUM&body=`, pārējie - `sms:NUM?body=`. */
export function buildSmsHref(sms: EcsddPaidSms, platform: "apple" | "other" = "apple"): string {
  const num = sms.number.replace(/[^\d+]/g, "");
  return `sms:${num}${platform === "apple" ? "&" : "?"}body=${encodeURIComponent(sms.body)}`;
}

export function smsPlatformFromUserAgent(ua: string | null | undefined): "apple" | "other" {
  return /iPhone|iPad|iPod|Macintosh|Mac OS X/i.test(ua ?? "") ? "apple" : "other";
}

/** Numurs, ko relejs pieņem: personalizēts numurs 2-8 burti/cipari ar vismaz vienu burtu. */
export function isEcsddPlate(raw: string | null | undefined): boolean {
  const p = normalizePlateNumber(raw ?? "");
  return /^[A-Z0-9]{2,8}$/.test(p) && /[A-Z]/.test(p);
}

/**
 * 17.12 (Urus): tranzīta numurs / tranzīta karte (piem. «QZ99») - CSDD reģistra API to var atdot kā
 * «reģistrācijas numuru», bet maksas izziņas SMS jāsūta ar reģistrācijas apliecības (arī individuālo, «9Z») numuru.
 * LV parastās sērijas Q burtu neizmanto - Q + burts + cipari = tranzīta sērija.
 */
export function isTransitLikePlate(raw: string | null | undefined): boolean {
  return /^Q[A-Z]\d{1,4}$/.test(normalizePlateNumber(raw ?? ""));
}

/**
 * Pirmais derīgais numurs: vispirms ne-tranzīta (reģistrācijas apliecības / individuālais), tranzīta - tikai, ja cita nav.
 */
export function pickPaidReportPlate(
  candidates: ReadonlyArray<string | null | undefined>,
  accept: (p: string) => boolean = isEcsddPlate,
): string | null {
  return paidReportPlateCandidates(candidates, accept)[0] ?? null;
}

/**
 * Visi derīgie numuri izziņai secībā: vispirms ne-tranzīta (reģistrācijas apliecības / individuālais), tad tranzīta.
 * 17.12 (Nils): ja pirmajam e.csdd nedod izziņas pogu («no_button», piem. eksportēts auto ar individuālo numuru «8R»),
 * automātiski mēģina nākamo (tranzīta «QC…»).
 */
export function paidReportPlateCandidates(
  candidates: ReadonlyArray<string | null | undefined>,
  accept: (p: string) => boolean = isEcsddPlate,
): string[] {
  const ok = [...new Set(candidates.map((c) => normalizePlateNumber(c ?? "")).filter((p) => p && accept(p)))];
  return [...ok.filter((p) => !isTransitLikePlate(p)), ...ok.filter((p) => isTransitLikePlate(p))];
}

/** Tranzīta numuri («QC123») CSDD izziņas / tadati tekstā (reģistrs tos ne vienmēr atdod kā reģistrācijas numuru). */
export function transitPlatesFromCsddText(raw: string | null | undefined): string[] {
  const out: string[] = [];
  for (const m of (raw ?? "").matchAll(/\bQ[A-Z]\s?\d{1,4}\b/g)) {
    const p = normalizePlateNumber(m[0]);
    if (isTransitLikePlate(p) && !out.includes(p)) out.push(p);
  }
  return out;
}

/**
 * Pēc kā prasīt maksas izziņu (secībā): numuri (izziņa un SMS ir pēc numura; tranzīta - pēdējie), citādi VIN
 * (e.csdd pats parāda numuru).
 */
export function resolvePaidQueryCandidates(csdd: CsddFormFields | null | undefined, orderVinOrPlate?: string | null): string[] {
  const plates = paidReportPlateCandidates([
    csdd?.registry?.data?.registrationNumber,
    csdd?.registrationNumber,
    orderVinOrPlate,
    ...transitPlatesFromCsddText(csdd?.rawUnprocessedData),
  ]);
  if (plates.length > 0) return plates;
  for (const raw of [orderVinOrPlate, csdd?.registry?.data?.vin, csdd?.vin]) {
    const v = normalizeVin(raw ?? "");
    if (isValidVin(v)) return [v];
  }
  return [];
}

export function resolvePaidQuery(csdd: CsddFormFields | null | undefined, orderVinOrPlate?: string | null): string | null {
  return resolvePaidQueryCandidates(csdd, orderVinOrPlate)[0] ?? null;
}

/** Cik numurus pēc kārtas mēģina vienā pieprasījumā (katrs releja solis 10-40 s). */
export const PAID_QUERY_MAX_TRIES = 2;

/** Nākamo numuru mēģina tikai, ja e.csdd šim numuram nerāda izziņas pogu. */
export function shouldTryNextPaidQuery(status: string): boolean {
  return status === "no_button";
}

/** Adminam: kurš numurs lietots, ja pirmais neder. */
export function paidPlateFallbackNoteLv(used: string, from: string | null | undefined): string {
  if (!from || from === used) return "";
  const kind = isTransitLikePlate(used) ? "tranzīta numura" : "numura";
  return `Izziņa pēc ${kind} ${used} - numuram ${from} e.csdd nerāda izziņas pogu`;
}

/** Releja atbilde `sms-link` (pēc Vercel API). */
export type EcsddPaidSmsLinkResult =
  | { status: "ok"; number: string; body: string; price?: string; vehicle?: string; plate?: string }
  | { status: "needs_login"; loginStarted?: boolean; verificationCode?: string; sessionState?: string }
  | { status: "not_found" | "no_button" | "not_configured" | "unreachable" }
  | { status: "error"; code?: string };

export type EcsddPaidReportResult =
  | { status: "found"; rawText: string; fields: CsddFormFields; paidAt?: string; plate?: string; emailSent?: boolean }
  | { status: "pending" | "no_button" | "not_configured" | "unreachable" }
  | { status: "needs_login"; sessionState?: string }
  | { status: "error"; code?: string };

const PAID_ERROR_LV: Record<string, string> = {
  not_found: "e.csdd šo numuru neatrada",
  no_button: "e.csdd nerāda maksas izziņas pogu",
  not_configured: "e.csdd relejs nav pieslēgts",
  unreachable: "e.csdd relejs nav sasniedzams",
  captcha: "e.csdd prasa captcha",
  page_changed: "e.csdd lapa mainījusies",
  unavailable: "e.csdd nav pieejams",
  invalid_query: "Nav numura vai VIN",
};

export function ecsddPaidErrorLv(code: string | undefined): string {
  return (code && PAID_ERROR_LV[code]) || "e.csdd pieprasījums neizdevās";
}

function isArrayRicher(a: unknown, b: unknown): boolean {
  return Array.isArray(a) && Array.isArray(b) && a.length > b.length;
}

/** Apskates datums salīdzināšanai (DD.MM.GGGG, bez atstarpēm). */
function inspectionDateKey(b: CsddPreviousInspectionBlock | null | undefined): string {
  return (b?.inspectionDateText ?? "").replace(/\s+/g, "");
}

/**
 * Pēdējās apskates bloks no izziņas: tukša izziņas vērtība nekad neizdzēš jau aizpildītu lauku.
 * 28.12 (Passat, A3): maksas izziņā nav e.csdd «Pārbaudes veids» («Atļauja piedalīties ... bez kontroles
 * veikšanas») un daļiņu skaita - bloks tika aizstāts ar tukšākiem laukiem, un pazuda fakts, ka LV apskate nav veikta.
 * Ja izziņa apraksta CITU (citā datumā) apskati, to ņem veselu - laukus no divām apskatēm nejauc.
 */
export function mergePaidPrevInspectionBlock(
  current: CsddPreviousInspectionBlock | null | undefined,
  incoming: CsddPreviousInspectionBlock | null | undefined,
): CsddPreviousInspectionBlock {
  const cur = current ?? emptyCsddPreviousInspectionBlock();
  const inc = incoming ?? emptyCsddPreviousInspectionBlock();
  if (!previousInspectionBlockHasData(cur) && !inspectionDateKey(cur)) return inc;
  if (!previousInspectionBlockHasData(inc) && !inspectionDateKey(inc)) return cur;
  const curDate = inspectionDateKey(cur);
  const incDate = inspectionDateKey(inc);
  if (curDate && incDate && curDate !== incDate) return inc;
  const out: CsddPreviousInspectionBlock = { ...cur, ...inc };
  for (const key of Object.keys(out) as (keyof CsddPreviousInspectionBlock)[]) {
    const c = cur[key];
    const n = inc[key];
    if (typeof c === "string" && c.trim() && !(typeof n === "string" && n.trim())) {
      (out as Record<string, unknown>)[key] = c;
    }
  }
  if (out.ratingLevel == null && cur.ratingLevel != null) out.ratingLevel = cur.ratingLevel;
  if ((inc.defects ?? []).length < (cur.defects ?? []).length) out.defects = cur.defects;
  return out;
}

/**
 * Maksas izziņa CSDD blokā: tas pats ceļš kā PDF augšupielāde (`applyCsddPdfImportToForm`, API lauki aizsargāti),
 * bet ar roku aizpildītie (netukšie) lauki un garākas ar roku papildinātas tabulas paliek.
 */
export function applyCsddPaidReportToForm(current: CsddFormFields, fields: CsddFormFields, rawText: string): CsddFormFields {
  const imported = applyCsddPdfImportToForm(current, fields, rawText);
  const out: CsddFormFields = { ...imported };
  for (const { key } of CSDD_FORM_STRUCTURED_FIELDS) {
    const cur = current[key];
    // API bloķētos laukus jau nokārtoja `protectCsddApiFields` (konflikts -> ikona); pārējie ar roku ievadītie paliek.
    if (current.registry && isCsddApiLockedKey(key)) continue;
    if (typeof cur === "string" && cur.trim()) (out as Record<string, unknown>)[key] = cur;
  }
  for (const key of ["mileageHistory", "technicalInspectionHistory", "ownerRegistrationEvents"] as const) {
    if (isArrayRicher(current[key], imported[key])) (out as Record<string, unknown>)[key] = current[key];
  }
  out.prevInspectionBlock = mergePaidPrevInspectionBlock(current.prevInspectionBlock, imported.prevInspectionBlock);
  return out;
}

/** Cik ilgi un cik bieži admin gaida apmaksāto izziņu. */
export const PAID_POLL_INTERVAL_MS = 20_000;
export const PAID_POLL_TOTAL_MS = 10 * 60_000;
/** Pēc "Sūtīt automātiski" komandas: ja izziņa tik ilgi nav atnākusi, SMS iespējams netika nosūtīta. */
export const PAID_AUTO_NO_REPORT_MS = 10 * 60_000;
/** Pēc komandas lapa un serveris gaida izziņu tik ilgi (ja SMS nosūtīta vēlāk ar roku, izziņa tāpat ielasās). */
export const PAID_AUTO_WAIT_TOTAL_MS = 30 * 60_000;

type PaidPendingTimes = { since: string; autoSentAt?: string };

/** Atskaites punkts gaidīšanai: komandas laiks (ja bija), citādi saites laiks. */
function paidWaitFrom(p: PaidPendingTimes): number {
  const since = Date.parse(p.since) || 0;
  const sent = p.autoSentAt ? Date.parse(p.autoSentAt) || 0 : 0;
  return Math.max(since, sent);
}

/** Vai lapa vairs neprasa izziņu: bez komandas 10 min no saites; pēc komandas 30 min no komandas. */
export function paidPendingExpired(p: PaidPendingTimes, now: number): boolean {
  const total = p.autoSentAt ? PAID_AUTO_WAIT_TOTAL_MS : PAID_POLL_TOTAL_MS;
  return now - paidWaitFrom(p) > total;
}

/** Cik ms vēl gaidīt (rādītājam). */
export function paidPendingRemainingMs(p: PaidPendingTimes, now: number): number {
  const total = p.autoSentAt ? PAID_AUTO_WAIT_TOTAL_MS : PAID_POLL_TOTAL_MS;
  return Math.max(0, total - (now - paidWaitFrom(p)));
}

/** Komanda uz telefonu aizgāja, bet 10 min izziņas nav - jāparāda «Sūtīt vēlreiz». */
export function paidAutoCommandStale(p: PaidPendingTimes & { autoSent?: boolean }, now: number): boolean {
  return Boolean(p.autoSent && p.autoSentAt && now - paidWaitFrom(p) > PAID_AUTO_NO_REPORT_MS);
}

/** Atkārtotai komandai jauns id (tas pats id = dublikāts). */
export function paidAutoResendId(plate: string, since: string, resends: number): string {
  return resends > 0 ? `${plate}-${since}-r${resends}` : `${plate}-${since}`;
}

/** "Sūtīt automātiski": viens pieprasījums = viena SMS (Nila iPhone Īsceļš). */
export type EcsddAutoSmsRecord = {
  id: string;
  number: string;
  body: string;
  plate: string;
  createdAt: string;
  emailedAt?: string;
  /** Īsceļš paņēma ar "Iegūt URL saturu" - otrreiz neatdod. */
  consumedAt?: string;
};

/** SMS numurs (īsais vai pilnais) un teksts "CSDD <kods> <numurs>" - cits saturs netiek sūtīts. */
export function isValidAutoSms(sms: { number?: unknown; body?: unknown; plate?: unknown }): boolean {
  const num = typeof sms.number === "string" ? sms.number : "";
  const body = typeof sms.body === "string" ? sms.body.trim() : "";
  const plate = typeof sms.plate === "string" ? sms.plate.toUpperCase() : "";
  const m = body.match(/^CSDD \d{1,10} ([A-Z0-9]{2,8})$/);
  return /^\+?\d{3,15}$/.test(num) && Boolean(m) && m?.[1] === plate;
}

export function parseAutoSmsRecord(raw: unknown): EcsddAutoSmsRecord | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const s = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : undefined);
  const rec = {
    id: s(o.id, 80) ?? "",
    number: s(o.number, 20) ?? "",
    body: s(o.body, 80) ?? "",
    plate: s(o.plate, 12) ?? "",
    createdAt: s(o.createdAt, 40) ?? "",
    ...(s(o.emailedAt, 40) ? { emailedAt: s(o.emailedAt, 40) } : {}),
    ...(s(o.consumedAt, 40) ? { consumedAt: s(o.consumedAt, 40) } : {}),
  };
  return rec.id && isValidAutoSms(rec) ? rec : null;
}

/**
 * Vai jauns "Sūtīt automātiski" drīkst sūtīt e-pastu: tas pats `id` -> nē (dubultklikšķis / atkārtots tīkls);
 * tas pats SMS teksts pēdējās 2 min -> nē (otra cilne).
 */
export function autoSmsDecision(prev: EcsddAutoSmsRecord | null, next: { id: string; body: string }, now: Date): "send" | "duplicate" {
  if (!prev) return "send";
  // Neizdevies e-pasts (nav `emailedAt`) pēc 30 s drīkst mēģināt vēlreiz.
  if (!prev.emailedAt && now.getTime() - Date.parse(prev.createdAt) > 30_000) return "send";
  if (prev.id === next.id) return "duplicate";
  if (prev.body === next.body && now.getTime() - Date.parse(prev.createdAt) < 2 * 60_000) return "duplicate";
  return "send";
}

/** Īsceļa "Iegūt URL saturu": neizmantots pieprasījums, ne vecāks par 10 min. */
export function autoSmsTakeable(rec: EcsddAutoSmsRecord | null, now: Date): boolean {
  return Boolean(rec && !rec.consumedAt && now.getTime() - Date.parse(rec.createdAt) <= PAID_POLL_TOTAL_MS);
}
