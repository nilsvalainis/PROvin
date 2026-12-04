/**
 * Izsoļu portālu arhīva (cc_vin) bojājuma / negadījuma apraksts klientam.
 *
 * 01.12 (Nils): laika joslā izlīda neapstrādāts ieraksts «Negadījums: date: 2026-09-01T00:00:00.000000Z;
 * currency: EUR; value: 5068; text: Total Repair (estimate) cost; country: LV; odometer: 0» (VIN WBY31AW070FZ00137).
 * Jauns parsētājs (lib/checkcar-report-data.ts) šādu tekstu vairs neveido; šeit - tulkojums un vecā (jau saglabātā)
 * teksta sakārtošana nolasīšanas brīdī, prod datus nemainot.
 *
 * Tīras funkcijas, bez importiem.
 */

/** Avota angliskais bojājuma teksts -> latviski (nezināmais paliek oriģinālā). */
const DAMAGE_TEXT_LV: [RegExp, string][] = [
  [/^total\s+repair\s*\(\s*estimate\s*\)\s*cost$/i, "Remonta tāme"],
  [/^total\s+repair\s+cost$/i, "Remonta izmaksas"],
  [/^repair\s*\(\s*estimate\s*\)\s*cost$/i, "Remonta tāme"],
  [/^repair\s+estimate$/i, "Remonta tāme"],
  [/^(accident|damage|incident)$/i, ""],
];

export function ccVinDamageTextLv(raw: string): string {
  const t = raw.replace(/\s+/g, " ").trim();
  if (!t || /^[-–—]+$/.test(t) || /^(n\/?a|null|undefined|unknown)$/i.test(t)) return "";
  for (const [re, lv] of DAMAGE_TEXT_LV) if (re.test(t)) return lv;
  return t;
}

/**
 * Remonta tāme / remonta izmaksas (CheckCar «Total Repair (estimate) cost» u.c.)?
 * 02.12 (Nils, A): remonta tāmju EUR summas klienta bojājumu tabulā NErāda - tās paliek avotu komentāros adminā
 * (CLAUDE.md 4.2). Notikums pats paliek (izsoļu arhīva bojājumu tabulā / laika joslā bez summas).
 */
export function isCcVinRepairEstimateText(description: string): boolean {
  const t = description.replace(/\s+/g, " ").trim();
  if (!t) return false;
  return (
    /remonta\s+(tāme|izmaksas)/i.test(t) ||
    /repair\s*(\(\s*estimate\s*\)\s*)?(cost|estimate)/i.test(t) ||
    /\b(estimated?\s+repair|repair\s+estimate)/i.test(t) ||
    /reparatur(kosten|kalkulation)|kostenvoranschlag/i.test(t)
  );
}

/** „5068” / „5,068” / „5.068,50” -> 5068 (vesels skaitlis) vai null. */
export function ccVinDamageAmountNumber(raw: string): number | null {
  const digits = raw.replace(/[^\d.,]/g, "");
  if (!digits) return null;
  const n = Number(digits.replace(/[.,](?=\d{3}(\D|$))/g, "").replace(",", "."));
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
}

function grouped(n: number): string {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

/** Summa kā teksta parserī: „5 068 EUR”. */
export function ccVinDamageAmountDisplay(value: string, currency: string): string {
  const n = ccVinDamageAmountNumber(value);
  if (n == null) return "";
  return `${grouped(n)} ${(currency.trim() || "EUR").toUpperCase()}`;
}

const KNOWN_KEYS = new Set([
  "date",
  "sort_date",
  "country",
  "location",
  "place",
  "currency",
  "value",
  "amount",
  "cost",
  "text",
  "description",
  "title",
  "odometer",
  "mileage",
  "meter",
  "metric",
]);

/** Vecais saglabātais „Negadījums: date: …; currency: EUR; value: 5068; …” teksts? */
export function isRawCcVinDamageDescription(description: string): boolean {
  return /^(Negadījums|Bojājums)\s*:\s*[a-z_]+\s*:/i.test(description.trim()) && /;\s*[a-z_]+\s*:/i.test(description);
}

/**
 * Vecais „atslēga: vērtība” teksts -> {apraksts, summa, valsts kods}. Summa NEtiek rakstīta aprakstā
 * (tā iet savā laukā - vienotajā negadījumu tabulā), nobraukums 0 netiek rādīts.
 */
export function repairRawCcVinDamageDescription(description: string): {
  description: string;
  amount: string;
  country: string;
} | null {
  if (!isRawCcVinDamageDescription(description)) return null;
  const m = /^(Negadījums|Bojājums)\s*:\s*([\s\S]*)$/i.exec(description.trim());
  if (!m) return null;
  const label = m[1]!;
  const fields = new Map<string, string>();
  const unknown: string[] = [];
  for (const part of m[2]!.split(/;\s*/)) {
    const kv = /^([A-Za-z_]+)\s*:\s*([\s\S]*)$/.exec(part.trim());
    if (!kv) {
      if (part.trim()) unknown.push(part.trim());
      continue;
    }
    const key = kv[1]!.toLowerCase();
    if (KNOWN_KEYS.has(key)) fields.set(key, kv[2]!.trim());
    else if (kv[2]!.trim()) unknown.push(`${kv[1]}: ${kv[2]!.trim()}`);
  }
  const text = ccVinDamageTextLv(fields.get("text") ?? fields.get("description") ?? fields.get("title") ?? "");
  const odoDigits = (fields.get("odometer") ?? fields.get("mileage") ?? "").replace(/[^\d]/g, "");
  const odo = odoDigits && Number(odoDigits) > 0 ? `nobraukums ${grouped(Number(odoDigits))} km` : "";
  const amount = ccVinDamageAmountDisplay(fields.get("value") ?? fields.get("amount") ?? fields.get("cost") ?? "", fields.get("currency") ?? "");
  return {
    description: [label, text, odo, ...unknown].filter(Boolean).join(" · "),
    amount,
    country: fields.get("country") ?? fields.get("location") ?? "",
  };
}
