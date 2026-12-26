/**
 * Nils 17.12 (B, C): verifikācija ar otru modeli tehnisko risku kartei.
 *
 * 1) Sadales piedziņa kodam, kura NAV tabulā (`lib/unit-facts/timing-drive.ts`): divi neatkarīgi modeļi ar
 *    meklēšanu atbild belt/chain/gears + avotu URL. Sakrīt (un abiem ir avots) -> «neapstiprināts» fakts
 *    (drīkst lietot tekstā, operators apstiprina kešā); nesakrīt -> mismatch: tekstā ķēdi/siksnu nenosauc,
 *    operatoram «pārbaudīt ETKA».
 * 2) `code_known_issues[]` (tieši šī koda tipiskās kaites): otrs modelis katru apstiprina / noraida.
 *
 * Tīrs fails: AI izsaukumi nāk caur `generate` parametriem (testos - viltoti ģeneratori).
 */
import { extractJsonObject, type TechnicalRiskCodeKnownIssue, type TechnicalRiskMapTimingDrive } from "@/lib/admin-ai-technical-risk-map-types";
import { identifyEngineGearboxPlatform } from "@/lib/admin-ai-engine-identification";
import type { WorkspaceSourceBlocks } from "@/lib/admin-source-blocks";
import {
  normalizeEngineCode,
  resolveTimingDriveForCheck,
  type TimingDriveFact,
  type TimingDriveKind,
  type TimingDriveSource,
} from "@/lib/unit-facts/timing-drive";

export type VerifyGenerate = (opts: { systemInstruction: string; userPrompt: string; maxTokens: number }) => Promise<string>;

export type TimingVerifyAnswer = {
  /** Modeļa nosaukums žurnālam (piem. «gemini-3.8-flash»). */
  model: string;
  drive: TimingDriveKind | null;
  count?: number;
  location?: "front" | "rear";
  sources: TimingDriveSource[];
  error?: string;
};

export type TimingDriveVerification = {
  code: string;
  status: "unconfirmed" | "mismatch";
  drive: TimingDriveKind | null;
  count?: number;
  location?: "front" | "rear";
  answers: TimingVerifyAnswer[];
  checkedAt: string;
};

export const TIMING_VERIFY_SYSTEM = `You verify ONE engineering fact for a used-car report: the camshaft (timing) drive of the given engine code.
Search the web. Prefer OEM parts catalogs (ETKA views, 7zap, realoem), TecDoc timing kit listings of part makers (Gates, INA, Contitech, SKF, Dayco, Febi) and OEM self-study programs. Ignore blogs that mix engine families (e.g. 1.4 MPI vs 1.4 TSI).
Answer ONLY for this exact engine code, not the family. If sources disagree or you are not sure, answer drive "unknown".
"count" = number of timing belts/chains if sources say (e.g. 2 for a main belt + cam-to-cam belt), else null. "location": "front" (pulley side) | "rear" (gearbox/flywheel side) | null.
Output ONLY JSON: {"drive":"belt|chain|gears|unknown","count":null,"location":null,"sources":[{"title":"","url":"https://..."}]}
At most 3 sources, each a real URL you actually saw. No other text.`;

function str(v: unknown): string {
  return typeof v === "string" ? v.trim() : "";
}

function parseDrive(v: unknown): TimingDriveKind | null {
  const t = str(v).toLowerCase();
  if (t === "belt" || t === "chain" || t === "gears") return t;
  return null;
}

export function parseTimingVerifyAnswer(raw: string, model: string, accessed: string): TimingVerifyAnswer {
  const o = extractJsonObject(raw);
  if (!o || typeof o !== "object") return { model, drive: null, sources: [], error: "invalid_json" };
  const r = o as Record<string, unknown>;
  const count = Number(r.count);
  const loc = str(r.location).toLowerCase();
  const sources: TimingDriveSource[] = [];
  if (Array.isArray(r.sources)) {
    for (const s of r.sources.slice(0, 3)) {
      if (!s || typeof s !== "object") continue;
      const url = str((s as Record<string, unknown>).url);
      if (!/^https?:\/\/\S+$/i.test(url)) continue;
      sources.push({ title: str((s as Record<string, unknown>).title).slice(0, 160) || url, url, accessed });
    }
  }
  return {
    model,
    drive: parseDrive(r.drive),
    ...(Number.isInteger(count) && count > 0 && count < 5 ? { count } : {}),
    ...(loc === "front" || loc === "rear" ? { location: loc } : {}),
    sources,
  };
}

export function buildTimingVerifyUserPrompt(code: string, vehicleLabel?: string): string {
  return `ENGINE CODE: ${normalizeEngineCode(code)}${vehicleLabel?.trim() ? `\nVEHICLE (context only): ${vehicleLabel.trim().slice(0, 120)}` : ""}\nReturn the JSON now.`;
}

/** Sakritība: abi zina tipu, tips vienāds, abiem ir vismaz viens avots. */
export function timingAnswersAgree(a: TimingVerifyAnswer, b: TimingVerifyAnswer): boolean {
  return Boolean(a.drive && b.drive && a.drive === b.drive && a.sources.length > 0 && b.sources.length > 0);
}

/**
 * Divu neatkarīgu modeļu verifikācija. Kļūda vienā modelī = nav sakritības (mismatch).
 * Skaits / novietojums tikai, ja abi saka to pašu.
 */
export async function verifyTimingDriveWithTwoModels(input: {
  code: string;
  vehicleLabel?: string;
  first: { model: string; generate: VerifyGenerate };
  second: { model: string; generate: VerifyGenerate };
  nowIso?: string;
}): Promise<TimingDriveVerification> {
  const now = input.nowIso ?? new Date().toISOString();
  const accessed = now.slice(0, 10);
  const userPrompt = buildTimingVerifyUserPrompt(input.code, input.vehicleLabel);
  const ask = async (m: { model: string; generate: VerifyGenerate }): Promise<TimingVerifyAnswer> => {
    try {
      const raw = await m.generate({ systemInstruction: TIMING_VERIFY_SYSTEM, userPrompt, maxTokens: 1500 });
      return parseTimingVerifyAnswer(raw, m.model, accessed);
    } catch (e) {
      return { model: m.model, drive: null, sources: [], error: (e instanceof Error ? e.message : String(e)).slice(0, 160) };
    }
  };
  const [a, b] = await Promise.all([ask(input.first), ask(input.second)]);
  const agree = timingAnswersAgree(a, b);
  return {
    code: normalizeEngineCode(input.code),
    status: agree ? "unconfirmed" : "mismatch",
    drive: agree ? a.drive : null,
    ...(agree && a.count && a.count === b.count ? { count: a.count } : {}),
    ...(agree && a.location && a.location === b.location ? { location: a.location } : {}),
    answers: [a, b],
    checkedAt: now,
  };
}

/** Verifikācijas rezultāts -> fakts tekstam / sargiem. */
export function timingFactFromVerification(v: TimingDriveVerification): TimingDriveFact {
  const seen = new Set<string>();
  const sources: TimingDriveSource[] = [];
  for (const a of v.answers) {
    for (const s of a.sources) {
      if (seen.has(s.url)) continue;
      seen.add(s.url);
      sources.push(s);
    }
  }
  return {
    code: v.code,
    drive: v.status === "unconfirmed" ? v.drive : null,
    ...(v.count ? { count: v.count } : {}),
    ...(v.location ? { location: v.location } : {}),
    status: v.status,
    origin: "cache",
    sources,
  };
}

/** Operatora karogs pēc verifikācijas (tukšs, ja fakts no tabulas). */
export function timingDriveOperatorFlag(fact: TimingDriveFact | null, rawCode?: string | null): string | null {
  const code = fact?.code || normalizeEngineCode(rawCode);
  if (!code) return null;
  if (!fact || fact.status === "mismatch" || !fact.drive) {
    return `OPERATORA KAROG: sadales piedziņa ${code} nav droša (nav tabulā, modeļi nesakrīt) - tekstā ķēde/siksna nav nosaukta. Pārbaudīt ETKA pēc VIN.`;
  }
  if (fact.status === "unconfirmed") {
    const kind = fact.drive === "belt" ? "zobsiksna" : fact.drive === "chain" ? "ķēde" : "zobrati";
    return `OPERATORA KAROG: sadales piedziņa ${code} = ${kind} pēc divu modeļu verifikācijas (neapstiprināts). Apstiprini vai noraidi tabulā (pārbaudīt ETKA pēc VIN).`;
  }
  return null;
}

// ---------------------------------------------------------------------------------------------
// code_known_issues[] verifikācija
// ---------------------------------------------------------------------------------------------

export const KNOWN_ISSUES_VERIFY_SYSTEM = `You are the second, independent reviewer of a list of "typical known issues" for ONE engine or gearbox code.
For each listed item decide: is it a documented typical failure of EXACTLY this code (not only the wider family, not a different generation)? Search the web if needed. Prefer TSBs, OEM documents, specialist workshops, parts makers' technical bulletins.
confirmed=true only if you found support for this exact code. If it belongs to another code / generation or you found nothing, confirmed=false.
Output ONLY JSON: {"items":[{"index":0,"confirmed":true,"source":"https://..."}]}
One entry per listed item, same index. No other text.`;

export function buildKnownIssuesVerifyUserPrompt(code: string, issues: readonly TechnicalRiskCodeKnownIssue[], vehicleLabel?: string): string {
  const list = issues.map((i, idx) => `${idx}. ${i.component_lv}: ${i.issue}`).join("\n");
  return `CODE: ${code}${vehicleLabel?.trim() ? `\nVEHICLE (context only): ${vehicleLabel.trim().slice(0, 120)}` : ""}\nITEMS:\n${list}\nReturn the JSON now.`;
}

/**
 * Otrs modelis apstiprina / noraida katru koda kaiti. Kļūda -> visas «unchecked» (paliek tekstā, bet
 * operators redz karogu). Noraidītās teksta solis nelieto.
 */
export async function verifyCodeKnownIssues(input: {
  code: string;
  issues: readonly TechnicalRiskCodeKnownIssue[];
  vehicleLabel?: string;
  verifier: { model: string; generate: VerifyGenerate };
}): Promise<TechnicalRiskCodeKnownIssue[]> {
  if (input.issues.length === 0) return [];
  const unchecked = input.issues.map((i) => ({ ...i, verification: "unchecked" as const, verified_by: input.verifier.model }));
  try {
    const raw = await input.verifier.generate({
      systemInstruction: KNOWN_ISSUES_VERIFY_SYSTEM,
      userPrompt: buildKnownIssuesVerifyUserPrompt(input.code, input.issues, input.vehicleLabel),
      maxTokens: 2000,
    });
    const o = extractJsonObject(raw);
    const items = o && typeof o === "object" && Array.isArray((o as { items?: unknown }).items) ? ((o as { items: unknown[] }).items) : null;
    if (!items) return unchecked;
    const byIndex = new Map<number, { confirmed: boolean; source: string }>();
    for (const it of items) {
      if (!it || typeof it !== "object") continue;
      const r = it as Record<string, unknown>;
      const idx = Number(r.index);
      if (!Number.isInteger(idx)) continue;
      byIndex.set(idx, { confirmed: r.confirmed === true, source: str(r.source) });
    }
    return input.issues.map((issue, idx) => {
      const v = byIndex.get(idx);
      if (!v) return { ...issue, verification: "unchecked" as const, verified_by: input.verifier.model };
      return {
        ...issue,
        verification: v.confirmed ? ("confirmed" as const) : ("rejected" as const),
        verified_by: input.verifier.model,
        ...(v.confirmed && /^https?:\/\//i.test(v.source) ? { verify_source: v.source.slice(0, 300) } : {}),
      };
    });
  } catch {
    return unchecked;
  }
}

/** Teksta solim: noraidītās ārā; pārējās (apstiprinātās + nepārbaudītās) paliek. */
export function usableKnownIssues(issues: readonly TechnicalRiskCodeKnownIssue[] | undefined): TechnicalRiskCodeKnownIssue[] {
  return (issues ?? []).filter((i) => i.verification !== "rejected");
}

function stemsOf(phrase: string): string[] {
  return phrase
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length >= 5)
    .map((w) => w.slice(0, Math.max(5, w.length - 2)));
}

/**
 * Apstiprinātās koda kaites, kuras tekstā nav pieminētas (ne-B2B tās izlaist nedrīkst).
 * Pieminēts = tekstā ir kāda `component_lv` vārda sakne (≥5 burti) vai koda kaites virsraksta sakne.
 */
export function missingConfirmedKnownIssues(
  text: string,
  issues: readonly TechnicalRiskCodeKnownIssue[] | undefined,
): TechnicalRiskCodeKnownIssue[] {
  const hay = text.toLowerCase();
  return (issues ?? []).filter((i) => {
    if (i.verification !== "confirmed") return false;
    const stems = stemsOf(i.component_lv);
    if (stems.length === 0) return false;
    return !stems.some((s) => hay.includes(s));
  });
}

export function formatMissingKnownIssuesLintError(missing: readonly TechnicalRiskCodeKnownIssue[]): string {
  if (missing.length === 0) return "";
  return `TRŪKST ŠĪ KODA TIPISKĀS PROBLĒMAS (code_known_issues, apstiprinātas - ne-B2B atskaitē izlaist nedrīkst): ${missing
    .map((m) => `${m.component_lv} (${m.issue.slice(0, 80)})`)
    .join("; ")}. Pievieno katrai savu sadaļu no kartes.`;
}

// ---------------------------------------------------------------------------------------------
// Pārbaužu konteksts (critic, ✨ piezīmes, pirms PDF) - bez AI
// ---------------------------------------------------------------------------------------------

/**
 * Dzinēja kods (A/B ticamība no VIN / dīlera / Outvin / CSDD) + sadales piedziņas fakts: tabula, citādi kartē
 * saglabātā verifikācija tam pašam kodam. Lieto visiem laukiem, arī ar roku labotiem.
 */
export function timingCheckContextFromOrder(input: {
  sourceBlocks: WorkspaceSourceBlocks;
  vin?: string | null;
  storedTimingDrive?: TechnicalRiskMapTimingDrive | null;
}): { engineCode: string; timingDrive: TimingDriveFact | null } {
  let engineCode = "";
  try {
    const id = identifyEngineGearboxPlatform({ sourceBlocks: input.sourceBlocks, vin: input.vin });
    engineCode = id.engine.confidence !== "C" ? id.engine.value : "";
  } catch {
    engineCode = "";
  }
  if (!engineCode && input.storedTimingDrive?.code) engineCode = input.storedTimingDrive.code;
  return { engineCode, timingDrive: resolveTimingDriveForCheck(engineCode, input.storedTimingDrive ?? null) };
}
