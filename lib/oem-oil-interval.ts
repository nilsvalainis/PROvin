/**
 * Ražotāja eļļas intervāls šim auto, un krāsu skala pret to.
 *
 * LIKUMS (Nils 01.01.2027): intervālu nosauc un pret to vērtē TIKAI, ja tas pierādīts par šo auto (sk.
 * `resolveOilIntervalOemWithSource`). Markas / dzinēja saimes noklusējumu (BMW, VAG, Toyota) kodā vairs nav un nedrīkst būt.
 *
 * Zaļa: dīlera solis kilometros un laikā iekļaujas OEM (mainīgam: līdz augšējai robežai).
 * Sarkana: dīlera datos solis ir garāks par OEM km VAI mēnešiem. Tas nav apgalvojums,
 * ka eļļa nav mainīta: apkope varēja būt ārpus dīlera.
 * Pelēka tikai datu iztrūkumam. Bez OEM nav zaļa/sarkana.
 *
 * Pilsētas 10 000 km griesti ir komentāra tēma, ne krāsu OEM.
 */

export type OemOilInterval = {
  /** Augšējā km robeža (fiksētam intervālam tas ir vienīgais skaitlis). */
  km: number;
  /** Apakšējā km robeža, ja intervāls ir mainīgs. */
  kmMin: number | null;
  months: number | null;
};

export type OilRatioTone = "ok" | "warn" | "stretch" | "neutral";

/** Km pielaide pret ražotāja intervālu: 3 %, bet ne mazāk par 750 km (25 005 pret 25 000 nav „virs”). */
export const OIL_INTERVAL_KM_TOLERANCE_RATIO = 0.03;
export const OIL_INTERVAL_KM_TOLERANCE_MIN = 750;

export function oilIntervalKmTolerance(oemKm: number | null | undefined): number {
  if (oemKm == null || oemKm <= 0) return 0;
  return Math.max(OIL_INTERVAL_KM_TOLERANCE_MIN, Math.round(oemKm * OIL_INTERVAL_KM_TOLERANCE_RATIO));
}

/** `tolerance` - cik drīkst pārsniegt OEM, lai solis vēl skaitītos intervālā (mērvienība kā `value`). */
export function oilRatioTone(
  value: number | null,
  oem: number | null | undefined,
  tolerance = 0,
): OilRatioTone {
  if (value == null || value <= 0) return "neutral";
  if (oem == null || oem <= 0) return "neutral";
  return value <= oem + Math.max(0, tolerance) ? "ok" : "stretch";
}

function groupDigits(n: number): string {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

export function formatOemOilCaption(oem: OemOilInterval): string {
  const max = groupDigits(oem.km);
  if (oem.kmMin != null && oem.kmMin < oem.km) {
    const range = `Ražotāja intervāls mainīgs: ${groupDigits(oem.kmMin)} līdz ${max} km`;
    return oem.months != null ? `${range} / ${oem.months} mēn.` : `${range}.`;
  }
  return oem.months != null
    ? `Ražotāja intervāls: ${max} km / ${oem.months} mēn.`
    : `Ražotāja intervāls: ${max} km.`;
}

/** AI pirmā rinda «Ražotāja intervāls: nav droši zināms» (ar vai bez punkta). */
export const OEM_UNKNOWN_LINE_RE = /Ražotāja intervāls:\s*nav(?:\s+droši)?\s+zināms\.?/i;

/**
 * Eļļas intervāls no auto komplektācijas (26.12: BMW opcija «Oil service interval - 24 months/25,000 km»,
 * bet atskaitē bija BMW dīzeļu noklusējums 30 000 km / 24 mēn.). Tikai tas, kas aprakstā izlasāms - no koda
 * vien (8KA, 8KB u.c.) neko neminam. EN / LV / DE / RU apraksti, jo aprīkojums var būt jau iztulkots.
 */
export type EquipmentOilInterval =
  | { status: "known"; oem: OemOilInterval }
  /** Komplektācijā ir eļļas intervāla opcija ar skaitļiem, bet tie nav droši nolasāmi vai ir pretrunīgi. */
  | { status: "unclear" };

const EQUIPMENT_OIL_INTERVAL_RE =
  /(?<!\p{L})oil[\s-]+(?:\p{L}+[\s-]+){0,2}intervals?(?!\p{L})|(?<!\p{L})eļļas\s+(?:\p{L}+\s+){0,2}intervāl\p{L}*|(?<!\p{L})(?:ö|oe)l[\s-]?(?:\p{L}+[\s-]+)?\p{L}*intervall\p{L}*|интервал\p{L}*\s+(?:\p{L}+\s+){0,2}масла(?!\p{L})/iu;
const EQUIPMENT_OTHER_OIL_RE = /gear\s?box|transmission|differential|haldex|kārb|getriebe|коробк|трансмисс/iu;

const NUM = String.raw`(?<![\d.,])(\d{1,3}(?:[ .,\u00a0\u202f]\d{3})+|\d+)`;
const EQUIPMENT_KM_RE = new RegExp(String.raw`${NUM}\s*(?:km|kilomet\p{L}*|км)(?!\p{L})`, "giu");
const EQUIPMENT_MILES_RE = new RegExp(String.raw`${NUM}\s*(?:miles?|mi|jūdz\p{L}*|meilen?|мил\p{L}*)(?!\p{L})`, "giu");
const EQUIPMENT_MONTHS_RE = new RegExp(String.raw`${NUM}\s*(?:months?|mths?|mēn\p{L}*|monate?n?|мес\p{L}*)(?!\p{L})`, "giu");
const EQUIPMENT_YEARS_RE = new RegExp(String.raw`${NUM}\s*(?:years?|yrs?|gad\p{L}*|jahre?n?|год\p{L}*|лет)(?!\p{L})`, "giu");
const KM_PER_MILE = 1.609344;

/** Viena apraksta intervāls; null - nav eļļas intervāla opcija vai aprakstā nav neviena skaitļa. */
export function parseEquipmentOilInterval(description: string): EquipmentOilInterval | null {
  const text = (description ?? "").normalize("NFC");
  if (!EQUIPMENT_OIL_INTERVAL_RE.test(text) || EQUIPMENT_OTHER_OIL_RE.test(text)) return null;
  // Opcijas kods aprakstā («S08KB …») nav intervāla skaitlis.
  let rest = text.replace(/(?<![\p{L}\d])(?=[\dA-Z]*[A-Z])(?=[\dA-Z]*\d)[\dA-Z]{3,6}(?![\p{L}\d])/gu, " ");
  if (!/\d/.test(rest)) return null;
  const take = (re: RegExp): number[] => {
    const found: number[] = [];
    rest = rest.replace(re, (_m, n: string) => {
      found.push(Number(n.replace(/\D/g, "")));
      return " ";
    });
    return [...new Set(found)];
  };
  const kms = take(EQUIPMENT_KM_RE);
  // Jūdzes pārrēķina (10 000 mi = 16 100 km); ja blakus ir arī km, lieto km.
  const miles = take(EQUIPMENT_MILES_RE);
  const months = [...new Set([...take(EQUIPMENT_MONTHS_RE), ...take(EQUIPMENT_YEARS_RE).map((y) => y * 12)])];
  // Atlicis skaitlis bez mērvienības (piem. «15 000 - 30 000 km», «12-24 months») - diapazons, ne droša norma.
  if (/\d/.test(rest) || kms.length > 1 || miles.length > 1 || months.length > 1) return { status: "unclear" };
  const km = kms[0] ?? (miles[0] != null ? Math.round((miles[0] * KM_PER_MILE) / 100) * 100 : null);
  if (km == null || km < 3_000 || km > 60_000) return { status: "unclear" };
  const m = months[0] ?? null;
  if (m != null && (m < 6 || m > 36)) return { status: "unclear" };
  return { status: "known", oem: { km, kmMin: null, months: m } };
}

/** Komplektācijas saraksta eļļas intervāls; vairākas atšķirīgas opcijas - «unclear». */
export function oilIntervalFromEquipment(
  lines: readonly { code?: string | null; description?: string | null }[] | null | undefined,
): EquipmentOilInterval | null {
  let found: EquipmentOilInterval | null = null;
  for (const line of lines ?? []) {
    const hit = parseEquipmentOilInterval(line?.description ?? "");
    if (!hit) continue;
    if (hit.status === "unclear") return hit;
    if (found?.status === "known" && (found.oem.km !== hit.oem.km || found.oem.months !== hit.oem.months)) {
      return { status: "unclear" };
    }
    found = hit;
  }
  return found;
}
