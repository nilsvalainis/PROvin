// Nobraukuma (Läbisõit) ieraksti no mnt.ee detaļu lapas. Tīras funkcijas (bez pārlūka) - testi: mileage.test.mjs.
//
// Nobraukums drīkst nākt TIKAI no Läbisõit grafika (jqPlot labisoitPanel) vai Läbisõit tabulas
// (kolonnas Kuupäev + Läbisõit). Nekad no LIIKLUSKINDLUSTUSE (OCTA - polises nr. «LK292948313»),
// asīm, toimingiem vai citām tabulām.

/** Virs šī km ieraksts nav ticams (piem. dokumenta nr.), tiek ignorēts. */
export const MAX_ODOMETER_KM = 2_000_000;

const clean = (s) => String(s ?? "").replace(/\s+/g, " ").trim();

function isoDate(v) {
  const s = clean(v);
  const m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(s);
  if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  return "";
}

/** «14063», «14 063», «14 063 km» -> 14063. Šūna ar burtiem pirms cipariem (dokumenta nr.) -> NaN. */
function kmFromCell(v) {
  const s = clean(v).replace(/ /g, " ");
  const m = /^(\d[\d .]*)\s*(km)?$/i.exec(s);
  if (!m) return NaN;
  return Number(m[1].replace(/[ .]/g, ""));
}

/** Kolonnu indeksi Läbisõit tabulai vai null, ja tabula nav nobraukuma tabula. */
export function labisoitColumns(headers) {
  const h = (headers || []).map((x) => clean(x).toLowerCase());
  const km = h.findIndex((x) => /^l(ä|a)bis(õ|o)it/.test(x));
  const date = h.findIndex((x) => /^kuup(ä|a)ev/.test(x));
  return km >= 0 && date >= 0 ? { date, km } : null;
}

export function mileageFromTables(tables) {
  const out = [];
  for (const t of tables || []) {
    const cols = labisoitColumns(t?.headers);
    if (!cols) continue;
    for (const r of t.rows || []) {
      const date = isoDate(r[cols.date]);
      const km = kmFromCell(r[cols.km]);
      if (date && Number.isFinite(km)) out.push({ date, odometerKm: km });
    }
  }
  return out;
}

// Fallback: jqPlot data array in the original detail HTML, e.g. data:[[[1636934400000,15],[...]]]
export function mileageFromHtml(html) {
  const out = [];
  const i = String(html || "").search(/labisoitPanel[_:]linear/);
  if (i < 0) return out;
  const seg = html.slice(i, i + 20000);
  for (const m of seg.matchAll(/\[\s*"?(\d{13}|\d{4}-\d{2}-\d{2})"?\s*,\s*(\d{1,7})(?:\s*,[^\]]*)?\]/g)) {
    const d = /^\d{13}$/.test(m[1]) ? new Date(Number(m[1])).toISOString().slice(0, 10) : m[1];
    out.push({ date: d, odometerKm: Number(m[2]) });
  }
  return out;
}

/** Sanity: tikai 0..2 000 000 km; dublikāti (datums + km) vienreiz. */
export function sanitizeMileage(rows) {
  const seen = new Set();
  const out = [];
  for (const r of rows || []) {
    const km = Number(r?.odometerKm);
    if (!r?.date || !Number.isFinite(km) || km < 0 || km > MAX_ODOMETER_KM) continue;
    const k = `${r.date}|${km}`;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push({ ...r, odometerKm: km });
  }
  return out;
}

/** Grafiks (ja ir) + Läbisõit tabula + HTML fallback, pēc tam sanity filtrs. */
export function resolveMileage(detail, detailDocBody = "") {
  const chart = Array.isArray(detail?.mileage) ? detail.mileage : [];
  const table = mileageFromTables(detail?.tables);
  let rows = [...chart, ...table];
  if (!rows.length && detailDocBody) rows = mileageFromHtml(detailDocBody);
  return sanitizeMileage(rows);
}
