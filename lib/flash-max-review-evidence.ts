/**
 * FLASH MAX noslēguma pārbaudes avotu dati (01.12, A8/A11).
 *
 * Līdz šim noslēguma pārbaude redzēja tikai kanonisko faktu lapu (sludinājuma apraksts apgriezts līdz 280
 * zīmēm, aprīkojuma nav vispār) - tāpēc stikla lūku no aprīkojuma datiem tā nosauca par „nepamatotu”.
 * Šeit: visi ielasītie avoti bez AI komentāriem (CSDD reģistrācija, sludinājuma teksts, dīlera / ONEAUTO
 * aprīkojums, CarVertical / AutoDNA / CARFAX, reģistri) + jau aizpildītie citu lauku komentāri atsevišķi
 * (tie NAV fakti - tikai pretrunu meklēšanai).
 */
import {
  aiSourceBlockLabel,
  mergeSourceBlocksWithDefaults,
  type WorkspaceSourceBlocks,
} from "@/lib/admin-source-blocks";
import {
  sourceBlockCommentsPlain,
  sourceBlockPlainTextExcludingComments,
  type AiSourceCommentBlockKey,
} from "@/lib/admin-source-comment-blocks";
import { adminRichHtmlToPlainText } from "@/lib/admin-rich-comment-html";
import { compactVendorPdfTextForAi } from "@/lib/vendor-pdf-text-compact";

/**
 * Avotu daļas griesti (rakstzīmes). 03.12: 40k -> 56k, jo AutoDNA / CarVertical PDF teksts (pēc šablona
 * izmešanas) netika līdz notikumu datiem («Atrašanās vieta Jelgava» bija 5 242. zīmē, griesti 5 000).
 */
export const FLASH_MAX_REVIEW_SOURCES_MAX_CHARS = 56_000;
/** Citu lauku komentāru griesti. */
export const FLASH_MAX_REVIEW_OTHER_COMMENTS_MAX_CHARS = 10_000;

/** Avoti, kuru AI kontekstā ir vendor PDF teksts - no tā izmet šablonu (galvenes, noteikumus, skaidrojumus). */
const VENDOR_PDF_TEXT_KEYS = new Set<AiSourceCommentBlockKey>(["autodna", "carvertical", "carfax", "citi_avoti"]);

/** Secība = prioritāte (ja griesti beidzas, pēdējie tiek apgriezti pirmie). */
const SOURCE_ORDER: Array<{ key: AiSourceCommentBlockKey; max: number }> = [
  { key: "csdd", max: 5_000 },
  { key: "auto_records", max: 8_000 },
  { key: "oneauto", max: 6_000 },
  { key: "carvertical", max: 14_000 },
  { key: "autodna", max: 9_000 },
  { key: "carfax", max: 6_000 },
  { key: "cc_vin", max: 3_000 },
  { key: "asv", max: 3_000 },
  { key: "tirgus", max: 3_000 },
  { key: "ltab", max: 3_000 },
  { key: "tjekbil", max: 2_500 },
  { key: "finnik", max: 2_500 },
  { key: "mnt_ee", max: 2_500 },
  { key: "lkf_ee", max: 2_500 },
  { key: "carinfo", max: 2_500 },
  { key: "traficom_fi", max: 2_500 },
  { key: "citi_avoti", max: 4_000 },
];

const LISTING_MAX_CHARS = 8_000;

function clip(text: string, max: number): string {
  const t = text.trim();
  return t.length > max ? `${t.slice(0, max)}…` : t;
}

function plain(htmlOrText: string): string {
  return /<[a-z][\s\S]*>/i.test(htmlOrText) ? adminRichHtmlToPlainText(htmlOrText) : htmlOrText;
}

/**
 * Avotu dati noslēguma pārbaudei: sludinājuma teksts (pilns līdz griestiem) + katra avota dati bez AI komentāriem.
 * Tukši avoti netiek minēti (lai modelis no „nav datu” rindām neizdomā valstis).
 */
export function buildFlashMaxReviewSourceEvidence(sourceBlocks: WorkspaceSourceBlocks | null | undefined): string {
  if (!sourceBlocks) return "";
  const blocks = mergeSourceBlocksWithDefaults(sourceBlocks);
  const parts: string[] = [];
  let total = 0;
  const add = (label: string, text: string, max: number) => {
    const room = FLASH_MAX_REVIEW_SOURCES_MAX_CHARS - total;
    if (room <= 200) return;
    const body = clip(text, Math.min(max, room));
    if (!body) return;
    total += body.length;
    parts.push(`### ${label}\n${body}`);
  };

  const paste = (blocks.listing_analysis.listingPasteRaw ?? "").trim();
  if (paste) add("Sludinājuma teksts (pārdevēja apraksts, aprīkojuma saraksts)", paste, LISTING_MAX_CHARS);

  for (const { key, max } of SOURCE_ORDER) {
    let text = "";
    try {
      text = sourceBlockPlainTextExcludingComments(key, blocks);
    } catch {
      text = "";
    }
    if (VENDOR_PDF_TEXT_KEYS.has(key)) text = compactVendorPdfTextForAi(text);
    if (text.trim()) add(aiSourceBlockLabel(key, blocks), text, max);
  }
  return parts.join("\n\n");
}

/**
 * Jau aizpildītie avotu komentāru lauki (ne šajā FLASH MAX palaišanā pārbaudāmie). Tie nav fakti - tikai
 * konteksts pretrunu meklēšanai. `excludeKeys` - lauki, kas jau ir pārbaudāmo sarakstā.
 */
export function buildFlashMaxReviewOtherComments(
  sourceBlocks: WorkspaceSourceBlocks | null | undefined,
  excludeKeys: ReadonlySet<string> = new Set(),
): string {
  if (!sourceBlocks) return "";
  const blocks = mergeSourceBlocksWithDefaults(sourceBlocks);
  const parts: string[] = [];
  let total = 0;
  for (const { key } of SOURCE_ORDER) {
    if (excludeKeys.has(key)) continue;
    let text = "";
    try {
      text = plain(sourceBlockCommentsPlain(key, blocks) ?? "").trim();
    } catch {
      text = "";
    }
    if (!text) continue;
    const room = FLASH_MAX_REVIEW_OTHER_COMMENTS_MAX_CHARS - total;
    if (room <= 200) break;
    const body = clip(text, Math.min(2_500, room));
    total += body.length;
    parts.push(`### ${aiSourceBlockLabel(key, blocks)} - komentārs\n${body}`);
  }
  return parts.join("\n\n");
}
