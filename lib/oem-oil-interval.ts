/**
 * Ražotāja eļļas intervāls šim motoram, un krāsu skala pret to.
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

const OEM_LINE_RE =
  /Ražotāja intervāls(?:\s+mainīgs)?:\s*([\d\s\u00a0]+)(?:\s*(?:-|līdz)\s*([\d\s\u00a0]+))?\s*km(?:\s*(?:\/|,|un|vai)\s*(\d+)\s*mēn)?/i;
/** VAG divi režīmi vienā rindā: «15 000 km / 12 mēn. vai mainīgais līdz 30 000 km / 24 mēn.» (Nils 01.01.2027). */
const OEM_TWO_REGIMES_RE =
  /Ražotāja intervāls:\s*([\d\s\u00a0]+)\s*km\s*\/\s*12\s*mēn\.?\s*vai mainīgais līdz\s*([\d\s\u00a0]+)\s*km\s*\/\s*(\d+)\s*mēn/i;
const OEM_UNKNOWN_RE = /Ražotāja intervāls:\s*nav\b/i;

function parseKmToken(raw: string | undefined): number | null {
  const km = Number((raw ?? "").replace(/\s+/g, ""));
  if (!Number.isFinite(km) || km < 3_000 || km > 60_000) return null;
  return km;
}

function parseMonthsToken(raw: string | undefined): number | null {
  const monthsRaw = raw ? Number(raw) : null;
  if (monthsRaw == null || !Number.isFinite(monthsRaw) || monthsRaw < 6 || monthsRaw > 36) {
    return null;
  }
  return monthsRaw;
}

export function parseOemOilIntervalFromText(raw: string): OemOilInterval | null {
  const t = raw.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  if (!t || OEM_UNKNOWN_RE.test(t)) return null;
  const two = t.match(OEM_TWO_REGIMES_RE);
  if (two) {
    const kmMin = parseKmToken(two[1]);
    const km = parseKmToken(two[2]);
    if (kmMin != null && km != null && kmMin < km) return { km, kmMin, months: parseMonthsToken(two[3]) };
  }
  const m = t.match(OEM_LINE_RE);
  if (!m) return null;
  const first = parseKmToken(m[1]);
  if (first == null) return null;
  const second = parseKmToken(m[2]);
  const months = parseMonthsToken(m[3]);
  if (second == null || second === first) {
    return { km: first, kmMin: null, months };
  }
  const kmMin = Math.min(first, second);
  const km = Math.max(first, second);
  return { km, kmMin, months };
}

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
  const vag = VAG_LONGLIFE_OIL_INTERVAL;
  // 15 000 km pieder 12 mēnešiem, nevis 24: katram režīmam savi km un mēneši.
  if (oem.km === vag.km && oem.kmMin === vag.kmMin && oem.months === vag.months) {
    return `Ražotāja intervāls: ${groupDigits(VAG_FIXED_OIL_INTERVAL.km)} km / ${VAG_FIXED_OIL_INTERVAL.months} mēn. vai mainīgais līdz ${max} km / ${vag.months} mēn.`;
  }
  if (oem.kmMin != null && oem.kmMin < oem.km) {
    const range = `Ražotāja intervāls mainīgs: ${groupDigits(oem.kmMin)} līdz ${max} km`;
    return oem.months != null ? `${range} / ${oem.months} mēn.` : `${range}.`;
  }
  return oem.months != null
    ? `Ražotāja intervāls: ${max} km / ${oem.months} mēn.`
    : `Ražotāja intervāls: ${max} km.`;
}

/**
 * Ražotāja / dzinēja saimes noklusējums, ja AI tekstā ražotāja intervāls nav droši zināms
 * (BF 27.11, S4: BMW X5 M57 «nav droši zināms» -> 52 592 km / 39 mēn. intervālam nebija piebildes,
 * lai gan citos tās pašas dienas M57 pasūtījumos AI lietoja 30 000 km / 24 mēn.).
 * Tikai tas, kas zināms droši: BMW dīzeļi (M47, M57, N47, N57, B37, B47, B57) ar CBS / Longlife-04 -
 * maksimums 30 000 km / 24 mēn. Citiem dzinējiem noklusējuma nav (neizdomājam).
 */
export const BMW_DIESEL_CBS_OIL_INTERVAL: OemOilInterval = { km: 30_000, kmMin: null, months: 24 };

const BMW_DIESEL_ENGINE_RE = /(?:^|[^A-Z0-9])(?:M47|M57|N47|N57|B37|B47|B57)(?:[^A-Z0-9]|D|TU|$)/i;
const BMW_WMI_RE = /^(?:WBA|WBS|WBX)/i;
const BMW_MAKE_RE = /(?:^|[^\p{L}])BMW(?:[^\p{L}]|$)/iu;
const DIESEL_FUEL_RE = /diesel|d[iī]zel|дизел/i;
/** BMW modeļu apzīmējumi ar «d»: 330d, 330 d, 530d, xDrive30d, sDrive18d, X5 3.0sd, 35d. */
const BMW_DIESEL_MODEL_RE = /(?:^|[^\p{L}\p{N}])(?:\d{3}\s?d|[xs]Drive\s?\d{2}d|\d\.\d\s?s?d|\d{2}d)(?:[^\p{L}\p{N}]|$)/iu;

/**
 * Toyota / Lexus (04.12, Nils A): ražotāja noklusējums 15 000 km / 12 mēn. Admina iestatījums, eļļas lauka teksts
 * un OneAuto grafiks ir pārāki (tas ir tikai pēdējais noklusējums). Hibrīdi tiek ar eļļu; tīrs elektroauto - nē.
 */
export const TOYOTA_LEXUS_OIL_INTERVAL: OemOilInterval = { km: 15_000, kmMin: null, months: 12 };
const TOYOTA_WMI_RE = /^(?:JT[2-9A-Z]|JTH|JTJ|SB1|VNK|NMT|MR0|MR1|MHF|4T1|4T3|4T4|5TD|5TF|5TB|2T1|2T2|2T3|3TM|3TY|58A)/i;
const TOYOTA_MAKE_RE = /(?:^|[^\p{L}])(?:Toyota|Lexus)(?:[^\p{L}]|$)/iu;
const BEV_MODEL_RE = /(?:^|[^\p{L}\p{N}])(?:bZ\s?4X|bZ3|UX\s?300e|RZ\s?450e)(?:[^\p{L}\p{N}]|$)/iu;

function toyotaLexusDefault(vin: string, descs: readonly string[], fuels: readonly string[]): OemOilInterval | null {
  const v = vin.trim().toUpperCase();
  const toyota = TOYOTA_WMI_RE.test(v) || descs.some((d) => TOYOTA_MAKE_RE.test(d));
  if (!toyota) return null;
  if (descs.some((d) => BEV_MODEL_RE.test(d))) return null;
  const pureElectric =
    fuels.some((f) => /electric|elektr/i.test(f)) && !fuels.some((f) => /hybrid|hibr|petrol|benz|gasoline|diesel|d[iī]zel|бензин|дизел/i.test(f));
  return pureElectric ? null : { ...TOYOTA_LEXUS_OIL_INTERVAL };
}

export type OemVehicleHints = {
  vin?: string | null;
  /** Marka / modelis / apraksts (jebkurš teksts, kur var būt «BMW», «330d»). */
  descriptions?: readonly (string | null | undefined)[];
  fuel?: readonly (string | null | undefined)[];
  engineCodes?: readonly (string | null | undefined)[];
};

/**
 * VAG (VW, Audi, Škoda, SEAT/Cupra) LongLife / Flexible Service (QI6): maksimums 30 000 km / 24 mēn.
 * (27.11, WVWZZZ3CZNE054721 Passat B8 2.0 TDI DTSA: dīlera solis 112 485 km / 39 mēn. bija «ražotāja intervāls
 * nav droši zināms» -> bez piebildes). Tikai modeļu gadi no 2010 (VIN 10. zīme burts) - vecajiem PD dīzeļiem
 * LongLife bija līdz 50 000 km, tos neminam. Fiksētais serviss (15 000 km / 12 mēn.) ir stingrāks, tāpēc
 * 30 000 / 24 ir droša augšējā robeža: solis virs tās pārsniedz jebkuru VAG plānu.
 * 01.01.2027 (Nils, RS5 DECA: «neticu, ka RS audi benzinam ir 30k intervals»): 30 000 km nav fiksēts intervāls, tikai
 * mainīgā režīma augšējā robeža - rādām abus režīmus: «15 000 km / 12 mēn. vai mainīgais līdz 30 000 km / 24 mēn.».
 * 06.12: tikai vieglajiem auto - VW komerctransportam (WV1/WV2/WV3, Crafter u.c.) noklusējuma nav.
 */
export const VAG_LONGLIFE_OIL_INTERVAL: OemOilInterval = { km: 30_000, kmMin: 15_000, months: 24 };
/** VAG fiksētais režīms (QI1-QI4 / «Oil change (fixed)»). */
export const VAG_FIXED_OIL_INTERVAL: OemOilInterval = { km: 15_000, kmMin: null, months: 12 };
/** Audi Sport / quattro GmbH (RS, R8): bez dīlera ieraksta par režīmu intervāls nav droši zināms (01.01.2027). */
const AUDI_SPORT_RE = /(?:^|[^\p{L}\p{N}])(?:RS\s?[3-7]|RS\s?Q[38]|TT\s?RS|R8)(?:[^\p{L}\p{N}]|$)/iu;

export type VagOilRegime = "flexible" | "fixed";

/** VAG vieglais auto (bez komerctransporta) pēc VIN vai apraksta. */
export function vagPassengerVehicle(h: Pick<OemVehicleHints, "vin" | "descriptions">): boolean {
  const v = (h.vin ?? "").trim().toUpperCase();
  const descs = (h.descriptions ?? []).map((d) => (d ?? "").trim()).filter(Boolean);
  return (VAG_WMI_RE.test(v) || descs.some((d) => VAG_MAKE_RE.test(d))) && !vagCommercialVehicle(h);
}

/** Režīms no dzinēja eļļas maiņas ieraksta: «Inspection with Oil change (flexible)» / «(fixed)» (arī tulkots). */
export function vagOilRegimeFromWorks(works: readonly string[]): VagOilRegime | null {
  if (works.some((w) => /\((?:flexib|elast[īi]g|main[īi]g|variabel|гибк)[^)]*\)/iu.test(w))) return "flexible";
  return works.some((w) => /\((?:fixed|fiks[ēe]t|fest|фикс)[^)]*\)/iu.test(w)) ? "fixed" : null;
}
const VAG_WMI_RE = /^(?:WVW|WVG|WAU|WA1|WUA|TRU|TMB|VSS)/i;
const VAG_MAKE_RE = /(?:^|[^\p{L}])(?:Volkswagen|VW|Audi|[ŠS]koda|SEAT|Cupra)(?:[^\p{L}]|$)/iu;
/** VIN 10. zīme - modeļa gads; burti A-Y (bez I, O, Q, U, Z) = 2010-2030 (vecāki gadi ar burtiem PROVIN nav aktuāli). */
const VIN_YEAR_2010_PLUS_RE = /^[A-HJ-NPR-TV-Y]$/i;
const ICE_FUEL_RE = /diesel|d[iī]zel|дизел|petrol|benz|gasoline|бензин/i;

/**
 * Nils 06.12 (LAW): ražotāja eļļas intervālu atskaitē nerāda, ja neesam droši. VW komerctransports
 * (Volkswagen Nutzfahrzeuge: Crafter, Transporter/Multivan/Caravelle/California, Caddy, Amarok, LT) -
 * avoti nesakrīt (piem. Crafter SY 2.0 TDI: 30 000 / 40-50 000 / 15 000 km), tāpēc VAG LongLife
 * noklusējumu tiem nelieto. WMI WV1 (komerc.), WV2 (busi / Caddy Kombi), WV3 (kravas).
 */
const VAG_COMMERCIAL_WMI_RE = /^WV[123]/i;
const VAG_COMMERCIAL_MODEL_RE =
  /(?:^|[^\p{L}\p{N}])(?:Crafter|Transporter|Multivan|Caravelle|California|Caddy|Amarok|LT\s?\d{2}|T[4-7]|Nutzfahrzeuge|Commercial\s+Vehicles?)(?:[^\p{L}\p{N}]|$)/iu;

/** VAG komerctransports - ražotāja eļļas intervāls bez dīlera plāna / admina normas nav droši zināms. */
export function vagCommercialVehicle(h: Pick<OemVehicleHints, "vin" | "descriptions">): boolean {
  const v = (h.vin ?? "").trim().toUpperCase();
  if (VAG_COMMERCIAL_WMI_RE.test(v)) return true;
  const descs = (h.descriptions ?? []).map((d) => (d ?? "").trim()).filter(Boolean);
  const vag = VAG_WMI_RE.test(v) || descs.some((d) => VAG_MAKE_RE.test(d));
  return vag && descs.some((d) => VAG_COMMERCIAL_MODEL_RE.test(d));
}

/**
 * Vai koda zināšanas saka, ka šim auto ražotāja intervāls NAV droši zināms (06.12): tad AI teksta
 * skaitli (ja nav admina normas vai OneAuto grafika) aizvieto ar «nav droši zināms».
 */
export function oemOilIntervalUncertainForVehicle(h: OemVehicleHints): boolean {
  return vagCommercialVehicle(h);
}

function vagLongLifeDefault(vin: string, descs: readonly string[], fuels: readonly string[]): OemOilInterval | null {
  const v = vin.trim().toUpperCase();
  const vag = VAG_WMI_RE.test(v) || descs.some((d) => VAG_MAKE_RE.test(d));
  if (!vag) return null;
  if (vagCommercialVehicle({ vin: v, descriptions: descs })) return null;
  if (v.length !== 17 || !VIN_YEAR_2010_PLUS_RE.test(v.charAt(9))) return null;
  if (fuels.some((f) => /electric|elektr|hybrid|hibr|e-?tron|gte|plug/i.test(f))) return null;
  if (!fuels.some((f) => ICE_FUEL_RE.test(f))) return null;
  if (/^WUA/.test(v) || descs.some((d) => AUDI_SPORT_RE.test(d))) return null;
  return { ...VAG_LONGLIFE_OIL_INTERVAL };
}

/**
 * Nils 13.12: ja eļļas teksts saka «nav droši zināms», drīkst lietot TIKAI Nila apstiprināto noteikto normu
 * (Toyota/Lexus 15 000 km / 12 mēn., 04.12). VAG LongLife / BMW CBS 30 000 / 24 ir tikai augšējā robeža - nē.
 */
export function certainDefaultOemOilIntervalForVehicle(h: OemVehicleHints): OemOilInterval | null {
  const descs = (h.descriptions ?? []).map((d) => (d ?? "").trim()).filter(Boolean);
  const fuels = (h.fuel ?? []).map((f) => (f ?? "").trim()).filter(Boolean);
  return toyotaLexusDefault(h.vin ?? "", descs, fuels);
}

export function defaultOemOilIntervalForVehicle(h: OemVehicleHints): OemOilInterval | null {
  const descs = (h.descriptions ?? []).map((d) => (d ?? "").trim()).filter(Boolean);
  const codes = (h.engineCodes ?? []).map((c) => (c ?? "").trim()).filter(Boolean);
  const fuels = (h.fuel ?? []).map((f) => (f ?? "").trim()).filter(Boolean);
  const bmw = BMW_WMI_RE.test((h.vin ?? "").trim()) || descs.some((d) => BMW_MAKE_RE.test(d));
  if (!bmw) return vagLongLifeDefault(h.vin ?? "", descs, fuels) ?? toyotaLexusDefault(h.vin ?? "", descs, fuels);
  // Ja kāds avots saka benzīns / elektro - noklusējuma nav (pretrunu neatrisinām ar minējumu).
  if (fuels.some((f) => /petrol|benz|gasoline|electric|elektr|hybrid|hibr/i.test(f))) return null;
  const diesel =
    codes.some((c) => BMW_DIESEL_ENGINE_RE.test(c)) ||
    fuels.some((f) => DIESEL_FUEL_RE.test(f)) ||
    descs.some((d) => BMW_DIESEL_ENGINE_RE.test(d) || BMW_DIESEL_MODEL_RE.test(d));
  return diesel ? { ...BMW_DIESEL_CBS_OIL_INTERVAL } : null;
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
