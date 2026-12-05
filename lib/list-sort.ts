/**
 * Kopīga admin sarakstu kārtošana: ISO laiki, LV teksts, skaitļi, stabila id sekundāre.
 */

export function compareIdsAsc(idA: string, idB: string): number {
  return idA.localeCompare(idB);
}

/** ISO / Date virkne pēc Unix ms; nederīgiem - 0, tad leksikogrāfiski. */
export function compareIsoDateTime(isoA: string, isoB: string, direction: "asc" | "desc"): number {
  const ta = Date.parse(isoA);
  const tb = Date.parse(isoB);
  const aMs = Number.isFinite(ta) ? ta : 0;
  const bMs = Number.isFinite(tb) ? tb : 0;
  if (aMs !== bMs) return direction === "asc" ? aMs - bMs : bMs - aMs;
  if (isoA === isoB) return 0;
  return direction === "asc" ? isoA.localeCompare(isoB) : isoB.localeCompare(isoA);
}

export function compareIsoDateTimeWithId(
  isoA: string,
  isoB: string,
  idA: string,
  idB: string,
  direction: "asc" | "desc",
): number {
  return compareIsoDateTime(isoA, isoB, direction) || compareIdsAsc(idA, idB);
}

export function compareLocaleLv(textA: string, textB: string): number {
  return textA.localeCompare(textB, "lv", { sensitivity: "base" });
}

export function compareLocaleLvWithId(textA: string, textB: string, idA: string, idB: string): number {
  return compareLocaleLv(textA, textB) || compareIdsAsc(idA, idB);
}

/**
 * Skaitliska kārtošana; `NaN` / bez galvenā kritērija var būt saraksta beigās (`nullsLast`).
 */
export function compareFiniteNumber(
  na: number,
  nb: number,
  direction: "asc" | "desc",
  nullsLast = true,
): number {
  const aOk = Number.isFinite(na);
  const bOk = Number.isFinite(nb);
  if (!aOk && !bOk) return 0;
  if (!aOk) return nullsLast ? 1 : -1;
  if (!bOk) return nullsLast ? -1 : 1;
  return direction === "asc" ? na - nb : nb - na;
}

/** `YYYY-MM-DD` - leksikogrāfiski sakrīt ar hronoloģiju. */
export function compareYmdDate(ymdA: string, ymdB: string, direction: "asc" | "desc"): number {
  if (!ymdA && !ymdB) return 0;
  if (!ymdA) return 1;
  if (!ymdB) return -1;
  const c = ymdA.localeCompare(ymdB);
  if (c === 0) return 0;
  return direction === "asc" ? c : -c;
}

/** Pavadzīmju nr. u.tml. ar ciparu kā skaitli (`P10` pēc `P9`). */
export function compareLocaleLvNumeric(textA: string, textB: string, direction: "asc" | "desc"): number {
  const c = textA.localeCompare(textB, "lv", { numeric: true, sensitivity: "base" });
  if (c === 0) return 0;
  return direction === "asc" ? c : -c;
}