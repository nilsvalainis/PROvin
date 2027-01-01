/**
 * Nila lēmums (01.01.2027): ražotāja atsaukumus VIN SCAN vairs ne skenē, ne rāda - dati bija kļūdaini un ne par Eiropu.
 * Katalogā šo avotu vairs nav; te ir tikai vecie ID, lai agrāk saglabātie momentuzņēmumi, pasūtījumi un ātrie
 * vērtējumi neuzrādītu atsaukumus. Tīra loģika (klients + serveris), datus krātuvē nemaina.
 */
export const REMOVED_RECALL_SOURCE_IDS: ReadonlySet<string> = new Set([
  // Car-Pass publiskā lapa deva tikai Beļģijas atsaukumus (nobraukuma dokuments ir cits, maksas).
  "carpass",
  "nhtsa_recalls",
  "nhtsa_complaints",
  "eu_safety_gate",
  "recall_vw",
  "recall_bmw",
  "recall_mercedes",
  "recall_volvo",
  "recall_toyota",
  "recall_kia",
  "recall_skoda",
  "recall_audi",
  "recall_seat",
  "recall_stellantis",
  "recall_ford",
]);

/** Reģistri, kuru vecajā tekstā ir arī atsaukumu rindas: RDW «Atsaukums …», tjekbil «RAPEX / atsaukumu ieraksti: N.». */
const MIXED_SOURCE_IDS = new Set(["rdw", "tjekbil"]);
const MIXED_DETAIL_LINE_RE = /^(?:Atsaukums(?:\s|$)|RAPEX\s*\/\s*atsaukumu)/iu;
const MIXED_SUMMARY_BIT_RE = /(?:,\s*)?atvērts atsaukums/iu;

type RowLike = { id: string; summary?: string; detail?: string; flags?: unknown };

/** Viena rinda bez atsaukumiem; `null` - viss avots bija par atsaukumiem. Nemainītu rindu atdod to pašu objektu. */
export function vinScanRowWithoutRecalls<T extends RowLike>(row: T): T | null {
  if (REMOVED_RECALL_SOURCE_IDS.has(row.id)) return null;
  let out = row;
  if ("recalls" in out) {
    const rest = { ...out } as T & { recalls?: unknown };
    delete rest.recalls;
    out = rest;
  }
  if (out.flags && typeof out.flags === "object" && "recallCount" in out.flags) {
    const flags = { ...(out.flags as Record<string, unknown>) };
    delete flags.recallCount;
    out = { ...out, flags };
  }
  if (!MIXED_SOURCE_IDS.has(out.id)) return out;
  if (out.summary && MIXED_SUMMARY_BIT_RE.test(out.summary)) {
    out = { ...out, summary: out.summary.replace(MIXED_SUMMARY_BIT_RE, "").trim() };
  }
  if (out.detail) {
    const lines = out.detail.split("\n");
    const kept = lines.filter((line) => !MIXED_DETAIL_LINE_RE.test(line.trim()));
    if (kept.length !== lines.length) out = { ...out, detail: kept.join("\n") };
  }
  return out;
}

export function withoutVinScanRecalls<T extends RowLike>(rows: readonly T[]): T[] {
  return rows.flatMap((row) => {
    const clean = row && typeof row === "object" ? vinScanRowWithoutRecalls(row) : null;
    return clean ? [clean] : [];
  });
}

/** Agrāk saglabātie ātrā vērtējuma karogi «<avots>: atsaukumi N». */
export function isRecallFlagText(text: string): boolean {
  return /:\s*atsaukumi(?:\s+\d+)?$/iu.test(text.trim());
}
