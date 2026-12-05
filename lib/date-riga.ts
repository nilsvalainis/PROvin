/**
 * Kalendāra datumi un admin `datetime-local` vērtības Europe/Riga kontekstā.
 * Glabāšanas formātu nemaina - tikai aprēķins un ievades normalizācija.
 */

import { rigaCalendarDayKey } from "@/lib/admin-riga-calendar";
import { lvDateToIso } from "@/lib/csdd-paste-parse";
import { rigaLocalParts, rigaLocalToUtcIso } from "@/lib/iriss-offer-valid-until";

export { ADMIN_RIGA_TZ } from "@/lib/admin-riga-calendar";

/** Šodienas kalendārā diena Rīgā kā `YYYY-MM-DD`. */
export function rigaTodayYmd(nowOrMs: Date | number = Date.now()): string {
  const nowMs = typeof nowOrMs === "number" ? nowOrMs : nowOrMs.getTime();
  return rigaCalendarDayKey(nowMs);
}

/** ISO laika zīmogs vai ms → Rīgas kalendārā diena `YYYY-MM-DD`. */
export function rigaYmdFromInstant(isoOrMs: string | number): string {
  const ms = typeof isoOrMs === "number" ? isoOrMs : Date.parse(isoOrMs);
  if (!Number.isFinite(ms)) return "";
  return rigaCalendarDayKey(ms);
}

const YMD_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Vai `YYYY-MM-DD` ir reāla kalendāra diena (31.02. u.c. → false). */
export function isValidCalendarYmd(ymd: string): boolean {
  const m = YMD_RE.exec(ymd.trim());
  if (!m) return false;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1) return false;
  const probe = new Date(Date.UTC(year, month - 1, day));
  return probe.getUTCFullYear() === year && probe.getUTCMonth() === month - 1 && probe.getUTCDate() === day;
}

/**
 * `type=date` ievadei: pieņem ISO vai `DD.MM.GGGG`, atgriež `YYYY-MM-DD` vai "".
 * Nemaina glabāto vērtību - tikai attēlošanai / input `value`.
 */
export function normalizeCalendarDateForDateInput(raw: string | null | undefined): string {
  const t = (raw ?? "").trim();
  if (!t) return "";
  if (YMD_RE.test(t) && isValidCalendarYmd(t)) return t;
  const strictLv = lvDateToIso(t);
  if (strictLv && isValidCalendarYmd(strictLv)) return strictLv;
  const loose = t.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/);
  if (loose) {
    const iso = `${loose[3]}-${loose[2]!.padStart(2, "0")}-${loose[1]!.padStart(2, "0")}`;
    if (isValidCalendarYmd(iso)) return iso;
  }
  const isoPrefix = t.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoPrefix) {
    const iso = `${isoPrefix[1]}-${isoPrefix[2]}-${isoPrefix[3]}`;
    if (isValidCalendarYmd(iso)) return iso;
  }
  return "";
}

/** Unix s → `datetime-local` vērtība, interpretējot Rīgas sienas laiku. */
export function unixSecToRigaDatetimeLocalValue(unixSec: number): string {
  if (!Number.isFinite(unixSec)) return "";
  const parts = rigaLocalParts(unixSec * 1000);
  if (!parts) return "";
  return `${parts.ymd}T${parts.hm}`;
}

/** `datetime-local` vērtību interpretē kā Rīgas laiku → Unix s. */
export function rigaDatetimeLocalValueToUnixSec(value: string): number | null {
  const t = value.trim();
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})$/.exec(t);
  if (!m) return null;
  const r = rigaLocalToUtcIso(m[1]!, m[2]!);
  if (!r.ok) return null;
  return Math.floor(r.ms / 1000);
}