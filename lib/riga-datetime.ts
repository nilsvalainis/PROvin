export const RIGA_TIME_ZONE = "Europe/Riga" as const;

/** Kalendārā diena `YYYY-MM-DD` (Europe/Riga). Serverī neizmantot `toISOString().slice(0, 10)`. */
export function rigaYmd(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: RIGA_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** Gads rēķinu numerācijai un citiem Rīgas kalendāra griezumiem. */
export function rigaYear(now: Date = new Date()): number {
  return Number(rigaYmd(now).slice(0, 4));
}

export function rigaYearFromUnixSec(sec: number): number {
  return rigaYear(new Date(sec * 1000));
}

/** Rēķina datums LV: `04.12.2026.` (ar punktu beigās). */
export function formatRigaInvoiceDateDot(date: Date): string {
  const parts = new Intl.DateTimeFormat("lv-LV", {
    timeZone: RIGA_TIME_ZONE,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("day")}.${get("month")}.${get("year")}.`;
}

/**
 * Saglabātais laiks (ISO ar Z, UTC) admin skatos: `DD.MM.GGGG HH:MM` Europe/Riga.
 * FABLE 25.10: vairākās vietās rādīja `iso.slice(0, 16)` - UTC laiks (2-3 h agrāk) un ISO formā.
 */
export function formatRigaIsoShort(iso: string | null | undefined): string {
  const raw = (iso ?? "").trim();
  const t = Date.parse(raw);
  if (!raw || !Number.isFinite(t)) return raw.slice(0, 16).replace("T", " ");
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: RIGA_TIME_ZONE,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(t));
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("day")}.${get("month")}.${get("year")} ${get("hour")}:${get("minute")}`;
}
