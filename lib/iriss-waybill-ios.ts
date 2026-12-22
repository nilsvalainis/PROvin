/**
 * Pavadzīmju lapas iOS izkārtojuma tīrā loģika (bez React): gredzeni, «Jārīkojas», soļi, pārbaudes atpūtas laiks.
 * Dati nāk no tā paša servera, ko lieto vecais izkārtojums (waybill-requests, numuru stāvoklis, apliecības).
 * Noteikumi, kas te ir kodā un testēti:
 *  - «Beidzas» brīdinājums tikai pēdējā stundā (Nils 22.12);
 *  - «Rezultāts nav zināms» nekad nepiedāvā atkārtotu izrakstīšanu pirms CSDD pārbaudes pēc šī pieprasījuma;
 *  - vārds vienmēr «Pārtraukt», nekad «Anulēt»;
 *  - «Mēģināt vienu reizi» tikai administratoram.
 */

import { waybillAlerts, type WaybillPapersDoc } from "@/lib/iriss-waybill-alerts";
import { compactDealerPlate, displayDealerPlate, type WaybillPlateState } from "@/lib/iriss-waybill-plates";
import type { WaybillGauge } from "@/lib/iriss-waybill-gauges";
import { isStaleWaybillRequest, type WaybillRequest } from "@/lib/iriss-waybill-requests";

const MIN = 60_000;
const HOUR = 60 * MIN;

/** Pēc «Pārbaudīt CSDD» poga ir bloķēta tik ilgi. */
export const WAYBILL_CHECK_COOLDOWN_MS = 2 * MIN;
/** «Jārīkojas»: beidzas tikai pēdējā stundā. */
export const WAYBILL_EXPIRING_WARN_MS = HOUR;
/** Kļūda vai nezināms rezultāts tik ilgi paliek «Jārīkojas» (vecāku redz «Pieprasījumos»). */
export const WAYBILL_TODO_FRESH_MS = 24 * HOUR;

export function minutesLeft(untilIso: string, nowMs: number): number {
  const t = Date.parse(untilIso);
  return Number.isFinite(t) ? Math.max(0, Math.round((t - nowMs) / MIN)) : 0;
}

/** «37 min» vai «6 h» (gredzenā, īsi). */
export function shortLeft(untilIso: string, nowMs: number): string {
  const m = minutesLeft(untilIso, nowMs);
  return m < 60 ? `${m} min` : `${Math.floor((m + 5) / 60)} h`;
}

/** «6 h 05 min» vai «45 min» (detaļās). */
export function longLeft(untilIso: string, nowMs: number): string {
  const m = minutesLeft(untilIso, nowMs);
  const h = Math.floor(m / 60);
  const r = m % 60;
  return h ? `${h} h${r ? ` ${r} min` : ""}` : `${r} min`;
}

/** «5 min» / «2 h 10 min» pēc milisekundēm (atpūtas laika teksts). */
export function waitText(ms: number): string {
  const m = Math.max(1, Math.ceil(ms / MIN));
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
}

export type RingTone = "ok" | "soon" | "idle";
export type PlateRing = {
  plate: string;
  /** free | busy | issuing */
  state: "free" | "busy" | "issuing";
  /** 0..1 no 48 h. */
  share: number;
  /** Teksts gredzena vidū. */
  center: string;
  /** Mazs teksts zem numura: auto. */
  car: string;
  tone: RingTone;
  /** Ekrāna lasītāja teksts. */
  aria: string;
  minutes: number;
  gauge: WaybillGauge;
};

export function plateRings(gauges: readonly WaybillGauge[], nowMs: number): PlateRing[] {
  return gauges.map((g) => {
    if (g.status === "issuing") {
      return { plate: g.plate, state: "issuing", share: 0.25, center: "Izraksta", car: g.brandModel || "", tone: "idle", aria: `${g.plate}, izraksta ${g.brandModel}`.trim(), minutes: 0, gauge: g };
    }
    if (!g.busy) {
      return { plate: g.plate, state: "free", share: 0, center: "Brīva", car: "", tone: "idle", aria: `${g.plate}, brīva`, minutes: 0, gauge: g };
    }
    const m = minutesLeft(g.validUntil, nowMs);
    return {
      plate: g.plate,
      state: "busy",
      share: Math.max(0.02, Math.min(1, m / (48 * 60))),
      center: shortLeft(g.validUntil, nowMs),
      car: g.brandModel || "auto",
      tone: m < 60 ? "soon" : "ok",
      aria: `${g.plate}, ${g.brandModel || "auto"}, atlicis ${longLeft(g.validUntil, nowMs)}`,
      minutes: m,
      gauge: g,
    };
  });
}

export type RequestOutcome = "running" | "issued" | "cancelled" | "choose" | "unknown" | "stopped" | "failed";

/**
 * Pieprasījuma iznākums UI vajadzībām. unknown: automātika neņēma atpakaļ (handoffCheckCsdd) - pavadzīme var būt izveidota
 * vai pārtraukta. stopped: vecā pārtraukta, jaunās nav (kļūdas teksts sākas ar «STEIDZAMI:»).
 */
export function requestOutcome(r: WaybillRequest): RequestOutcome {
  if (r.status === "queued" || r.status === "in_progress") return "running";
  if (r.status === "issued") return "issued";
  if (r.status === "cancelled") return "cancelled";
  if (r.modelQuestion || r.addressQuestion) return "choose";
  if (r.handoffCheckCsdd === true) return "unknown";
  if (/^STEIDZAMI:/.test(r.errorReason.trim())) return "stopped";
  return "failed";
}

export type StepView = { steps: string[]; step: number };

/** Soļi kā maketā; aktīvais solis pēc automātikas īstā `stage` (nav izdomātu procentu). */
export function jobSteps(r: Pick<WaybillRequest, "kind" | "stage" | "status" | "replaceWaybillNo" | "plateBusyAtCreate">): StepView {
  if (r.kind === "stop") {
    const steps = ["Pārbauda CSDD", "Pārtrauc pavadzīmi"];
    const step = r.stage === "annulling" || r.stage === "saving" || r.stage === "pdf" ? 1 : 0;
    return { steps, step };
  }
  const replace = Boolean(r.replaceWaybillNo) || r.plateBusyAtCreate;
  const steps = replace ? ["Pārbauda CSDD", "Pārtrauc iepriekšējo", "Aizpilda", "Saglabā"] : ["Pārbauda CSDD", "Aizpilda", "Saglabā"];
  const idx = (name: string) => Math.max(0, steps.indexOf(name));
  let step = 0;
  if (r.stage === "annulling") step = idx("Pārtrauc iepriekšējo");
  else if (r.stage === "filling") step = idx("Aizpilda");
  else if (r.stage === "saving" || r.stage === "pdf") step = idx("Saglabā");
  return { steps, step };
}

/** Pēdējais pieprasījums numuram (jaunākais pēc izveides), arī izdotie. */
function latestForPlate(requests: readonly WaybillRequest[], plate: string): WaybillRequest | null {
  const want = compactDealerPlate(plate);
  let best: WaybillRequest | null = null;
  for (const r of requests) {
    if (compactDealerPlate(r.vehicle.plate) !== want) continue;
    if (!best || r.createdAt > best.createdAt) best = r;
  }
  return best;
}

/**
 * Vai pēc šī pieprasījuma ir veikta veiksmīga CSDD pārbaude: numura nolasījums jaunāks par pieprasījuma pēdējo izmaiņu un izdevies.
 * Bez tā nezināmu rezultātu nedrīkst izrakstīt vēlreiz.
 */
export function csddCheckedAfter(request: WaybillRequest, plates: readonly WaybillPlateState[]): boolean {
  const state = plates.find((p) => compactDealerPlate(p.plate) === compactDealerPlate(request.vehicle.plate));
  const checked = Date.parse(state?.csddCheckedAt ?? "");
  const changed = Date.parse(request.updatedAt || request.createdAt);
  return Number.isFinite(checked) && Number.isFinite(changed) && checked > changed && state?.csddCheckOk !== false;
}

/** Numurs, kuram pēdējais pieprasījums ir «nav zināms» un CSDD vēl nav pārbaudīts pēc tā: jaunu pieprasījumu nesūta. */
export function plateBlockedByUnknown(plate: string, requests: readonly WaybillRequest[], plates: readonly WaybillPlateState[], nowMs: number): WaybillRequest | null {
  const last = latestForPlate(requests, plate);
  if (!last || requestOutcome(last) !== "unknown") return null;
  if (nowMs - Date.parse(last.createdAt) > WAYBILL_TODO_FRESH_MS) return null;
  return csddCheckedAfter(last, plates) ? null : last;
}

export type TodoItem =
  | { key: string; kind: "suspended"; title: string; sub: string; admin: boolean }
  | { key: string; kind: "unknown"; title: string; sub: string; requestId: string; plate: string }
  | { key: string; kind: "choose"; title: string; sub: string; requestId: string }
  | { key: string; kind: "failed"; title: string; sub: string; requestId: string }
  | { key: string; kind: "stopped"; title: string; sub: string; requestId: string; plate: string }
  | { key: string; kind: "expiring"; title: string; sub: string; plate: string; minutes: number }
  | { key: string; kind: "paper"; title: string; sub: string; severe: boolean };

function carOf(r: WaybillRequest): string {
  return r.vehicle.brandModel || r.noteUntrusted || "auto";
}

/**
 * «Jārīkojas»: tikai tas, kam vajag cilvēku. Tukšs saraksts = bloks netiek rādīts.
 * `hiddenIds` - paslēptie («Noņemt no saraksta»); `openJobId` - pieprasījums, kas jau atvērts darba lapā (to nedublē).
 */
export function buildTodo(input: {
  rings: readonly PlateRing[];
  requests: readonly WaybillRequest[];
  plates: readonly WaybillPlateState[];
  papers: WaybillPapersDoc | null;
  suspended: boolean;
  isAdmin: boolean;
  nowMs: number;
  hiddenIds?: readonly string[];
  openJobId?: string | null;
}): TodoItem[] {
  const { nowMs } = input;
  const items: TodoItem[] = [];
  if (input.suspended) {
    items.push({
      key: "suspended",
      kind: "suspended",
      title: "CSDD konts ir apturēts",
      sub: input.isAdmin
        ? "Pieslēgties CSDD neizdevās. Pavadzīmes nevar izrakstīt, kamēr pieslēgšanās nav atjaunota."
        : "Pieslēgties CSDD neizdevās. Mēģināt vēlreiz drīkst tikai Nils.",
      admin: input.isAdmin,
    });
  }
  const hidden = new Set(input.hiddenIds ?? []);
  const latestByPlate = new Map<string, WaybillRequest>();
  for (const r of input.requests) {
    const k = compactDealerPlate(r.vehicle.plate);
    const prev = latestByPlate.get(k);
    if (!prev || r.createdAt > prev.createdAt) latestByPlate.set(k, r);
  }
  const fresh = (r: WaybillRequest) => nowMs - Date.parse(r.createdAt) <= WAYBILL_TODO_FRESH_MS;
  const sorted = [...input.requests].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  for (const r of sorted) {
    if (hidden.has(r.id) || r.id === input.openJobId || isStaleWaybillRequest(r, nowMs) || !fresh(r)) continue;
    const outcome = requestOutcome(r);
    if (outcome !== "choose" && outcome !== "unknown" && outcome !== "stopped" && outcome !== "failed") continue;
    // Tikai pēdējais pieprasījums numuram: ja pēc kļūdas izrakstīta jauna, kļūda vairs nav jārīkojas.
    if (latestByPlate.get(compactDealerPlate(r.vehicle.plate))?.id !== r.id) continue;
    const plate = displayDealerPlate(r.vehicle.plate) || r.vehicle.plate;
    const sub = `${plate}, ${carOf(r)}`;
    if (outcome === "choose") items.push({ key: `choose:${r.id}`, kind: "choose", title: r.addressQuestion ? "Jāizvēlas iela" : "Jāizvēlas modelis", sub, requestId: r.id });
    else if (outcome === "unknown") items.push({ key: `unknown:${r.id}`, kind: "unknown", title: "Nav zināms, vai pavadzīme ir izrakstīta", sub, requestId: r.id, plate });
    else if (outcome === "stopped") items.push({ key: `stopped:${r.id}`, kind: "stopped", title: `${plate} ir bez pavadzīmes`, sub: "Iepriekšējā ir pārtraukta, bet jauno CSDD neizrakstīja.", requestId: r.id, plate });
    else items.push({ key: `failed:${r.id}`, kind: "failed", title: r.kind === "stop" ? "CSDD nepārtrauca pavadzīmi" : "CSDD neizrakstīja pavadzīmi", sub, requestId: r.id });
  }
  if (!input.suspended) {
    for (const ring of input.rings) {
      if (ring.state !== "busy" || ring.minutes >= WAYBILL_EXPIRING_WARN_MS / MIN) continue;
      const g = ring.gauge;
      items.push({
        key: `expiring:${ring.plate}:${g.validUntil}`,
        kind: "expiring",
        title: `${ring.plate} pavadzīme beidzas pēc ${ring.minutes} min`,
        sub: [g.number, g.brandModel].filter(Boolean).join(", "),
        plate: ring.plate,
        minutes: ring.minutes,
      });
    }
  }
  if (input.papers) {
    for (const a of waybillAlerts(input.papers, nowMs)) items.push({ key: `paper:${a.key}`, kind: "paper", title: a.title, sub: a.text, severe: a.severe });
  }
  return items;
}

/** «Pārbaudīt CSDD» atpūtas laiks: cik ms vēl bloķēta (0 = drīkst). */
export function checkCooldownLeft(lastPressedAtMs: number, nowMs: number): number {
  if (!Number.isFinite(lastPressedAtMs) || lastPressedAtMs <= 0) return 0;
  return Math.max(0, lastPressedAtMs + WAYBILL_CHECK_COOLDOWN_MS - nowMs);
}

/** Vai «Mēģināt vienu reizi» pieslēgšanos drīkst rādīt: tikai administrators un tikai ja konts apturēts. */
export function canTryLoginOnce(input: { isAdmin: boolean; suspended: boolean }): boolean {
  return input.isAdmin && input.suspended;
}

/** Derīgums stundās no slīdņa vai pogām, 1..48. */
export function clampHours(v: number): number {
  return Math.min(48, Math.max(1, Math.round(Number.isFinite(v) ? v : 12)));
}

/** «22.12. plkst. 11:35» (Rīgas laiks). */
export function untilText(ms: number): string {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Riga", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(ms));
  const g = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${g("day")}.${g("month")}. plkst. ${g("hour")}:${g("minute")}`;
}

/** Bez diakritikas, mazie burti: meklēšanai sarakstos. */
export function normSearch(s: string): string {
  return s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
}

/** Visi vārdi no `q` ir tekstā (neatkarīgi no secības un diakritikas). */
export function searchMatches(text: string, q: string): boolean {
  const t = normSearch(text);
  return normSearch(q)
    .split(/\s+/)
    .filter(Boolean)
    .every((w) => t.includes(w));
}

/** Šai numurzīmei pavadzīmi automātika neraksta (classifyWaybillForAuto), tāpēc to nekad nepiedāvā pirmo. */
export const MANUAL_ONLY_PLATE = "B192-7";

/** Jaunas pavadzīmes noklusējuma numurzīme: brīva ĪRISS zīme, citādi tā, kam atlicis vismazāk. */
export function defaultIosPlate(rings: readonly Pick<PlateRing, "plate" | "state" | "minutes">[], blocked: (plate: string) => boolean): string {
  const own = rings.filter((r) => r.plate !== MANUAL_ONLY_PLATE && !blocked(r.plate));
  const free = own.find((r) => r.state === "free");
  if (free) return free.plate;
  const busy = own.filter((r) => r.state === "busy").sort((a, b) => a.minutes - b.minutes)[0];
  return busy?.plate ?? own[0]?.plate ?? "B193-7";
}
