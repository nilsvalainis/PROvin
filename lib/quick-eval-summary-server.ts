import "server-only";

/**
 * Ātro vērtējumu kopsavilkums - servera daļa: modeļa galvenās problēmas (zināšanu bāze -> lēts AI tikai trūkstošajam)
 * un klienta komentāra AI melnraksts. AI tikai pēc admina darbības vai vienreiz pie jauna ātrā vērtējuma
 * (Smart / Gemini Flash, kā pārējie admin AI ceļi). Nekādas sūtīšanas klientam.
 */
import { adminGenerateJsonText, hasAnyAdminAiProviderKey } from "@/lib/admin-ai-dispatch";
import { engineFamilyLearningKeys } from "@/lib/admin-audit-learning-keys";
import { itemsForAiContext, formatKnowledgeItemsForAi } from "@/lib/admin-audit-knowledge-items-logic";
import { readKnowledgeItemsDoc } from "@/lib/admin-audit-knowledge-items-store";
import { mergeSourceBlocksWithDefaults, type WorkspaceSourceBlocks } from "@/lib/admin-source-blocks";
import {
  extractVehicleReportFingerprint,
  formatVehicleFingerprintLabel,
  type VehicleReportFingerprint,
} from "@/lib/admin-vehicle-report-fingerprint";
import { composeAnswer } from "@/lib/listing-peek-answer";
import { buildListingPeekLibrary, libraryApprovedTexts, libraryPhraseText, type ListingPeekLibrary } from "@/lib/listing-peek-library";
import { getListingPeekById } from "@/lib/listing-peek-store";
import { formatListingAiSnapshotForAi } from "@/lib/listing-scrape";
import { readMessageTemplatesDoc } from "@/lib/messages/message-templates-store";
import { fetchListingAiSnapshot } from "@/lib/listing-scrape-server";
import {
  fingerprintLearningKey,
  formatAggregateCasePacksForAi,
  selectAggregateCasePacks,
} from "@/lib/provin-aggregate-case-rules";
import { canonicalizeListingUrl } from "@/lib/order-field-validation";
import { dropBrandLevelSafetyGateFlags } from "@/lib/quick-eval-auto-core";
import { quickEvalCsddFailed, withoutRecallFlags, withoutRecalls } from "@/lib/quick-eval-compact";
import { quickEvalBasics, quickEvalDraft, quickEvalSources } from "@/lib/quick-eval-view";
import { ssListingMakeModel } from "@/lib/quick-eval-v4";
import { readQuickEval, updateQuickEval, type QuickEvalDoc } from "@/lib/quick-eval-store";
import {
  QUICK_EVAL_PROBLEM_NODE_LABEL,
  buildAutoSignals,
  buildQuickEvalLtabView,
  detectMileageDrops,
  distinctMileagePoints,
  mergeSignals,
  draftCommentBody,
  engineCodeFromTexts,
  listingSlugMakeModel,
  listingSpecsNeedRefresh,
  listingSpecsFromOptions,
  listingYearFromUrl,
  mergeProblemLines,
  parseProblemsAiPayload,
  problemsFromKnowledge,
  problemsMissing,
  problemsNeedAi,
  shortenProblemText,
  sanitizeQuickEvalClientComment,
  type QuickEvalListingSpecs,
  type QuickEvalOffer,
  type QuickEvalProblemLine,
  type QuickEvalProblemsState,
  type QuickEvalSignal,
} from "@/lib/quick-eval-summary";

const LOG = "[quick-eval-summary]";
const PACK_CTX_MAX_CHARS = 6_000;

function s(v: unknown): string {
  return typeof v === "string" ? v.trim() : v == null ? "" : String(v).trim();
}

export type QuickEvalVehicleFacts = {
  fp: VehicleReportFingerprint;
  /** CSDD API dati ir (identitātes joslas avota žetonam). */
  fromCsddApi: boolean;
  makeModel: string;
  engineCode: string;
  engineCodeSource: "manual" | "sources" | "";
  label: string;
};

/** CSDD API / CSDD bloks / sludinājuma saite + dzinēja kods (admins > avoti). */
export function quickEvalVehicleFacts(doc: QuickEvalDoc, listingUrl: string): QuickEvalVehicleFacts {
  const blocks = mergeSourceBlocksWithDefaults(doc.sourceBlocks);
  const reg = blocks.csdd.registry?.data;
  const ss = ssListingMakeModel(listingUrl);
  const scanVeh = (doc.vinScan?.indicators ?? []).find((r) => r.status === "found" && r.vehicle?.make && r.vehicle?.model && r.id !== "vin_decode")?.vehicle;
  const slug = listingSlugMakeModel(listingUrl);
  const makeModel =
    s(blocks.csdd.makeModel) ||
    [s(reg?.make), s(reg?.model)].filter(Boolean).join(" ") ||
    [ss?.make, ss?.model].filter(Boolean).join(" ") ||
    [s(scanVeh?.make), s(scanVeh?.model)].filter(Boolean).join(" ") ||
    slug;
  const filled: WorkspaceSourceBlocks = {
    ...blocks,
    csdd: {
      ...blocks.csdd,
      makeModel,
      fuelType: s(blocks.csdd.fuelType) || s(reg?.fuel),
      enginePowerKw: s(blocks.csdd.enginePowerKw) || s(reg?.powerKw),
      engineDisplacementCm3: s(blocks.csdd.engineDisplacementCm3) || s(reg?.displacementCm3),
      firstRegistration: s(blocks.csdd.firstRegistration) || s(reg?.firstRegistrationIso),
    },
  };
  const year = Number.parseInt(
    s(blocks.csdd.modelYear) ||
      s(reg?.year) ||
      listingYearFromUrl(listingUrl) ||
      (doc.vinScan?.indicators ?? []).map((r) => (r.status === "found" ? s(r.vehicle?.year) : "")).find(Boolean) ||
      "",
    10,
  );
  const fp = extractVehicleReportFingerprint(filled, { vin: doc.vin, manufactureYear: Number.isFinite(year) ? year : null });
  const manual = s(doc.summary?.engineCodeManual);
  const fromSources =
    fp.engineCode ||
    engineCodeFromTexts([
      blocks.csdd.rawUnprocessedData,
      ...(doc.vinScan?.indicators ?? []).flatMap((r) => [r.summary, r.detail]),
    ]);
  const engineCode = manual || fromSources;
  const fpFull: VehicleReportFingerprint = { ...fp, engineCode, ...(Number.isFinite(year) && fp.year == null ? { year } : {}) };
  const label = [
    makeModel,
    fpFull.year ? String(fpFull.year) : "",
    fpFull.fuelType,
    fpFull.engineDisplacementCm3 ? `${fpFull.engineDisplacementCm3} cm³` : "",
    fpFull.enginePowerKw ? `${fpFull.enginePowerKw} kW` : "",
  ]
    .filter(Boolean)
    .join(" · ");
  return { fp: fpFull, fromCsddApi: Boolean(reg && (s(reg.make) || s(reg.powerKw))), makeModel, engineCode, engineCodeSource: manual ? "manual" : fromSources ? "sources" : "", label };
}

/** Sludinājuma parametri (kārba, piedziņa, motors, gads): bezmaksas lasīšana ar taimautu; kļūdas gadījumā tukšs. */
export async function readListingSpecsLive(listingUrl: string, timeoutMs = 8_000): Promise<QuickEvalListingSpecs> {
  if (!listingUrl) return {};
  const snap = await Promise.race([
    fetchListingAiSnapshot(listingUrl).catch(() => null),
    new Promise<null>((r) => setTimeout(() => r(null), timeoutMs)),
  ]);
  return snap ? listingSpecsFromOptions(snap.options ?? []) : {};
}

/**
 * Ielasa sludinājuma parametrus un saglabā pie ātrā vērtējuma (kopā ar «mēģināts» laiku, arī ja neizdodas).
 * Ne biežāk kā reizi 24 h, ja nav `force`. Izsauc pēc lapas renderēšanas (nākamā atvēršana lieto saglabāto).
 */
export async function refreshQuickEvalListingSpecs(peekId: string, listingUrl: string, opts: { force?: boolean } = {}): Promise<void> {
  const doc = await readQuickEval(peekId);
  if (!doc || !listingUrl) return;
  if (!opts.force && !listingSpecsNeedRefresh(doc.summary?.listingSpecs, Date.now())) return;
  const specs = await readListingSpecsLive(listingUrl);
  await updateQuickEval(peekId, (d) => ({
    ...d,
    summary: { ...d.summary, listingSpecs: { specs: { ...(d.summary?.listingSpecs?.specs ?? {}), ...specs }, triedAt: new Date().toISOString() } },
  }));
}

function knowledgeAggregates(fp: VehicleReportFingerprint): string[] {
  return [fp.engineCode, ...engineFamilyLearningKeys(fp.engineCode).map((k) => k.replace(/^ENGINE\|/, "")), fingerprintLearningKey(fp)]
    .map((k) => k.trim())
    .filter((k) => k && k !== "UNKNOWN");
}

const PROBLEMS_SYSTEM = `Tu esi PROVIN auto tehniķis. Uzdevums: īss saraksts «Modeļa galvenās problēmas» adminam (nevis klientam).
- Atbildi TIKAI ar JSON: {"engineCodeGuess": "", "lines": [{"node": "engine|gearbox|electronics|suspension|body|other", "text": "..."}]}.
- 3-6 rindas, katrai mezglam max viena; katra rinda VIENS īss teikums latviski (līdz 120 zīmēm), konkrēta tipiskā kaite šim modelim / dzinējam / kārbai.
- Lieto zināšanu bāzi zemāk kā prioritāti; ja tā mezglu neaptver, papildini no savām zināšanām tikai par ŠO paaudzi, degvielu, jaudu un tilpumu.
- Ja dzinēja kods nav zināms: raksti tikai to, kas attiecas uz visām šī modeļa versijām ar šo degvielu un jaudu; engineCodeGuess - visticamākais kods vai tukšs, ja nav pārliecības.
- Nekādu EUR summu, avotu nosaukumu, nobraukuma skaitļu no konkrētā auto, pasūtījuma datu. Bez vārda «eksperts». Tikai īsā defise «-».`;

/** Zināšanu bāze (+ AI tikai trūkstošajam) -> problēmu rindas; saglabā pie ātrā vērtējuma. */
export async function generateQuickEvalProblems(
  peekId: string,
  opts: { allowAi: boolean; engineCode?: string | null } = { allowAi: true },
): Promise<QuickEvalProblemsState | null> {
  const peek = await getListingPeekById(peekId);
  if (!peek) return null;
  let doc = await readQuickEval(peek.id);
  if (!doc) return null;
  if (opts.engineCode !== undefined) {
    const code = s(opts.engineCode).toUpperCase().slice(0, 14);
    doc = (await updateQuickEval(peek.id, (d) => ({ ...d, summary: { ...d.summary, engineCodeManual: code || undefined } }))) ?? doc;
  }
  const facts = quickEvalVehicleFacts(doc, peek.listingUrl);
  const missing = problemsMissing({ engineCode: facts.engineCode, makeModel: facts.makeModel });
  const at = new Date().toISOString();

  let kbLines: QuickEvalProblemLine[] = [];
  let kbText = "";
  try {
    const kdoc = await readKnowledgeItemsDoc();
    const aggregates = knowledgeAggregates(facts.fp);
    if (aggregates.length) {
      const { approved, rejected } = itemsForAiContext(kdoc, aggregates);
      kbLines = problemsFromKnowledge(approved.map((i) => ({ aggregate: i.aggregate, claim: i.claim, seenCount: i.seenCount })));
      kbText = formatKnowledgeItemsForAi(approved, rejected);
    }
  } catch (err) {
    console.warn(LOG, "knowledge read failed", err instanceof Error ? err.message : "unknown");
  }

  let lines = kbLines;
  let engineCodeGuess = "";
  let error = "";
  // Sludinājums (bezmaksas ss.lv lasīšana): kārba / piedziņa identitātes joslai + AI kontekstam.
  let listingText = "";
  let listingSpecs: QuickEvalListingSpecs = {};
  if (peek.listingUrl) {
    const snap = await Promise.race([
      fetchListingAiSnapshot(peek.listingUrl).catch(() => null),
      new Promise<null>((r) => setTimeout(() => r(null), 8_000)),
    ]);
    if (snap) {
      listingText = formatListingAiSnapshotForAi(snap).slice(0, 1_500);
      listingSpecs = listingSpecsFromOptions(snap.options ?? []);
    }
  }
  if (opts.allowAi && facts.makeModel && problemsNeedAi(kbLines) && hasAnyAdminAiProviderKey()) {
    try {
      const packs = selectAggregateCasePacks(facts.fp, { maxPacks: 2 });
      const packText = formatAggregateCasePacksForAi(packs).slice(0, PACK_CTX_MAX_CHARS);
      const userPrompt = [
        `Auto: ${facts.label || facts.makeModel}`,
        `Dzinēja kods: ${facts.engineCode || "nav zināms"}`,
        formatVehicleFingerprintLabel(facts.fp),
        "",
        listingText ? `Sludinājuma dati (kārba, piedziņa, dzinējs):\n${listingText}\n` : "",
        kbLines.length ? `Jau ir no zināšanu bāzes (nedublē): ${kbLines.map((l) => `${QUICK_EVAL_PROBLEM_NODE_LABEL[l.node]}: ${l.text}`).join(" | ")}` : "",
        kbText ? `\n${kbText}` : "",
        packText ? `\n### PROVIN zināšanu paka (iekšēja, EUR summas klientam nelieto)\n${packText}` : "",
      ]
        .filter(Boolean)
        .join("\n");
      const raw = await adminGenerateJsonText({ modelTier: "gemini-flash", systemInstruction: PROBLEMS_SYSTEM, userPrompt, temperature: 0.2, maxTokens: 900 });
      const parsed = parseProblemsAiPayload(raw);
      if (parsed) {
        // Dzinēja kods nezināms: AI rindas ir minējums par visām šī modeļa versijām - atzīmē kā «iespējams».
        const ai = facts.engineCode
          ? parsed.lines
          : parsed.lines.map((l) => (/^iespējam/i.test(l.text) ? l : { ...l, text: shortenProblemText(`Iespējams: ${l.text.charAt(0).toLowerCase()}${l.text.slice(1)}`) }));
        lines = mergeProblemLines(kbLines, ai);
        engineCodeGuess = facts.engineCode ? "" : parsed.engineCodeGuess;
      } else error = "AI atbilde nav lasāma";
    } catch (err) {
      error = "AI neatbildēja";
      console.warn(LOG, "ai problems failed", err instanceof Error ? err.message.slice(0, 160) : "unknown");
    }
  }

  const state: QuickEvalProblemsState = {
    at,
    lines,
    missing,
    ...(facts.engineCode ? { engineCode: facts.engineCode } : {}),
    ...(engineCodeGuess ? { engineCodeGuess } : {}),
    ...(facts.label ? { vehicleLabel: facts.label } : {}),
    ...(Object.keys(listingSpecs).length ? { listingSpecs } : {}),
    ...(error && !lines.length ? { error } : {}),
  };
  await updateQuickEval(peek.id, (d) => ({
    ...d,
    summary: {
      ...d.summary,
      problems: state,
      ...(peek.listingUrl ? { listingSpecs: { specs: { ...(d.summary?.listingSpecs?.specs ?? {}), ...listingSpecs }, triedAt: new Date().toISOString() } } : {}),
    },
  }));
  return state;
}

async function loadLibrary(): Promise<ListingPeekLibrary> {
  return buildListingPeekLibrary(await readMessageTemplatesDoc({ fresh: true }).catch(() => null));
}

function phraseBank(lib: ListingPeekLibrary): string {
  return lib.topics.map((t) => `${t.title}: ${t.phrases.map((p) => p.text).join(" / ")}`).join("\n");
}

const COMMENT_SYSTEM = `Tu raksti PROVIN.LV īsu komentāru klientam par auto sludinājumu (ātrais vērtējums), latviski.
- Mērķis: dot SIGNĀLUS un vispārēju komentāru, neko tieši nepasakot, lai klients būtu motivēts pasūtīt padziļinātu pārbaudi.
- 2-4 teikumi, viena rindkopa, bez uzrunas («Sveiki» jau ir e-pastā), bez saraksta, bez markdown.
- AIZLIEGTS: konkrēti km, datumi, gadi, summas, cenas, avotu vai datubāzu nosaukumi, portālu nosaukumi, «pirkt / nepirkt» verdikts vai ieteikums nepirkt, vārds «eksperts».
- Raksti netieši: «nobraukuma vēsturē ir neatbilstības», «vēsturē ir ieraksti, kas prasa uzmanību», «šim modelim ir zināmas tehniskas nianses».
- Tikai galvenais: nekādu dzinēja vai ātrumkārbas skaidrojumu, mezglu uzskaitījuma vai apkopes padomu. Kopā ne vairāk kā 500 zīmes.
- Nelieto vārdu «saime» (raksti «paaudze» vai «dzinējs»), «kaite», «injektori».
- Drīksti izmantot esošās PROVIN sagataves vārds vārdā. Piedāvājuma teikumu NERAKSTI - to pievieno sistēma.
- Tikai īsā defise «-». Atbildi tikai ar JSON: {"comment": "..."}.`;

/**
 * Komentārs automātiski pēc avotu ielases: tikai neatbildētam vērtējumam bez sava teksta un tikai tad, ja CSDD atbildēja.
 * Klientam neko nesūta. Bez AI atslēgas neko nesaglabā - lapa tāpat rāda tekstu no signāliem.
 */
export async function autoQuickEvalComment(peekId: string): Promise<"saved" | "skipped"> {
  const [peek, doc] = await Promise.all([getListingPeekById(peekId), readQuickEval(peekId)]);
  if (!peek || !doc || peek.commentSentAt || peek.status === "completed" || peek.status === "rejected") return "skipped";
  if (doc.summary?.listingRemoved || quickEvalDraft(peek, doc.summary?.comment) || !hasAnyAdminAiProviderKey()) return "skipped";
  const b = quickEvalBasics({ peek, doc, listingUrl: canonicalizeListingUrl(peek.listingUrl), now: Date.now() });
  const sources = quickEvalSources(b.cards, withoutRecalls(b.v4.rows));
  if (quickEvalCsddFailed(sources.data, sources.empty)) return "skipped";
  const points = distinctMileagePoints(b.points);
  const problems = doc.summary?.problems?.lines ?? [];
  const ltab = buildQuickEvalLtabView({ mark: doc.ltab?.mark ?? null, rows: b.input?.blocks.ltab.rows ?? [], certificateClaims: b.input?.blocks.ltab.certificate?.claims ?? [] });
  const auto = buildAutoSignals({ drops: detectMileageDrops(points), ltab, flags: withoutRecallFlags(dropBrandLevelSafetyGateFlags(doc.auto?.flags ?? [], b.v4.rows)), problems, noReadings: points.length === 0 });
  await generateQuickEvalClientComment(peekId, { signals: mergeSignals(auto, doc.summary?.signals), offer: doc.summary?.offer ?? "audits", problems, hasInspections: b.hasInspections, keepManual: true });
  return "saved";
}

/** AI melnraksts no atzīmētajiem signāliem; izeja iziet cauri aizsargam, tad pievieno piedāvājumu. */
export async function generateQuickEvalClientComment(
  peekId: string,
  input: { signals: readonly QuickEvalSignal[]; offer: QuickEvalOffer; problems: readonly QuickEvalProblemLine[]; hasInspections?: boolean; /** Automātika: kamēr AI raksta, operators varēja sākt savu tekstu - to nepārraksta. */ keepManual?: boolean },
): Promise<{ text: string; source: "ai" | "template" }> {
  const on = input.signals.filter((x) => x.checked);
  const lib = await loadLibrary();
  let text = "";
  let source: "ai" | "template" = "template";
  if (hasAnyAdminAiProviderKey()) {
    try {
      const userPrompt = [
        "Atzīmētie signāli (iekšēji; klientam tikai netieši, bez skaitļiem un avotiem):",
        ...(on.length ? on.map((x) => `- ${x.title}${x.text ? ` (${x.text})` : ""}`) : ["- nav būtisku signālu"]),
        "",
        input.problems.length
          ? `Modeļa tehniskie mezgli ar zināmām kaitēm: ${[...new Set(input.problems.map((p) => QUICK_EVAL_PROBLEM_NODE_LABEL[p.node].toLowerCase()))].join(", ")}`
          : "",
        "",
        "Esošās PROVIN sagataves:",
        phraseBank(lib),
      ].join("\n");
      const raw = await adminGenerateJsonText({ modelTier: "gemini-flash", systemInstruction: COMMENT_SYSTEM, userPrompt, temperature: 0.3, maxTokens: 700 });
      let candidate = "";
      try {
        const m = /\{[\s\S]*\}/.exec(String(raw));
        candidate = m ? String((JSON.parse(m[0]) as { comment?: unknown }).comment ?? "") : String(raw);
      } catch {
        candidate = String(raw);
      }
      text = sanitizeQuickEvalClientComment(candidate, libraryApprovedTexts(lib));
      if (text) source = "ai";
    } catch (err) {
      console.warn(LOG, "ai comment failed", err instanceof Error ? err.message.slice(0, 160) : "unknown");
    }
  }
  text = composeAnswer(text || draftCommentBody(on, (id) => libraryPhraseText(lib, id), { inspections: input.hasInspections }), input.offer, lib);
  await updateQuickEval(peekId, (d) => ({
    ...d,
    summary: input.keepManual && d.summary?.comment?.source === "manual" ? d.summary : { ...d.summary, offer: input.offer, comment: { text, at: new Date().toISOString(), source } },
  }));
  return { text, source };
}
