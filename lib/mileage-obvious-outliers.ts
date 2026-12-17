/**
 * 11.12.2026 (dīlera dati, OneAuto): acīmredzami absurds nobraukuma rādījums (piem. 32 300 -> 2 512 712 -> 32 300 km).
 * Nav ×10 / viena cipara kļūda, tāpēc `analyzeUnifiedMileageAnomalies` to neķēra, un > 2 000 000 km rādījumu
 * `parseOdometerKm` vispār ignorē - dīlera vāka grafikā Y ass izstiepās līdz 3 200 tūkst. km.
 *
 * Princips: tas ir ievades kļūdas izlēcējs (ne odometra kritums, ne korekcija). Grafikā to nezīmē, sarakstā km nedrukā.
 * Tīra funkcija bez atkarībām.
 */

/** Izlēcējs ir vairāk nekā tik reižu lielāks par abiem tuvākajiem kaimiņiem. */
export const OBVIOUS_MILEAGE_OUTLIER_FACTOR = 3;
/** Min. absolūtā starpība pret kaimiņu (= `UNIFIED_MILEAGE_ANOMALY_MIN_DROP_KM`), lai mazi piegādes km netiktu atzīmēti. */
export const OBVIOUS_MILEAGE_OUTLIER_MIN_DIFF_KM = 1_000;
/**
 * Pēdējam rādījumam (nākamā nav): papildus ×3 pret iepriekšējo vajag nereālu tempu. Citādi jauna auto
 * 150 km (piegāde) -> 30 000 km (pēc gada) izskatītos pēc izlēcēja.
 */
export const OBVIOUS_MILEAGE_OUTLIER_LAST_MAX_KM_PER_DAY = 1_000;

const DAY_MS = 24 * 60 * 60 * 1000;
/** Skaidras ievades kļūdas kaimiņi ne tālāk par ~6 mēnešiem (Nils 17.12). */
const CLEAR_ERROR_NEIGHBOR_MS = 183 * DAY_MS;

export type ObviousOutlierPoint = {
  km: number;
  /** UTC ms; var nebūt (tad pēdējo rādījumu neatzīmē). */
  time?: number | null;
};

/**
 * Indeksi (ievades masīvā, kuram jābūt hronoloģiskā secībā), kuru rādījums ir acīmredzams izlēcējs:
 * - > 3× gan tuvākā iepriekšējā, gan tuvākā nākamā rādījuma, un neviens vēlāks rādījums to līmeni nesasniedz;
 * - pēdējais rādījums: > 3× iepriekšējā un temps no iepriekšējā > {@link OBVIOUS_MILEAGE_OUTLIER_LAST_MAX_KM_PER_DAY} km dienā.
 * Pirmo rādījumu (nav iepriekšējā) neatzīmē. Kaimiņi ir rādījumi, kas paši nav izlēcēji.
 */
export function findObviousMileageOutlierIndices(points: readonly ObviousOutlierPoint[]): Set<number> {
  const out = new Set<number>();
  const n = points.length;
  const f = OBVIOUS_MILEAGE_OUTLIER_FACTOR;
  const minDiff = OBVIOUS_MILEAGE_OUTLIER_MIN_DIFF_KM;
  for (let i = 1; i < n; i++) {
    const cur = points[i]!;
    if (!Number.isFinite(cur.km) || cur.km <= 0) continue;
    let p = i - 1;
    while (p >= 0 && out.has(p)) p--;
    if (p < 0) continue;
    const prev = points[p]!;
    if (!(cur.km > prev.km * f && cur.km - prev.km >= minDiff)) continue;
    const later = points.slice(i + 1);
    if (later.length === 0) {
      const t0 = prev.time;
      const t1 = cur.time;
      if (t0 == null || t1 == null || !Number.isFinite(t0) || !Number.isFinite(t1) || t1 < t0) continue;
      const days = Math.max(1, (t1 - t0) / DAY_MS);
      if ((cur.km - prev.km) / days > OBVIOUS_MILEAGE_OUTLIER_LAST_MAX_KM_PER_DAY) out.add(i);
      continue;
    }
    const next = later[0]!;
    if (!(cur.km > next.km * f && cur.km - next.km >= minDiff)) continue;
    if (later.some((x) => x.km >= cur.km)) continue;
    out.add(i);
  }
  return out;
}

/**
 * 17.12 (BMW X3 F25, dīlera «Piegāde» 03.04.2020 ar 0 km starp ~94 000 km rādījumiem): acīmredzami neiespējams
 * rādījums UZ LEJU. Grafikā līkne nokrita līdz 0, jo `parseOdometerKm` (< 100 km) to analīzē neredz.
 * Indeksi (hronoloģiskā secībā), kurus grafikā un «precīzo rādījumu» skaitā neņem:
 * - 0 km (vai ≤ 0), ja jau bijis lielāks rādījums (jauna auto 0 km kā PIRMAIS rādījums paliek);
 * - rādījums, kas ir > 3× mazāks par tuvāko iepriekšējo, starpība ≥ 1 000 km un pēc tā secība atgriežas iepriekšējā līmenī.
 */
export function findObviousLowMileageIndices(points: readonly ObviousOutlierPoint[]): Set<number> {
  const out = new Set<number>();
  const f = OBVIOUS_MILEAGE_OUTLIER_FACTOR;
  const minDiff = OBVIOUS_MILEAGE_OUTLIER_MIN_DIFF_KM;
  for (let i = 1; i < points.length; i++) {
    const cur = points[i]!;
    if (!Number.isFinite(cur.km)) continue;
    let p = i - 1;
    while (p >= 0 && out.has(p)) p--;
    if (p < 0) continue;
    const prev = points[p]!;
    if (cur.km <= 0) {
      if (prev.km > 0) out.add(i);
      continue;
    }
    if (!(cur.km * f < prev.km && prev.km - cur.km >= minDiff)) continue;
    // 17.12 (Nils): skaidra ievades kļūda tikai, ja kaimiņi tuvu (≤ 6 mēn.) - citādi tā ir anomālija un grafikā paliek.
    const back = points.slice(i + 1).find((x) => x.km >= prev.km * 0.9);
    if (!back) continue;
    const near = (a?: number | null, b?: number | null) =>
      a == null || b == null || !Number.isFinite(a) || !Number.isFinite(b) || Math.abs(b - a) <= CLEAR_ERROR_NEIGHBOR_MS;
    if (near(prev.time, cur.time) && near(cur.time, back.time)) out.add(i);
  }
  return out;
}
