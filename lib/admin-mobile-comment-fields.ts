/**
 * Telefona pasūtījuma skats «Komentāri» (Nils 09.12, makets 6A): visu avotu komentāru lauki vienā vietā.
 * Tikai skats virs esošā stāvokļa: nekāds jauns datu modelis - katrs lauks lasa un raksta to pašu avota bloka
 * lauku, ko izmanto esošais avota bloks (`updateSourceBlock`), tāpēc autosave un saglabāšana nemainās.
 */
import { adminRichHtmlToPlainText } from "@/lib/admin-rich-comment-html";
import type { AiSourceCommentBlockKey, AiSourceCommentTargetField } from "@/lib/admin-source-comment-blocks";
import {
  SOURCE_BLOCK_LABELS,
  SOURCE_BLOCK_PHONE_LABELS,
  citiAvotiSectionLabel,
  type SourceBlockKey,
  type WorkspaceSourceBlocks,
} from "@/lib/admin-source-blocks";
import { citiSectionPdfBlock } from "@/lib/pdf-field-toggles-apply";
import type { PdfVisibilitySettings } from "@/lib/pdf-visibility";

export type MobileCommentView = "dati" | "komentari" | "kopsavilkumi";

export const MOBILE_COMMENT_VIEWS: readonly { id: MobileCommentView; label: string }[] = [
  { id: "dati", label: "Dati" },
  { id: "komentari", label: "Komentāri" },
  { id: "kopsavilkumi", label: "Kopsavilkumi" },
];

/** PDF slēdzis: viss bloks (`pdfVisibility[key]`) vai atsevišķs lauks (`pdfVisibility.fields[key]`). */
export type MobileCommentPdf =
  | { kind: "block"; key: keyof PdfVisibilitySettings }
  | { kind: "field"; key: string }
  | null;

export type MobileCommentField = {
  id: string;
  title: string;
  /** Pašreizējais teksts (HTML) - tas pats, ko rāda esošais avota bloks. */
  value: string;
  setValue: (html: string) => void;
  pdf: MobileCommentPdf;
  /** Esošā ✨ ģenerēšana (`aiCommentSlot`) šim laukam. */
  ai?: { key: AiSourceCommentBlockKey; citiIndex?: number; targetField: AiSourceCommentTargetField };
};

export type MobileUpdateSourceBlock = (key: SourceBlockKey, block: WorkspaceSourceBlocks[SourceBlockKey]) => void;

export function mobileCommentFilled(value: string | null | undefined): boolean {
  return adminRichHtmlToPlainText(value ?? "").trim().length > 0;
}

export function mobileCommentCounts(fields: readonly Pick<MobileCommentField, "value">[]): { filled: number; total: number } {
  return { filled: fields.filter((f) => mobileCommentFilled(f.value)).length, total: fields.length };
}

export function mobileCommentCounterLabel(c: { filled: number; total: number }): string {
  return `${c.filled} no ${c.total} aizpildīti`;
}

/** Avoti ar savu bloka līmeņa PDF slēdzi (kā esošajā blokā); pārējie lieto lauka slēdzi `<bloks>:comments`. */
const FIELD_LEVEL_PDF_BLOCKS: ReadonlySet<SourceBlockKey> = new Set<SourceBlockKey>([
  "csdd",
  "autodna",
  "carvertical",
  "carfax",
  "cc_vin",
  "tirgus",
]);

function sourceTitle(key: SourceBlockKey): string {
  return SOURCE_BLOCK_PHONE_LABELS[key] ?? SOURCE_BLOCK_LABELS[key];
}

function blockPdf(key: SourceBlockKey): MobileCommentPdf {
  if (key === "listing_analysis" || key === "tirgus") return { kind: "field", key: "tirgus:comments" };
  if (FIELD_LEVEL_PDF_BLOCKS.has(key)) return { kind: "field", key: `${key}:comments` };
  return { kind: "block", key: key as keyof PdfVisibilitySettings };
}

/** Avotu komentāru lauki esošā avotu bloku sarakstā (kārtība kā adminā: dati, negadījumi, valstu reģistri, citi). */
export function buildMobileSourceCommentFields(
  blocks: WorkspaceSourceBlocks,
  update: MobileUpdateSourceBlock,
): MobileCommentField[] {
  const out: MobileCommentField[] = [];
  const plain = (key: SourceBlockKey, title = sourceTitle(key)) => {
    const block = blocks[key] as unknown as { comments?: string };
    out.push({
      id: key,
      title,
      value: block.comments ?? "",
      setValue: (html) => update(key, { ...block, comments: html } as unknown as WorkspaceSourceBlocks[SourceBlockKey]),
      pdf: blockPdf(key),
      ai: { key: key as AiSourceCommentBlockKey, targetField: "comments" },
    });
  };
  plain("csdd");
  plain("ltab");
  plain("autodna");
  plain("carvertical");
  plain("carfax");

  const ar = blocks.auto_records;
  out.push({
    id: "auto_records",
    title: sourceTitle("auto_records"),
    value: ar.comments ?? "",
    setValue: (html) => update("auto_records", { ...ar, comments: html }),
    pdf: { kind: "field", key: "auto_records:comments" },
    ai: { key: "auto_records", targetField: "comments" },
  });
  out.push({
    id: "auto_records:serviceHistoryNotes",
    title: "Dīlera dati - servisa vēsture",
    value: ar.serviceHistoryNotes ?? "",
    setValue: (html) => update("auto_records", { ...ar, serviceHistoryNotes: html }),
    pdf: { kind: "field", key: "auto_records:serviceHistoryNotes" },
    ai: { key: "auto_records", targetField: "serviceHistoryNotes" },
  });
  out.push({
    id: "auto_records:oilChangeIntervalNotes",
    title: "Dīlera dati - eļļas maiņas intervāls",
    value: ar.oilChangeIntervalNotes ?? "",
    setValue: (html) => update("auto_records", { ...ar, oilChangeIntervalNotes: html }),
    pdf: { kind: "block", key: "autoRecordsOilInterval" },
    ai: { key: "auto_records", targetField: "oilChangeIntervalNotes" },
  });

  for (const key of ["tjekbil", "finnik", "mnt_ee", "lkf_ee", "carinfo", "traficom_fi"] as const) plain(key);
  plain("cc_vin");
  plain("asv");
  plain("tirgus");

  const citi = blocks.citi_avoti;
  citi.sections.forEach((section, i) => {
    out.push({
      id: `citi_avoti:${i}`,
      title: citiAvotiSectionLabel(section, i, citi.sections.length),
      value: section.comments ?? "",
      setValue: (html) =>
        update("citi_avoti", {
          ...citi,
          sections: citi.sections.map((s, j) => (j === i ? { ...s, comments: html } : s)),
        }),
      pdf: { kind: "field", key: `${citiSectionPdfBlock(section, i)}:comments` },
      ai: { key: "citi_avoti", citiIndex: i, targetField: "comments" },
    });
  });
  return out;
}

/** Avotu komentāru lauki, kas ir kopā ar šo skatu pamestiem (nav rediģējami esošajā UI). */
export const MOBILE_COMMENT_SKIPPED_SOURCES: readonly string[] = [
  "oneauto (komentāra lauka UI nav; dati iet caur dīlera datu bloku)",
];
