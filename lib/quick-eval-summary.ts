/**
 * Ātro vērtējumu kopsavilkuma logs (Nils 04.12, makets variants A).
 * Tīra loģika (bez tīkla, testējama): modeļa galvenās problēmas no zināšanu bāzes, nobraukuma punkti grafikam
 * ar krituma atzīmēm, LTAB notikumi, signāli e-pastam (automātiskie + manuālie) un klienta komentāra aizsargi.
 *
 * Klienta komentāra princips (Nils): signāli un vispārējs komentārs, neko tieši nepasakot - bez km, datumiem,
 * summām, avotu nosaukumiem, bez «pirkt / nepirkt» verdikta un bez vārda «eksperts»; mudina pasūtīt AUDITU
 * vai dīlera datus.
 */
import { RECALL_TOPIC_RE, stripRecallText } from "@/lib/recall-text-law";
import { applyBannedVocabularyReplacements, PROVIN_BANNED_VOCABULARY } from "@/lib/provin-banned-vocabulary";
import { findClientWordingHits } from "@/lib/provin-client-wording";
import { SMALL_ODOMETER_DROP_MAX_KM } from "@/lib/odometer-small-drop";
import {
  LISTING_PEEK_COMMENT_CLOSER,
  LISTING_PEEK_TOPICS,
  joinListingPeekSentences,
  listingPeekPhraseById,
} from "@/lib/listing-peek-comment-presets";
import { QUICK_EVAL_SOURCE_NAME_RE, type QuickEvalRedFlag } from "@/lib/quick-eval-auto-core";
import { quickEvalContextSignals, type QuickEvalContextFacts } from "@/lib/quick-eval-context";

// ── Konstantes ─────────────────────────────────────────────────────────

/** Nobraukuma kritums (km), no kura grafikā rāda sarkanu joslu un signālu. Viegli maināms. */
export const QUICK_EVAL_MILEAGE_DROP_KM = 10_000;

/** Cik rindu rāda «Modeļa galvenās problēmas» (3-6, katra viena īsa rinda). */
export const QUICK_EVAL_PROBLEMS_MAX = 6;
export const QUICK_EVAL_PROBLEMS_MIN = 3;
/** Vienas problēmu rindas maksimālais garums (īsi un kodolīgi). */
export const QUICK_EVAL_PROBLEM_TEXT_MAX = 150;

// ── Modeļa galvenās problēmas ─────────────────────────────────────────

export const QUICK_EVAL_PROBLEM_NODES = ["engine", "gearbox", "electronics", "suspension", "body", "other"] as const;
export type QuickEvalProblemNode = (typeof QUICK_EVAL_PROBLEM_NODES)[number];

export const QUICK_EVAL_PROBLEM_NODE_LABEL: Record<QuickEvalProblemNode, string> = {
  engine: "Dzinējs",
  gearbox: "Kārba",
  electronics: "Elektronika",
  suspension: "Piekare",
  body: "Virsbūve",
  other: "Cits",
};

export type QuickEvalProblemSource = "kb" | "ai";

export type QuickEvalProblemLine = { node: QuickEvalProblemNode; text: string; source: QuickEvalProblemSource };

export type QuickEvalMissingField = "engine_code" | "model";

export const QUICK_EVAL_MISSING_LABEL: Record<QuickEvalMissingField, string> = {
  engine_code: "dzinēja kods",
  model: "marka un modelis",
};

export type QuickEvalProblemsState = {
  at: string;
  lines: QuickEvalProblemLine[];
  missing: QuickEvalMissingField[];
  /** Kods, ar kuru ģenerēts (manuāls / no avotiem). */
  engineCode?: string;
  /** AI minējums, ja koda nav - rāda kā «iespējams», nekad kā faktu. */
  engineCodeGuess?: string;
  /** «Audi A4 2013 · dīzelis · 130 kW» - ar ko ģenerēts. */
  vehicleLabel?: string;
  /** Sludinājuma parametri (ss.lv tabula) identitātes joslai: kārba, piedziņa, motors. */
  listingSpecs?: QuickEvalListingSpecs;
  error?: string;
};

export type QuickEvalListingSpecs = { gearbox?: string; drive?: string; engine?: string; year?: string };

/** ss.lv parametru tabula -> kārba / piedziņa / motors (tikai tas, kas tur ir). */
export function listingSpecsFromOptions(options: readonly { label: string; value: string }[]): QuickEvalListingSpecs {
  const out: QuickEvalListingSpecs = {};
  for (const o of options) {
    const label = String(o.label ?? "").toLowerCase();
    const value = String(o.value ?? "").replace(/\s+/g, " ").trim().slice(0, 60);
    if (!value) continue;
    if (!out.gearbox && /kārb|karb|gearbox|getriebe|коробк/.test(label)) out.gearbox = value;
    else if (!out.drive && /piedziņ|piedzin|drive|antrieb|привод/.test(label)) out.drive = value;
    else if (!out.engine && /^(motors|dzinējs|engine|двигатель)/.test(label)) out.engine = value;
    else if (!out.year && /^(izlaiduma gads|gads|year|baujahr|erstzulassung|первая рег|год)/.test(label)) {
      const y = /\b(19[5-9]\d|20[0-4]\d)\b/.exec(value);
      if (y) out.year = y[1];
    }
  }
  return out;
}

/** Izlaiduma gads no sludinājuma saites («…/lietoti-auto/BMW-320-2014/N188873», «…/bmw/320/2014-xyz.html»). */
export function listingYearFromUrl(url: string | null | undefined): string {
  let path = String(url ?? "");
  try {
    path = decodeURIComponent(new URL(path).pathname);
  } catch {
    /* paliek kā teksts */
  }
  const m = /(?:^|[^0-9])(19[5-9]\d|20[0-4]\d)(?![0-9])/.exec(path.replace(/\/[A-Z]?\d{5,}\b/g, ""));
  return m ? m[1]! : "";
}

/** Marka + modelis no sludinājuma saites slug («…/BMW-320-2014/N188873» -> «BMW 320»), ja ceļā ir gads. */
export function listingSlugMakeModel(url: string | null | undefined): string {
  let path = String(url ?? "");
  try {
    path = decodeURIComponent(new URL(path).pathname);
  } catch {
    return "";
  }
  const seg = path.split("/").find((p) => /^[A-Za-z][A-Za-z0-9]*(?:-[A-Za-z0-9]+)+-(?:19[5-9]\d|20[0-4]\d)$/.test(p));
  if (!seg) return "";
  const parts = seg.split("-").slice(0, -1);
  return parts.map((p) => (p.length <= 3 && /^[A-Za-z]+$/.test(p) ? p.toUpperCase() : p.charAt(0).toUpperCase() + p.slice(1))).join(" ");
}

export type QuickEvalIdentTile = { label: string; value: string; source?: string };

/**
 * Identitātes josla (Dzinējs, Dzinēja kods, Kārba, Piedziņa, Gads): katram laukam pirmais avots no VISIEM
 * bezmaksas datiem: CSDD API > sludinājuma parametri / saite > VIN dekodēšana (WMI) > citi VIN SCAN avoti.
 * Kas tiešām nav - tukša vērtība (UI rāda pelēku «nav datu»).
 */
export function buildQuickEvalIdentTiles(input: {
  csddSource: string;
  engineValue: string;
  engineCode: string;
  engineCodeSource: "manual" | "sources" | "";
  engineCodeGuess?: string;
  csddYear?: string;
  listingSpecs?: QuickEvalListingSpecs | null;
  listingUrl?: string;
  /** v4 rindas ar `vehicle.year` (id, etiķete, gads). */
  rowYears?: readonly { id: string; label: string; year: string }[];
  listingHost?: string;
}): QuickEvalIdentTile[] {
  const ls = input.listingSpecs ?? {};
  const host = input.listingHost || hostOf(input.listingUrl);
  const listingTok = host || "sludinājums";
  const tile = (label: string, value: string, source?: string): QuickEvalIdentTile => ({ label, value, ...(value && source ? { source } : {}) });

  const engine = input.engineValue ? tile("Dzinējs", input.engineValue, input.csddSource) : tile("Dzinējs", ls.engine ?? "", listingTok);
  const code = input.engineCode
    ? tile("Dzinēja kods", input.engineCode, input.engineCodeSource === "manual" ? "ar roku" : "avoti")
    : input.engineCodeGuess
      ? tile("Dzinēja kods", `${input.engineCodeGuess}?`, "AI minējums")
      : tile("Dzinēja kods", "");

  let year = input.csddYear ? tile("Gads", input.csddYear, input.csddSource) : tile("Gads", "");
  if (!year.value && ls.year) year = tile("Gads", ls.year, listingTok);
  if (!year.value) {
    const fromUrl = listingYearFromUrl(input.listingUrl);
    if (fromUrl) year = tile("Gads", fromUrl, listingTok);
  }
  if (!year.value) {
    const rows = input.rowYears ?? [];
    // VIN dekodētājs (WMI) ir pēdējais: Eiropas VIN 10. zīme nav droša, tāpēc reģistri un sludinājums ir pirms.
    const ranked = [...rows.filter((r) => r.id !== "vin_decode"), ...rows.filter((r) => r.id === "vin_decode")];
    const hit = ranked.find((r) => /^(19[5-9]\d|20[0-4]\d)$/.test(r.year));
    if (hit) year = tile("Gads", hit.year, hit.id === "vin_decode" ? "VIN" : hit.id === "listing_history" ? listingTok : hit.label);
  }
  return [
    engine,
    code,
    tile("Kārba", ls.gearbox ?? "", listingTok),
    tile("Piedziņa", ls.drive ?? "", listingTok),
    year,
  ];
}

function hostOf(url: string | null | undefined): string {
  try {
    return new URL(String(url ?? "")).hostname.replace(/^(www|m)\./i, "").toLowerCase();
  } catch {
    return "";
  }
}

const NODE_RULES: Array<{ node: QuickEvalProblemNode; re: RegExp }> = [
  { node: "gearbox", re: /kārb|dsg|s-?tronic|mehatron|sajūg|transmis|pārnesum|tiptronic|steptronic|variator|cvt|reduktor|kardān|pusas|divmas/i },
  { node: "engine", re: /dzinēj|motor|ķēd|siksn|turb|inžektor|iesmidz|sprausl|eļļ|egr|dpf|fap|adblue|galvas|virzuļ|klaņ|kloķ|cilindr|dzesē|termostat|ūdens sūkn|starpdzes|degviel|aizdedz|blīv/i },
  { node: "electronics", re: /elektr|ecu|sensor|devēj|vadu|multimed|bloks|modul|akumul|ģenerator|starter|stāvbremz|lukturi|kontaktligzd/i },
  { node: "suspension", re: /piekar|svirs|amortiz|bukse|stūr|bremz|gultņ|atsper|pneimo|stabilizator|rumb/i },
  { node: "body", re: /rūs|korozij|virsbūv|durv|jumt|arkas|slieks|lūk|ūdens noplūd|salon/i },
];

/** Zināšanu apgalvojums -> mezgls pēc atslēgvārdiem (pirmais trāpījums secībā kārba, dzinējs, …). */
export function classifyProblemNode(text: string): QuickEvalProblemNode {
  for (const r of NODE_RULES) if (r.re.test(text)) return r.node;
  return "other";
}

const EUR_RE = /\d[\d\s.,]*\s*(?:€|eur\b|eiro)/gi;

/** Viena īsa rinda: bez EUR summām, avota piezīmēm, markdown; pirmais teikums, max garums. */
export function shortenProblemText(raw: string, max = QUICK_EVAL_PROBLEM_TEXT_MAX): string {
  let t = String(raw ?? "")
    .replace(/\*\*|__|`/g, "")
    .replace(/\((?:avots|source)[^)]*\)/gi, "")
    .replace(/^[A-Z0-9|]{2,20}:\s*/, "")
    .replace(EUR_RE, "")
    .replace(/\s+/g, " ")
    .trim();
  const first = /^(.+?[.!?])(\s|$)/.exec(t)?.[1];
  if (first && first.length >= 20) t = first;
  if (t.length > max) {
    const cut = t.slice(0, max - 1);
    t = `${cut.slice(0, Math.max(cut.lastIndexOf(" "), max - 20)).replace(/[,;:\s]+$/, "")}…`;
  }
  if (t && !/[.!?…]$/.test(t)) t += ".";
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/**
 * Līdz 01.01.2027 katras AI rindas sākumā lika «Iespējams:» un pirmo burtu pārvērta mazajā, tāpēc «ZF 8HP» kļuva par «zF 8HP».
 * Saglabātajām rindām to noņem un atdod lielo burtu.
 */
export function tidyProblemText(raw: string): string {
  const t = raw.trim().replace(/^iespējams\s*:\s*/i, "");
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/** Bez dzinēja koda AI rindas ir minējums par visām versijām - to pasaka virsrakstā vienreiz, ne katrā rindā. */
export function problemsTitle(p: Pick<QuickEvalProblemsState, "engineCode" | "lines"> | null | undefined): string {
  return p && !p.engineCode && p.lines.some((l) => l.source === "ai") ? "Iespējamās vājās vietas" : "Modeļa vājās vietas";
}

export type QuickEvalKnowledgeClaim = { aggregate: string; claim: string; seenCount?: number };

/** Zināšanu bāzes apgalvojumi -> problēmu rindas (max 2 katram mezglam, kopā līdz 6). */
export function problemsFromKnowledge(claims: readonly QuickEvalKnowledgeClaim[]): QuickEvalProblemLine[] {
  const sorted = [...claims].sort((a, b) => (b.seenCount ?? 0) - (a.seenCount ?? 0));
  const out: QuickEvalProblemLine[] = [];
  const perNode = new Map<QuickEvalProblemNode, number>();
  const seen = new Set<string>();
  for (const c of sorted) {
    const text = shortenProblemText(c.claim);
    if (text.length < 12) continue;
    const key = text.toLowerCase().slice(0, 60);
    if (seen.has(key)) continue;
    const node = classifyProblemNode(c.claim);
    if ((perNode.get(node) ?? 0) >= 2) continue;
    seen.add(key);
    perNode.set(node, (perNode.get(node) ?? 0) + 1);
    out.push({ node, text, source: "kb" });
    if (out.length >= QUICK_EVAL_PROBLEMS_MAX) break;
  }
  return sortProblemLines(out);
}

export function sortProblemLines(lines: readonly QuickEvalProblemLine[]): QuickEvalProblemLine[] {
  const rank = (n: QuickEvalProblemNode) => QUICK_EVAL_PROBLEM_NODES.indexOf(n);
  return [...lines].sort((a, b) => rank(a.node) - rank(b.node));
}

/** Vai vajag AI papildinājumu: par maz rindu vai nav dzinēja / kārbas. */
export function problemsNeedAi(lines: readonly QuickEvalProblemLine[]): boolean {
  if (lines.length < QUICK_EVAL_PROBLEMS_MIN) return true;
  const nodes = new Set(lines.map((l) => l.node));
  return !nodes.has("engine") || !nodes.has("gearbox");
}

/** Zināšanu bāzes rindas uzvar; AI aizpilda tikai mezglus, kuru vēl nav (un kopā līdz 6). */
export function mergeProblemLines(kb: readonly QuickEvalProblemLine[], ai: readonly QuickEvalProblemLine[]): QuickEvalProblemLine[] {
  const out = [...kb];
  const have = new Set(kb.map((l) => l.node));
  for (const l of ai) {
    if (out.length >= QUICK_EVAL_PROBLEMS_MAX) break;
    if (have.has(l.node) && l.node !== "other") continue;
    if (out.some((o) => o.text.toLowerCase() === l.text.toLowerCase())) continue;
    out.push(l);
    have.add(l.node);
  }
  return sortProblemLines(out);
}

function coerceJson(raw: unknown): Record<string, unknown> | null {
  if (raw && typeof raw === "object" && !Array.isArray(raw)) return raw as Record<string, unknown>;
  if (typeof raw !== "string") return null;
  const t = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "");
  for (const cand of [t, /\{[\s\S]*\}/.exec(t)?.[0] ?? ""]) {
    if (!cand) continue;
    try {
      const p: unknown = JSON.parse(cand);
      if (p && typeof p === "object" && !Array.isArray(p)) return p as Record<string, unknown>;
    } catch {
      /* nākamais */
    }
  }
  return null;
}

const ENGINE_CODE_RE = /^[A-Z0-9]{2,4}[A-Z0-9 .-]{0,8}$/;

export function normalizeEngineCode(raw: unknown): string {
  const t = String(raw ?? "").trim().toUpperCase().replace(/\s+/g, " ").slice(0, 14);
  return ENGINE_CODE_RE.test(t) && /[A-Z]/.test(t) ? t : "";
}

/** AI JSON {lines:[{node,text}], engineCodeGuess} -> tīras rindas (bez EUR, bez avotu nosaukumiem). */
export function parseProblemsAiPayload(raw: unknown): { lines: QuickEvalProblemLine[]; engineCodeGuess: string } | null {
  const o = coerceJson(raw);
  if (!o) return null;
  const arr = Array.isArray(o.lines) ? o.lines : Array.isArray(o.problems) ? o.problems : null;
  if (!arr) return null;
  const lines: QuickEvalProblemLine[] = [];
  for (const it of arr) {
    if (!it || typeof it !== "object") continue;
    const r = it as Record<string, unknown>;
    const text = tidyProblemText(shortenProblemText(String(r.text ?? "")));
    if (text.length < 12 || QUICK_EVAL_SOURCE_NAME_RE.test(text) || RECALL_TOPIC_RE.test(text)) continue;
    const nodeRaw = String(r.node ?? "").trim().toLowerCase();
    const node = (QUICK_EVAL_PROBLEM_NODES as readonly string[]).includes(nodeRaw) ? (nodeRaw as QuickEvalProblemNode) : classifyProblemNode(text);
    lines.push({ node, text, source: "ai" });
  }
  return { lines: sortProblemLines(lines).slice(0, QUICK_EVAL_PROBLEMS_MAX), engineCodeGuess: normalizeEngineCode(o.engineCodeGuess) };
}

const ENGINE_CODE_IN_TEXT_RE = /(?:dzinēja kods|motora kods|engine code|motorkode|motorcode|motorkod)\s*[:\-]?\s*([A-Z0-9]{3,8})\b/i;

/** Dzinēja kods no avotu tekstiem (VIN SCAN rindas, CSDD raw), ja kāds to satur. */
export function engineCodeFromTexts(texts: readonly (string | null | undefined)[]): string {
  for (const t of texts) {
    const m = ENGINE_CODE_IN_TEXT_RE.exec(String(t ?? ""));
    const code = normalizeEngineCode(m?.[1]);
    if (code) return code;
  }
  return "";
}

export function problemsMissing(input: { engineCode: string; makeModel: string }): QuickEvalMissingField[] {
  const out: QuickEvalMissingField[] = [];
  if (!input.makeModel.trim()) out.push("model");
  if (!input.engineCode.trim()) out.push("engine_code");
  return out;
}

export function parseProblemsState(raw: unknown): QuickEvalProblemsState | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  if (typeof o.at !== "string") return null;
  const lines = Array.isArray(o.lines)
    ? o.lines
        .map((l) => l as Record<string, unknown>)
        .filter((l) => (QUICK_EVAL_PROBLEM_NODES as readonly string[]).includes(String(l?.node)) && typeof l?.text === "string" && l.text.trim() && !RECALL_TOPIC_RE.test(l.text))
        .map((l) => ({
          node: l.node as QuickEvalProblemNode,
          text: tidyProblemText(String(l.text)).slice(0, 300),
          source: (l.source === "ai" ? "ai" : "kb") as QuickEvalProblemSource,
        }))
    : [];
  const missing = Array.isArray(o.missing)
    ? o.missing.filter((m): m is QuickEvalMissingField => m === "engine_code" || m === "model")
    : [];
  const str = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : undefined);
  return {
    at: o.at,
    lines,
    missing,
    ...(str(o.engineCode, 14) ? { engineCode: str(o.engineCode, 14) } : {}),
    ...(str(o.engineCodeGuess, 14) ? { engineCodeGuess: str(o.engineCodeGuess, 14) } : {}),
    ...(str(o.vehicleLabel, 120) ? { vehicleLabel: str(o.vehicleLabel, 120) } : {}),
    ...(o.listingSpecs && typeof o.listingSpecs === "object"
      ? {
          listingSpecs: Object.fromEntries(
            (["gearbox", "drive", "engine", "year"] as const)
              .map((k) => [k, str((o.listingSpecs as Record<string, unknown>)[k], 60)])
              .filter(([, v]) => v),
          ) as QuickEvalListingSpecs,
        }
      : {}),
    ...(str(o.error, 200) ? { error: str(o.error, 200) } : {}),
  };
}

// ── Nobraukuma grafiks ─────────────────────────────────────────────────

export type QuickEvalMileageKind = "inspection" | "service" | "auction" | "listing" | "other";

export const QUICK_EVAL_MILEAGE_KIND_LABEL: Record<QuickEvalMileageKind, string> = {
  inspection: "Apskate",
  service: "Serviss",
  auction: "Izsole / ārzemēs",
  listing: "Sludinājums",
  other: "Cits",
};

export type QuickEvalMileagePoint = {
  /** ms no epohas (mēneša / dienas precizitāte). */
  t: number;
  km: number;
  kind: QuickEvalMileageKind;
  /** Avota nosaukums (tikai adminam). */
  source: string;
  /** Datums kā avotā (rādīšanai). */
  date: string;
  /** Valsts ISO2, kur rādījums fiksēts (sludinājumam nav). */
  country?: string;
};

export type QuickEvalMileageDrop = { from: QuickEvalMileagePoint; to: QuickEvalMileagePoint; km: number };

export type QuickEvalMileageReading = { date: string; odometer: string; source: string; /** Ja `date` nav lasāms - ņem šo (piem. avota skenēšanas datums). */ fallbackDate?: string; country?: string };

/** «2021-10-05», «05.10.2021», «2021.10.05», «10/2021», «10.2021», «2021» -> ms (UTC). */
export function parseLooseDateMs(raw: string): number | null {
  const t = String(raw ?? "").trim();
  if (!t) return null;
  let m = /^(\d{4})[-./](\d{1,2})(?:[-./](\d{1,2}))?/.exec(t);
  if (m) return utc(+m[1]!, +m[2]!, m[3] ? +m[3] : 1);
  m = /^(\d{1,2})[-./](\d{1,2})[-./](\d{4})/.exec(t);
  if (m) return utc(+m[3]!, +m[2]!, +m[1]!);
  m = /^(\d{1,2})[./](\d{4})$/.exec(t);
  if (m) return utc(+m[2]!, +m[1]!, 1);
  m = /^(\d{4})$/.exec(t);
  if (m) return utc(+m[1]!, 7, 1);
  return null;
}

function utc(y: number, mo: number, d: number): number | null {
  if (y < 1950 || y > 2100 || mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  return Date.UTC(y, mo - 1, d);
}

export function parseOdometerKm(raw: string): number | null {
  const t = String(raw ?? "");
  if (/mi(les)?\b|jūdz/i.test(t)) return null;
  const n = Number.parseInt(t.replace(/[^\d]/g, ""), 10);
  return Number.isFinite(n) && n > 0 && n < 2_000_000 ? n : null;
}

export function mileageKindFromSource(source: string): QuickEvalMileageKind {
  const s = source.toLowerCase();
  if (/sludin|listing|ss\.lv|ss\.com|tirgus|adify|mobile\.de/.test(s)) return "listing";
  if (/izsol|auction|copart|iaai|bid|openlane|autobid|auto1|bca|thecarapi|checkcar|ārzem/.test(s)) return "auction";
  if (/servis|service|dīler|dealer|apkop|garant|oneauto|speckr/.test(s)) return "service";
  if (/apskat|inspect|csdd|mnt|tjekbil|car\.info|carinfo|rdw|vegvesen|mot|tüv|tuv|§57|kfz|reģistr|registr/.test(s)) return "inspection";
  return "other";
}

/** Visi rādījumi -> punkti (dublikāti pēc datuma + km apvienoti), hronoloģiski. */
export function buildQuickEvalMileagePoints(readings: readonly QuickEvalMileageReading[]): QuickEvalMileagePoint[] {
  const out: QuickEvalMileagePoint[] = [];
  const seen = new Set<string>();
  for (const r of readings) {
    const t = parseLooseDateMs(r.date) ?? parseLooseDateMs(r.fallbackDate ?? "");
    const km = parseOdometerKm(r.odometer);
    if (t == null || km == null) continue;
    const key = `${new Date(t).toISOString().slice(0, 10)}|${km}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ t, km, kind: mileageKindFromSource(r.source), source: r.source.trim() || "Avots", date: (r.date.trim() || (r.fallbackDate ?? "").trim()), ...(r.country ? { country: r.country } : {}) });
  }
  return out.sort((a, b) => a.t - b.t || a.km - b.km);
}

/**
 * Tikai atšķirīgie rādījumi: sludinājums to pašu km atkārto katrā cenas maiņā, tāpēc tā atkārtojumu izmet,
 * ja tāds pats km jau ir agrāk (no jebkura avota). Apskates, servisu un izsoles neaiztiek.
 */
export function distinctMileagePoints(points: readonly QuickEvalMileagePoint[]): QuickEvalMileagePoint[] {
  return points.filter((p, i) => p.kind !== "listing" || !points.slice(0, i).some((e) => e.km === p.km));
}

/**
 * Kritumi: vēlāks rādījums ir par ≥ `threshold` km mazāks nekā lielākais iepriekšējais.
 * Pēc krituma skaitīšana sākas no jauna (viens kritums katrai epizodei).
 */
export function detectMileageDrops(points: readonly QuickEvalMileagePoint[], thresholdKm = QUICK_EVAL_MILEAGE_DROP_KM): QuickEvalMileageDrop[] {
  // Sīks kritums (≤ 1 000 km) nekad nav pretruna, lai kāds slieksnis padots.
  const threshold = Math.max(thresholdKm, SMALL_ODOMETER_DROP_MAX_KM + 1);
  const out: QuickEvalMileageDrop[] = [];
  let max: QuickEvalMileagePoint | null = null;
  for (const p of points) {
    if (max && max.km - p.km >= threshold && p.t > max.t) {
      out.push({ from: max, to: p, km: max.km - p.km });
      // Pēc krituma jauna «sērija»: tālākie augošie rādījumi nav jauni kritumi.
      max = p;
      continue;
    }
    if (!max || p.km > max.km) max = p;
  }
  return out;
}

// ── Valstu periodi (grafika fons + laikposma josla) ───────────────────

export type QuickEvalCountrySegment = { country: string; code: string; startMs: number; endMs: number; yearLabel: string };

/** Datums jebkurā avota formātā -> DD.MM.YYYY (valstu laika joslas ieejai). */
export function toDdMmYyyy(raw: string): string {
  const t = parseLooseDateMs(raw);
  if (t == null) return "";
  const d = new Date(t);
  return `${String(d.getUTCDate()).padStart(2, "0")}.${String(d.getUTCMonth() + 1).padStart(2, "0")}.${d.getUTCFullYear()}`;
}

// ── LTAB ──────────────────────────────────────────────────────────────

export type QuickEvalLtabEvent = { t: number | null; date: string; label: string };

export type QuickEvalLtabView = {
  /** true = ir negadījumi, false = nav, null = nav pārbaudīts. */
  claims: boolean | null;
  events: QuickEvalLtabEvent[];
};

export function buildQuickEvalLtabView(input: {
  mark: "clean" | "claims" | null | undefined;
  rows?: readonly { csngDate?: string; incidentNo?: string }[];
  certificateClaims?: readonly { date?: string; status?: string }[];
}): QuickEvalLtabView {
  const events: QuickEvalLtabEvent[] = [];
  const seen = new Set<string>();
  const push = (date: string, label: string) => {
    const d = date.trim();
    if (!d || seen.has(d)) return;
    seen.add(d);
    events.push({ t: parseLooseDateMs(d), date: d, label: label.trim() || "Negadījums" });
  };
  for (const c of input.certificateClaims ?? []) push(String(c.date ?? ""), String(c.status ?? ""));
  for (const r of input.rows ?? []) push(String(r.csngDate ?? ""), "Negadījums");
  events.sort((a, b) => (a.t ?? 0) - (b.t ?? 0));
  const claims = events.length > 0 ? true : input.mark === "claims" ? true : input.mark === "clean" ? false : null;
  return { claims, events };
}

// ── Signāli e-pastam ──────────────────────────────────────────────────

export type QuickEvalSignalSource = "mileage" | "ltab" | "flag" | "problems" | "nodata" | "manual" | "context";

export type QuickEvalSignal = {
  id: string;
  title: string;
  /** Iekšējs paskaidrojums (adminam; klientam nekad tieši). */
  text: string;
  source: QuickEvalSignalSource;
  /** Avota birka adminam (piem. «LTAB», «Nobraukums»). */
  tag: string;
  checked: boolean;
  /** Labots ar roku. */
  edited?: boolean;
  /** Konteksta signāls: teikums klientam (bez skaitļiem, valstīm, avotiem). */
  sentence?: string;
};

export type QuickEvalManualSignal = { id: string; title: string; text: string; checked: boolean };

export type QuickEvalSignalsState = {
  manual: QuickEvalManualSignal[];
  /** Automātisko signālu labojumi pēc id. */
  overrides: Record<string, { checked?: boolean; title?: string; text?: string }>;
};

export function emptySignalsState(): QuickEvalSignalsState {
  return { manual: [], overrides: {} };
}

function hashId(s: string): string {
  let h = 0;
  for (let i = 0; i < s.length; i += 1) h = (h * 31 + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

const MONTH = (t: number) => new Date(t).toISOString().slice(0, 7);

function kmLv(n: number): string {
  return `${String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ")} km`;
}

/** Automātiskie signāli no datiem (nobraukuma kritums, LTAB, sarkanie karogi, modeļa problēmas). */
export function buildAutoSignals(input: {
  drops: readonly QuickEvalMileageDrop[];
  ltab: QuickEvalLtabView;
  flags: readonly QuickEvalRedFlag[];
  problems: readonly QuickEvalProblemLine[];
  /** Avoti ir ielasīti, bet neviena rādījuma nav. */
  noReadings?: boolean;
  /** Konkrētā auto konteksts (nobraukuma rādījumu skaits, ievests, ilgi pārdošanā, arhīvs, reģistrs). */
  context?: QuickEvalContextFacts | null;
}): Omit<QuickEvalSignal, "checked">[] {
  const out: Omit<QuickEvalSignal, "checked">[] = [];
  if (input.drops.length) {
    const d = input.drops[0]!;
    out.push({
      id: "mileage_drop",
      title: input.drops.length > 1 ? `Nobraukuma ieraksti nesakrīt (${input.drops.length} kritumi)` : "Nobraukuma ieraksti nesakrīt",
      text: `Kritums ${MONTH(d.from.t)} -> ${MONTH(d.to.t)}: ${kmLv(d.from.km)} -> ${kmLv(d.to.km)}`,
      source: "mileage",
      tag: "Nobraukums",
    });
  }
  if (input.ltab.claims === true) {
    const n = input.ltab.events.length;
    out.push({
      id: "ltab_claims",
      title: n > 1 ? `Apdrošināšanas vēsturē ${n} negadījumi` : "Apdrošināšanas vēsturē reģistrēts negadījums",
      text: input.ltab.events.map((e) => e.date).join(", ") || "LTAB atzīme: ir zaudējumi",
      source: "ltab",
      tag: "LTAB",
    });
  }
  for (const f of input.flags) {
    if (f.severity === "info" && !/valst/i.test(f.text)) continue;
    // Nobraukuma pretrunas jau ir «mileage_drop» signālā.
    if (input.drops.length && /nobraukum|odometr/i.test(f.text)) continue;
    out.push({ id: `flag_${hashId(f.text)}`, title: f.text.slice(0, 140), text: f.text, source: "flag", tag: f.severity === "red" ? "Sarkans" : f.severity === "yellow" ? "Dzeltens" : "Info" });
  }
  const main = input.problems.filter((p) => p.node === "engine" || p.node === "gearbox");
  if (main.length) {
    const nodes = [...new Set(main.map((p) => (p.node === "engine" ? "dzinēja" : "kārbas")))].join(" un ");
    out.push({ id: "model_problems", title: `Modelim zināmas ${nodes} problēmas`, text: main.map((p) => p.text).join(" "), source: "problems", tag: "Zināšanas" });
  }
  for (const c of input.context ? quickEvalContextSignals(input.context) : []) {
    // Ja nobraukums jau nesakrīt vai nav rādījumu, «maz rādījumu» to nedublē.
    if (c.id === "mileage_sparse" && (input.drops.length || input.noReadings)) continue;
    out.push({ id: c.id, title: c.title, text: c.text, source: "context", tag: "Konteksts", sentence: c.sentence });
  }
  if (input.noReadings) out.push({ id: "no_data", title: "Maz datu", text: "0 rādījumu", source: "nodata", tag: "Dati" });
  return out;
}

/** Automātiskie + labojumi + manuālie -> viens saraksts. Info karogi pēc noklusējuma neatzīmēti. */
export function mergeSignals(auto: readonly Omit<QuickEvalSignal, "checked">[], state: QuickEvalSignalsState | null | undefined): QuickEvalSignal[] {
  const st = state ?? emptySignalsState();
  const out: QuickEvalSignal[] = auto.map((a) => {
    const o = st.overrides[a.id];
    const defChecked = a.tag !== "Info";
    return {
      ...a,
      ...(o?.title?.trim() ? { title: o.title.trim() } : {}),
      ...(o?.text?.trim() ? { text: o.text.trim() } : {}),
      checked: typeof o?.checked === "boolean" ? o.checked : defChecked,
      ...(o?.title?.trim() || o?.text?.trim() ? { edited: true } : {}),
    };
  });
  for (const m of st.manual) {
    out.push({ id: m.id, title: m.title, text: m.text, source: "manual", tag: "Ar roku", checked: m.checked });
  }
  return out;
}

export function newManualSignalId(nowMs: number, salt = Math.random()): string {
  return `man_${nowMs.toString(36)}_${Math.floor(salt * 1e6).toString(36)}`;
}

export function parseSignalsState(raw: unknown): QuickEvalSignalsState {
  const st = emptySignalsState();
  if (!raw || typeof raw !== "object") return st;
  const o = raw as Record<string, unknown>;
  if (Array.isArray(o.manual)) {
    for (const m of o.manual.slice(0, 30)) {
      const r = m as Record<string, unknown>;
      const id = typeof r?.id === "string" && /^man_[a-z0-9_]{1,40}$/.test(r.id) ? r.id : "";
      const title = typeof r?.title === "string" ? r.title.trim().slice(0, 160) : "";
      if (!id || !title) continue;
      st.manual.push({ id, title, text: typeof r.text === "string" ? r.text.trim().slice(0, 600) : "", checked: r.checked !== false });
    }
  }
  if (o.overrides && typeof o.overrides === "object") {
    for (const [id, v] of Object.entries(o.overrides as Record<string, unknown>).slice(0, 60)) {
      if (!/^[a-z0-9_]{1,60}$/.test(id) || !v || typeof v !== "object") continue;
      const r = v as Record<string, unknown>;
      st.overrides[id] = {
        ...(typeof r.checked === "boolean" ? { checked: r.checked } : {}),
        ...(typeof r.title === "string" && r.title.trim() ? { title: r.title.trim().slice(0, 160) } : {}),
        ...(typeof r.text === "string" && r.text.trim() ? { text: r.text.trim().slice(0, 600) } : {}),
      };
    }
  }
  return st;
}

// ── Piedāvājums ───────────────────────────────────────────────────────

export type QuickEvalOffer = "audits" | "dealer" | "none";

export function parseQuickEvalOffer(raw: unknown): QuickEvalOffer {
  return raw === "dealer" || raw === "none" ? raw : "audits";
}

/** Piedāvājuma teikums komentāra beigās - tie paši esošie šabloni (AUDITS noslēgums / Dīlera dati). */
export function quickEvalOfferSentence(offer: QuickEvalOffer): string {
  if (offer === "audits") return LISTING_PEEK_COMMENT_CLOSER;
  if (offer === "dealer") return listingPeekPhraseById("recommendation-dilera-dati");
  return "";
}

/** Noņem citu piedāvājumu teikumus un pieliek izvēlēto (atsevišķā rindkopā). */
export function applyQuickEvalOffer(text: string, offer: QuickEvalOffer): string {
  let t = text.replace(/\r/g, "");
  for (const o of ["audits", "dealer"] as const) {
    const s = quickEvalOfferSentence(o);
    if (s && t.includes(s)) t = t.replace(s, "");
  }
  t = t.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").replace(/[ \t]{2,}/g, " ").trim();
  const add = quickEvalOfferSentence(offer);
  return add ? (t ? `${t}\n\n${add}` : add) : t;
}

// ── Klienta komentāra aizsargi ────────────────────────────────────────

export type QuickEvalCommentIssueKind = "km" | "date" | "amount" | "source" | "verdict" | "deadline" | "forbidden_word";

export const QUICK_EVAL_COMMENT_ISSUE_LABEL: Record<QuickEvalCommentIssueKind, string> = {
  km: "konkrēts nobraukums",
  date: "datums vai gads",
  amount: "summa",
  source: "avota nosaukums",
  verdict: "pirkt / nepirkt verdikts",
  deadline: "solīts termiņš",
  forbidden_word: "aizliegts vārds",
};

const ISSUE_RES: Array<{ kind: QuickEvalCommentIssueKind; re: RegExp }> = [
  { kind: "km", re: /\d[\d\s.,]*\s*(?:km|tūkst|tkm|kilometr)/i },
  { kind: "date", re: /\b\d{1,2}[./]\d{1,2}[./]\d{2,4}\b|\b\d{4}[-./]\d{1,2}\b|\b(?:19[5-9]\d|20[0-4]\d)\b/ },
  { kind: "amount", re: /\d[\d\s.,]*\s*(?:€|eur\b|eiro)|€\s*\d/i },
  { kind: "source", re: new RegExp(`${QUICK_EVAL_SOURCE_NAME_RE.source}|eucaris|ss\\.lv|ss\\.com|adify|mobile\\.de|openlane|autobid|auto1`, "i") },
  { kind: "verdict", re: /nepērc|nepirk|neiesak|nav vērts pirkt|droši (?:pirkt|pērc)|pērciet|iesakām (?:to )?(?:ne)?pirkt|nevajag pirkt|labāk nepirkt/i },
  { kind: "deadline", re: /\d+\s*(?:h(?![\p{L}\d])|stund|min(?![\p{L}\d])|minūt|dien)|šodien|rītdien|līdz rītam/iu },
  { kind: "forbidden_word", re: /ekspert|čom/i },
];

/** Klienta tekstā parasti pietiek ar tik zīmēm (4-6 teikumi); garāku adminā tikai parāda, sūtīšanu nebloķē. */
export const QUICK_EVAL_COMMENT_SOFT_MAX = 600;

/** Aizliegtie vārdi tekstā, kā tie uzrakstīti: kopīgā PROVIN vārdnīca (saime, injektori, kaite u.c.) + šīs lapas vārdi. */
function forbiddenWords(text: string): string[] {
  const own = ISSUE_RES.find((r) => r.kind === "forbidden_word")!.re.exec(text)?.[0];
  const hits = [
    ...(own ? [own] : []),
    ...PROVIN_BANNED_VOCABULARY.map((e) => e.pattern.exec(text)?.[0] ?? ""),
    ...findClientWordingHits(text).map((h) => h.match),
  ];
  return [...new Set(hits.map((h) => h.trim().toLowerCase()).filter(Boolean))];
}

export function quickEvalForbiddenWords(text: string, approved: readonly string[] = []): string[] {
  return forbiddenWords(withoutApprovedPhrases(text, approved));
}

/** Nila apstiprinātās sagataves (esošie šabloni) - aizsargs tās nevērtē, tikai pārējo tekstu. */
const APPROVED_PHRASES: readonly string[] = [
  LISTING_PEEK_COMMENT_CLOSER,
  ...LISTING_PEEK_TOPICS.flatMap((t) => t.phrases.map((p) => p.text)),
].sort((a, b) => b.length - a.length);

function withoutApprovedPhrases(text: string, extra: readonly string[]): string {
  let t = text;
  const all = extra.length ? [...extra, ...APPROVED_PHRASES].sort((a, b) => b.length - a.length) : APPROVED_PHRASES;
  for (const p of all) if (p && t.includes(p)) t = t.split(p).join(" ");
  return t;
}

/** Pārbaude bez izņēmumiem - šablona teikumam, pirms to saglabā. */
export function quickEvalRawCommentIssues(text: string): QuickEvalCommentIssueKind[] {
  return ISSUE_RES.filter((r) => (r.kind === "forbidden_word" ? forbiddenWords(text).length > 0 : r.re.test(text))).map((r) => r.kind);
}

/** Kas klienta komentārā pārkāpj principu (rāda adminam; nosūtīšanu bloķē). Esošās sagataves netiek vērtētas. */
export function quickEvalCommentIssues(text: string, approved: readonly string[] = []): QuickEvalCommentIssueKind[] {
  return quickEvalRawCommentIssues(withoutApprovedPhrases(text, approved));
}

/** Aiz skaitļa punkta ar mazo burtu teikums turpinās («2022. gadā ...») - citādi, izmetot pirmo daļu, paliktu atlūza. */
function splitSentences(text: string): string[] {
  return text.replace(/\r/g, "").split(/(?<=[!?…]|[^\d]\.)\s+|(?<=\d\.)\s+(?!\p{Ll})|\n+/u).map((s) => s.trim()).filter(Boolean);
}

/**
 * AI izejas filtrs: izmet teikumus ar km / datumiem / summām / avotiem / verdiktu / aizliegtiem vārdiem / atsaukumiem.
 * Piedāvājuma teikumi (esošie šabloni) paliek neskarti.
 */
export function sanitizeQuickEvalClientComment(text: string, approved: readonly string[] = []): string {
  const keep = new Set([quickEvalOfferSentence("audits"), quickEvalOfferSentence("dealer")].filter(Boolean));
  const phrases = [...approved, ...APPROVED_PHRASES];
  // AI drīkst lietot sagataves vārds vārdā: tās paliek, vērtē tikai AI pašas teikumus.
  // Vārdus, kam ir drošs aizstājējs, vispirms nomaina, lai nepazūd viss teikums.
  const paragraphs = stripRecallText(applyBannedVocabularyReplacements(text), "synthesis", phrases.join("\n")).replace(/\r/g, "").replace(/\*\*|__|`/g, "").split(/\n{2,}/);
  const out: string[] = [];
  for (const p of paragraphs) {
    const trimmed = p.trim();
    if (!trimmed) continue;
    if (keep.has(trimmed)) {
      out.push(trimmed);
      continue;
    }
    const sentences = splitSentences(trimmed).filter((s) => quickEvalCommentIssues(s, approved).length === 0 || phrases.some((p) => p.includes(s)));
    if (sentences.length) out.push(sentences.join(" "));
  }
  return out.join("\n\n").trim();
}

/** Skaitļi vārdiem pie vēstures lietām («divi negadījumi») un avoti, kurus kopīgais saraksts nepazīst. */
const AUTO_DETAIL_RE =
  /\d|(?<!\p{L})(?:vien|div|trīs|trij|četr|piec|seš|septiņ|astoņ|deviņ|desmit)\p{L}*\s+(?:\p{L}+\s+)?(?:ierakst|negadījum|gadījum|izsol|apskat|sludinājum|īpašniek|rādījum|zaudējum|valst)|procent|%|igaunij|igauņ|latvij|lietuv|vācij|vācu|zviedrij|somij|polij|beļģij|nīderland|holand|francij|itālij|spānij|dānij|norvēģij|čehij|austrij|šveic|lielbritānij|anglij|krievij|ukrain|krāpš|krāpnie|viltot|viltoj|korekcij|manipul|eksportēt|eksportēj|izvests|izvesta|atsaukum|autoistorij|stat\.vin|auchistory|poctra|rdw|lkf|vegvesen|traficom|nummerplade|finnik|outvin|nicb|car-?pass|safety gate/iu;
const AUTO_COMMENT_MAX = 500;
const AUTO_COMMENT_MIN = 40;

/**
 * Automātiskais komentārs klientam: tikai signāli un mājieni (Nila likums) - to nosaka kods, ne prompts.
 * Teikumu ar skaitli, datumu, avotu vai verdiktu izmet; ja paliek par maz, atgriež tukšu un raksta rezerves tekstu no signāliem.
 */
export function strictAutoComment(text: string, approved: readonly string[] = []): string {
  const clean = splitSentences(sanitizeQuickEvalClientComment(text, approved)).filter((s) => !AUTO_DETAIL_RE.test(withoutApprovedPhrases(s, approved)));
  let out = "";
  for (const s of clean) {
    if (out && out.length + s.length + 1 > AUTO_COMMENT_MAX) break;
    out = out ? `${out} ${s}` : s;
  }
  return out.length >= AUTO_COMMENT_MIN ? out : "";
}

// ── Melnraksts no signāliem (bez AI, esošie šabloni) ───────────────────

/** Signāli -> esošo šablonu frāzes (netieši, bez detaļām) + piedāvājuma teikums. */
export function draftCommentFromSignals(signals: readonly QuickEvalSignal[], offer: QuickEvalOffer): string {
  return applyQuickEvalOffer(draftCommentBody(signals), offer);
}

/** Tas pats bez piedāvājuma; `textOf` dod teikuma pašreizējo tekstu (operatora labojumi). */
export function draftCommentBody(
  signals: readonly QuickEvalSignal[],
  textOf: (phraseId: string) => string = listingPeekPhraseById,
  opts: { inspections?: boolean } = {},
): string {
  const on = signals.filter((s) => s.checked);
  const hay = (s: QuickEvalSignal) => `${s.title} ${s.text}`;
  const technical = on.some((s) => s.source === "problems" || /kārb|dzinēj|motor/i.test(hay(s)));
  const techText = technical ? (opts.inspections === false ? withoutInspectionClaim(textOf("technical-nianses")) : textOf("technical-nianses")) : "";
  // Konkrētā auto signāli pirmie (svarīgākie 2-3), modeļa vājās vietas tikai pēdējais teikums.
  const specific: Array<{ rank: number; text: string }> = [];
  if (on.some((s) => s.source === "mileage" || /nobraukum|odometr/i.test(hay(s)) && s.source !== "context")) specific.push({ rank: 0, text: textOf("odometer-kritisks") });
  if (on.some((s) => s.source === "ltab" || /negadījum|bojāj|zaudējum/i.test(hay(s)) && s.source !== "context")) specific.push({ rank: 1, text: textOf("incidents-pazimes") });
  for (const s of on) if (s.source === "context" && s.sentence) specific.push({ rank: CONTEXT_RANK[s.id] ?? 9, text: s.sentence });
  if (on.some((s) => s.source === "nodata")) specific.push({ rank: 10, text: textOf("odometer-ierobezoti") });
  const sorted = specific.sort((p, q) => p.rank - q.rank);
  const top = sorted.slice(0, 3);
  // Obligātie mājieni (maz rādījumu, ilgi pārdošanā) nekad neizkrīt.
  for (const x of sorted.slice(3)) if (x.rank === CONTEXT_RANK.mileage_sparse || x.rank === CONTEXT_RANK.long_on_sale) top.push(x);
  let body = "";
  for (const x of top) body = joinListingPeekSentences(body, x.text);
  // Kopā ne vairāk kā 4 teikumi: ja konkrētie ir 3, modeļa rindā paliek tikai pirmais teikums.
  const tech = top.length >= 3 ? techText.replace(/(?<=\.)\s[\s\S]*$/, "") : techText;
  if (tech) body = body ? `${body} ${tech}` : tech;
  if (!body) {
    body = joinListingPeekSentences(body, textOf("incidents-japeta"));
    body = joinListingPeekSentences(body, textOf("technical-merens"));
  }
  return body;
}

/** Konteksta signālu secība komentārā (mazāks = svarīgāks). */
const CONTEXT_RANK: Record<string, number> = { mileage_sparse: 3, long_on_sale: 4, foreign_history: 5, archive_material: 6, no_lv_registry: 7 };

/**
 * AI uzvednes signāli: tikai klientam drošas frāzes (bez skaitļiem, valstīm, avotiem), svarīgākie 2-3 pirmie;
 * modeļa vājās vietas atsevišķi - tikai pēdējam teikumam.
 */
export function signalsForAiPrompt(signals: readonly QuickEvalSignal[]): { specific: string[]; technical: boolean } {
  const on = signals.filter((s) => s.checked);
  const ranked: Array<{ rank: number; text: string }> = [];
  for (const s of on) {
    if (s.source === "mileage") ranked.push({ rank: 0, text: "nobraukuma ieraksti vēsturē nesakrīt" });
    else if (s.source === "ltab") ranked.push({ rank: 1, text: "apdrošināšanas vēsturē ir pazīmes, kas prasa uzmanību" });
    else if (s.source === "flag") ranked.push({ rank: 2, text: "vēsturē ir ieraksts, kas prasa uzmanību" });
    else if (s.source === "context" && s.sentence) ranked.push({ rank: CONTEXT_RANK[s.id] ?? 9, text: s.sentence.replace(/\.$/, "").replace(/^./, (c) => c.toLowerCase()) });
    else if (s.source === "nodata") ranked.push({ rank: 10, text: "publiski pieejamā informācija par nobraukumu ir nepilnīga" });
    else if (s.source === "manual" && s.title.trim()) ranked.push({ rank: 2, text: s.title.trim() });
  }
  return { specific: ranked.sort((a, b) => a.rank - b.rank).slice(0, 3).map((r) => r.text), technical: on.some((s) => s.source === "problems") };
}

/** «Tehniskās apskates vēsturē ir pazīmes...» drīkst teikt tikai, ja apskašu dati ir (30.12): bez tiem šo teikumu izmet. */
export function withoutInspectionClaim(text: string): string {
  return text.replace(/\s*Tehniskās apskates vēsturē ir pazīmes[^.]*\./i, "").trim();
}

/** Vai auto ir apskašu dati: apskates nobraukuma rādījumi vai CSDD apskašu vēsture. */
export function quickEvalHasInspectionData(points: readonly { kind: string }[], csdd?: { technicalInspectionHistory?: readonly unknown[] } | null): boolean {
  return points.some((p) => p.kind === "inspection") || (csdd?.technicalInspectionHistory ?? []).length > 0;
}

// ── Viss kopsavilkuma stāvoklis dokumentā ─────────────────────────────

/** `csdd` - vai rakstot jau bija CSDD dati: ja tie pienāk vēlāk, neaiztiktu tekstu uzraksta no jauna. */
/** Automātiskā teksta versija: mainot loģiku, nesūtītos automātikas tekstus vienreiz pārraksta no jauna (2 = konkrētā auto signāli). */
export const QUICK_EVAL_COMMENT_VERSION = 2;

export type QuickEvalCommentAuto = { at: string; csdd: boolean; tries: number; v?: number };

const REQUIRED_HINT: Record<string, RegExp> = {
  long_on_sale: /(?:ilg|vēl)\p{L}*[^.]*pārdošanā|pārdošanā[^.]*(?:ilg|vēl)/iu,
  mileage_sparse: /nobraukum\p{L}*[^.]*(?:nepilnīg|pārtraukum|izsekot|rādījum)|rādījum\p{L}*[^.]*(?:pārtraukum|nepilnīg)/iu,
};

/**
 * Pēc AI: ja datos ir «ilgi pārdošanā / cena kritusi» vai «maz nobraukuma rādījumu / liels pārtraukums», komentārā OBLIGĀTI
 * jābūt mājienam. Ja AI to izlaidis, pievieno drošo frāzi (aiz pirmā teikuma).
 */
export function ensureRequiredSignals(text: string, signals: readonly QuickEvalSignal[]): string {
  let out = text;
  for (const s of signals) {
    if (!s.checked || s.source !== "context" || !s.sentence || !REQUIRED_HINT[s.id]) continue;
    if (REQUIRED_HINT[s.id]!.test(out)) continue;
    const parts = splitSentences(out);
    out = parts.length ? [parts[0], s.sentence, ...parts.slice(1)].join(" ") : s.sentence;
  }
  return out;
}

export type QuickEvalSummaryState = {
  problems?: QuickEvalProblemsState;
  /** Admina ievadīts dzinēja kods (uzvar avotus). */
  engineCodeManual?: string;
  signals?: QuickEvalSignalsState;
  comment?: { text: string; at: string; source: "ai" | "template" | "manual" };
  /** Automātikas pēdējais komentārs (`at` = `comment.at`, kamēr neviens to nav mainījis) vai iesākts mēģinājums. */
  commentAuto?: QuickEvalCommentAuto;
  offer?: QuickEvalOffer;
  /** Sludinājuma parametri (kešs identitātes joslai) + pēdējā mēģinājuma laiks (ne biežāk kā reizi 24 h). */
  listingSpecs?: { specs: QuickEvalListingSpecs; triedAt: string };
  /** Operatora atzīme: sludinājums vairs nav pieejams. */
  listingRemoved?: boolean;
};

/** Sludinājuma parametru ielasi atkārto ne biežāk kā reizi 24 h (vai ar «Ģenerēt vēlreiz»). */
export const QUICK_EVAL_LISTING_SPECS_RETRY_MS = 24 * 60 * 60 * 1000;

export function listingSpecsNeedRefresh(
  cached: { triedAt: string } | undefined,
  nowMs: number,
): boolean {
  if (!cached) return true;
  const t = Date.parse(cached.triedAt);
  return !Number.isFinite(t) || nowMs - t >= QUICK_EVAL_LISTING_SPECS_RETRY_MS;
}

function parseListingSpecsCache(raw: unknown): { specs: QuickEvalListingSpecs; triedAt: string } | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  if (typeof o.triedAt !== "string" || !Number.isFinite(Date.parse(o.triedAt))) return null;
  const sp = (o.specs && typeof o.specs === "object" ? o.specs : {}) as Record<string, unknown>;
  const specs = Object.fromEntries(
    (["gearbox", "drive", "engine", "year"] as const)
      .map((k) => [k, typeof sp[k] === "string" && sp[k].trim() ? (sp[k] as string).trim().slice(0, 60) : undefined])
      .filter(([, v]) => v),
  ) as QuickEvalListingSpecs;
  return { specs, triedAt: o.triedAt };
}

export function parseQuickEvalSummaryState(raw: unknown): QuickEvalSummaryState | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const problems = parseProblemsState(o.problems);
  const engineCodeManual = normalizeEngineCode(o.engineCodeManual);
  const c = o.comment as Record<string, unknown> | undefined;
  const comment =
    c && typeof c.text === "string" && typeof c.at === "string"
      ? { text: c.text.slice(0, 6000), at: c.at, source: (c.source === "ai" || c.source === "template" ? c.source : "manual") as "ai" | "template" | "manual" }
      : null;
  const ca = o.commentAuto as Record<string, unknown> | undefined;
  return {
    ...(ca && typeof ca.at === "string" ? { commentAuto: { at: ca.at, csdd: ca.csdd === true, tries: Number(ca.tries) || 1, ...(Number.isFinite(Number(ca.v)) && Number(ca.v) > 0 ? { v: Number(ca.v) } : {}) } } : {}),
    ...(problems ? { problems } : {}),
    ...(engineCodeManual ? { engineCodeManual } : {}),
    ...(o.signals ? { signals: parseSignalsState(o.signals) } : {}),
    ...(comment ? { comment } : {}),
    ...(o.offer ? { offer: parseQuickEvalOffer(o.offer) } : {}),
    ...(o.listingRemoved === true ? { listingRemoved: true } : {}),
    ...(parseListingSpecsCache(o.listingSpecs) ? { listingSpecs: parseListingSpecsCache(o.listingSpecs)! } : {}),
  };
}
