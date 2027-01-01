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
import { answerHasOwnText, composeAnswer } from "@/lib/listing-peek-answer";
import { buildListingPeekLibrary, libraryApprovedTexts, libraryPhraseText, type ListingPeekLibrary } from "@/lib/listing-peek-library";
import { getListingPeekById, listListingPeeks } from "@/lib/listing-peek-store";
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
import { withoutRecallFlags } from "@/lib/quick-eval-compact";
import { quickEvalBasics, quickEvalCommentTask, quickEvalHasCsdd } from "@/lib/quick-eval-view";
import { quickEvalVehicleName, ssListingMakeModel } from "@/lib/quick-eval-v4";
import { quickEvalContextFacts } from "@/lib/quick-eval-context";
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
  listingSpecsNeedRefresh,
  listingSpecsFromOptions,
  listingYearFromUrl,
  mergeProblemLines,
  parseProblemsAiPayload,
  problemsFromKnowledge,
  problemsMissing,
  problemsNeedAi,
  ensureRequiredSignals,
  QUICK_EVAL_COMMENT_VERSION,
  signalsForAiPrompt,
  strictAutoComment,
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
  const name = quickEvalVehicleName({ csdd: blocks.csdd, rows: doc.vinScan?.indicators ?? [], listingUrl });
  const makeModel = name.from === "make" ? (ssListingMakeModel(listingUrl)?.make ?? "") : name.title;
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
        lines = mergeProblemLines(kbLines, parsed.lines);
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
- Mērķis: dot SIGNĀLUS un mājienus par TO KONKRĒTO auto, neko tieši nepasakot, lai klients būtu motivēts pasūtīt padziļinātu pārbaudi.
- Raksti par dotajiem konkrētā auto signāliem (2-3 svarīgākie, dotajā secībā), katru pārfrāzē savā teikumā. Modeļa vājās vietas drīkst pieminēt TIKAI kā pēdējo teikumu un tikai ja tas ir dots; nekad tās neliec pirmajā vietā.
- 2-4 teikumi, viena rindkopa, bez uzrunas («Sveiki» jau ir e-pastā), bez saraksta, bez markdown.
- AIZLIEGTS: km, datumi, gadi, dienu skaits, summas, cenas, procenti, jebkādi skaitļi; valstu un pilsētu nosaukumi; avotu, datubāzu vai portālu nosaukumi; «pirkt / nepirkt» verdikts; vārds «eksperts»; ražotāja atsaukumi.
- Neapgalvo krāpšanu vai nobraukuma korekciju. «Noņemts no uzskaites» nav «eksportēts». Par cenas kritumu nerunā, tikai «vērts pajautāt pārdevējam, kāpēc auto tik ilgi ir pārdošanā».
- Neapgalvo, ka kaut kā trūkst, ja tas vienkārši nav ielasīts; raksti «publiski pieejamā informācija ir nepilnīga».
- Nelieto vispārīgu «šim modelim ir zināmi tehniskie riski» kā galveno domu. Nelieto vārdu «saime», «kaite», «injektori». Nekādu dzinēja vai ātrumkārbas skaidrojumu, apkopes padomu. Kopā ne vairāk kā 500 zīmes.
- Drīksti izmantot esošās PROVIN sagataves vārds vārdā. Piedāvājuma teikumu NERAKSTI - to pievieno sistēma.
- Tikai īsā defise «-». Atbildi tikai ar JSON: {"comment": "..."}.`;

/**
 * Komentārs automātiski pēc avotu ielases (arī bez CSDD): raksta no tā, kas ir. Kad rakstīt, nosaka `quickEvalCommentTask` -
 * cilvēka tekstu nekad nepārraksta. Klientam neko nesūta. Ja AI neatbild vai nav atslēgas - teikumi no signāliem.
 */
export async function autoQuickEvalComment(peekId: string, now = Date.now()): Promise<"saved" | "skipped"> {
  const [peek, doc] = await Promise.all([getListingPeekById(peekId), readQuickEval(peekId)]);
  if (!peek || !doc) return "skipped";
  const listingUrl = canonicalizeListingUrl(peek.listingUrl);
  const b = quickEvalBasics({ peek, doc, listingUrl, now });
  if (quickEvalCommentTask({ peek, doc, basics: b, library: await loadLibrary(), hasAi: hasAnyAdminAiProviderKey(), now }) !== "due") return "skipped";
  const mark = { at: new Date(now).toISOString(), csdd: quickEvalHasCsdd(b), tries: (doc.summary?.commentAuto?.tries ?? 0) + 1, v: QUICK_EVAL_COMMENT_VERSION };
  // Jauna versija ir jauns uzdevums - mēģinājumus skaita no sākuma.
  if ((doc.summary?.commentAuto?.v ?? 1) < QUICK_EVAL_COMMENT_VERSION) mark.tries = 1;
  // Jauni CSDD dati ir jauns uzdevums - mēģinājumus skaita no sākuma.
  if (mark.csdd && doc.summary?.commentAuto?.csdd === false) mark.tries = 1;
  await updateQuickEval(peekId, (d) => ({ ...d, summary: { ...d.summary, commentAuto: mark } }));
  const points = distinctMileagePoints(b.points);
  const problems = doc.summary?.problems?.lines ?? [];
  const ltab = buildQuickEvalLtabView({ mark: doc.ltab?.mark ?? null, rows: b.input?.blocks.ltab.rows ?? [], certificateClaims: b.input?.blocks.ltab.certificate?.claims ?? [] });
  const auto = buildAutoSignals({ drops: detectMileageDrops(points), ltab, flags: withoutRecallFlags(dropBrandLevelSafetyGateFlags(doc.auto?.flags ?? [], b.v4.rows)), problems, noReadings: points.length === 0, context: quickEvalContextFacts({ rows: b.v4.rows, points, tirgus: doc.sourceBlocks.tirgus, ccVinCount: doc.ccVin?.count ?? null, hasCsdd: Boolean(b.v4.csdd) }) });
  await generateQuickEvalClientComment(peekId, {
    vehicle: quickEvalVehicleFacts(doc, listingUrl).makeModel,
    signals: mergeSignals(auto, doc.summary?.signals),
    offer: doc.summary?.offer ?? "audits",
    problems,
    hasInspections: b.hasInspections,
    auto: { ...mark, replaces: doc.summary?.comment?.at },
  });
  return "saved";
}

const SWEEP_MAX_AGE_MS = 14 * 24 * 60 * 60_000;

/**
 * Cron (dealer-data-sweep): gaidošajiem vērtējumiem bez komentāra to uzraksta fonā, lai tas ir jau pirms atvēršanas
 * (arī tiem, kas ienāca pirms 01.01.2027). Lasa reizi 15 min un raksta ne vairāk kā divus vienā reizē.
 */
export async function sweepQuickEvalComments(now = Date.now(), max = 2): Promise<{ checked: number; saved: number }> {
  if (new Date(now).getUTCMinutes() % 15 >= 5) return { checked: 0, saved: 0 };
  const waiting = (await listListingPeeks(200).catch(() => []))
    .filter((p) => (p.status === "new" || p.status === "in_progress") && !p.commentSentAt && now - Date.parse(p.createdAt) < SWEEP_MAX_AGE_MS)
    .slice(0, 20);
  let checked = 0;
  let saved = 0;
  for (const p of waiting) {
    if (saved >= max) break;
    checked += 1;
    const r = await autoQuickEvalComment(p.id, now).catch((err) => (console.warn(LOG, "auto comment failed", err instanceof Error ? err.message.slice(0, 160) : "unknown"), "skipped" as const));
    if (r === "saved") saved += 1;
  }
  return { checked, saved };
}

/** AI melnraksts no atzīmētajiem signāliem; izeja iziet cauri aizsargam, tad pievieno piedāvājumu. */
export async function generateQuickEvalClientComment(
  peekId: string,
  input: { /** Marka un modelis - tas pats nosaukums, ko rāda galvene. */ vehicle?: string; signals: readonly QuickEvalSignal[]; offer: QuickEvalOffer; problems: readonly QuickEvalProblemLine[]; hasInspections?: boolean; /** Automātika: `replaces` - kuru tekstu drīkst aizstāt; kamēr AI raksta, operators varēja sākt savu. */ auto?: { at: string; csdd: boolean; tries: number; v?: number; replaces?: string } },
): Promise<{ text: string; source: "ai" | "template" }> {
  const on = input.signals.filter((x) => x.checked);
  const hints = signalsForAiPrompt(input.signals);
  const lib = await loadLibrary();
  let text = "";
  let source: "ai" | "template" = "template";
  if (hasAnyAdminAiProviderKey()) {
    try {
      const userPrompt = [
        ...(input.vehicle ? [`Auto (iekšēji, tekstā nemin): ${input.vehicle}`] : []),
        "Konkrētā auto signāli (dotajā secībā; klientam tikai netieši, bez skaitļiem, valstīm un avotiem):",
        ...(hints.specific.length ? hints.specific.map((x) => `- ${x}`) : ["- nav būtisku signālu"]),
        "",
        hints.technical && input.problems.length
          ? `Pēdējam teikumam (nav obligāti, tikai īsi): modelim ir zināmas nianses - ${[...new Set(input.problems.map((p) => QUICK_EVAL_PROBLEM_NODE_LABEL[p.node].toLowerCase()))].join(", ")}`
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
      text = strictAutoComment(candidate, libraryApprovedTexts(lib));
      if (text) {
        source = "ai";
        text = ensureRequiredSignals(text, input.signals);
      }
    } catch (err) {
      console.warn(LOG, "ai comment failed", err instanceof Error ? err.message.slice(0, 160) : "unknown");
    }
  }
  text = composeAnswer(text || draftCommentBody(on, (id) => libraryPhraseText(lib, id), { inspections: input.hasInspections }), input.offer, lib);
  const auto = input.auto;
  await updateQuickEval(peekId, (d) => {
    const now = d.summary?.comment;
    if (auto && now && now.at !== auto.replaces && answerHasOwnText(now.text, lib)) return d;
    const at = new Date().toISOString();
    return { ...d, summary: { ...d.summary, offer: input.offer, comment: { text, at, source }, ...(auto ? { commentAuto: { at, csdd: auto.csdd, tries: auto.tries, v: QUICK_EVAL_COMMENT_VERSION } } : {}) } };
  });
  return { text, source };
}
