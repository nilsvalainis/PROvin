/**
 * Dežūras problēmas un kam par tām ziņot: vispirms Nils, pēc 20 min bez reakcijas otrais cilvēks (Toms). Tīra loģika.
 * «Redzēts» = nospiests «Es risinu» vai problēma pazudusi. Vienai problēmai viens e-pasts.
 */

import { displayDealerPlate } from "@/lib/iriss-waybill-plates";
import { isDutyProblemCode, type DutyProblemCode, type DutyReader, type DutyTextInput } from "@/lib/iriss-waybill-duty-texts";

export type DutyReport = { key: string; code: DutyProblemCode; requestId: string; konts: "IRISS" | "DZA" | ""; plate: string; car: string; waybillNo: string };

export type DutyDelivery = { at: string; push: "sent" | "off" | "none"; email: "sent" | "off" | "none" };

export type DutyProblem = DutyReport & {
  since: string;
  lastSeenAt: string;
  resolvedAt: string;
  first: DutyDelivery | null;
  second: DutyDelivery | null;
  ack: { by: string; name: string; at: string } | null;
};

export type DutyDoc = {
  version: 1;
  updatedAt: string;
  /** Pēdējais uzrauga ziņojums (lai pamanītu, ka serveris klusē). */
  reportedAt: string;
  digestDay: string;
  problems: DutyProblem[];
};

export const emptyDutyDoc = (): DutyDoc => ({ version: 1, updatedAt: "", reportedAt: "", digestDay: "", problems: [] });

export type DutyConfig = {
  /** Otrā cilvēka darbinieka id; tukšs - otrā nav. */
  second: string;
  /** Otrajam ir savs CSDD pieslēgums: viņam cits teksts. Kamēr nav zināms - nav. */
  secondCsdd: boolean;
  escalateMs: number;
  /** Stundas Rīgas laikā, kad otrajam drīkst ziņot, arī ja neviens negaida. */
  dayFrom: number;
  dayTo: number;
  push: boolean;
  email: boolean;
};

const clock = (raw: string | undefined, fallback: number) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(raw?.trim() ?? "");
  const h = m ? Number(m[1]) + Number(m[2]) / 60 : NaN;
  return h >= 0 && h <= 24 ? h : fallback;
};

/** Sūtīšana ir izslēgta, līdz tieši ieslēdz ar "1". */
export function dutyConfig(env: Record<string, string | undefined> = process.env): DutyConfig {
  const min = Number(env.IRISS_WAYBILL_DUTY_ESCALATE_MIN);
  return {
    second: env.IRISS_WAYBILL_DUTY_SECOND?.trim() ?? "",
    secondCsdd: env.IRISS_WAYBILL_DUTY_SECOND_CSDD?.trim() === "1",
    escalateMs: (Number.isFinite(min) && min >= 5 && min <= 240 ? min : 20) * 60_000,
    dayFrom: clock(env.IRISS_WAYBILL_DUTY_DAY_FROM, 7.5),
    dayTo: clock(env.IRISS_WAYBILL_DUTY_DAY_TO, 21),
    push: env.IRISS_WAYBILL_DUTY_PUSH?.trim() === "1",
    email: env.IRISS_WAYBILL_DUTY_EMAIL?.trim() === "1",
  };
}

const text = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "");
const iso = (v: unknown) => (typeof v === "string" && Number.isFinite(Date.parse(v)) ? new Date(v).toISOString() : "");
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

export function parseDutyReport(raw: unknown): DutyReport | null {
  const o = obj(raw);
  const key = text(o.key, 120);
  if (!isDutyProblemCode(o.code) || !/^[a-z0-9_:.-]{3,120}$/i.test(key)) return null;
  const requestId = text(o.requestId, 64);
  const waybillNo = text(o.waybillNo, 12).toUpperCase();
  return {
    key,
    code: o.code,
    requestId: /^wbr_[a-z0-9]+$/i.test(requestId) ? requestId : "",
    konts: o.konts === "IRISS" || o.konts === "DZA" ? o.konts : "",
    plate: displayDealerPlate(text(o.plate, 12)),
    car: text(o.car, 80),
    waybillNo: /^P\d{5,6}$/.test(waybillNo) ? waybillNo : "",
  };
}

function parseDelivery(raw: unknown): DutyDelivery | null {
  const o = obj(raw);
  const at = iso(o.at);
  const how = (v: unknown) => (v === "sent" || v === "off" ? v : "none");
  return at ? { at, push: how(o.push), email: how(o.email) } : null;
}

export function parseDutyDoc(raw: unknown): DutyDoc {
  const o = obj(raw);
  return {
    version: 1,
    updatedAt: iso(o.updatedAt),
    reportedAt: iso(o.reportedAt),
    digestDay: /^\d{4}-\d{2}-\d{2}$/.test(String(o.digestDay)) ? String(o.digestDay) : "",
    problems: (Array.isArray(o.problems) ? o.problems : []).flatMap((raw) => {
      const r = parseDutyReport(raw);
      const p = obj(raw);
      const since = iso(p.since);
      if (!r || !since) return [];
      const a = obj(p.ack);
      const ackAt = iso(a.at);
      return [
        {
          ...r,
          since,
          lastSeenAt: iso(p.lastSeenAt) || since,
          resolvedAt: iso(p.resolvedAt),
          first: parseDelivery(p.first),
          second: parseDelivery(p.second),
          ack: ackAt ? { by: text(a.by, 64), name: text(a.name, 80), at: ackAt } : null,
        },
      ];
    }),
  };
}

/** Pēc atrisināšanas tik ilgi tā pati problēma ir tā pati (nevis jauns e-pasts, ja tā uz brīdi pazūd). */
const REOPEN_MS = 30 * 60_000;
const KEEP_MS = 7 * 24 * 3_600_000;

/** Uzrauga pilnais saraksts: jaunas atver, trūkstošās atrisina. */
export function applyDutyReports(doc: DutyDoc, reports: readonly DutyReport[], nowMs: number, opts: { keep?: (p: DutyProblem) => boolean } = {}): DutyDoc {
  const now = new Date(nowMs).toISOString();
  const incoming = new Map(reports.slice(0, 40).map((r) => [r.key, r]));
  const problems: DutyProblem[] = [];
  for (const p of doc.problems) {
    const r = incoming.get(p.key);
    const closedMs = p.resolvedAt ? nowMs - Date.parse(p.resolvedAt) : 0;
    if (r && (!p.resolvedAt || closedMs < REOPEN_MS)) {
      problems.push({ ...p, ...r, lastSeenAt: now, resolvedAt: "" });
      incoming.delete(p.key);
    } else if (p.resolvedAt) {
      if (closedMs < KEEP_MS && !r) problems.push(p);
    } else problems.push(opts.keep?.(p) ? p : { ...p, resolvedAt: now });
  }
  for (const r of incoming.values()) problems.push({ ...r, since: now, lastSeenAt: now, resolvedAt: "", first: null, second: null, ack: null });
  return { ...doc, problems };
}

export const openProblems = (doc: DutyDoc) => doc.problems.filter((p) => !p.resolvedAt);

/** Kādam ir pieprasījums, kas vēl nav izrakstīts. createdAt vajadzīgs, lai zinātu, vai otrais cilvēks to prasīja tikko. */
export type DutyWaiting = { id: string; createdBy: string; createdAt: string; plate: string };

/** Rīgas pulksteņa laiks stundās (07:30 -> 7,5). */
export function rigaHour(ms: number): number {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Riga", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return Number(p.hour) + Number(p.minute) / 60;
}

const RECENT_MS = 60 * 60_000;
/** Šīs neskar pavadzīmes, ko kāds gaida: tikai Nilam. */
const FIRST_ONLY = new Set<DutyProblemCode>(["ai", "pdf"]);

const affected = (p: DutyProblem, waiting: readonly DutyWaiting[]) =>
  waiting.filter((w) => (p.requestId ? w.id === p.requestId : p.konts ? (displayDealerPlate(w.plate) === "B192-7") === (p.konts === "DZA") : true));

/** Kas jāziņo tagad. */
export function dutyDue(p: DutyProblem, ctx: { nowMs: number; config: DutyConfig; waiting: readonly DutyWaiting[] }): { first: boolean; second: boolean } {
  if (p.resolvedAt || p.ack) return { first: false, second: false };
  const { nowMs, config } = ctx;
  const first = !p.first;
  if (!config.second || p.second || FIRST_ONLY.has(p.code)) return { first, second: false };
  const mine = affected(p, ctx.waiting);
  // Viņš pats tikko prasīja šo pavadzīmi: atbilde uzreiz, arī naktī.
  if (mine.some((w) => w.createdBy === config.second && nowMs - Date.parse(w.createdAt) < RECENT_MS)) return { first, second: true };
  if (!p.first || nowMs - Date.parse(p.first.at) < config.escalateMs) return { first, second: false };
  const hour = rigaHour(nowMs);
  return { first, second: mine.length > 0 || (hour >= config.dayFrom && hour < config.dayTo) };
}

export const problemTextInput = (p: DutyProblem, waiting: readonly DutyWaiting[]): DutyTextInput => ({
  konts: p.konts,
  plate: p.plate,
  car: p.car,
  waybillNo: p.waybillNo,
  waiting: affected(p, waiting).length,
});

/** Kādu tekstu rādīt šim cilvēkam. */
export const dutyReader = (actor: { id: string; admin: boolean }, config: Pick<DutyConfig, "second" | "secondCsdd">): DutyReader =>
  actor.admin ? "first" : config.secondCsdd && actor.id === config.second ? "csdd" : "no_csdd";

/** Kurš problēmu redz lapā: Nils vienmēr; otrais, kad ziņots arī viņam; pieprasītājs - savu. */
export function dutyVisible(p: DutyProblem, actor: { id: string; admin: boolean }, second: string, waiting: readonly DutyWaiting[]): boolean {
  if (p.resolvedAt) return false;
  if (actor.admin) return true;
  if (actor.id && actor.id === second && p.second) return true;
  return Boolean(p.requestId) && waiting.some((w) => w.id === p.requestId && w.createdBy === actor.id);
}
