/**
 * Jauno VIN SCAN avotu tīrie parseri. Bez tīkla.
 */
import type { VinScanParse, VinScanVehicle } from "@/lib/vin-scan/types";

function asRecord(v: unknown): Record<string, unknown> {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}

function str(v: unknown): string {
  return typeof v === "string" ? v.trim() : typeof v === "number" && Number.isFinite(v) ? String(v) : "";
}

function asArray(v: unknown): unknown[] {
  return Array.isArray(v) ? v : [];
}

function kmLv(raw: string): string {
  const n = Number(String(raw).replace(/[^\d.]/g, ""));
  if (!Number.isFinite(n) || n <= 0) return raw.trim();
  return `${Math.round(n).toLocaleString("lv-LV")} km`;
}

export type OemRecallBrand = "vw" | "bmw" | "mercedes" | "volvo" | "toyota";

const OEM_WMI: Record<OemRecallBrand, readonly string[]> = {
  vw: ["WVW", "WVG", "WV1", "WV2", "WAU", "WUA", "TRU", "TMB", "VSS", "AAV", "3VW", "1VW", "WUA"],
  bmw: ["WBA", "WBS", "WBY", "WBX", "3MW", "5UX", "5YM", "WMW"],
  mercedes: ["WDD", "WDC", "WDF", "W1K", "W1N", "W1V", "4JG", "WD4", "8AC"],
  volvo: ["YV1", "YV4", "LYV", "YV2", "YV3"],
  toyota: ["JTD", "JT2", "JT3", "JT4", "JT6", "JT8", "JTE", "JTH", "JTJ", "2T1", "4T1", "5TD", "5TF", "7MU", "58A"],
};

export function oemBrandForVin(vin: string): OemRecallBrand | null {
  const wmi = vin.trim().toUpperCase().slice(0, 3);
  for (const brand of Object.keys(OEM_WMI) as OemRecallBrand[]) {
    if (OEM_WMI[brand].includes(wmi)) return brand;
  }
  return null;
}

export function parseVpicMakeModelYear(status: number, text: string): { make: string; model: string; year: string } | null {
  if (status !== 200) return null;
  try {
    const rec = asRecord(JSON.parse(text) as unknown);
    const row = asRecord(asArray(rec.Results)[0] ?? asArray(rec.results)[0]);
    const make = str(row.Make);
    const model = str(row.Model);
    const year = str(row.ModelYear);
    if (!make) return null;
    return { make, model, year };
  } catch {
    return null;
  }
}

export function parseNhtsaRecalls(status: number, text: string): VinScanParse {
  if (status === 404) return { status: "none", summary: "NHTSA atsaukumu nav", flags: { recallCount: 0 } };
  /** NHTSA 400 + tukšs results ir derīgs „atsaukumu nav”, ne kļūda. */
  if (status !== 200 && status !== 400) return { status: "unknown", summary: `NHTSA atsaukumi: HTTP ${status}` };
  let data: unknown;
  try {
    data = JSON.parse(text) as unknown;
  } catch {
    return { status: "unknown", summary: "NHTSA atsaukumu atbilde nav JSON" };
  }
  const rec = asRecord(data);
  const results = asArray(rec.results).length ? asArray(rec.results) : asArray(rec.Results);
  const count = results.length;
  if (count === 0) {
    const msg = str(rec.Message) || str(rec.message);
    if (/not found|no results|0 results/i.test(msg)) {
      return { status: "none", summary: "NHTSA atsaukumu nav", flags: { recallCount: 0 } };
    }
    return { status: "none", summary: "NHTSA atsaukumu nav", flags: { recallCount: 0 } };
  }
  const recalls = results.map((row) => {
    const r = asRecord(row);
    return {
      title: str(r.Component) || str(r.component) || str(r.NHTSACampaignNumber) || "Atsaukums",
      date: str(r.RecallDate) || str(r.ReportReceivedDate),
    };
  });
  const lines = recalls.slice(0, 8).map((row) => [row.title, row.date].filter(Boolean).join(" · "));
  return {
    status: "found",
    summary: `${count} NHTSA atsaukumi`,
    detail: lines.join("\n"),
    flags: { recallCount: count },
    recalls,
  };
}

/** RDW datums: `YYYYMMDD` vai `YYYY-MM-DD[T...]` -> ISO diena; citādi null. */
function rdwIsoDay(raw: string): string | null {
  const t = raw.trim();
  const compact = /^(\d{4})(\d{2})(\d{2})$/.exec(t);
  if (compact) return `${compact[1]}-${compact[2]}-${compact[3]}`;
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(t);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  return null;
}

/** RDW datums attēlošanai: `DD.MM.YYYY`; neatpazītu atstāj kā ir. */
function rdwDisplayDay(raw: string): string {
  const iso = rdwIsoDay(raw);
  if (!iso) return raw.trim();
  return `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}`;
}

/**
 * Faktiskās apskates datums (ne termiņš). `vervaldatum_keuring` ir derīguma BEIGAS nākotnē,
 * tāpēc to nobraukuma datēšanai neizmanto.
 */
function rdwKeuringActualDate(row: Record<string, unknown>): string {
  return str(row.meld_datum_door_keuringsinstantie) || str(row.datum_keuring);
}

/** RDW «tellerstandoordeel» (NAP nobraukuma vērtējums) latviski. */
export function rdwNapLv(raw: string): string {
  const t = raw.trim().toLowerCase();
  if (!t) return "";
  if (t === "logisch") return "loģisks";
  if (t === "onlogisch") return "neloģisks";
  if (t === "geen oordeel") return "nav vērtējuma";
  if (t === "niet geregistreerd") return "nav reģistrēts";
  return raw.trim();
}

function rdwJaNee(raw: unknown): boolean | null {
  const t = str(raw).toLowerCase();
  if (t === "ja") return true;
  if (t === "nee") return false;
  return null;
}

/** Atsaukuma statuss (t49b-isb7 `code_status`) latviski. */
function rdwRecallStatusLv(code: string, raw: string): string {
  const c = code.trim().toUpperCase();
  if (c === "O") return "atvērts";
  if (c === "P") return "ražotājs ziņojis par novēršanu";
  return raw.trim();
}

/** Marka salīdzināšanai: tikai burti, bez diakritikas; pirmais vārds. */
function makeKey(raw: string): string {
  const t = raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/mercedes[\s-]*benz/g, "mercedes")
    .replace(/volkswagen|^vw\b/g, "volkswagen")
    .trim();
  return (t.split(/[^a-z0-9]+/).find(Boolean) ?? "").replace(/[^a-z0-9]/g, "");
}

/** true: RDW marka sakrīt ar VIN marku (vai vienu no tām nevar noteikt). */
export function rdwMakeMatchesVin(rdwMake: string, vinMake: string): boolean {
  const a = makeKey(rdwMake);
  const b = makeKey(vinMake);
  if (!a || !b) return true;
  return a === b || a.startsWith(b) || b.startsWith(a);
}

export type RdwOpenDataParts = {
  /** m9d7-ebf2 Gekentekende_voertuigen. */
  vehicle: unknown;
  /** a34c-vvps Geconstateerde gebreken (APK apmeklējumi ar defektiem). */
  keuring: unknown;
  /** t49b-isb7 Terugroep_actie_status. */
  recalls: unknown;
  /** hx2c-gt7k Gebreken (defektu apraksti pēc `gebrek_identificatie`). */
  defectDefs?: unknown;
  /** j9yg-7rg9 Terugroep_actie (atsaukuma apraksts pēc `referentiecode_rdw`). */
  recallDetails?: unknown;
  /** 8ys7-d773 Gekentekende_voertuigen_brandstof. */
  fuel?: unknown;
  /** Marka no VIN (WMI). Ja nesakrīt ar RDW marku - numurs pieder citam auto. */
  vinMake?: string;
};

function defectsLv(n: number): string {
  return `${n} ${n % 10 === 1 && n % 100 !== 11 ? "defekts" : "defekti"}`;
}

type RdwApkVisit = { date: string; count: number; defects: string[]; kind: string };

function rdwApkVisits(keuring: Record<string, unknown>[], defectDefs: Record<string, unknown>[]): RdwApkVisit[] {
  const defs = new Map<string, string>();
  for (const row of defectDefs) {
    const id = str(row.gebrek_identificatie);
    const text = str(row.gebrek_omschrijving);
    if (id && text) defs.set(id, text);
  }
  const byDate = new Map<string, RdwApkVisit>();
  for (const row of keuring) {
    const date = rdwIsoDay(rdwKeuringActualDate(row));
    if (!date) continue;
    const visit = byDate.get(date) ?? { date, count: 0, defects: [], kind: str(row.soort_erkenning_omschrijving) };
    const n = Number(str(row.aantal_gebreken_geconstateerd));
    visit.count += Number.isFinite(n) && n > 0 ? n : 1;
    const id = str(row.gebrek_identificatie);
    const text = defs.get(id) || (id ? `kods ${id}` : "");
    if (text && !visit.defects.includes(text)) visit.defects.push(text);
    byDate.set(date, visit);
  }
  return [...byDate.values()].sort((a, b) => b.date.localeCompare(a.date));
}

export function parseRdwOpenData(parts: RdwOpenDataParts): VinScanParse {
  const rows = asArray(parts.vehicle).map(asRecord);
  if (rows.length === 0) return { status: "none", summary: "RDW reģistrā nav" };
  const v = rows[0]!;
  const make = str(v.merk);
  const tradeName = str(v.handelsbenaming);
  // RDW handelsbenaming bieži atkārto marku («AUDI E-TRON» pie merk AUDI).
  const model =
    (make && tradeName.toUpperCase().startsWith(`${make.toUpperCase()} `) ? tradeName.slice(make.length).trim() : tradeName) ||
    str(v.voertuigsoort);
  const year = str(v.datum_eerste_toelating).slice(0, 4);
  const plate = str(v.kenteken);
  const vinMake = str(parts.vinMake);
  if (make && vinMake && !rdwMakeMatchesVin(make, vinMake)) {
    return {
      status: "unknown",
      summary: `NL numurs ${plate} RDW pieder citam auto (${[make, model].filter(Boolean).join(" ")}), VIN marka ${vinMake} - pārbaudi numuru`,
    };
  }
  const apk = str(v.vervaldatum_apk);
  const napRaw = str(v.tellerstandoordeel) || str(v.nap_aanduiding);
  const nap = rdwNapLv(napRaw);
  const napCode = str(v.code_toelichting_tellerstandoordeel);
  const mileageRaw = str(v.tellerstand);
  const lastOdoYear = str(v.jaar_laatste_registratie_tellerstand);
  const firstAdmission = str(v.datum_eerste_toelating);
  const firstNl = str(v.datum_eerste_tenaamstelling_in_nederland);
  const lastOwnerChange = str(v.datum_tenaamstelling);
  const exported = rdwJaNee(v.export_indicator);
  const taxi = rdwJaNee(v.taxi_indicator);
  const openRecall = rdwJaNee(v.openstaande_terugroepactie_indicator);
  const insured = rdwJaNee(v.wam_verzekerd);
  const canRegister = rdwJaNee(v.tenaamstellen_mogelijk);
  const imported = Boolean(firstAdmission && firstNl && rdwIsoDay(firstAdmission) !== rdwIsoDay(firstNl));
  const keuring = asArray(parts.keuring).map(asRecord);
  const recalls = asArray(parts.recalls).map(asRecord);
  const recallDefs = new Map<string, Record<string, unknown>>();
  for (const row of asArray(parts.recallDetails).map(asRecord)) {
    const ref = str(row.referentiecode_rdw);
    if (ref) recallDefs.set(ref, row);
  }
  const fuelRows = asArray(parts.fuel).map(asRecord);
  const fuelText = fuelRows
    .map((row) => {
      const kw = str(row.nettomaximumvermogen) || str(row.netto_max_vermogen_elektrisch);
      const kwN = Number(kw);
      return [str(row.brandstof_omschrijving), Number.isFinite(kwN) && kwN > 0 ? `${Math.round(kwN)} kW` : ""]
        .filter(Boolean)
        .join(" ");
    })
    .filter(Boolean)
    .join(" + ");
  const visits = rdwApkVisits(keuring, asArray(parts.defectDefs).map(asRecord));

  const bits = [
    [make, model].filter(Boolean).join(" "),
    year,
    plate,
    apk ? `APK līdz ${rdwDisplayDay(apk)}` : "",
    nap ? `NAP: ${nap}` : "",
    mileageRaw ? kmLv(mileageRaw) : "",
    exported ? "eksportēts" : "",
    taxi ? "taksometrs" : "",
    openRecall ? "atvērts atsaukums" : "",
  ].filter(Boolean);

  const detailLines: string[] = [];
  if (firstAdmission) detailLines.push(`1. reģistrācija: ${rdwDisplayDay(firstAdmission)}`);
  if (firstNl) detailLines.push(`${imported ? "Imports uz NL (1. reģ. NL)" : "1. reģ. NL"}: ${rdwDisplayDay(firstNl)}`);
  if (lastOwnerChange) detailLines.push(`Pēdējā īpašnieka maiņa NL: ${rdwDisplayDay(lastOwnerChange)}`);
  if (apk) detailLines.push(`APK derīga līdz: ${rdwDisplayDay(apk)}`);
  if (nap) {
    const tail = [napCode ? `kods ${napCode}` : "", /^\d{4}$/.test(lastOdoYear) ? `pēdējais rādījums reģistrēts ${lastOdoYear}` : ""]
      .filter(Boolean)
      .join(", ");
    detailLines.push(`NAP nobraukuma vērtējums: ${nap}${tail ? ` (${tail})` : ""}`);
  }
  if (exported != null) detailLines.push(`Eksportēts no NL: ${exported ? "jā" : "nē"}`);
  if (taxi) detailLines.push("Taksometrs: jā");
  if (insured != null) detailLines.push(`OCTA (WAM) NL: ${insured ? "jā" : "nē"}`);
  if (canRegister === false) detailLines.push("Pārreģistrēt NL: nav iespējams");
  if (fuelText) detailLines.push(`Degviela: ${fuelText}`);
  for (const visit of visits.slice(0, 8)) {
    const kind = /apk/i.test(visit.kind) ? "APK" : visit.kind || "Apskate";
    const defects = visit.defects.length ? `: ${visit.defects.slice(0, 4).join("; ")} (oriģināls NL)` : "";
    detailLines.push(`${kind} ${rdwDisplayDay(visit.date)} - ${defectsLv(visit.count)}${defects}`);
  }
  const recallRows = recalls
    .map((row) => {
      const ref = str(row.referentiecode_rdw) || str(row.referentiecode) || str(row.referentie);
      const def = ref ? recallDefs.get(ref) : undefined;
      const date = str(def?.publicatiedatum_rdw) || str(row.datum);
      const desc = str(def?.omschrijving_defect);
      const statusLv = rdwRecallStatusLv(str(row.code_status), str(row.status));
      return { ref, date, desc, statusLv };
    })
    .filter((row) => row.ref || row.desc);
  for (const row of recallRows.slice(0, 8)) {
    const head = [`Atsaukums ${row.ref || ""}`.trim(), row.date ? rdwDisplayDay(row.date) : ""].filter(Boolean).join(" ");
    const desc = row.desc ? `: ${row.desc.length > 220 ? `${row.desc.slice(0, 217)}...` : row.desc} (oriģināls NL)` : "";
    detailLines.push(`${head}${row.statusLv ? ` [${row.statusLv}]` : ""}${desc}`);
  }

  /**
   * RDW atvērtajos datos nav paša nobraukuma (tikai NAP vērtējums un pēdējā rādījuma gads).
   * Ja vecā forma tomēr dod `tellerstand`, rindu datējam ar `${gads}-01-01` (agrākais iespējamais datums).
   */
  const mileage: { date: string; odometer: string }[] =
    mileageRaw && /^\d{4}$/.test(lastOdoYear) ? [{ date: `${lastOdoYear}-01-01`, odometer: kmLv(mileageRaw) }] : [];
  for (const row of keuring) {
    const d = rdwIsoDay(rdwKeuringActualDate(row));
    const kms = str(row.tellerstand);
    if (d && kms) mileage.push({ date: d, odometer: kmLv(kms) });
  }
  const inspections = visits.length
    ? visits.map((visit) => ({
        date: visit.date,
        result: visit.defects.length ? `${defectsLv(visit.count)}: ${visit.defects.join("; ")}` : defectsLv(visit.count),
        odometer: "",
      }))
    : keuring
        .map((row) => {
          const raw = rdwKeuringActualDate(row) || str(row.vervaldatum_keuring);
          const kms = str(row.tellerstand);
          return { date: rdwIsoDay(raw) ?? raw, odometer: kms ? kmLv(kms) : "" };
        })
        .filter((row) => row.date || row.odometer);
  return {
    status: "found",
    summary: bits.join(", ") || "Ir RDW reģistrā",
    detail: detailLines.join("\n"),
    vehicle: make || model || year ? { make, model, year } : undefined,
    mileage,
    inspections,
    recalls: recallRows.map((row) => ({
      title: [row.ref, row.desc].filter(Boolean).join(" - ").slice(0, 240) || "Atsaukums",
      date: row.date ? (rdwIsoDay(row.date) ?? row.date) : "",
    })),
    flags: {
      registrationCountry: "NL",
      napJudgement: nap || undefined,
      recallCount: recallRows.length || undefined,
    },
  };
}

export function parseVegvesen(status: number, text: string): VinScanParse {
  if (status === 404) return { status: "none", summary: "VIN nav vegvesen.no reģistrā" };
  if (status === 401 || status === 403) {
    return { status: "unknown", summary: "vegvesen.no API prasa pilnvaru - atver pārlūkā" };
  }
  if (status !== 200) return { status: "unknown", summary: `vegvesen.no atbildēja ar HTTP ${status}` };
  let data: unknown;
  try {
    data = JSON.parse(text) as unknown;
  } catch {
    if (/ikke funnet|not found|ingen treff/i.test(text)) return { status: "none", summary: "VIN nav vegvesen.no reģistrā" };
    if (/unauthorized|authorization|api.?key|subscription required|ingen tilgang/i.test(text)) {
      return { status: "unknown", summary: "vegvesen.no API prasa pilnvaru - atver pārlūkā" };
    }
    return { status: "unknown", summary: "vegvesen.no atbilde nav JSON" };
  }
  const rec = asRecord(data);
  const kjoretoy = asRecord(rec.kjoretoydataListe ? asArray(rec.kjoretoydataListe)[0] : rec);
  const god = asRecord(kjoretoy.godkjenning);
  const tech = asRecord(asRecord(god.tekniskGodkjenning).tekniskeData);
  const ident = asRecord(kjoretoy.kjoretoyId);
  const make = str(asRecord(tech.generelt).merke) || str(asRecord(asArray(asRecord(tech.generelt).merke)[0]).merke);
  const handels = asArray(asRecord(tech.generelt).handelsbetegnelse);
  const model = str(handels[0]) || str(asRecord(tech.generelt).handelsbetegnelse);
  const period = asRecord(kjoretoy.forstegangsregistrering);
  const year = str(period.registrertForstegangNorgeDato).slice(0, 4) || str(ident.understellsnummer).slice(9, 11);
  const plate = str(ident.kjennemerke);
  if (!make && !model && !plate && !str(ident.understellsnummer)) {
    return { status: "none", summary: "VIN nav vegvesen.no reģistrā" };
  }
  const statusRec = asRecord(kjoretoy.registrering);
  const st = str(asRecord(statusRec.registreringsstatus).kodeNavn) || str(statusRec.registrertKjoretoy);
  return {
    status: "found",
    summary: [make, model, year, plate, st].filter(Boolean).join(", ") || "Ir vegvesen.no reģistrā",
    vehicle: make || model || year ? { make, model, year } : undefined,
    flags: { registrationCountry: "NO" },
  };
}

/** NICB VINCheck negatīvā atbilde (nav zagts / nav total loss). */
export const NICB_CLEAN_RE =
  /no records|not found|clean record|no match|is not listed|not listed as stolen|no theft records|does not appear|has not been reported|not been reported as (stolen|a theft)|no\b[^.\n]{0,40}\b(theft|total loss|salvage)\b[^.\n]{0,20}\brecords?\b[^.\n]{0,20}\b(were|was|found)/i;

/**
 * Tikai skaidrs NICB rezultāts par zādzību. Vārds „stolen” vien neder: VINCheck formas lapas
 * apraksts („help determine if a vehicle has been reported as stolen…”) to satur vienmēr,
 * un VIN lapā ir arī tad, ja rezultāta nav (URL/skripti, ievades lauks).
 */
export const NICB_STOLEN_RE =
  /(this|the|your|subject) vehicle (has been|was|is) (reported|listed) as stolen|\b(\d+|one|a)\s+(nicb\s+)?(vincheck\s+)?theft records?\s+(was|were|has been|have been)?\s*found|theft record found|\bstolen\s*(status)?\s*:\s*yes\b/i;

const NICB_TOTAL_LOSS_RE =
  /(this|the|your|subject) vehicle (has been|was|is) (reported|listed) as (a )?(total loss|salvage)|\b(\d+|one|a)\s+(nicb\s+)?(vincheck\s+)?(total loss|salvage) records?\s+(was|were|has been|have been)?\s*found|total loss record from/i;

const NICB_THEFT_COUNT_RE = /\b(?:[1-9]\d*|one)\s+(?:nicb\s+)?(?:vincheck\s+)?theft records?\s+(?:was\s+|were\s+|has been\s+|have been\s+)?found/i;
const NICB_LOSS_COUNT_RE = /\b(?:[1-9]\d*|one)\s+(?:nicb\s+)?(?:vincheck\s+)?(?:total loss|salvage) records?\s+(?:was\s+|were\s+|has been\s+|have been\s+)?found/i;

/** Redzamais teksts: bez <script>/<style>, kur VIN ir URL/iestatījumos, nevis rezultātā. */
export function nicbVisibleText(html: string): string {
  return html
    .replace(/<(script|style|noscript|template)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;/g, " ")
    .replace(/\s+/g, " ");
}

/** Kopīgs lēmums servera HTML ielasei un pārlūka zondei (redzamais teksts). */
export function classifyNicbText(text: string, vin: string): VinScanParse | null {
  const upperVin = vin.trim().toUpperCase();
  const hasVin = Boolean(upperVin) && text.toUpperCase().includes(upperVin);
  // Skaits nosaukts tieši («1 theft record found. No total loss records found») - tas ir stiprāks par otra saraksta «nav».
  if (hasVin && NICB_THEFT_COUNT_RE.test(text)) {
    return { status: "found", summary: "NICB: iespējams zagts", flags: { stolen: true } };
  }
  if (hasVin && NICB_LOSS_COUNT_RE.test(text)) {
    return { status: "found", summary: "NICB: total loss / salvage ieraksts" };
  }
  // Tīrā NICB lapa satur gan VIN, gan vārdu „stolen” („not listed as stolen”). Negatīvo frāzi jāpārbauda pirmo.
  if (NICB_CLEAN_RE.test(text)) {
    return { status: "none", summary: "NICB sarakstā nav" };
  }
  if (hasVin && NICB_STOLEN_RE.test(text)) {
    return { status: "found", summary: "NICB: iespējams zagts", flags: { stolen: true } };
  }
  if (hasVin && NICB_TOTAL_LOSS_RE.test(text)) {
    return { status: "found", summary: "NICB: total loss / salvage ieraksts" };
  }
  return null;
}

export function parseNicbHtml(html: string, vin: string): VinScanParse {
  const text = nicbVisibleText(html);
  const read = classifyNicbText(text, vin);
  if (read) return read;
  const upperVin = vin.trim().toUpperCase();
  const hasVin = Boolean(upperVin) && text.toUpperCase().includes(upperVin);
  if (/recaptcha|i['’]m not a robot|hcaptcha/i.test(html) && !hasVin) {
    return { status: "unknown", summary: "NICB captcha netika apieta - atver pārlūkā" };
  }
  // Formas lapa / captcha / Cloudflare: rezultāts ielādējas tikai pēc captcha pārlūkā.
  return { status: "unknown", summary: "NICB: atver pārlūkā" };
}

export function parseBiluppgifter(status: number, html: string, vin: string): VinScanParse {
  if (status === 404) return { status: "none", summary: "biluppgifter.se šo VIN neatpazina" };
  if (status === 403 || status === 429) {
    return { status: "unknown", summary: "biluppgifter.se: avots bloķē serveri - atver pārlūkā" };
  }
  if (status !== 200) return { status: "unknown", summary: `biluppgifter.se HTTP ${status}` };
  const text = html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  if (/hittades inte|not found|ingen träff|404/i.test(text) && !text.toUpperCase().includes(vin.toUpperCase())) {
    return { status: "none", summary: "biluppgifter.se šo VIN neatpazina" };
  }
  const make = /Märke[^A-Za-z]{0,12}([A-Za-z0-9 -]{2,30})/i.exec(text)?.[1]?.trim() || "";
  const model = /Modell[^A-Za-z]{0,12}([A-Za-z0-9 -]{2,40})/i.exec(text)?.[1]?.trim() || "";
  const year = /Modellår[^0-9]{0,8}(19|20)\d{2}/i.exec(text)?.[0]?.replace(/\D/g, "").slice(-4) || "";
  const km = /Mätarställning[^0-9]{0,12}([\d\s]{3,9})/i.exec(text)?.[1]?.replace(/\s/g, "") || "";
  if (!make && !model && !text.toUpperCase().includes(vin.toUpperCase())) {
    return { status: "none", summary: "biluppgifter.se šo VIN neatpazina" };
  }
  return {
    status: "found",
    summary: [make, model, year, km ? kmLv(km) : ""].filter(Boolean).join(", ") || "Ir biluppgifter.se",
    vehicle: make || model || year ? { make, model, year } : undefined,
    mileage: km ? [{ date: "", odometer: kmLv(km) }] : undefined,
    flags: { registrationCountry: "SE" },
  };
}

export function parseRegitra(status: number, html: string): VinScanParse {
  if (status !== 200) return { status: "unknown", summary: `Regitra HTTP ${status}` };
  const text = html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  if (/duomenų nėra|nerasta|not found/i.test(text)) return { status: "none", summary: "Regitra šo numuru neatpazina" };
  if (/captcha|recaptcha|cloudflare|just a moment/i.test(text) && !/markė|make|vin/i.test(text)) {
    return { status: "unknown", summary: "Regitra captcha netika apieta" };
  }
  const make = /Markė[:\s]+([A-Za-z0-9 -]{2,30})/i.exec(text)?.[1]?.trim() || "";
  const model = /Modelis[:\s]+([A-Za-z0-9 -]{2,40})/i.exec(text)?.[1]?.trim() || "";
  const year = /Pirmosios registracijos data[:\s]+.*?((?:19|20)\d{2})/i.exec(text)?.[1] || "";
  if (!make && !model) return { status: "unknown", summary: "Regitra lapa nav atpazīta" };
  return {
    status: "found",
    summary: [make, model, year].filter(Boolean).join(", ") || "Ir Regitra reģistrā",
    vehicle: make || model || year ? { make, model, year } : undefined,
    flags: { registrationCountry: "LT" },
  };
}

export function parseTraficom(status: number, html: string): VinScanParse {
  if (status === 404) {
    return { status: "unknown", summary: "Traficom lapa nav pieejama (HTTP 404) - atver pārlūkā" };
  }
  if (status === 403 || status === 429) {
    return { status: "unknown", summary: "Traficom: avots bloķē serveri - atver pārlūkā" };
  }
  if (status !== 200) return { status: "unknown", summary: `Traficom HTTP ${status}` };
  const text = html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  const make =
    /(?:Make|Merkki)[:\s]+([A-Za-z0-9][A-Za-z0-9 -]{0,28}?)(?=\s+(?:Model|Malli|Year|Vuosimalli|First|Vin)\b|$)/i
      .exec(text)?.[1]
      ?.trim() || "";
  const model =
    /(?:Model|Malli)(?!\s*year)[:\s]+([A-Za-z0-9][A-Za-z0-9 -]{0,38}?)(?=\s+(?:Year|Vuosimalli|Make|Merkki|First|Vin)\b|$)/i
      .exec(text)?.[1]
      ?.trim() || "";
  const year =
    /(?:Model year|Vuosimalli|(?<!\w)Year)[:\s]+((?:19|20)\d{2})/i.exec(text)?.[1] ||
    /(?:First registration|Ensimmäinen käyttöönotto)[:\s]+.*?((?:19|20)\d{2})/i.exec(text)?.[1] ||
    "";
  if (
    /ei löytynyt|ajoneuvoa ei löytynyt|no vehicle (was )?found|vehicle was not found/i.test(text) &&
    !make &&
    !model
  ) {
    return { status: "none", summary: "Traficom šo VIN neatpazina" };
  }
  if (
    (/suomi\.fi|identify yourself|kirjaudu|e-identif|strong authentication|pankkitunnus|mobile certificate|certificate card|my e-services/i.test(
      text,
    ) ||
      /captcha|recaptcha|just a moment/i.test(text)) &&
    !make &&
    !model
  ) {
    return { status: "unknown", summary: "Traficom captcha netika apieta" };
  }
  if (!make && !model) return { status: "unknown", summary: "Traficom lapa nav atpazīta" };
  return {
    status: "found",
    summary: [make, model, year].filter(Boolean).join(" ") || "Ir Traficom reģistrā",
    vehicle: make || model || year ? { make, model, year } : undefined,
    flags: { registrationCountry: "FI" },
  };
}

/** Redzamais lapas teksts: bez <script>/<style>/<noscript> un atribūtiem (tur bieži atkārtojas meklētais VIN/URL). */
function visibleText(html: string): string {
  return html
    .replace(/<(script|style|noscript|template)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;/g, " ")
    .replace(/\s+/g, " ");
}

/**
 * Izsoļu arhīvi (BidFax, Poctra). Trāpījums TIKAI tad, ja meklētais VIN ir redzamajā tekstā
 * kopā ar lota datiem. Agrāk VIN no skripta (`current_url`) + „Featured cars” bloks + <img> skaits
 * deva viltus „ir izsole, N foto” (piem. WAUZZZF50NA041246).
 */
const AUCTION_NOT_FOUND_RE =
  /not found|page not found|no vehicle|nothing found|no results|no similar cars|were not found|no (auction )?records|vehicle not found|0 vehicles|no cars found/i;

export function parseAuctionArchive(status: number, html: string, vin: string, label: string): VinScanParse {
  if (status === 404) {
    if (label.trim().toLowerCase() === "poctra") {
      return { status: "unknown", summary: "Poctra: lapa nav pieejama (HTTP 404)" };
    }
    return { status: "none", summary: `${label}: nav izsoles ieraksta` };
  }
  if (status === 403 || status === 429) {
    return { status: "unknown", summary: `${label}: avots bloķē serveri - atver pārlūkā` };
  }
  if (status >= 400) return { status: "unknown", summary: `${label} HTTP ${status}` };
  const text = visibleText(html);
  if (/it seems we can['\u2019]t find what you['\u2019]re looking for/i.test(text)) {
    return { status: "none", summary: `${label}: nav izsoles ieraksta` };
  }
  const upperVin = vin.trim().toUpperCase();
  const vinVisible = Boolean(upperVin) && text.toUpperCase().includes(upperVin);
  if (/just a moment|cf-browser|verify you are human/i.test(text) && !vinVisible) {
    return { status: "unknown", summary: `${label}: Cloudflare netika apieta` };
  }
  if (!vinVisible) {
    if (AUCTION_NOT_FOUND_RE.test(text)) return { status: "none", summary: `${label}: nav izsoles ieraksta` };
    return { status: "unknown", summary: `${label}: lapa bez VIN un bez „nav atrasts”` };
  }
  if (/\blot\b|auction|sold|\bbid\b|copart|iaai|damage/i.test(text)) {
    const photos = /(\d+)\s*(photos?|images?|pictures?|foto)/i.exec(text);
    const n = photos ? Number(photos[1]) : NaN;
    const photoCount = Number.isFinite(n) && n > 0 ? n : 0;
    return {
      status: "found",
      summary: photoCount > 0 ? `${label}: ir izsole, ${photoCount} foto` : `${label}: ir izsoles ieraksts`,
      media: photoCount > 0 ? { photoCount } : undefined,
      flags: { photoCount: photoCount || undefined },
      auctions: [{ title: label, photoCount: photoCount || undefined }],
    };
  }
  return { status: "none", summary: `${label}: nav izsoles ieraksta` };
}

export function parseOemRecallHtml(status: number, html: string, vin: string, brand: string): VinScanParse {
  if (status >= 400) return { status: "unknown", summary: `${brand} atsaukumi HTTP ${status}` };
  const text = html.replace(/<[^>]+>/g, " ");
  if (/no recall|(?<!\d)0\s*(?:open\s+)?recalls?|recalls?:?\s*none|nav atsauk/i.test(text)) {
    return { status: "none", summary: `${brand}: atsaukumu nav`, flags: { recallCount: 0 } };
  }
  const count = /(\d+)\s*(?:open\s+|safety\s+)?recalls?/i.exec(text);
  const n = count ? Number(count[1]) : NaN;
  if (Number.isFinite(n) && n > 0) {
    return { status: "found", summary: `${brand}: ${n} atsaukumi`, flags: { recallCount: n } };
  }
  if (/open recall|safety recall|campaign/i.test(text) && text.toUpperCase().includes(vin.toUpperCase())) {
    return { status: "found", summary: `${brand}: ir atsaukuma ieraksts`, flags: { recallCount: 1 } };
  }
  if (text.toUpperCase().includes(vin.toUpperCase()) && /no open recalls|this vehicle is not affected/i.test(text)) {
    return { status: "none", summary: `${brand}: atsaukumu nav`, flags: { recallCount: 0 } };
  }
  return { status: "unknown", summary: `${brand}: atsaukumu lapa nav atpazīta` };
}

export function vehicleFromParts(make: string, model: string, year: string): VinScanVehicle | undefined {
  if (!make && !model && !year) return undefined;
  return { make, model, year };
}
