/**
 * OneAuto «OE Service Schedule from VIN» (Europe, 2,10 € par rezultātu).
 * Ceļš: GET /oneauto/oeserviceschedulefromvin/v2?vehicle_identification_number=…
 * Atbilde (Swagger complete.json): `result.normal_services[]` un `result.extra_services[]`,
 * katram: service_id, service_interval_desc, service_months, service_kms, service_miles,
 * service_description, service_time_hours, service_tasks[] (task_description, task_action,
 * vehicle_position), service_parts[] (part_desc, oe_part_number, supplier_desc …).
 *
 * Tīrs modulis (bez server-only), lai to var lietot adminā un testos.
 * Nils 02.12.2026: tikai ar admina izvēli OneAuto joslā, nekad automātiski.
 */

export const ONEAUTO_SERVICE_SCHEDULE_PATH = "/oneauto/oeserviceschedulefromvin/v2";

export type OneautoScheduleTask = {
  action: string;
  description: string;
  position: string;
};

export type OneautoSchedulePart = {
  description: string;
  oePartNumber: string;
  supplier: string;
};

export type OneautoScheduleService = {
  id: string;
  kind: "normal" | "extra";
  intervalDesc: string;
  km: number | null;
  months: number | null;
  description: string;
  hours: number | null;
  tasks: OneautoScheduleTask[];
  parts: OneautoSchedulePart[];
};

export type OneautoServiceSchedule = {
  normal: OneautoScheduleService[];
  extra: OneautoScheduleService[];
};

export type OneautoScheduleOilNorm = {
  km: number;
  months: number | null;
  serviceId: string;
};

const MAX_SERVICES = 120;
const MAX_TASKS = 80;
const MAX_PARTS = 60;

function asRecord(v: unknown): Record<string, unknown> | null {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
}

function str(v: unknown, max = 400): string {
  if (typeof v === "string") return v.replace(/\s+/g, " ").trim().slice(0, max);
  if (typeof v === "number" && Number.isFinite(v)) return String(v);
  return "";
}

function num(v: unknown): number | null {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v.replace(/[^\d.]/g, "")) : NaN;
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** `{success, result:{…}}` → result (arī `data` vai jau atritināts objekts). */
function scheduleRoot(payload: unknown): Record<string, unknown> | null {
  const o = asRecord(payload);
  if (!o) return null;
  for (const key of ["result", "data"]) {
    const inner = asRecord(o[key]);
    if (inner && (Array.isArray(inner.normal_services) || Array.isArray(inner.extra_services))) return inner;
    const nested = inner ? asRecord(inner.result) ?? asRecord(inner.data) : null;
    if (nested && (Array.isArray(nested.normal_services) || Array.isArray(nested.extra_services))) {
      return nested;
    }
  }
  if (Array.isArray(o.normal_services) || Array.isArray(o.extra_services)) return o;
  return null;
}

function parseTasks(raw: unknown): OneautoScheduleTask[] {
  if (!Array.isArray(raw)) return [];
  const out: OneautoScheduleTask[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    const o = asRecord(item);
    if (!o) continue;
    const task: OneautoScheduleTask = {
      action: str(o.task_action ?? o.action, 80),
      description: str(o.task_description ?? o.description, 300),
      position: str(o.vehicle_position ?? o.position, 120),
    };
    if (!task.description && !task.action) continue;
    const key = `${task.action}|${task.description}`.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(task);
    if (out.length >= MAX_TASKS) break;
  }
  return out;
}

function parseParts(raw: unknown): OneautoSchedulePart[] {
  if (!Array.isArray(raw)) return [];
  const out: OneautoSchedulePart[] = [];
  for (const item of raw) {
    const o = asRecord(item);
    if (!o) continue;
    const part: OneautoSchedulePart = {
      description: str(o.part_desc ?? o.description, 200),
      oePartNumber: str(o.oe_part_number, 60),
      supplier: str(o.supplier_desc ?? o.supplier, 80),
    };
    if (!part.description && !part.oePartNumber) continue;
    out.push(part);
    if (out.length >= MAX_PARTS) break;
  }
  return out;
}

function parseServices(raw: unknown, kind: OneautoScheduleService["kind"]): OneautoScheduleService[] {
  if (!Array.isArray(raw)) return [];
  const out: OneautoScheduleService[] = [];
  for (const item of raw) {
    const o = asRecord(item);
    if (!o) continue;
    const kmRaw = num(o.service_kms);
    const milesRaw = num(o.service_miles);
    const km = kmRaw != null ? Math.round(kmRaw) : milesRaw != null ? Math.round(milesRaw * 1.609344) : null;
    const months = num(o.service_months);
    const hours = num(o.service_time_hours);
    const svc: OneautoScheduleService = {
      id: str(o.service_id, 40),
      kind,
      intervalDesc: str(o.service_interval_desc, 200),
      km,
      months: months != null ? Math.round(months) : null,
      description: str(o.service_description, 1000),
      hours: hours != null ? Math.round(hours * 10) / 10 : null,
      tasks: parseTasks(o.service_tasks),
      parts: parseParts(o.service_parts),
    };
    if (!svc.intervalDesc && svc.km == null && svc.months == null && !svc.description && svc.tasks.length === 0) {
      continue;
    }
    out.push(svc);
    if (out.length >= MAX_SERVICES) break;
  }
  return out;
}

export function parseOneautoServiceSchedule(payload: unknown): OneautoServiceSchedule {
  const root = scheduleRoot(payload);
  if (!root) return { normal: [], extra: [] };
  return {
    normal: parseServices(root.normal_services, "normal"),
    extra: parseServices(root.extra_services, "extra"),
  };
}

export function oneautoServiceScheduleHasRows(s: OneautoServiceSchedule | null | undefined): boolean {
  return Boolean(s && (s.normal.length > 0 || s.extra.length > 0));
}

/** «Per Result»: atbilde bez neviena servisa nav rezultāts (nav iekasēta, rāda «nav datu»). */
export function oneautoServiceSchedulePayloadIsEmpty(payload: unknown): boolean {
  const root = scheduleRoot(payload);
  if (!root) return false; // nav saprotamas struktūras - lemj vispārīgā klasifikācija
  return !oneautoServiceScheduleHasRows(parseOneautoServiceSchedule(payload));
}

const ACTION_LV: Array<[RegExp, string]> = [
  [/^(renew|replace|change|exchange)/i, "Nomainīt"],
  [/^(check|inspect|test|examine)/i, "Pārbaudīt"],
  [/^(top[\s-]?up|fill)/i, "Papildināt"],
  [/^adjust/i, "Noregulēt"],
  [/^(lubricate|grease)/i, "Ieeļļot"],
  [/^clean/i, "Notīrīt"],
  [/^reset/i, "Atiestatīt"],
  [/^(drain)/i, "Nolaist"],
  [/^(road test)/i, "Testa brauciens"],
];

export function oneautoScheduleActionLv(action: string): string {
  const t = action.trim();
  if (!t) return "";
  for (const [re, lv] of ACTION_LV) if (re.test(t)) return lv;
  return t;
}

function fmtThousands(n: number): string {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

/** «30 000 km / 12 mēn.»; ja skaitļu nav - oriģinālais apraksts. */
export function formatOneautoScheduleInterval(s: Pick<OneautoScheduleService, "km" | "months" | "intervalDesc">): string {
  const parts: string[] = [];
  if (s.km != null) parts.push(`${fmtThousands(s.km)} km`);
  if (s.months != null) parts.push(`${s.months} mēn.`);
  if (parts.length > 0) return parts.join(" / ");
  return s.intervalDesc;
}

const ENGINE_OIL_RE = /(engine\s*oil|motor\s*oil|oil\s*filter|motor(?:ö|oe)l|(?:ö|oe)lwechsel|(?:ö|oe)lfilter|oil\s*change|oil\s*and\s*filter)/i;
const NOT_ENGINE_OIL_RE = /\b(gear|transmission|differential|axle|transfer|brake|hydraulic|steering|haldex|dsg|level)\b/i;
const OIL_RENEW_ACTION_RE = /^(renew|replace|change|exchange|drain)/i;

function serviceRenewsEngineOil(s: OneautoScheduleService): boolean {
  // «Oil service every 50000 km …» - eļļas serviss jau intervāla aprakstā (06.12).
  if (/\boil\b/i.test(s.intervalDesc) && !NOT_ENGINE_OIL_RE.test(s.intervalDesc)) return true;
  const descHit = s.description
    .split(/[,;]+/)
    .some((chunk) => ENGINE_OIL_RE.test(chunk) && !NOT_ENGINE_OIL_RE.test(chunk));
  if (descHit) return true;
  return s.tasks.some(
    (t) =>
      ENGINE_OIL_RE.test(t.description) &&
      !NOT_ENGINE_OIL_RE.test(t.description) &&
      (!t.action || OIL_RENEW_ACTION_RE.test(t.action)),
  );
}

/**
 * Ražotāja eļļas maiņas norma no grafika: īsākais km intervāls starp parastajām apkopēm, kurās
 * mainīta motoreļļa / eļļas filtrs. Tikai ieteikums - adminā Nils to pieņem ar pogu «Izmantot».
 * Km 3 000-60 000 un mēneši 6-36 (kā `parseOemOilIntervalFromText`), citādi neticams
 * (06.12: VW Crafter SY grafiks - «every 50000 km or 24 months»).
 */
export function oneautoScheduleOilNorm(s: OneautoServiceSchedule | null | undefined): OneautoScheduleOilNorm | null {
  if (!s) return null;
  const candidates = s.normal.filter((svc) => svc.km != null && svc.km >= 3_000 && svc.km <= 60_000 && serviceRenewsEngineOil(svc));
  if (candidates.length === 0) return null;
  // «every …» rindas ir atkārtots intervāls; tās priekšroka pret vienreizējiem «at …» posmiem.
  const recurring = candidates.filter((c) => /\bevery\b/i.test(c.intervalDesc));
  const pool = recurring.length > 0 ? recurring : candidates;
  const best = [...pool].sort((a, b) => (a.km ?? 0) - (b.km ?? 0))[0]!;
  const months = best.months != null && best.months >= 6 && best.months <= 36 ? best.months : null;
  return { km: best.km!, months, serviceId: best.id };
}

export function formatOneautoScheduleOilNorm(n: OneautoScheduleOilNorm): string {
  return `${fmtThousands(n.km)} km${n.months != null ? ` / ${n.months} mēn.` : ""}`;
}

/** Darbu rindas tabulai: «Nomainīt: Timing chain(s)». Ja uzdevumu nav - apraksts. */
export function oneautoScheduleWorkLines(s: OneautoScheduleService): string[] {
  if (s.tasks.length > 0) {
    return s.tasks.map((t) => {
      const action = oneautoScheduleActionLv(t.action);
      return action && t.description ? `${action}: ${t.description}` : t.description || action;
    });
  }
  return s.description ? [s.description] : [];
}

/** Payload no admina auto-records bloka (`oneautoIngest.results.oe_service_schedule`). */
export function oneautoServiceScheduleFromResults(
  results: Record<string, { ok?: boolean; payload?: unknown } | undefined> | null | undefined,
): OneautoServiceSchedule | null {
  const row = results?.oe_service_schedule;
  if (!row || row.payload == null) return null;
  const parsed = parseOneautoServiceSchedule(row.payload);
  return oneautoServiceScheduleHasRows(parsed) ? parsed : null;
}

/** AI kontekstam: visa tabula kompakti (Nils 02.12.2026), ar griestiem, lai neaizņem visu uzvedni. */
export const ONEAUTO_SCHEDULE_AI_MAX_CHARS = 6000;
export const ONEAUTO_SCHEDULE_AI_TITLE =
  "Ražotāja apkopju grafiks (OneAuto OE Service Schedule; ražotāja PLĀNS, NAV veikto darbu vēsture)";

/** Teksts AI kontekstam (bez rezerves daļu cenām - API tās nedod). Viena rinda = viena apkope. */
export function oneautoServiceScheduleToPlainText(
  s: OneautoServiceSchedule,
  maxChars = ONEAUTO_SCHEDULE_AI_MAX_CHARS,
): string {
  const lines: string[] = [ONEAUTO_SCHEDULE_AI_TITLE];
  const norm = oneautoScheduleOilNorm(s);
  if (norm) lines.push(`Motoreļļas maiņa pēc grafika: ${formatOneautoScheduleOilNorm(norm)}`);
  const block = (title: string, rows: OneautoScheduleService[]) => {
    if (rows.length === 0) return;
    lines.push(title);
    const sorted = [...rows].sort(
      (a, b) => (a.km ?? Number.MAX_SAFE_INTEGER) - (b.km ?? Number.MAX_SAFE_INTEGER),
    );
    for (const r of sorted) {
      const head = formatOneautoScheduleInterval(r) || "-";
      const works = oneautoScheduleWorkLines(r).join("; ");
      lines.push(`- ${head}: ${works || "-"}`);
    }
  };
  block("Apkopes:", s.normal);
  block("Papildu apkopes:", s.extra);
  let out = "";
  for (const line of lines) {
    const next = out ? `${out}\n${line}` : line;
    if (next.length > maxChars) {
      out += "\n… (grafiks saīsināts)";
      break;
    }
    out = next;
  }
  return out;
}
