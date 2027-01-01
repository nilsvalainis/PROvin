/**
 * Ātrie vērtējumi: konkrētā auto kontekstuālie signāli no jau ielasītajiem datiem (Nils 01.01.2027: komentārs nedrīkst būt
 * vispārīgs «modelim ir riski»). Tīra loģika bez tīkla. Skaitļi un valstis paliek tikai iekšējā tekstā (adminam);
 * klientam domātā frāze (`hint`) tos nekad nesatur.
 */
import type { WorkspaceSourceBlocks } from "@/lib/admin-source-blocks";
import { vehicleCountries } from "@/lib/quick-eval-auto-core";
import type { QuickEvalV4Row } from "@/lib/quick-eval-v4";
import type { QuickEvalMileagePoint } from "@/lib/quick-eval-summary";
import type { VinScanIndicator } from "@/lib/vin-scan/types";

export type QuickEvalContextFacts = {
  /** Atšķirīgo nobraukuma rādījumu skaits. */
  readings: number;
  /** Garākais pārtraukums starp rādījumiem (mēneši); 0, ja rādījumu ir <2. */
  gapMonths: number;
  /** Rādījumi ir tikai no sludinājuma (nekādu oficiālo avotu). */
  listingOnly: boolean;
  /** Auto bijis reģistrēts ārpus Latvijas (valstis iekšējam tekstam). */
  foreignCountries: string[];
  listedDays: number | null;
  /** Cenas kritums procentos (pozitīvs skaitlis), ja zināms. */
  priceDropPct: number | null;
  priceDropped: boolean;
  /** Arhīvā ir agrākas bildes vai vēstures ieraksti. */
  archivePhotos: number;
  archiveEntries: number;
  /** Latvijas reģistra (CSDD API) datu nav. */
  noLvRegistry: boolean;
};

export const QUICK_EVAL_SPARSE_GAP_MONTHS = 30;
export const QUICK_EVAL_LONG_SALE_DAYS = 60;
export const QUICK_EVAL_PRICE_DROP_PCT = 3;

/** Ārvalstu reģistri: ieraksts tajos nozīmē, ka auto tur ir bijis reģistrēts. */
const REGISTRY_COUNTRY: Record<string, string> = { mnt_ee: "EE", lkf_ee: "EE", tjekbil: "DK", carinfo: "SE" };

const ARCHIVE_ID_RE = /checkcar|auction|openlane|autobid|auto1|copart|thecarapi|carfax_archive|arhiv/i;

const PREVIEW_ID_RE = /^(?:autodna_precheck|autodna_preview|autoistorija_lt)$/;

function n(v: unknown): number | null {
  const x = Number.parseInt(String(v ?? "").replace(/\D+/g, ""), 10);
  return Number.isFinite(x) ? x : null;
}

/** Fakti no ielasītajiem datiem (ne no jauna tīkla pieprasījuma). */
export function quickEvalContextFacts(input: {
  rows: readonly QuickEvalV4Row[];
  points: readonly QuickEvalMileagePoint[];
  tirgus?: WorkspaceSourceBlocks["tirgus"] | null;
  ccVinCount?: number | null;
  /** CSDD API dati ir. */
  hasCsdd: boolean;
}): QuickEvalContextFacts {
  const pts = input.points;
  let gapMonths = 0;
  for (let i = 1; i < pts.length; i += 1) gapMonths = Math.max(gapMonths, Math.round((pts[i]!.t - pts[i - 1]!.t) / (30.44 * 86_400_000)));

  const foreign = new Set<string>();
  for (const c of vehicleCountries(input.rows as unknown as VinScanIndicator[])) if (c !== "LV" && c !== "EU") foreign.add(c);
  // Avota mītnes valsts (VIN dekoders, izsole, sludinājumu arhīvs) nav auto reģistrācijas valsts - tikai reģistri, kas auto atrada.
  for (const r of input.rows) if (r.status === "found" && REGISTRY_COUNTRY[r.id]) foreign.add(REGISTRY_COUNTRY[r.id]!);

  const t = input.tirgus;
  const listedDays = n(t?.listedForSale);
  const hist = (t?.priceHistory ?? []).filter((r) => Number.isFinite(r.price) && r.price > 0);
  let priceDropPct: number | null = null;
  if (hist.length > 1) {
    const newest = hist[0]!.price;
    const oldest = hist[hist.length - 1]!.price;
    if (oldest > 0 && newest < oldest) priceDropPct = Math.round(((oldest - newest) / oldest) * 100);
  }
  const textDrop = /^\s*[-−–]/.test(String(t?.priceDrop ?? "").trim());
  const priceDropped = (priceDropPct ?? 0) >= QUICK_EVAL_PRICE_DROP_PCT || (priceDropPct == null && textDrop);

  let archivePhotos = Math.max(0, input.ccVinCount ?? 0);
  let archiveEntries = 0;
  for (const r of input.rows) {
    if (r.status !== "found") continue;
    // Priekšskata rindas (AutoDNA, autoistorija.lt) skaitļus dod tekstā: «arhīva foto 13», «9+ ieraksti · bildes», «nobraukums 7».
    if (PREVIEW_ID_RE.test(r.id)) {
      const text = `${r.summary} ${r.detail ?? ""}`;
      archivePhotos = Math.max(archivePhotos, n(text.match(/arhīva foto\s*:?\s*(\d+)/iu)?.[1]) ?? 0, /(?<!bez )(?<!nav )bildes/iu.test(text) ? 1 : 0);
      archiveEntries += (n(text.match(/vēsture\s*:?\s*(\d+)/iu)?.[1]) ?? 0) + (n(text.match(/nobraukums\s*:?\s*(\d+)(?!\s?\d*\s*km)/iu)?.[1]) ?? 0);
      continue;
    }
    const isArchive = ARCHIVE_ID_RE.test(r.id) || (r.auctions?.length ?? 0) > 0;
    if (!isArchive) continue;
    archivePhotos = Math.max(archivePhotos, r.media?.photoCount ?? 0);
    archiveEntries += (r.auctions?.length ?? 0) + (ARCHIVE_ID_RE.test(r.id) ? (r.mileage?.length ?? 0) : 0);
  }

  return {
    readings: pts.length,
    gapMonths,
    listingOnly: pts.length > 0 && pts.every((p) => p.kind === "listing"),
    foreignCountries: [...foreign].sort(),
    listedDays,
    priceDropPct,
    priceDropped,
    archivePhotos,
    archiveEntries,
    noLvRegistry: !input.hasCsdd,
  };
}

/** Klientam drošas frāzes (teikumi bez skaitļiem, valstīm un avotiem) - arī rezerves teksts. */
export const QUICK_EVAL_CONTEXT_SENTENCES = {
  foreign_history: "Auto agrāk ir bijis reģistrēts ārvalstīs, un šis dzīves posms jāpārbauda atsevišķi.",
  mileage_sparse_one: "Publiski pieejamā informācija par nobraukumu ir nepilnīga, tāpēc nobraukuma attīstību pa gadiem šobrīd nevar izsekot.",
  mileage_sparse_gap: "Starp nobraukuma rādījumiem vēsturē ir ilgs pārtraukums, tāpēc nobraukuma attīstību šajā posmā nevar droši izsekot.",
  archive_material: "Ir agrākas bildes un vēstures ieraksti, kurus vērts salīdzināt ar auto pašreizējo stāvokli.",
  long_on_sale: "Vērts pajautāt pārdevējam, kāpēc auto tik ilgi ir pārdošanā.",
  long_on_sale_price: "Vērts pajautāt pārdevējam, kāpēc auto vēl ir pārdošanā.",
  no_lv_registry: "Vietējā reģistra dati šobrīd nav redzami, tāpēc publiski pieejamā informācija ir nepilnīga.",
} as const;

export type QuickEvalContextSignal = {
  id: "foreign_history" | "mileage_sparse" | "long_on_sale" | "archive_material" | "no_lv_registry";
  title: string;
  /** Iekšējs paskaidrojums adminam (drīkst ar skaitļiem). */
  text: string;
  /** Teikums klientam (bez skaitļiem/valstīm/avotiem). */
  sentence: string;
};

const months = (m: number) => (m >= 24 ? `${Math.round(m / 12)} gadi` : `${m} mēn.`);

/** Kontekstuālie signāli secībā, kādā tos rāda (svarīgākie pirmie). */
export function quickEvalContextSignals(f: QuickEvalContextFacts): QuickEvalContextSignal[] {
  const out: QuickEvalContextSignal[] = [];
  if (f.foreignCountries.length) {
    out.push({
      id: "foreign_history",
      title: "Auto ievests vai agrāk reģistrēts ārvalstīs",
      text: `Valstis: ${f.foreignCountries.join(", ")}`,
      sentence: QUICK_EVAL_CONTEXT_SENTENCES.foreign_history,
    });
  }
  if (f.readings >= 1 && f.readings <= 1) {
    out.push({
      id: "mileage_sparse",
      title: f.listingOnly ? "Tikai sludinājuma nobraukums" : "Tikai viens nobraukuma rādījums",
      text: `${f.readings} rādījums${f.listingOnly ? " (tikai sludinājums)" : ""}`,
      sentence: QUICK_EVAL_CONTEXT_SENTENCES.mileage_sparse_one,
    });
  } else if (f.readings >= 2 && f.gapMonths >= QUICK_EVAL_SPARSE_GAP_MONTHS) {
    out.push({
      id: "mileage_sparse",
      title: f.readings === 2 ? "Maz nobraukuma rādījumu, liels pārtraukums" : "Liels pārtraukums starp nobraukuma rādījumiem",
      text: `${f.readings} rādījumi, garākais pārtraukums ${months(f.gapMonths)}`,
      sentence: QUICK_EVAL_CONTEXT_SENTENCES.mileage_sparse_gap,
    });
  }
  if (f.archivePhotos > 0 || f.archiveEntries > 0) {
    out.push({
      id: "archive_material",
      title: "Arhīvā ir agrākas bildes vai vēstures ieraksti",
      text: [f.archivePhotos ? `${f.archivePhotos} foto` : "", f.archiveEntries ? `${f.archiveEntries} ieraksti` : ""].filter(Boolean).join(", "),
      sentence: QUICK_EVAL_CONTEXT_SENTENCES.archive_material,
    });
  }
  const long = (f.listedDays ?? 0) >= QUICK_EVAL_LONG_SALE_DAYS;
  if (long || f.priceDropped) {
    out.push({
      id: "long_on_sale",
      title: long && f.priceDropped ? "Ilgi pārdošanā, cena kritusi" : long ? "Ilgi pārdošanā" : "Cena sludinājumā kritusi",
      text: [f.listedDays != null ? `Pārdošanā ${f.listedDays} dienas` : "", f.priceDropPct ? `cena -${f.priceDropPct} %` : f.priceDropped ? "cena kritusi" : ""].filter(Boolean).join(", "),
      sentence: long ? QUICK_EVAL_CONTEXT_SENTENCES.long_on_sale : QUICK_EVAL_CONTEXT_SENTENCES.long_on_sale_price,
    });
  }
  if (f.noLvRegistry) {
    out.push({
      id: "no_lv_registry",
      title: "Latvijas reģistra datu nav",
      text: "CSDD dati nav ielasīti vai auto nav Latvijas reģistrā",
      sentence: QUICK_EVAL_CONTEXT_SENTENCES.no_lv_registry,
    });
  }
  return out;
}
