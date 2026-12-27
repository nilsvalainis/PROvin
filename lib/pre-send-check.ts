/**
 * Pārbaude pirms atskaites sūtīšanas (22.12.2026): «gatavs / nav gatavs» ar iemesliem vienuviet.
 *
 * Tīra funkcija. Tikai BRĪDINA - sūtīšanu nebloķē un nevienu tekstu nemaina. Satura likumus šeit neatkārto: tie ir
 * `checkPrePdfContradictions` / `pre-pdf-ai-lint` (riski un kopsavilkums, B2B lauki, «nav» bez datiem u.c.), pretrunas -
 * `source-consistency`, svaigums - `report-send-freshness`. Šeit tie sanāk kopā + pārbaudes, kuru citur nav.
 */
import { orderHasIncidentDataForAi, orderHasMileageDataForAi } from "@/lib/admin-ai-data-availability";
import {
  collectPrePdfClientTextFields,
  openErrorFactCheckFlags,
  type FactCheckFieldText,
} from "@/lib/admin-fact-check-client";
import {
  AI_SOURCE_COMMENT_BLOCK_KEYS,
  sourceBlockCommentsPlain,
  sourceBlockHasDataExcludingComments,
  type AiSourceCommentBlockKey,
} from "@/lib/admin-source-comment-blocks";
import { mergeSourceBlocksWithDefaults, SOURCE_BLOCK_LABELS, type WorkspaceSourceBlocks } from "@/lib/admin-source-blocks";
import {
  ADMIN_INCIDENTS_SUMMARY_LABEL,
  ADMIN_MILEAGE_HISTORY_COMMENT_LABEL,
  ADMIN_SUMMARY_SECTION_INSPECTION_HEADING,
  ADMIN_SUMMARY_SECTION_RISK_HEADING,
  ADMIN_SUMMARY_SECTION_SUMMARY_HEADING,
} from "@/lib/admin-workspace-field-labels";
import { adminRichHtmlToPlainText } from "@/lib/admin-rich-comment-html";
import { htmlTextStillLatvian } from "@/lib/client-report-html-residue";
import type { ClientReportLang } from "@/lib/client-report-i18n";
import { lintClientReportPdfHtml, type PdfLintRule } from "@/lib/client-report-pdf-lint";
import type { PdfVisibilitySettings } from "@/lib/pdf-visibility";
import { checkAiCommentLint } from "@/lib/pre-pdf-ai-lint";
import { checkPrePdfContradictions, type PrePdfContradictionInput } from "@/lib/pre-pdf-contradiction-check";
import { checkInternalNoteLeaks } from "@/lib/pre-pdf-internal-note-check";
import { isPreparedReportFresh, type ReportBasis, type ServerReportState } from "@/lib/report-send-freshness";
import { criticalSourceIssues, type SourceIssue } from "@/lib/source-consistency";
import type { FactCheckFlag } from "@/lib/unit-facts/types";

export type PreSendPdfKind = "audits" | "business" | "dealer" | "asv";

const KIND_LV: Record<PreSendPdfKind, string> = {
  audits: "PROVIN AUDITS",
  business: "PROVIN Business",
  dealer: "Dīlera dati",
  asv: "ASV vēsture",
};
const LANG_LV: Record<ClientReportLang, string> = { lv: "latviešu", en: "angļu", ru: "krievu", de: "vācu" };

/** Viens iemesls - tā pati forma, ko jau rāda pretrunu saraksts (`SourceIssueList`). */
export type PreSendReason = Pick<SourceIssue, "id" | "severity" | "title" | "values">;
export type PreSendResult = { ready: boolean; reasons: PreSendReason[] };

/** Gatavā PDF HTML pārbaudes rezultāts - iegūst, kad PDF izveidots (`checkPreparedReportHtml`). */
export type PreparedReportCheck = {
  lang: ClientReportLang;
  /** `false` - tulkošana (vai tās daļa) neizdevās. */
  translated: boolean;
  /** Latviešu teksti svešvalodas PDF. */
  residue: string[];
  lint: { rule: PdfLintRule; text: string }[];
};

/** Satura kļūdas, ko redz klients; izkārtojuma likumi paliek CI testam. */
const LINT_RULES_LV: Partial<Record<PdfLintRule, string>> = {
  placeholder: "Tukša vai sistēmas vērtība",
  "internal-note": "Iekšēja piezīme klienta PDF",
  "source-leak": "Starpnieka avota nosaukums",
  "unknown-country": "Nezināma valsts",
  "english-text": "Neiztulkots angļu teksts",
  untranslated: "Neiztulkota etiķete",
};

const LV_LOWER_WORD = /(?<!\p{L})\p{Ll}*[āčēģīķļņšūž]\p{Ll}*(?!\p{L})/u;
const LV_DIACRITIC = /[āčēģīķļņšūž]/iu;

function decodeEntities(s: string): string {
  return s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
}

/**
 * Latviešu teksts svešvalodas PDF. Īpašvārdi («Jānis Bērziņš», «SIA Rīgas Auto») un «(oriģināls)» citāti nav atlikums:
 * vajag latviešu vārdu ar mazo burtu vai zināmu latviešu vārdu.
 */
export function findLatvianResidue(html: string): string[] {
  const out = new Set<string>();
  for (const m of html.replace(/<(script|style|head)\b[^>]*>[\s\S]*?<\/\1>/gi, "").matchAll(/>([^<]+)</g)) {
    const t = decodeEntities(m[1]!).replace(/\s+/g, " ").trim();
    if (!t || !htmlTextStillLatvian(t) || /\(oriģināls\)/iu.test(t)) continue;
    if (LV_DIACRITIC.test(t) && !LV_LOWER_WORD.test(t) && !htmlTextStillLatvian(t.replace(/\p{L}*[āčēģīķļņšūž]\p{L}*/giu, " "))) continue;
    out.add(t);
  }
  return [...out];
}

export function checkPreparedReportHtml(input: { html: string; lang: ClientReportLang; translated: boolean }): PreparedReportCheck {
  // Iegultās bildes pārbaudei nevajag (vairāki MB).
  const html = input.html.replace(/data:[a-z]+\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=]+/gi, "data:,");
  return {
    lang: input.lang,
    translated: input.translated,
    residue: input.lang === "lv" ? [] : findLatvianResidue(html),
    lint: lintClientReportPdfHtml(html, input.lang)
      .filter((f) => LINT_RULES_LV[f.rule] && !(input.lang !== "lv" && f.rule === "untranslated"))
      .map((f) => ({ rule: f.rule, text: f.text })),
  };
}

export type PreSendCheckInput = {
  /** Ko sūta. */
  kind: PreSendPdfKind;
  lang: ClientReportLang;
  /** Pasūtījuma veids; `null` - nav zināms (manuāls pasūtījums bez produkta), tad veidu nesalīdzina. */
  orderKind: PreSendPdfKind | null;
  /** B2B partnera pasūtījums. */
  b2b: boolean;
  mini: boolean;
  /** Zināmā klienta / partnera valoda; `null` - nav zināma. */
  clientLang: ClientReportLang | null;
  visibility: PdfVisibilitySettings;
  texts: {
    tehniskoRiskuAnalize: string;
    iriss: string;
    apskatesPlāns: string;
    mileageComment: string;
    incidentsComment: string;
    sourceBlocks: WorkspaceSourceBlocks;
  };
  /** Tas pats ievads, ko lieto pārbaude pirms PDF (bez teksta laukiem - tos ņem no `texts`). */
  prePdf: Omit<PrePdfContradictionInput, "clientTextFields">;
  /** Kartīšu un signālu teksti (`collectPdfExtraFactCheckFields`). */
  extraFields?: readonly FactCheckFieldText[];
  sourceIssues: readonly SourceIssue[];
  /** Lauku faktu pārbaudes un tulkojuma karodziņi, kas jau ir panelī. */
  factFlags?: readonly FactCheckFlag[];
  /** Operatora lēmumi par brīdinājumiem («Nav pretruna»). */
  applyFeedback?: (flags: readonly FactCheckFlag[]) => FactCheckFlag[];
  dismissed?: readonly string[];
  /** Sagatavotais PDF; `null` - vēl nav (tad to veido sūtot, no jaunākajiem datiem). */
  pdf: { basis: ReportBasis | null; current: ServerReportState | null; check: PreparedReportCheck | null } | null;
};

const plain = (html: string | null | undefined) => adminRichHtmlToPlainText(html ?? "").trim();
const isolated = (kind: PreSendPdfKind) => kind === "dealer" || kind === "asv";

function blockPrinted(key: AiSourceCommentBlockKey, vis: PdfVisibilitySettings): boolean {
  return key === "tirgus" ? vis.sludinajums : vis[key] !== false;
}

/** Vai šis teksta lauks ir sūtāmajā PDF. */
function fieldPrinted(field: string, kind: PreSendPdfKind, vis: PdfVisibilitySettings): boolean {
  const block = field.split(/[:.]/)[0]!;
  if (field.startsWith("pdf:")) return true;
  if (kind === "dealer") return block === "auto_records";
  if (kind === "asv") return block === "asv";
  switch (block) {
    case "technical_risks":
      return vis.irissTechnicalRisks;
    case "inspection":
      return vis.irissInspection;
    case "summary":
      return vis.irissSummary;
    case "mileage":
      return vis.mileageComment;
    case "incidents":
      return vis.incidentsSummary;
    // Avotu salīdzinājums ir tikai adminam.
    case "sources_comparison":
      return false;
    default:
      return blockPrinted(block as AiSourceCommentBlockKey, vis);
  }
}

/** Avoti / kopējie lauki, par kuriem dati ir, bet teksts tukšs. */
function emptyFieldsWithData(input: PreSendCheckInput): { sources: string[]; main: string[] } {
  const { kind, visibility: vis, texts } = input;
  const blocks = mergeSourceBlocksWithDefaults(texts.sourceBlocks);
  /** Avota komentārs bieži apzināti tukšs (avots neko neatrada) - tikai informācija. */
  const sources: string[] = [];
  const main: string[] = [];
  for (const key of AI_SOURCE_COMMENT_BLOCK_KEYS) {
    if (kind === "dealer" && key !== "auto_records") continue;
    if (kind === "asv" && key !== "asv") continue;
    if (!isolated(kind) && !blockPrinted(key, vis)) continue;
    if (key === "citi_avoti") {
      blocks.citi_avoti.sections.forEach((s, i) => {
        const only = { ...blocks, citi_avoti: { ...blocks.citi_avoti, sections: [{ ...s, comments: "" }] } };
        if (!plain(s.comments) && sourceBlockHasDataExcludingComments(key, only)) sources.push(`${SOURCE_BLOCK_LABELS.citi_avoti} ${i + 1}`);
      });
      continue;
    }
    const ar = blocks.auto_records;
    const filled =
      plain(sourceBlockCommentsPlain(key, blocks)) ||
      (key === "auto_records" && (plain(ar.oilChangeIntervalNotes) || plain(ar.serviceHistoryNotes)));
    if (!filled && sourceBlockHasDataExcludingComments(key, blocks)) sources.push(SOURCE_BLOCK_LABELS[key]);
  }
  if (isolated(kind)) return { sources, main };
  if (vis.mileageComment && !plain(texts.mileageComment) && orderHasMileageDataForAi(blocks)) main.push(ADMIN_MILEAGE_HISTORY_COMMENT_LABEL);
  if (vis.incidentsSummary && !plain(texts.incidentsComment) && orderHasIncidentDataForAi(blocks)) main.push(ADMIN_INCIDENTS_SUMMARY_LABEL);
  const synthesis: [boolean, string, string][] = [
    [vis.irissTechnicalRisks && !input.b2b, texts.tehniskoRiskuAnalize, ADMIN_SUMMARY_SECTION_RISK_HEADING],
    [vis.irissInspection && !input.b2b, texts.apskatesPlāns, ADMIN_SUMMARY_SECTION_INSPECTION_HEADING],
    [vis.irissSummary, texts.iriss, ADMIN_SUMMARY_SECTION_SUMMARY_HEADING],
  ];
  for (const [on, text, label] of synthesis) if (on && !plain(text)) main.push(label);
  return { sources, main };
}

const short = (s: string, max = 200) => {
  const t = s.replace(/\s+/g, " ").trim();
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
};
/** Pirmie piemēri + «vēl N». */
const sample = (xs: readonly string[], n = 3) =>
  [...xs.slice(0, n).map((x) => `«${short(x, 80)}»`), ...(xs.length > n ? [`vēl ${xs.length - n}`] : [])].join(", ");

export function preSendCheck(input: PreSendCheckInput): PreSendResult {
  const reasons: PreSendReason[] = [];
  const add = (id: string, severity: PreSendReason["severity"], title: string, ...values: [source: string, value: string][]) =>
    reasons.push({ id, severity, title, values: values.map(([source, value]) => ({ source, value })) });
  const { kind, lang, visibility: vis, texts, pdf } = input;

  // 1. PDF svaigums.
  if (pdf?.basis && pdf.current && !isPreparedReportFresh(pdf.basis, pdf.current)) {
    add("pdf_stale", "critical", "PDF ir vecāks par pēdējiem labojumiem", ["Ko darīt", "sagatavo PDF vēlreiz"]);
  }

  // 2. Veids un redzamība pret pircēju.
  if (input.orderKind && kind !== input.orderKind && kind !== "asv") {
    add("kind_mismatch", "warn", "PDF veids atšķiras no pasūtījuma", ["Pasūtījums", KIND_LV[input.orderKind]], ["Sūta", KIND_LV[kind]]);
  }
  if (!isolated(kind)) {
    if (input.b2b && vis.payment) add("b2b_payment_visible", "critical", "Partnera PDF redzama maksājuma informācija", ["PDF", "sadaļa ar summu un maksājuma statusu"]);
    if (!input.b2b && !input.mini && vis.izvilkums !== true) {
      const hidden = (
        [
          [vis.irissTechnicalRisks, texts.tehniskoRiskuAnalize, ADMIN_SUMMARY_SECTION_RISK_HEADING],
          [vis.irissInspection, texts.apskatesPlāns, ADMIN_SUMMARY_SECTION_INSPECTION_HEADING],
          [vis.irissSummary, texts.iriss, ADMIN_SUMMARY_SECTION_SUMMARY_HEADING],
        ] as const
      ).filter(([on, text]) => !on && plain(text));
      if (hidden.length) add("private_hidden_fields", "warn", "Privātam pircējam aizpildīts lauks PDF ir izslēgts", ["Lauki", hidden.map((h) => h[2]).join(", ")]);
    }
  }

  // 3. Valoda un tulkojums.
  if (input.clientLang && input.clientLang !== lang && kind !== "asv") {
    add("client_lang", "warn", "Atskaites valoda nav klienta valoda", ["Klients", LANG_LV[input.clientLang]], ["Sūta", LANG_LV[lang]]);
  }
  const check = pdf?.check && pdf.check.lang === lang ? pdf.check : null;
  if (check && lang !== "lv") {
    if (!check.translated) add("translation_failed", "critical", "Tulkojums nav pilnīgs", ["PDF", "tulkošana neizdevās, daļa teksta ir latviski"]);
    if (check.residue.length) add("lv_residue", "warn", "Tulkotajā PDF palicis latviešu teksts", ["PDF", sample(check.residue)]);
  }
  for (const [rule, title] of Object.entries(LINT_RULES_LV) as [PdfLintRule, string][]) {
    const hits = [...new Set((check?.lint ?? []).filter((f) => f.rule === rule).map((f) => f.text))];
    if (hits.length) add(`lint_${rule}`, "warn", `${title} PDF`, ["PDF", sample(hits)]);
  }

  // 4. Avotiem ar datiem aizpildīti lauki.
  const empty = emptyFieldsWithData(input);
  if (empty.main.length) add("empty_fields", "warn", "Dati ir, bet lauks ir tukšs", ["Lauki", empty.main.join(", ")]);
  if (empty.sources.length) add("empty_source_comments", "info", "Avotam nav komentāra", ["Avoti", empty.sources.join(", ")]);

  // 5. Pretrunas starp avotiem: kritiskās pa vienai, pārējās vienā informatīvā rindā.
  reasons.push(...criticalSourceIssues(input.sourceIssues));
  const minor = input.sourceIssues.filter((i) => i.severity === "warn");
  if (minor.length) add("source_warnings", "info", `Citas pretrunas starp avotiem: ${minor.length}`, ["Punkti", [...new Set(minor.map((i) => i.title))].join(", ")]);

  // 6. Satura likumi (lints, B2B lauki, kopsavilkums bez riskiem, «nav» bez datiem) - tikai laukiem, kas ir šajā PDF.
  const fields = [
    ...collectPrePdfClientTextFields({ ...texts, sourcesComparisonComment: "" }),
    ...(input.extraFields ?? []),
  ].filter((f) => fieldPrinted(f.field, kind, vis));
  const prePdfFlags = isolated(kind)
    ? [...checkInternalNoteLeaks(fields), ...checkAiCommentLint(fields, { totalLossFound: false, timing: input.prePdf.timing, order: null })]
    : checkPrePdfContradictions({ ...input.prePdf, clientTextFields: fields });
  const feedback = input.applyFeedback ?? ((f: readonly FactCheckFlag[]) => [...f]);
  const seen = new Set<string>();
  const seenSentences = new Set<string>();
  for (const f of openErrorFactCheckFlags(feedback([...prePdfFlags, ...(input.factFlags ?? [])]), input.dismissed ?? [])) {
    const key = `${f.message}|${f.sentence}`;
    if (seen.has(key)) continue;
    seen.add(key);
    // Viens teikums - viens brīdinājums (negadījumu un bojājumu pārbaude ķer to pašu).
    const absence = f.kind === "no_accidents_claim" || f.kind === "no_damage_claim";
    if (absence && seenSentences.has(f.sentence)) continue;
    if (absence) seenSentences.add(f.sentence);
    add(`${f.id}:${seen.size}`, "warn", f.message, ["Teksts", short(f.sentence)]);
  }

  const order = { critical: 0, warn: 1, info: 2 } as const;
  reasons.sort((a, b) => order[a.severity] - order[b.severity]);
  return { ready: !reasons.some((r) => r.severity !== "info"), reasons };
}
