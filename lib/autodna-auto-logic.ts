/**
 * AutoDNA fona pirkums - tīrā loģika (bez tīkla / krātuves), testējama.
 * Atlikuma noteikumi (< 5 sarkans, viens push Rīgas dienā, kešs 30 min) ir tie paši kā CarVertical.
 */
import { applyBalanceUpdate, balanceIsStale, isLowCredits, isPdfBytes, rigaDay } from "@/lib/carvertical-auto-logic";
import {
  AUTODNA_STATE_LABEL_LV,
  isAutodnaAutoActive,
  type AutodnaAutoPrecheck,
  type AutodnaAutoState,
  type AutodnaAutoStatus,
} from "@/lib/autodna-auto-types";

export { applyBalanceUpdate, balanceIsStale, isLowCredits, isPdfBytes, rigaDay };

export type AutodnaRelayJobState =
  | "queued"
  | "running"
  | "awaiting_login"
  | "checking"
  /** Turnstile: relejs gaida, kamēr Nils pats ieliek ķeksi (noVNC); rūtiņu relejs nespiež. */
  | "needs_human"
  /** Cloudflare bloķē /vin lapu: relejs gaida, kamēr Nils nopērk telefonā (lasa tikai konta atskaišu sarakstu). */
  | "waiting_phone"
  /** 60 min telefonā nekas nopirkts nav (gala stāvoklis, nav kļūda). */
  | "not_bought"
  | "purchasing"
  | "waiting_report"
  | "downloading"
  | "result"
  | "error";

export type AutodnaRelayJobEvent = {
  kind: "job";
  jobId: string;
  ref: string;
  vin: string;
  jobKind: "purchase" | "report";
  state: AutodnaRelayJobState;
  at?: string;
  code?: string;
  message?: string;
  existing?: boolean;
  credits?: number;
  /** Rezultāta PDF izmērs; pats PDF tiek paņemts no releja `GET /jobs/:id/pdf`. */
  pdfSize?: number;
  /** Tikai testiem / maziem failiem: PDF tieši notikumā. */
  pdfBase64?: string;
  /** Releja priekšpārbaudes skaitļi (arhīva foto / vēsture). */
  precheck?: AutodnaAutoPrecheck;
  /** needs_human: true, ja skats atvērts atkārtoti (push jau bijis - otru nesūta). */
  repeat?: boolean;
  /** needs_human: Cloudflare rūtiņas stāvoklis - «failed» = Cloudflare noraidīja («Verifikācija neizdevās»). */
  cf?: "waiting" | "failed";
};

export type AutodnaStartDecision =
  | { start: true }
  | { start: false; reason: "active" | "already_ready" | "same_request"; status: AutodnaAutoStatus };

/** Cik ilgi "aktīvs" stāvoklis drīkst stāvēt bez neviena releja notikuma (relejs pārstartēts -> uzdevums pazudis). */
export const AUTODNA_STUCK_AFTER_MS = 20 * 60_000;

/** «Gaida pirkumu telefonā» ilgst līdz 60 min bez notikumiem (relejs klusi pārbauda) - iestrēdzis tikai pēc ~65 min. */
export const AUTODNA_PHONE_STUCK_AFTER_MS = 65 * 60_000;

/** Iestrēdzis: aktīvs stāvoklis, bet relejs sen neko nav ziņojis - drīkst sākt no jauna (relejs pats nepērk divreiz). */
export function autodnaStatusIsStuck(s: AutodnaAutoStatus, nowMs: number): boolean {
  const at = Date.parse(s.updatedAt ?? "");
  const limit = s.state === "waiting_phone" ? AUTODNA_PHONE_STUCK_AFTER_MS : AUTODNA_STUCK_AFTER_MS;
  return Number.isFinite(at) && nowMs - at > limit;
}

/**
 * Idempotence: viens pirkums uz pasūtījumu / VIN.
 *  - tas pats `requestId` (dubultklikšķis / atkārtots POST) -> nekas jauns;
 *  - uzdevums jau iet -> nekas jauns;
 *  - šim pasūtījumam šī VIN atskaite jau saņemta -> pirkums netiek sākts (ielādēt var ar "report" bez pirkšanas).
 */
export function decideAutodnaStart(
  prev: AutodnaAutoStatus | null,
  req: { vin: string; kind: "purchase" | "report"; requestId: string },
  nowMs: number = Date.now(),
): AutodnaStartDecision {
  if (!prev) return { start: true };
  if (req.requestId && prev.requestId === req.requestId) return { start: false, reason: "same_request", status: prev };
  if (isAutodnaAutoActive(prev) && !autodnaStatusIsStuck(prev, nowMs)) return { start: false, reason: "active", status: prev };
  if (req.kind === "purchase" && prev.state === "ready" && prev.vin === req.vin) return { start: false, reason: "already_ready", status: prev };
  return { start: true };
}

const PROGRESS: Partial<Record<AutodnaRelayJobState, AutodnaAutoState>> = {
  queued: "queued",
  running: "checking",
  awaiting_login: "awaiting_login",
  checking: "checking",
  needs_human: "checking",
  waiting_phone: "waiting_phone",
  not_bought: "not_bought",
  purchasing: "purchasing",
  waiting_report: "waiting_report",
  downloading: "downloading",
};

export const AUTODNA_ERROR_LV: Record<string, string> = {
  insufficient_credits: "AutoDNA kontā nav kredītu - papildini kontu",
  balance_unknown: "Kredītu atlikumu neizdevās nolasīt - nepirku",
  already_purchased: "Šis VIN jau tika pirkts, bet AutoDNA to nerāda kā nopirktu - pārbaudi AutoDNA kontā (otrreiz nepērku)",
  not_found: "Šim VIN AutoDNA kontā atskaites nav",
  login_timeout: "AutoDNA pieteikšanās neizdevās laikā",
  bad_credentials: "AutoDNA neņēma paroli - jāiestata parole (Aizmirsi paroli?) un jāieliek 1Password",
  captcha: "AutoDNA prasa captcha pieteikšanās brīdī - ielogojies pats",
  login_code: "AutoDNA prasa kodu pieteikšanās brīdī",
  login_page_changed: "AutoDNA pieteikšanās lapa mainījusies",
  login_unknown: "AutoDNA pieteikšanās neizdevās",
  turnstile: "AutoDNA prasa apstiprināt, ka esi cilvēks - atver AutoDNA saiti savā pārlūkā, apstiprini un spied vēlreiz",
  pending: "AutoDNA priekšpārbaude vēl nav gatava - mēģini pēc brīža",
  no_credit_option: "AutoDNA nepiedāvāja apmaksu ar kredītiem - pērc ar roku",
  credit_disabled: "AutoDNA kredītu apmaksa šim produktam nav pieejama - pērc ar roku",
  credit_not_selected: "Neizdevās izvēlēties apmaksu ar kredītiem - nepirku",
  pay_button_unclear: "AutoDNA pirkuma lapa izskatās citādi - pērc ar roku",
  vin_mismatch: "AutoDNA lapā cits VIN - nepirku",
  invalid_vin: "AutoDNA neatzīst šo VIN",
  dry_run: "Pirkuma solis pārbaudīts, bet tiešais pirkums vēl nav ieslēgts - pērc ar roku",
  purchase_unconfirmed: "Poga nospiesta, bet pirkums nav apstiprināts - pārbaudi AutoDNA kontā (otrreiz nepērku)",
  pay_click_failed: "AutoDNA pirkuma poga neizdevās - pērc ar roku",
  report_timeout: "Atskaite vēl top - nospied \"Ielādēt nopirkto\" vēlāk",
  precheck_no_records: "Pirkt nedrīkst - AutoDNA nav foto un vēstures ierakstu",
  precheck_unavailable: "Priekšpārbaude nav pieejama - atver AutoDNA saiti, pagaidi, kamēr ielādējas, tad spied vēlreiz",
};

/** Admina lapa, kurā Nils pabeidz pirkumu telefonā (tā pati, kas bija «ieliec ķeksi»). */
export const AUTODNA_PHONE_PAGE_PATH = "/admin/autodna/cilveks";

/** Push, kad vajag nopirkt telefonā (viens uz uzdevumu). Saite uz to pašu admina lapu ar ?ref=. */
export function autodnaBuyOnPhonePush(sessionId: string, vin: string) {
  const v = String(vin ?? "").toUpperCase();
  return {
    title: "AutoDNA: nopērc atskaiti",
    body: `${v.length >= 6 ? `VIN …${v.slice(-6)}: ` : ""}atver AutoDNA un nopērc atskaiti. Pārējais notiks pats.`,
    url: `${AUTODNA_PHONE_PAGE_PATH}?ref=${encodeURIComponent(sessionId)}`,
    tag: `autodna-phone-${sessionId}`,
    audience: "pro" as const,
  };
}

/** Stāvoklis «gaida pirkumu telefonā». */
export function autodnaAwaitsPhone(s: Pick<AutodnaAutoStatus, "state"> | null | undefined): boolean {
  return s?.state === "waiting_phone";
}

/** Statusa teksts, kamēr relejs gaida Nila ķeksi. */
export const AUTODNA_NEEDS_HUMAN_LV = "Gaida tavu ķeksi AutoDNA lapā";
export const AUTODNA_CF_FAILED_LV = "Cloudflare noraidīja ķeksi - gaida nākamo mēģinājumu";

/** Stāvoklis «gaida ķeksi» (needs_human tiek glabāts kā checking + code turnstile; kļūda ar to pašu kodu ir cits stāvoklis). */
export function autodnaAwaitsHuman(s: Pick<AutodnaAutoStatus, "state" | "code"> | null | undefined): boolean {
  return Boolean(s && s.state === "checking" && s.code === "turnstile");
}

/** Admina lapas «ieliec ķeksi» stāvoklis no releja `GET /human` (bez tokena - saite tikai `viewerUrl`). */
export type AutodnaHumanRelayInfo = {
  /** Pilna iegultā noVNC saite (tikai, ja skats aktīvs). Tikai ielogotam adminam; nekad nelogot. */
  viewerUrl: string | null;
  expiresAt?: string;
  nextAttemptAt?: string;
  cf?: "waiting" | "failed";
  ref?: string;
  vin?: string;
  attempt?: number;
  attemptsMax?: number;
};

export function autodnaHumanRelayInfo(baseUrl: string, raw: unknown): AutodnaHumanRelayInfo {
  const o = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const str = (v: unknown, max: number) => (typeof v === "string" && v.length <= max ? v : undefined);
  const iso = (v: unknown) => (typeof v === "string" && Number.isFinite(Date.parse(v)) ? v : undefined);
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 && v < 1000 ? v : undefined);
  const viewerUrl = autodnaHumanViewerUrl(baseUrl, raw);
  const next = iso(o.nextAttemptAt);
  return {
    viewerUrl,
    ...(viewerUrl && iso(o.expiresAt) ? { expiresAt: iso(o.expiresAt) } : {}),
    ...(next && Date.parse(next) > Date.now() ? { nextAttemptAt: next } : {}),
    ...(o.cf === "failed" || o.cf === "waiting" ? { cf: o.cf } : {}),
    ...(str(o.ref, 200) ? { ref: str(o.ref, 200) } : {}),
    ...(str(o.vin, 17) ? { vin: str(o.vin, 17) } : {}),
    ...(num(o.attempt) != null ? { attempt: num(o.attempt) } : {}),
    ...(num(o.attemptsMax) != null ? { attemptsMax: num(o.attemptsMax) } : {}),
  };
}

/** Push, kad relejs gaida cilvēka soli (viens uz uzdevumu - relejs to sūta vienreiz). Saite bez tokena. */
export const AUTODNA_HUMAN_PAGE_PATH = "/admin/autodna/cilveks";

export function autodnaNeedsHumanPush(sessionId: string, vin: string) {
  const v = String(vin ?? "").toUpperCase();
  return {
    title: "AutoDNA: ieliec ķeksi",
    body: `${v.length >= 6 ? `VIN …${v.slice(-6)}: ` : ""}atver un ieliec ķeksi «Verificējiet, ka esat cilvēks». Pirkums turpināsies pats.`,
    url: AUTODNA_HUMAN_PAGE_PATH,
    tag: `autodna-human-${sessionId}`,
    audience: "pro" as const,
  };
}

/**
 * Releja `GET /human` atbilde -> pilna noVNC saite (tikai, ja skats aktīvs un ceļš ir tieši `/vnc/<64 hex>/vnc.html?...`).
 * Hosts vienmēr no `AUTODNA_RELAY_URL` - releja atbilde nevar novirzīt uz citu domēnu.
 */
export function autodnaHumanViewerUrl(baseUrl: string, raw: unknown): string | null {
  const o = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  if (o.active !== true || typeof o.viewerPath !== "string") return null;
  if (!/^\/vnc\/[a-f0-9]{64}\/vnc\.html\?[A-Za-z0-9=&%._-]*$/.test(o.viewerPath)) return null;
  const expires = typeof o.expiresAt === "string" ? Date.parse(o.expiresAt) : NaN;
  if (Number.isFinite(expires) && expires <= Date.now()) return null;
  const base = String(baseUrl ?? "").replace(/\/+$/, "");
  if (!base.startsWith("https://")) return null;
  return `${base}${o.viewerPath}`;
}

/** Kļūdas, par kurām Nilam vajag push (vajag viņa rīcību). */
export const AUTODNA_PUSH_ERRORS = new Set(["turnstile", "bad_credentials", "captcha", "login_code", "purchase_unconfirmed", "insufficient_credits"]);

/** Releja progresa notikums -> stāvoklis (rezultātu apstrādā atsevišķi). */
export function reduceAutodnaProgress(prev: AutodnaAutoStatus | null, ev: AutodnaRelayJobEvent, now: string): AutodnaAutoStatus {
  const base: AutodnaAutoStatus = {
    ...(prev ?? { state: "queued", updatedAt: now }),
    vin: ev.vin || prev?.vin,
    jobId: ev.jobId,
    updatedAt: now,
    ...(ev.precheck ? { precheck: { ...ev.precheck, checkedAt: ev.at || now } } : {}),
  };
  if (ev.state === "error") {
    const code = (ev.code ?? "error").slice(0, 60);
    return { ...base, state: "error", code, message: AUTODNA_ERROR_LV[code] ?? ev.message?.slice(0, 200) ?? "AutoDNA kļūda" };
  }
  const state = PROGRESS[ev.state] ?? base.state;
  if (ev.state === "needs_human") return { ...base, state, code: "turnstile", message: ev.cf === "failed" ? AUTODNA_CF_FAILED_LV : AUTODNA_NEEDS_HUMAN_LV };
  const next: AutodnaAutoStatus = { ...base, state, message: AUTODNA_STATE_LABEL_LV[state] };
  if (next.code === "turnstile" || state === "waiting_phone" || state === "not_bought") delete next.code;
  return next;
}

/** Pēc saņemšanas dati blokā tiek ievietoti automātiski vienreiz (sapludina, ar roku labotu nepārraksta). */
export function autodnaAutoCanApply(s: AutodnaAutoStatus | null): boolean {
  return Boolean(s && s.state === "ready" && s.pdf && !s.appliedAt);
}

export function autodnaPdfFileName(vin: string): string {
  const v = String(vin ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 17);
  return `AutoDNA - ${v || "atskaite"}.pdf`;
}

/** Turnstile gadījumā Nils atver šo saiti savā pārlūkā (priekšpārbaude AutoDNA pusē tad ir gatava). */
export function autodnaVinPageUrl(vin: string): string {
  return `https://www.autodna.lv/vin/${encodeURIComponent(String(vin ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 17))}`;
}

/** «Pieslēgt AutoDNA» rezultāts -> saprotams teksts Nilam (null = viss kārtībā, kļūdu nerāda). */
export function autodnaLoginMessage(out: { ok?: boolean; session?: string; error?: string; code?: string } | null | undefined): {
  text: string;
  isError: boolean;
} {
  if (!out) return { text: "Relejs nav sasniedzams - mēģini pēc brīža", isError: true };
  if (out.ok || out.session === "active") return { text: "Pieslēgts", isError: false };
  if (out.error === "busy") return { text: "Relejs aizņemts (veic pārbaudi vai pirkumu) - mēģini pēc brīža", isError: true };
  if (out.error === "relay_unreachable") return { text: "Relejs nav sasniedzams - mēģini pēc brīža", isError: true };
  if (out.error === "not_configured") return { text: "AutoDNA relejs nav pieslēgts (Vercel iestatījumi)", isError: true };
  if (out.session === "needs_human" || out.code === "turnstile" || out.code === "2fa" || out.code === "captcha") {
    return { text: "Vajag cilvēka darbību (2FA vai captcha) - pieslēdzies AutoDNA ar roku", isError: true };
  }
  if (out.session === "logged_out") return { text: "AutoDNA pieslēgšanās neizdevās - pārbaudi konta datus", isError: true };
  return { text: `AutoDNA pieslēgšana neizdevās${out.code ? ` (${out.code})` : out.error ? ` (${out.error})` : ""}`, isError: true };
}

/** «Arhīva foto 0, vēstures ieraksti 2» (tikai zināmie skaitļi; nekas zināms - null). */
export function autodnaPrecheckLine(p: { photos: number | null; history: number | null } | null | undefined): string | null {
  if (!p || (p.photos == null && p.history == null)) return null;
  const parts: string[] = [];
  if (p.photos != null) parts.push(`Arhīva foto ${p.photos}`);
  if (p.history != null) parts.push(`vēstures ieraksti ${p.history}`);
  return parts.join(", ");
}
