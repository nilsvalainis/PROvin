/**
 * FLASH MAX noslēguma pārbaude (Nils 19.11, plāna 6. solis): pēc visām FLASH MAX sadaļām viens
 * Claude Opus izsaukums pāri VISIEM šajā palaišanā ģenerētajiem komentāriem + kanoniskajai faktu lapai.
 *
 * Rezultāts ir ieteikumu saraksts pa laukiem ("bija / būs" + iemesls). Teksts NETIEK mainīts automātiski -
 * katru ieteikumu operators pieņem vai noraida pats.
 *
 * Šis fails ir kopīgs serverim un pārlūkam (bez server-only importiem).
 */

import { RECALL_TOPIC_RE } from "@/lib/recall-text-law";
import { UNTRUSTED_DATA_RULE, wrapUntrustedData } from "@/lib/ai-untrusted-data";
import { stripNegatedCountryMentions } from "@/lib/admin-ai-winter-salt-rust";
import { findPurchaseVerdictHits, textHasPurchaseVerdict } from "@/lib/provin-banned-vocabulary";
import { applyClientWordingReplacements, buildClientWordingPromptRules } from "@/lib/provin-client-wording";
import { codeProtectedSentencesIn, findingTouchesProtected } from "@/lib/code-protected-sentences";
import { COUNTRY_NEXT_STEP_TABLE, LV_UNREGISTERED_NEXT_STEP } from "@/lib/report-next-step-by-country";

/** Viens izsaukums: atbildes griesti (ieskaitot domāšanu). Opus 5.5: 20 $ / 1M izejas tokenu. */
export const FLASH_MAX_REVIEW_MAX_TOKENS = 8000;
/** Ne vairāk ieteikumu vienā pārbaudē - lai atbilde ietilpst griestos un operators tos izlasa. */
export const FLASH_MAX_REVIEW_MAX_FINDINGS = 12;
/** Ievades griesti (rakstzīmes): viens lauks un visi kopā. */
export const FLASH_MAX_REVIEW_FIELD_MAX_CHARS = 6000;
export const FLASH_MAX_REVIEW_TOTAL_MAX_CHARS = 48000;
export const FLASH_MAX_REVIEW_MAX_FIELDS = 40;

export type FlashMaxReviewField = {
  /** FLASH MAX palaišanas id (piem. "csdd", "dealer_oil", "citi_avoti:0", "summary"). */
  id: string;
  label: string;
  /** Lauka teksts (vienkāršs teksts, bez HTML). */
  text: string;
};

export type FlashMaxReviewKind =
  | "pretruna"
  | "fakts"
  | "nepamatots"
  | "risks"
  | "verdikts"
  | "valoda"
  | "atkartojums"
  /** 17.12 critic: Nila likums (deterministisks sargs vai AI critic). */
  | "likums"
  /** 17.12 critic: ieteikums nav izpildāms šajā situācijā (starpnieku ķēde u.c.). */
  | "situacija";

export const FLASH_MAX_REVIEW_KIND_LABEL: Record<FlashMaxReviewKind, string> = {
  pretruna: "Pretruna starp sadaļām",
  fakts: "Neatbilst faktiem",
  nepamatots: "Nepamatots apgalvojums",
  risks: "Trūkst tehniskā riska",
  verdikts: "Pirkuma verdikts (lēmumu pieņem klients)",
  valoda: "Valoda",
  atkartojums: "Atkārtojums",
  likums: "Nila likums",
  situacija: "Neizpildāms šajā situācijā",
};

export type FlashMaxReviewFinding = {
  id: string;
  fieldId: string;
  kind: FlashMaxReviewKind;
  /** Kāpēc (latviski, īsi). */
  reason: string;
  /** Precīzs fragments no lauka teksta, ko aizstāt. Tukšs - ieteikumu pievieno lauka beigās. */
  find: string;
  /** Ieteiktais teksts. */
  replace: string;
};

/** Ieteikums bez izmaiņas (`replace` = `find`): tikai brīdinājums, operators labo pats. Pieņemot teksts nemainās. */
export function isWarningOnlyFinding(f: Pick<FlashMaxReviewFinding, "find" | "replace">): boolean {
  return Boolean(f.find) && f.find === f.replace;
}

export type FlashMaxReviewState =
  | { status: "idle" }
  | { status: "running" }
  | { status: "done"; findings: FlashMaxReviewFinding[]; fieldLabels: Record<string, string> }
  | { status: "error"; error: string };

const KINDS = new Set<FlashMaxReviewKind>([
  "pretruna",
  "fakts",
  "nepamatots",
  "risks",
  "verdikts",
  "valoda",
  "atkartojums",
  "likums",
  "situacija",
]);

/** Veidi, kuriem drīkst ieteikt fragmentu izdzēst (tukšs `replace`) - 17.12 critic: liekais teikums prom. */
const DELETABLE_KINDS = new Set<FlashMaxReviewKind>(["atkartojums", "nepamatots", "likums", "situacija"]);

function str(v: unknown): string {
  return typeof v === "string" ? v : "";
}

/** Garās defises nekad (no-em-dash likums) - tikai īsā "-". */
export function normalizeFlashMaxReviewDashes(text: string): string {
  return text.replace(/\s*[\u2014\u2013]\s*/g, " - ");
}

/** Pieprasījuma lauki: tikai ar tekstu, apgriezti, bez dublikātiem. */
export function clipFlashMaxReviewFields(raw: unknown): FlashMaxReviewField[] {
  if (!Array.isArray(raw)) return [];
  const out: FlashMaxReviewField[] = [];
  const seen = new Set<string>();
  let total = 0;
  for (const item of raw) {
    if (out.length >= FLASH_MAX_REVIEW_MAX_FIELDS) break;
    if (!item || typeof item !== "object") continue;
    const r = item as Record<string, unknown>;
    const id = str(r.id).trim().slice(0, 80);
    const label = str(r.label).trim().slice(0, 160) || id;
    let text = str(r.text).trim().slice(0, FLASH_MAX_REVIEW_FIELD_MAX_CHARS);
    if (!id || !text || seen.has(id)) continue;
    const room = FLASH_MAX_REVIEW_TOTAL_MAX_CHARS - total;
    if (room <= 0) break;
    text = text.slice(0, room);
    total += text.length;
    seen.add(id);
    out.push({ id, label, text });
  }
  return out;
}

export const FLASH_MAX_FINAL_REVIEW_SYSTEM = `You are the FINAL cross-section reviewer of a PROVIN.LV used-car history report (digital, documentary audit only). Several AI agents have just written separate Latvian comment fields. You see ALL of them at once plus the CANONICAL FACTS sheet built from the order's source data.

FIND (only real problems, most important first):
1. "pretruna" - two fields contradict each other (km, dates, owner count, countries, accidents, verdicts).
2. "fakts" - a field contradicts the CANONICAL FACTS (numbers, dates, km, owners, countries, recorded events).
3. "nepamatots" - a claim with no basis in the facts or in other fields (invented service work, accidents, defects, rust, wrap film, physical inspection by PROVIN, warranties), or a wrong technical statement.
4. "risks" - a technical risk that is clearly visible in the data (e.g. odometer rollback / mileage warning, recorded damage, import history, overdue oil interval stated in facts) but NOT mentioned in the field where the client would expect it (normally the technical risks or summary field).
5. "verdikts" - a purchase decision in any field: telling the client to buy or not to buy, "we (do not) recommend purchasing", the words "slēdziens" / "verdikts". PROVIN gives recommendations (what to check in a service / in person); the client makes the decision. Replace with a neutral recommendation sentence built only from the facts already in that field. NOT a verdict (Nils 07.12 / 17.12): the summary's FIRST sentence is a code-generated conclusion of what the data shows («Izvērtējot pieejamos datus, būtiski šķēršļi automašīnas iegādei netika konstatēti…», «Datos būtiski trūkumi netika konstatēti…», «Datos ir punkti, kas jāpārbauda…», «Datos fiksēts nobraukuma samazinājums…») - never report it.
6. "valoda" - clear Latvian grammar errors, wrong terms that change meaning, and every word from the PROVIN VĀRDNĪCA below (that list is not a style preference - report it with the listed replacement). Do not report other style preferences.

PROTECTED SENTENCES (17.12): sentences listed under "PROTECTED SENTENCES" in the user prompt were inserted by code from deterministic tables (conclusion, the one next step from the country document table, mileage rate sentence, timing drive sentence, odometer anomaly text, dealer record sentences). NEVER report them, never put them in "find", never rewrite or delete them. Do not mark the country document table facts (e.g. Germany has no central mileage register - HU inspection reports and the service book come only from the previous owner or seller; Belgium Car-Pass) as "nepamatots".
PROVIN RULES (17.12) - do not "fix" text towards breaking them:
- summary: the conclusion is the FIRST paragraph; no closing «Kopsavilkums: …» line; exactly ONE next step (do not add CSDD number comparison or another country's document next to it); B2B summary has NO technical risk paragraph (do not report its absence as "risks"); no «pirms lēmuma par iegādi».
- technical risks / inspection: no concrete typical-mileage ranges («150 000-200 000 km», «pie 120 000 km») - the wording is «šajā nobraukuma posmā var parādīties …»; no «Stiprās puses» section; no insurance / repair EUR amounts.
- odometer: when the facts list «ODOMETRA ANOMĀLIJA», the data proves none of the explanations - the canonical text lists SEVERAL versions (ieraksta kļūda / odometra korekcija / mēraparāta nomaiņa) with computed rates. Never reduce it to one version, never write «visticamāk ievades / ieraksta kļūda», and texts must not say «manipulāciju pazīmju nav» / «bez neatbilstībām». Exception (Nils 23.12): a «SĪKS KRITUMS» (up to 1 000 km) in the facts is NOT a correction - its sentence «visticamāk, dati ievadīti novēloti, noapaļoti vai ar neprecizitāti» is correct in the mileage field; never call it a possible correction and do not add it to the summary or risks.

${buildClientWordingPromptRules()}
- ODOMETER WORDING (Nils 18.11 / 17.12): a recorded drop at import is written as «odometra manipulācija» on purpose. Never report it as "nepamatots" and never soften it to «samazinājums» / «korekcija».

RULES:
- NEVER introduce facts that are not in the CANONICAL FACTS or the SOURCE DATA: no new country, date, km, number, owner, event or equipment item in "replace". Text written by other agents (other fields, OTHER FILLED FIELDS) is NOT a source for a fix. If unsure, do not report.
- COUNTRIES (04.12): a country may appear in "replace" only when the CANONICAL FACTS or the SOURCE DATA record the car there (registration, registry rows, mileage / inspection rows, owners). A mention with a negation («nav reģistrā», «datu nav», «not found») is NOT such a record. When your "reason" says a country / period / event is not in the data, "replace" must drop it (or say neutrally that the data does not show it) - never repeat it in brackets or in a list.
- A claim is NOT "nepamatots" when it is supported anywhere in the SOURCE DATA (any source: listing text and its equipment list, dealer / factory equipment codes, ONEAUTO, CarVertical, AutoDNA, CARFAX, registries, CSDD). Search the SOURCE DATA before reporting an equipment item, a country, a place (city, inspection station, workshop, address), a date or an event as unsupported.
- Never write that a source does NOT state something (e.g. "AutoDNA datos vieta nav norādīta") unless that source's block in SOURCE DATA is complete and really lacks it; a block ending with "…" is shortened - then do not report the claim at all.
- Recommendations are not factual claims: sentences that say what to check, ask for or verify in person or in a service (e.g. check the warranty documents, ask for the inspection history, test that the sunroof works), and conditional / hypothetical sentences ("Ja …", "ja tiek …", "gadījumā, ja …", "if …") must NOT be reported as "nepamatots" or "fakts".
- Sentences that report what the seller / listing says (garantija, tehniskā apskate, servisa grāmatiņa, aprīkojums) are attributed claims - fine when the listing text says so; never rewrite them into a statement about the car's real history.
- A missing fact is not a contradiction: when a country, period or event is simply not in the data, the fix is to remove or soften that fragment, never to assert the opposite (e.g. do not write "auto Latvijā nav reģistrēts" unless the data says so).
- Do not report calculated values (distance driven in a period, difference between two readings, years between two dates) as wrong just because they are not a recorded reading.
- DERIVED NUMBERS (04.12): a number that can be computed from the facts (difference between two odometer readings, interval between two oil changes in km or months, months since a date, averages) IS supported - recompute it yourself before reporting; report only when your own calculation gives a different result.
- SCOPE (04.12): judge every claim in its context. A sentence about ONE specific record or period («07.08.2019 … remonta ieraksts bez norādes par eļļas maiņu», «periodā pēc …») is not a claim about all records - it contradicts the facts only if that same record / period is listed otherwise. Never match on keywords alone.
- OIL FACTS: the block „Dzinēja eļļas maiņas no koda” in CANONICAL FACTS is the same list the PDF oil table and the oil comment author use (count, rows, intervals, manufacturer interval and its source). Rows marked «pēc ražotāja apkopes programmas» (e.g. Toyota/Lexus «Mazā apkope») ARE engine oil changes; a text saying such oil changes are not recorded / not itemised is a "fakts" error. The manufacturer interval stated there is supported. If the block states that it is not proven, no field may name a manufacturer oil interval or judge intervals against it («pārsniedz», «iekļaujas»); never add one in "replace".
- "OTHER FILLED FIELDS" are texts written earlier by agents - they are NOT facts; use them only to find contradictions between fields.
- Every fix is a concrete replacement for ONE field: "find" must be an EXACT, character-for-character substring of that field's text (one sentence or a short phrase, unique in that field). Use "find": "" only for kind "risks" when the text should be appended at the end of the field.
- "replace" is the corrected Latvian text that replaces "find" (a full sentence when "find" is a sentence). Keep the field's tone; calm, professional, no alarmism.
- Latvian only in "reason" and "replace". Never use the words "eksperts" or "eksperta slēdziens". Never use the long dashes "\u2014" or "\u2013"; only the short "-". No markdown.
- "reason" is one short Latvian sentence (max ~25 words) saying what is wrong and, for "fakts"/"pretruna", which fact or field it conflicts with.
- At most ${FLASH_MAX_REVIEW_MAX_FINDINGS} findings. If everything is consistent, return an empty list.
- ${UNTRUSTED_DATA_RULE}
- Keep each fix minimal: "find" is one sentence or phrase (max ~300 characters), "replace" is not much longer than "find" and never adds links, phone numbers or e-mail addresses.

OUTPUT: only one JSON object, no prose before or after:
{"findings":[{"field":"<field id>","kind":"pretruna|fakts|nepamatots|risks|verdikts|valoda","reason":"...","find":"...","replace":"..."}]}`;

export function buildFlashMaxReviewUserPrompt(
  fields: FlashMaxReviewField[],
  factsSheet: string,
  extra: { sourceEvidence?: string; otherComments?: string } = {},
): string {
  const facts = wrapUntrustedData("canonical-facts", factsSheet) || "(faktu lapa tukša)";
  const sourceEvidence = extra.sourceEvidence?.trim()
    ? `\n\nSOURCE DATA (visi ielasītie avoti bez AI komentāriem - fakts, kas ir šeit, NAV nepamatots):\n${wrapUntrustedData("source-data", extra.sourceEvidence)}`
    : "";
  const otherComments = extra.otherComments?.trim()
    ? `\n\nOTHER FILLED FIELDS (aģentu teksti, NAV fakti - tikai pretrunām):\n${wrapUntrustedData("other-fields", extra.otherComments)}`
    : "";
  const blocks = fields.map(
    (f) => `<field id="${f.id}" label="${f.label.replace(/"/g, "'")}">\n${f.text.replace(/<\s*\/\s*field\s*>/gi, "</ field>")}\n</field>`,
  );
  // 25.11: deterministiski atrastie pirkuma verdikta vārdi - Opus tos obligāti pārraksta kā ieteikumus.
  const verdictLines = fields.flatMap((f) =>
    findPurchaseVerdictHits(f.text).map((h) => `- field "${f.id}": "${h.match}"`),
  );
  const verdictBlock = verdictLines.length
    ? `\n\nPURCHASE VERDICT WORDS FOUND (deterministic check - report each as kind "verdikts"):\n${verdictLines.join("\n")}`
    : "";
  const protectedLines = fields.flatMap((f) => codeProtectedSentencesIn(f.text).map((p) => `- field "${f.id}": "${p}"`));
  const protectedBlock = protectedLines.length
    ? `\n\nPROTECTED SENTENCES (inserted by code - NEVER report or change):\n${protectedLines.join("\n")}`
    : "";
  return `CANONICAL FACTS (avotu dati - vienīgā patiesība):\n${facts}\n\n${countryDocumentTableText()}${sourceEvidence}${otherComments}\n\nGENERATED FIELDS (${fields.length}):\n${blocks.join("\n\n")}${verdictBlock}${protectedBlock}\n\nReturn the JSON object now.`;
}

/** 17.12: valstu dokumentu tabula (tā pati, ko kopsavilkuma NĀKAMAIS SOLIS) - pārbaude to nesauc par nepamatotu. */
export function countryDocumentTableText(): string {
  const rows = [...Object.values(COUNTRY_NEXT_STEP_TABLE), LV_UNREGISTERED_NEXT_STEP].map(
    (e) => `- ${e.iso}: ${e.document} - ${e.issuer}${e.obtainableWithoutSeller ? "" : " (bez pārdevēja nav iegūstams)"}`,
  );
  return `COUNTRY DOCUMENT TABLE (PROVIN verificēta tabula - atbalstīts fakts):\n${rows.join("\n")}`;
}

/** Valstu saknes (LV) - labojums nedrīkst ienest valsti, kuras nav ne datos, ne laukos (01.12, A11 „Somija”). */
const COUNTRY_STEMS_LV = [
  "latvij", "lietuv", "igaunij", "somij", "zviedrij", "norvēģ", "dānij", "vācij", "nīderland", "holandē", "beļģij",
  "francij", "itālij", "spānij", "austrij", "šveic", "polij", "čehij", "slovākij", "ungārij", "rumānij",
  "lielbritānij", "anglij", "īrij", "luksemburg", "portugāl", "slovēnij", "horvātij", "bulgārij", "grieķij",
  "kanād", "japān", "krievij", "baltkrievij", "ukrain", "amerik",
] as const;

function countryStemsIn(text: string): Set<string> {
  const lower = text.toLowerCase();
  return new Set(COUNTRY_STEMS_LV.filter((stem) => lower.includes(stem)));
}

function reviewNumberTokens(s: string): string[] {
  return (s.replace(/(\d)[\s\u00a0](?=\d{3}\b)/g, "$1").match(/\d+(?:[.,]\d+)*/g) ?? []).filter((t) => t.length >= 2);
}

/** Hipotētisks teikums („Ja …”, „gadījumā, ja …”) - nav faktu apgalvojums (01.12). */
const CONDITIONAL_SENTENCE_RE =
  /^\s*(?:ja\b|gadījumā,?\s+ja\b)|(?:^|[,;:]\s*)ja\s+(?:tiek|ir|būtu|bija|pārdevējs|auto|automašīn|sludinājum)/iu;
/** Ieteikums, ko pārbaudīt / pieprasīt - nav apgalvojums par auto vēsturi. */
const ADVICE_SENTENCE_RE =
  /^\s*(?:ieteicams|iesakām|jāpārbauda|jāpārliecinās|jāpieprasa|jāpārskata|jāapskata|jānoskaidro|pārbaudiet|pārliecinieties|pieprasiet|lūdziet|noskaidrojiet|vērts\s+(?:pārbaudīt|pieprasīt)|klātienē\s+jā)/iu;

export function isConditionalSentence(text: string): boolean {
  return CONDITIONAL_SENTENCE_RE.test(text.trim());
}

export function isAdviceSentence(text: string): boolean {
  return ADVICE_SENTENCE_RE.test(text.trim());
}

/**
 * 01.12 (A11): labojums nedrīkst ienest jaunus faktus - valsti vai skaitli, kura nav ne fragmentā, ne
 * avotu datos / faktu lapā. 04.12 (A11): faktu labojumiem (`strict`) valsts der TIKAI no faktu lapas / avotu
 * datiem - ne no paša fragmenta un ne no citu aģentu laukiem («Latvijā vai Somijā … nav fiksēta» -> «(Latvija,
 * Somija)»). Valsts pieminējums ar noliegumu («Somijas reģistrā datu nav») nav pierādījums. Citu lauku teksti
 * (`fieldsText`) der tikai ne-faktu labojumiem (valoda, atkārtojums, verdikts).
 */
export function findingIntroducesNewFacts(
  finding: Pick<FlashMaxReviewFinding, "find" | "replace">,
  evidenceText: string,
  opts: { strict?: boolean; fieldsText?: string } = {},
): boolean {
  const evidence = stripNegatedCountryMentions(evidenceText);
  const loose = opts.strict ? "" : `${finding.find}\n${opts.fieldsText ?? ""}`;
  const knownCountries = countryStemsIn(`${loose}\n${evidence}`);
  for (const stem of countryStemsIn(finding.replace)) {
    if (!knownCountries.has(stem)) return true;
  }
  const knownNums = new Set(reviewNumberTokens(`${finding.find}\n${evidenceText}\n${opts.strict ? "" : (opts.fieldsText ?? "")}`));
  return reviewNumberTokens(finding.replace).some((t) => !knownNums.has(t));
}

/** Faktu labojumi - tiem jaunu faktu aizsardzība ir stingra (tikai faktu lapa + avotu dati). «pretruna» drīkst ņemt vērtību no otra lauka. */
const STRICT_FACT_KINDS = new Set<FlashMaxReviewKind>(["nepamatots", "fakts", "risks"]);

/** Izvelk pirmo JSON objektu no modeļa atbildes (arī ja tas ietīts ```json blokā). */
function extractJsonObject(raw: string): unknown {
  const text = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end <= start) throw new Error("final_review_invalid_json");
  try {
    return JSON.parse(text.slice(start, end + 1));
  } catch {
    throw new Error("final_review_invalid_json");
  }
}

/**
 * Modeļa atbilde -> drošs ieteikumu saraksts. Izmet ieteikumus nezināmiem laukiem, ar fragmentu,
 * kura laukā nav, ar "eksperts" vai bez izmaiņas. Nederīgs JSON -> kļūda.
 */
export function parseFlashMaxReviewResponse(
  raw: string,
  fields: FlashMaxReviewField[],
  opts: { evidenceText?: string } = {},
): FlashMaxReviewFinding[] {
  // Jaunu faktu aizsardzība tikai, ja izsaucējs dod avotu tekstu (noslēguma pārbaude); bez tā - kā līdz šim.
  const evidenceText = opts.evidenceText ?? null;
  const fieldsText = fields.map((f) => f.text).join("\n");
  const parsed = extractJsonObject(raw);
  const list = parsed && typeof parsed === "object" ? (parsed as { findings?: unknown }).findings : undefined;
  if (!Array.isArray(list)) throw new Error("final_review_invalid_json");
  const byId = new Map(fields.map((f) => [f.id, f]));
  const out: FlashMaxReviewFinding[] = [];
  for (const item of list) {
    if (out.length >= FLASH_MAX_REVIEW_MAX_FINDINGS) break;
    if (!item || typeof item !== "object") continue;
    const r = item as Record<string, unknown>;
    const field = byId.get(str(r.field).trim());
    if (!field) continue;
    const kindRaw = str(r.kind).trim().toLowerCase() as FlashMaxReviewKind;
    const kind: FlashMaxReviewKind = KINDS.has(kindRaw) ? kindRaw : "nepamatots";
    const find = str(r.find);
    const replace = applyClientWordingReplacements(normalizeFlashMaxReviewDashes(str(r.replace).trim()));
    const reason = normalizeFlashMaxReviewDashes(str(r.reason).trim()).slice(0, 400);
    // „atkartojums” drīkst izdzēst fragmentu (tukšs replace), citiem veidiem vajag aizvietojumu.
    if (!reason || (!replace && !DELETABLE_KINDS.has(kind))) continue;
    if (!replace && !find) continue;
    if (/ekspert/i.test(replace) || /ekspert/i.test(reason)) continue;
    // 25.11: labojums pats nedrīkst ienest pirkuma verdiktu.
    if (textHasPurchaseVerdict(replace)) continue;
    // 01.01.2027 (Nils): labojums nedrīkst ienest ražotāja atsaukumus (dīlera lauki - izņēmums).
    if (replace && !/^(?:auto_records|oneauto)/.test(field.id) && RECALL_TOPIC_RE.test(replace) && !RECALL_TOPIC_RE.test(find)) continue;
    if (find && !field.text.includes(find)) continue;
    // 17.12: koda ieliktos kanoniskos teikumus (secinājums, nākamais solis, tempi, sadales piedziņa, odometrs) nemaina.
    if (find && findingTouchesProtected(find, field.text)) continue;
    if (!find && kind !== "risks") continue;
    if (find && find.trim() === replace) continue;
    // 25.12 (Nils 18.11 likums): «odometra manipulācija» nemīkstina uz «samazinājums».
    if (kind === "nepamatots" && find && /manipulācij/iu.test(find) && !/manipulācij/iu.test(replace)) continue;
    // 01.12 (A11): ieteikumi / „Ja …” teikumi nav nepamatoti fakti; labojums neievieš jaunas valstis / skaitļus.
    if ((kind === "nepamatots" || kind === "fakts") && find && isConditionalSentence(find)) continue;
    if (kind === "nepamatots" && find && isAdviceSentence(find)) continue;
    if (
      evidenceText != null &&
      replace &&
      findingIntroducesNewFacts({ find, replace }, evidenceText, { strict: STRICT_FACT_KINDS.has(kind), fieldsText })
    ) {
      continue;
    }
    out.push({ id: `${field.id}#${out.length}`, fieldId: field.id, kind, reason, find, replace });
  }
  return out;
}

/**
 * Pieņemtā ieteikuma piemērošana lauka tekstam. Atgriež null, ja fragments laukā vairs nav
 * (operators to jau mainījis) - tad nekas netiek pārrakstīts.
 */
export function applyFlashMaxReviewFinding(text: string, finding: Pick<FlashMaxReviewFinding, "find" | "replace">): string | null {
  if (!finding.find) {
    const base = text.trimEnd();
    return base ? `${base}\n\n${finding.replace}` : finding.replace;
  }
  const at = text.indexOf(finding.find);
  if (at === -1) return null;
  return text.slice(0, at) + finding.replace + text.slice(at + finding.find.length);
}

export function formatFlashMaxReviewNotice(state: FlashMaxReviewState): string {
  if (state.status === "running") return "Noslēguma pārbaude (Opus)…";
  if (state.status === "error") return "Noslēguma pārbaude neizdevās - FLASH MAX teksti saglabāti.";
  if (state.status === "done") {
    const n = state.findings.length;
    if (n === 0) return "Pārbaudīts, iebildumu nav.";
    return `Noslēguma pārbaude: ${n} ${n === 1 ? "ieteikums" : "ieteikumi"} - pieņem vai noraidi.`;
  }
  return "";
}
