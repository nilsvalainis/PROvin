/**
 * Cilne «Mājaslapa»: ko un kā auto rāda dzintarzemeauto.lv. Tīra loģika (bez tīkla un noslēpumiem).
 * Sūtāmo ierakstu veido TIKAI no `SITE_FIELD_KEYS` - iepirkuma cena, izmaksas, piezīmes, numurzīme, atslēgas
 * un klienti tajā nenonāk (sk. iriss-site.test.ts).
 */
import { autoparksCarArchived, type AutoparksCar } from "@/lib/iriss-autoparks";
import { autoparksV2Basics, emptyV2Web, V2_WEB_MAX_PHOTOS, type AutoparksCarV2, type V2VatMode, type V2Web } from "@/lib/iriss-autoparks-v2";
import { priceSheetState } from "@/lib/iriss-autoparks-v2-cenu-lapa";

export const SITE_URL = "https://www.dzintarzemeauto.lv";
export const siteCarUrl = (slug: string) => `${SITE_URL}/lv/auto-katalogs/${slug.replace(/^\/+/, "")}`;

export const SITE_BODY_TYPES = [
  ["suv", "Apvidus"],
  ["hatchback", "Hečbeks"],
  ["cabrio", "Kabriolets"],
  ["coupe", "Kupeja"],
  ["microbus", "Mikroautobuss"],
  ["minivan", "Minivens"],
  ["pickup", "Pikaps"],
  ["sedan", "Sedans"],
  ["universal", "Universāls"],
  ["moto", "Motocikls"],
  ["velo", "Velosipēds"],
  ["other", "Cits"],
] as const;

export function siteBodyTypeLv(v: string): string {
  return SITE_BODY_TYPES.find(([k]) => k === v)?.[1] ?? "";
}

/** Vienīgie lauki, kas drīkst aizceļot uz mājaslapu. */
export const SITE_FIELD_KEYS = [
  "make",
  "model",
  "year",
  "month",
  "ta_year",
  "ta_month",
  "engine",
  "engine_type",
  "kw",
  "gearbox",
  "mileage",
  "seats",
  "color",
  "krasas_kods",
  "vin",
  "type",
  "price",
  "new_price",
  "pvn_cena",
  "freeall",
  "tradein",
  "short_name",
  "description_lv",
] as const;
export type SiteFieldKey = (typeof SITE_FIELD_KEYS)[number];
export type SiteFields = Partial<Record<SiteFieldKey, string | number>>;

export const SITE_FIELD_LV: Record<SiteFieldKey, string> = {
  make: "Marka",
  model: "Modelis",
  year: "Gads",
  month: "Mēnesis",
  ta_year: "Apskates gads",
  ta_month: "Apskates mēnesis",
  engine: "Dzinēja tilpums",
  engine_type: "Degviela",
  kw: "Jauda",
  gearbox: "Ātrumkārba",
  mileage: "Nobraukums",
  seats: "Sēdvietas",
  color: "Krāsa",
  krasas_kods: "Krāsas apzīmējums",
  vin: "VIN",
  type: "Virsbūves tips",
  price: "Cena",
  new_price: "Akcijas cena",
  pvn_cena: "PVN iekļauts",
  freeall: "Garantija",
  tradein: "Trade-In",
  short_name: "Teksts zem nosaukuma",
  description_lv: "Apraksts",
};

const VALUE_LV: Partial<Record<SiteFieldKey, Record<string, string>>> = {
  engine_type: { petrol: "Benzīns", petrolgas: "Benzīns/gāze", diesel: "Dīzelis", hybrid: "Hibrīds", electric: "Elektro" },
  gearbox: { automatic: "Automāts", manual: "Manuāla" },
  color: {
    white: "Balta",
    brown: "Brūna",
    yellow: "Dzeltena",
    lightblue: "Gaiši zila",
    black: "Melna",
    orange: "Oranža",
    gray: "Pelēka",
    red: "Sarkana",
    silver: "Sudraba",
    darkred: "Tumši sarkana",
    purple: "Violeta",
    green: "Zaļa",
    blue: "Zila",
  },
  type: Object.fromEntries(SITE_BODY_TYPES),
};

/** Vērtība atšķirību sarakstam. */
export function siteValueLv(key: SiteFieldKey, raw: unknown): string {
  const v = raw == null ? "" : String(raw).trim();
  if (key === "pvn_cena" || key === "freeall" || key === "tradein") return Number(v) ? "Jā" : "Nē";
  if (!v || (Number.isFinite(Number(v)) && Number(v) === 0)) return "-";
  const word = VALUE_LV[key]?.[v];
  if (word) return word;
  const n = Number(v);
  if (!Number.isFinite(n)) return key === "description_lv" ? v.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() : v;
  const group = (x: number) => String(x).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  if (key === "price" || key === "new_price") return `${group(Math.round(n))} €`;
  if (key === "mileage") return `${group(Math.round(n))} km`;
  if (key === "kw") return `${n} kW`;
  return v.replace(/\.0+$/, "");
}

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

/** Degviela mājaslapas vārdnīcā; nesaprotamu nesūta. */
export function siteFuel(raw: string): string {
  const s = fold(raw);
  if (!s.trim()) return "";
  const el = /elek|electr|\bev\b/.test(s);
  const petrol = /benz|petrol|gasoline|otto/.test(s);
  const diesel = /diz|dies/.test(s);
  if (/hibr|hybr/.test(s) || (el && (petrol || diesel))) return "hybrid";
  if (el) return "electric";
  if (diesel) return "diesel";
  if (petrol) return /gaze|\bgas\b|lpg|cng|autogas/.test(s) ? "petrolgas" : "petrol";
  return "";
}

export function siteGearbox(raw: string): string {
  const s = fold(raw);
  if (/autom|dsg|dct|cvt|tronic|variator|torque|robot/.test(s)) return "automatic";
  if (/manu|mehan|mechan|schalt/.test(s)) return "manual";
  return "";
}

export function siteColor(raw: string): string {
  const s = fold(raw);
  if (/(tums|dark|dunkel).*(sark|red|rot)|bordo|burgund/.test(s)) return "darkred";
  if (/(gais|light|hell).*(zil|blue|blau)/.test(s)) return "lightblue";
  const map: Array<[RegExp, string]> = [
    [/sudrab|silver|silber/, "silver"],
    [/pelek|gr[ae]y|grau/, "gray"],
    [/meln|black|schwarz/, "black"],
    [/balt|white|weiss|weiß/, "white"],
    [/violet|purpl|lila/, "purple"],
    [/oranz|orange/, "orange"],
    [/dzelt|yellow|gelb/, "yellow"],
    [/brun|brown|braun/, "brown"],
    [/zal|green|grun/, "green"],
    [/sark|\bred\b|\brot\b/, "red"],
    [/zil|blue|blau/, "blue"],
  ];
  return map.find(([re]) => re.test(s))?.[1] ?? "";
}

/** «PVN iekļauts»: ar roku; citādi pēc PVN režīma Dokumentos (neto/PVN - jā, margin - nē); nav zināms - null. */
export function siteVatIncluded(web: Pick<V2Web, "vatIncluded">, mode: V2VatMode): boolean | null {
  if (web.vatIncluded != null) return web.vatIncluded;
  if (mode === "net" || mode === "gross") return true;
  return mode === "margin" ? false : null;
}

/** Cena mājaslapai = cenu lapas cena; pārdošanas cenu (iekšēja) NEKAD nesūta. */
export function sitePriceEur(car: Pick<AutoparksCar, "listPriceEur">, v2: Pick<AutoparksCarV2, "priceSheet">): number | null {
  const p = v2.priceSheet.listPriceEur ?? car.listPriceEur ?? null;
  return p != null && p > 0 ? p : null;
}

export function buildSiteFields(car: AutoparksCar, v2: AutoparksCarV2): SiteFields {
  const b = autoparksV2Basics(car, v2);
  const web = v2.web ?? emptyV2Web();
  const first = b.firstRegDate.value.match(/^(\d{4})-(\d{2})/);
  const ta = b.extras.inspectionUntil.match(/(\d{2})\.(\d{4})$/);
  const fuel = siteFuel(b.sale?.fuel.value ?? "");
  const cm3 = b.displacementCm3.value;
  const vat = siteVatIncluded(web, v2.purchase.vat.mode);
  const flag = (v: boolean | null) => (v == null ? undefined : v ? 1 : 0);
  const vin = b.vin.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
  const desc = web.descriptionLv.trim();
  const all: Record<SiteFieldKey, string | number | null | undefined> = {
    make: b.make,
    model: b.model,
    year: first ? Number(first[1]) : Number(b.year) || null,
    month: first ? Number(first[2]) : null,
    ta_year: ta ? Number(ta[2]) : null,
    ta_month: ta ? Number(ta[1]) : null,
    engine: cm3 != null && fuel !== "electric" ? Math.round(cm3 / 100) / 10 : null,
    engine_type: fuel,
    kw: b.powerKw.value != null ? Math.round(b.powerKw.value) : null,
    gearbox: siteGearbox(b.gearbox.value),
    mileage: b.mileageKm.value != null && b.mileageKm.value > 0 ? Math.round(b.mileageKm.value) : null,
    seats: b.sale?.seats.value,
    color: siteColor(b.color),
    krasas_kods: web.colorLabel,
    vin: vin.length >= 5 && vin.length <= 20 ? vin : "",
    type: siteBodyTypeLv(web.bodyType) ? web.bodyType : "",
    price: sitePriceEur(car, v2),
    new_price: web.actionPriceEur,
    pvn_cena: flag(vat),
    freeall: flag(web.warranty),
    tradein: flag(web.tradeIn),
    short_name: v2.priceSheet.equipmentLine || car.equipmentLine || "",
    // Aprakstu, kas sasaistot paņemts no mājaslapas un nav mainīts, atpakaļ nesūta (tur tas var būt noformēts).
    description_lv: web.sync?.descBase && web.sync.descBase === desc ? "" : desc,
  };
  const out: SiteFields = {};
  for (const k of SITE_FIELD_KEYS) {
    const v = all[k];
    if (web.sync?.keep?.[k] !== undefined && web.sync.keep[k] === String(v)) continue;
    if (v !== null && v !== undefined && v !== "") out[k] = v;
  }
  return out;
}

/** Agrāk sūtīta, tagad izņemta akcijas cena vai krāsas apzīmējums jānotīra arī mājaslapā. Citus laukus nekad. */
export function siteClearKeys(fields: SiteFields, sentKeys: readonly string[]): Array<"new_price" | "krasas_kods"> {
  return (["new_price", "krasas_kods"] as const).filter((k) => sentKeys.includes(k) && fields[k] === undefined);
}

export type SiteState = { visible: boolean; soon: boolean; reserved: boolean };

/** Vai auto jābūt redzamam: «Rādīt» ieslēgts un auto nav pārdots vai arhīvā. */
export function siteState(car: AutoparksCar, v2: AutoparksCarV2): SiteState {
  const visible = Boolean(v2.web?.show) && car.status !== "sold" && !autoparksCarArchived(car);
  const s = priceSheetState(car, v2);
  return { visible, soon: visible && s === "soon", reserved: visible && s === "reserved" };
}

/**
 * Kas trūkst pilnam sludinājumam - tikai brīdinājums, sūtīšanu neaptur.
 * `onPage`: lauki, kas dzīvajā lapā jau ir aizpildīti (`siteOnPageKeys`); tos nesauc par trūkstošiem. Ja nav nekur, paliek.
 */
export function siteMissing(fields: SiteFields, opts: { photos: number | null; description: boolean; onPage?: readonly string[] }): string[] {
  const out: string[] = [];
  const onPage = new Set(opts.onPage ?? []);
  for (const k of ["make", "model", "year", "mileage", "price", "type", "engine_type", "gearbox", "color"] as const) {
    if (fields[k] === undefined && !onPage.has(k)) out.push(SITE_FIELD_LV[k]);
  }
  if (!opts.description && !onPage.has("description_lv")) out.push(SITE_FIELD_LV.description_lv);
  if (opts.photos === 0) out.push("Bildes");
  return out;
}

/** Bildes mājaslapai secībā: izvēlētās, kas vēl eksistē; bez izvēles - visas, galvenā pirmā. */
export function sitePhotoOrder(photoIds: readonly string[] | null, candidates: readonly string[], mainId = ""): string[] {
  const have = new Set(candidates);
  if (photoIds) return photoIds.filter((id) => have.has(id)).slice(0, V2_WEB_MAX_PHOTOS);
  const rest = candidates.filter((id) => id !== mainId);
  return [...(have.has(mainId) ? [mainId] : []), ...rest].slice(0, V2_WEB_MAX_PHOTOS);
}

/** Sasaistīts jau esošs auto un bildes vēl nav izvēlētas - mājaslapā paliek tās, kas tur ir. */
export function siteKeepsPhotos(web: V2Web): boolean {
  return web.photoIds === null && Boolean(web.sync?.siteId) && !web.sync!.created;
}

export type SiteCurrent = {
  type: string;
  krasas_kods: string;
  new_price: number;
  pvn_cena: number;
  freeall: number;
  tradein: number;
  freeocta?: number;
  freefuel?: number;
  description: string;
};

/** Pirmā sasaiste: tukšos Mājaslapas laukus aizpilda no esošā sludinājuma; jau ievadīto neaiztiek. */
export function adoptSiteValues(web: V2Web, cur: SiteCurrent, mode: V2VatMode): V2Web {
  const desc = cur.description.trim();
  return {
    ...web,
    bodyType: web.bodyType || (siteBodyTypeLv(cur.type) ? cur.type : ""),
    colorLabel: web.colorLabel || cur.krasas_kods,
    actionPriceEur: web.actionPriceEur ?? (cur.new_price > 0 ? cur.new_price : null),
    vatIncluded: siteVatIncluded(web, mode) == null ? Boolean(cur.pvn_cena) : web.vatIncluded,
    warranty: web.warranty ?? Boolean(cur.freeall),
    tradeIn: web.tradeIn ?? Boolean(cur.tradein),
    descriptionLv: web.descriptionLv || desc,
  };
}

export type SiteCandidate = { id: number; title: string; year: string; mileage: number; price: number; vin_match: boolean; plink: string };
export type SiteDiffRow = { label: string; from: string; to: string };

/** Ar roku rakstīti mājaslapas lauki: sasaistot esošu auto, tie paliek, ja lapā jau ir aizpildīti. */
export const SITE_KEEP_KEYS = ["short_name", "color"] as const;

export function siteKeepValues(diff: unknown): Record<string, string> {
  if (!diff || typeof diff !== "object") return {};
  const d = diff as Record<string, unknown>;
  return Object.fromEntries(
    SITE_KEEP_KEYS.flatMap((k) => {
      const v = d[k];
      return Array.isArray(v) && String(v[0] ?? "").trim() && String(v[1] ?? "") ? [[k, String(v[1])]] : [];
    }),
  );
}

/** Lauki, kas mājaslapā jau bija aizpildīti (salīdzinājuma kreisā puse nav tukša). */
export function sitePageKeys(diff: unknown): string[] {
  if (!diff || typeof diff !== "object") return [];
  const d = diff as Record<string, unknown>;
  return SITE_FIELD_KEYS.filter((k) => Array.isArray(d[k]) && String((d[k] as unknown[])[0] ?? "").trim() !== "");
}

/** Lauki, kas dzīvajā lapā ir aizpildīti: jau nosūtītie, lapas paturētie, sasaistes brīdī atrastie un lapas apraksts. */
export function siteOnPageKeys(sync: V2Web["sync"]): string[] {
  if (!sync?.siteId) return [];
  return [...sync.sentKeys, ...Object.keys(sync.keep), ...(sync.pageKeys ?? []), ...(sync.descBase.trim() ? ["description_lv"] : [])];
}

export function siteDiffRows(diff: unknown): SiteDiffRow[] {
  if (!diff || typeof diff !== "object") return [];
  const d = diff as Record<string, unknown>;
  const kept = siteKeepValues(diff);
  return SITE_FIELD_KEYS.flatMap((k) => {
    const v = d[k];
    return Array.isArray(v) && !(k in kept) ? [{ label: SITE_FIELD_LV[k], from: siteValueLv(k, v[0]), to: siteValueLv(k, v[1]) }] : [];
  });
}

/** Atšķirības, kas nav lauki: redzamība, «Drīzumā», «Rezervēts» un jau izvēlētas bildes. */
export function siteStateDiff(
  now: { status?: number; photos?: number; current?: { freeocta?: number; freefuel?: number } },
  next: SiteState,
  photoIds: readonly string[] | null,
): SiteDiffRow[] {
  const yes = (v: unknown) => (v ? "Jā" : "Nē");
  const rows: SiteDiffRow[] = [
    { label: "Redzams lapā", from: yes(now.status), to: yes(next.visible) },
    { label: "Drīzumā", from: yes(now.current?.freeocta), to: yes(next.soon) },
    { label: "Rezervēts", from: yes(now.current?.freefuel), to: yes(next.reserved) },
  ];
  if (photoIds?.length) rows.push({ label: "Bildes", from: String(now.photos ?? 0), to: String(photoIds.length) });
  return rows.filter((r) => r.from !== r.to);
}

const ERROR_LV: Record<string, string> = {
  nav_iestatits: "Savienojums nav iestatīts",
  paraksts: "Mājaslapa noraidīja savienojumu (noslēpums nesakrīt)",
  laiks: "Mājaslapa noraidīja savienojumu (pulksteņi nesakrīt)",
  savienojums: "Mājaslapa neatbild",
  marka: "Mājaslapā nav šādas markas",
  bilde: "Dažas bildes neizdevās nolasīt, pārējais nosūtīts",
  modelis: "Trūkst modeļa",
  gads: "Trūkst izlaiduma gada",
  klienta_auto: "Šis auto mājaslapā pieder klientam",
  jau_sasaistits: "Šis auto mājaslapā jau sasaistīts ar citu Autoparka auto",
  nav_sasaistits: "Auto mājaslapā vairs nav",
  limits: "Mājaslapa saņem par daudz pieprasījumu, pamēģini pēc 10 minūtēm",
};

export function siteErrorLv(code: string): string {
  return ERROR_LV[code] ?? "Neizdevās nosūtīt uz mājaslapu";
}

/** Ko cilne «Mājaslapa» saņem no servera. */
export type SiteView = {
  web: Omit<V2Web, "sync">;
  /** Ko dod PVN režīms Dokumentos, ja nav izvēlēts ar roku. */
  vatAuto: boolean;
  missing: string[];
  /** Lauki, kas dzīvajā lapā jau ir aizpildīti (`siteOnPageKeys`). */
  onPage: string[];
  price: number | null;
  sold: boolean;
  configured: boolean;
  linked: boolean;
  url: string;
  sentAt: string;
  error: string;
  keepsPhotos: boolean;
  sitePhotos: number;
  mainPhotoId: string;
};

export function siteView(car: AutoparksCar, v2: AutoparksCarV2, configured: boolean): SiteView {
  const web = v2.web ?? emptyV2Web();
  const { sync, ...rest } = web;
  return {
    web: rest,
    vatAuto: siteVatIncluded({ vatIncluded: null }, v2.purchase.vat.mode) ?? false,
    missing: siteMissing(buildSiteFields(car, v2), { photos: null, description: Boolean(web.descriptionLv.trim()), onPage: siteOnPageKeys(sync) }),
    onPage: siteOnPageKeys(sync),
    price: sitePriceEur(car, v2),
    sold: car.status === "sold" || autoparksCarArchived(car),
    configured,
    linked: Boolean(sync?.siteId),
    url: sync?.slug ? siteCarUrl(sync.slug) : "",
    sentAt: sync?.at ?? "",
    error: sync?.error ?? "",
    keepsPhotos: siteKeepsPhotos(web),
    sitePhotos: sync?.sitePhotos ?? 0,
    mainPhotoId: v2.mainPhoto?.dropboxId ?? "",
  };
}
