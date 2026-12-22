/**
 * PDF regresijas pasūtījumi (22.12.2026): izdomāti, bet īstas formas dati, kas iet pa to pašu ceļu kā admina «Ģenerēt PDF»
 * (darba vietas bloki -> `toPdf…` -> payload). Visi VIN, numuri, vārdi un summas ir izdomāti (publisks repo).
 */
import {
  createDefaultSourceBlocks,
  emptyCitiAvotiSection,
  emptyCsddFields,
  toPdfCarfaxBlock,
  toPdfLtabManualBlock,
  toPdfManualVendorBlocks,
  type WorkspaceSourceBlocks,
} from "@/lib/admin-source-blocks";
import type { ClientReportPayload } from "@/lib/client-report-html";
import type { ClientReportLang } from "@/lib/client-report-i18n";
import {
  applyClientReportTranslatedTexts,
  collectClientReportTranslatableTexts,
} from "@/lib/client-report-translatable-fields";
import { applyCsddPasteToForm, parseCsddPaste } from "@/lib/csdd-paste-parse";
import { emptyLtabCertificate, type LtabCertificateClaim } from "@/lib/ltab-report-extract";
import { emptyOutvinDealerReport, emptyOutvinVehicleInfo, type OutvinVehicleInfo } from "@/lib/outvin-dealer-types";
import { DEALER_ONLY_PDF_VISIBILITY, mergePdfVisibility, type PdfVisibilitySettings } from "@/lib/pdf-visibility";

export const PDF_REGRESSION_NOW = Date.UTC(2026, 11, 22, 10, 0, 0);
export const PDF_REGRESSION_PHOTO = "data:image/jpeg;base64,/9j/izdomats";

type CsddOpts = {
  model: string;
  plate?: string;
  status?: string;
  vin: string;
  year: number;
  kw?: number;
  cm3?: number;
  fuel?: string;
  type?: string;
  prev?: string;
  /** Pirmā reģistrācija (jebkurā valstī). */
  firstReg?: string;
  /** Īpašnieku notikumi Latvijā (pirmais = pirmā reģistrācija). */
  owners?: string[];
  mileage?: [string, number][];
  inspections?: { date: string; rating: 0 | 1 | 2; defects?: [string, number, string][] }[];
};

const RATING = ["0 - Teicamā tehniskā stāvoklī", "1 - Ar pieļaujamiem defektiem", "2 - Ar mēneša laikā labojamiem defektiem"];

/** e.csdd izdrukas teksts (jaunais formāts) no īsa apraksta. */
export function csddText(o: CsddOpts): string {
  const L: string[] = ["Aizliegumi", "Nav", "Būtiski bojājumi CSNg", "Informācija no policijas:Nav", "Informācija no apdrošinātājiem:Nav", "Reģistrācijas dati"];
  if (o.plate) L.push(`Reģistrācijas numurs ${o.plate}`);
  L.push(`Statuss ${o.status ?? "Uzskaitē"}`, `Marka Modelis ${o.model}`, "Pilna masa (kg) 2300", "Pašmasa (kg) 1700");
  L.push(`Transportlīdzekļa veids ${o.type ?? "Vieglais"}`, "Sēdvietu skaits 5", `Degviela ${o.fuel ?? "Dīzeļdegviela"}`);
  if (o.kw) L.push(`Motora maksimālā jauda (kW):\t${o.kw}`);
  if (o.cm3) L.push(`Motora tilpums (cm3):\t${o.cm3}`);
  L.push(`VIN ${o.vin}`, `Izlaiduma gads ${o.year}`);
  if (o.firstReg) L.push(`Pirmās reģistrācijas datums: ${o.firstReg}`);
  if (o.prev) L.push(`Iepriekšējās reģistrācijas valsts ${o.prev}`);
  if (o.owners?.length) {
    L.push("Transportlīdzekļa reģistrācija", ` No ${o.owners[0]!.replace(/\./g, "/")} ${o.owners.length} īpašnieki`);
    o.owners.forEach((d, i) => L.push(`${d} - ${i === 0 ? "Pirmā reģistrācija Latvijā" : "Īpašnieka maiņa"}`));
  }
  const last = o.inspections?.[0];
  if (last) {
    const km = o.mileage?.find(([d]) => d === last.date)?.[1];
    const y = Number(last.date.slice(6)) + 1;
    L.push("Pēdējā tehniskā apskate", `TA datums ${last.date}`, `Nākošā TA ${last.date.slice(0, 6)}${y}`);
    if (km) L.push(`Odometra rādījums ${km}`);
    L.push(`Novērtējums ${RATING[last.rating]}`);
  }
  if (o.mileage?.length) L.push("Nobraukuma vēsture", "Nobraukums, datums", ...o.mileage.map(([d, km]) => `${km}- ${d}`));
  if (o.inspections?.length) {
    L.push("Tehnisko apskašu vēsture");
    for (const i of o.inspections) {
      L.push(`Apskates datums ${i.date}`, "Apskates tips pamatpārbaude", `Novērtējums ${RATING[i.rating]}`);
      if (i.defects?.length) L.push(" Kods Novērtējums Trūkumi vai bojājumi", ...i.defects.map(([c, r, t]) => `${c} ${r} ${t}`));
    }
  }
  return L.join("\n");
}

type ServiceRow = [date: string, km: string, location: string, works: string];
type DealerOpts = { info?: Partial<OutvinVehicleInfo>; works?: ServiceRow[]; equipment?: [string, string][]; comments?: string; translations?: Record<string, string> };

type VendorOpts = {
  mileage?: [string, string, string][];
  incidents?: [string, string, string][];
  damage?: [string, string, string, string, string][];
  timeline?: { date: string; country: string; description: string; odometer?: string; details?: string; includeInPdf?: boolean }[];
  comments?: string;
};

type AuctionOpts = { sales: [date: string, venue: string, km: string, price: string, status: string][]; photos?: boolean };

export type PdfRegressionCase = {
  id: string;
  vin: string | null;
  csdd?: CsddOpts;
  dealer?: DealerOpts;
  autodna?: VendorOpts;
  carvertical?: VendorOpts;
  registry?: Partial<Record<"tjekbil" | "finnik" | "carinfo" | "traficom_fi" | "mnt_ee", { mileage?: [string, string, string][]; timeline?: [string, string, string, string][]; owners?: string; notes?: string }>>;
  auctions?: AuctionOpts;
  ltab?: { claims: LtabCertificateClaim[]; from?: string; to?: string };
  citi?: (VendorOpts & { label: string })[];
  listing?: { url: string; km: string; date: string; prices?: [string, number][]; analysis?: string };
  texts?: { iriss?: string; risks?: string; inspection?: string; price?: string; mileage?: string; incidents?: string };
  order?: Partial<ClientReportPayload>;
  kind?: ClientReportPayload["pdfReportKind"];
  visibility?: Partial<PdfVisibilitySettings>;
};

function vendor<T extends object>(base: T, v: VendorOpts | undefined): T {
  if (!v) return base;
  return {
    ...base,
    serviceHistory: (v.mileage ?? []).map(([date, odometer, country]) => ({ date, odometer, country })),
    incidents: (v.incidents ?? []).map(([csngDate, lossAmount, incidentNo]) => ({ csngDate, lossAmount, incidentNo })),
    damageDetails: (v.damage ?? []).map(([date, country, lossAmount, damagedSides, damageGroups]) => ({ date, country, lossAmount, damagedSides, damageGroups })),
    vehicleHistoryTimeline: (v.timeline ?? []).map((t) => ({ includeInPdf: true, ...t })),
    comments: v.comments ?? "",
  };
}

function blocksOf(c: PdfRegressionCase): WorkspaceSourceBlocks {
  const b = createDefaultSourceBlocks();
  if (c.csdd) {
    const raw = csddText(c.csdd);
    b.csdd = applyCsddPasteToForm({ ...emptyCsddFields(), rawUnprocessedData: raw }, raw, parseCsddPaste(raw));
  }
  b.autodna = vendor(b.autodna, c.autodna);
  b.carvertical = vendor(b.carvertical, c.carvertical);
  for (const [key, r] of Object.entries(c.registry ?? {})) {
    const k = key as "tjekbil";
    b[k] = {
      ...b[k],
      mileage: (r.mileage ?? []).map(([date, odometer, country]) => ({ date, odometer, country, origin: "" })),
      timeline: (r.timeline ?? []).map(([date, odometer, country, event]) => ({ date, odometer, country, event })),
      ownersSummary: r.owners ?? "",
      autoNotes: r.notes ?? "",
    };
  }
  if (c.dealer) {
    b.auto_records = {
      ...b.auto_records,
      comments: c.dealer.comments ?? "",
      ...(c.dealer.translations ? { equipmentTranslations: c.dealer.translations } : {}),
      serviceHistory: (c.dealer.works ?? []).filter((w) => w[1]).map(([date, odometer]) => ({ date, odometer, country: "" })),
      serviceWorks: (c.dealer.works ?? []).map(([date, odometer, location, works]) => ({ date, odometer, location, works })),
      outvinReport: {
        ...emptyOutvinDealerReport(),
        vehicleInfo: { ...emptyOutvinVehicleInfo(), ...c.dealer.info },
        equipment: (c.dealer.equipment ?? []).map(([code, description]) => ({ code, description })),
      },
    };
  }
  if (c.auctions) {
    b.cc_vin = {
      ...b.cc_vin,
      sales: c.auctions.sales.map(([date, venue, odometer, price, status]) => ({ date, venue, odometer, price, status })),
      photoGroups: c.auctions.photos
        ? c.auctions.sales.map(([date, venue], i) => ({
            id: `g${i}`,
            title: `${venue} · ${date.split(".").reverse().join("-")}`,
            photos: [0, 1, 2].map((n) => ({ id: `ph_${i}_${n}`, sourceUrl: `https://img.example/${i}-${n}.jpg`, contentHash: `h${i}${n}` })),
          }))
        : [],
    } as unknown as typeof b.cc_vin;
  }
  if (c.ltab) {
    b.ltab = {
      ...b.ltab,
      rows: c.ltab.claims.map((x) => ({ incidentNo: "Latvija", csngDate: x.date, lossAmount: x.amount ? `${x.amount} €` : "" })),
      certificate: {
        ...emptyLtabCertificate(),
        issuedAt: "21.12.2026 11:29:16",
        makeModel: c.csdd?.model ?? "",
        year: String(c.csdd?.year ?? ""),
        plate: c.csdd?.plate ?? "",
        accidentCount: String(c.ltab.claims.length),
        insuredFrom: c.ltab.from ?? "01.03.2019",
        insuredTo: c.ltab.to ?? "21.12.2026",
        insuredDays: "2826",
        claims: c.ltab.claims,
        footerNote: "Izziņa ir sagatavota automātiski no OCTA informācijas sistēmas.",
      },
    };
  }
  if (c.citi) b.citi_avoti = { sections: c.citi.map((s) => ({ ...vendor(emptyCitiAvotiSection(), s), label: s.label })) };
  if (c.listing) {
    const rows = c.listing.prices ?? [];
    b.tirgus = {
      ...b.tirgus,
      listingCreated: c.listing.date,
      listedForSale: "34",
      priceDrop: rows.length > 1 ? String(rows[0]![1] - rows[rows.length - 1]![1]) : "",
      listingMileageOdometer: c.listing.km,
      listingMileageDate: c.listing.date,
      listingMileageCountry: "Latvija",
      priceHistory: rows.map(([date, price], i) => ({ date, price, mileage: Number(c.listing!.km), year: c.csdd?.year ?? null, delta: rows[i + 1] ? price - rows[i + 1]![1] : 0 })),
    };
    b.listing_analysis = { ...b.listing_analysis, listingSalesContext: c.listing.analysis ?? "" };
  }
  return b;
}

export function pdfRegressionPayload(c: PdfRegressionCase): ClientReportPayload {
  const b = blocksOf(c);
  const dealer = c.kind === "dealer";
  const t = c.texts ?? {};
  return {
    sessionId: `cs_reg_${c.id}`,
    isDemo: false,
    vin: c.vin,
    created: Date.UTC(2026, 11, 20) / 1000,
    amountTotal: dealer ? 2999 : 9999,
    currency: "eur",
    paymentStatus: "paid",
    listingUrl: c.listing?.url ?? null,
    customerEmail: "klients@example.com",
    customerPhone: null,
    customerName: "Testa Klients",
    contactMethod: null,
    notes: null,
    csdd: "",
    ltab: "",
    tirgus: "",
    citi: "",
    iriss: dealer ? "" : (t.iriss ?? ""),
    apskatesPlāns: dealer ? "" : (t.inspection ?? ""),
    tehniskoRiskuAnalize: dealer ? "" : (t.risks ?? ""),
    cenasAtbilstiba: dealer ? "" : (t.price ?? ""),
    mileageComment: dealer ? "" : (t.mileage ?? ""),
    internalComment: dealer ? "" : (t.incidents ?? ""),
    csddForm: dealer ? undefined : b.csdd,
    tirgusForm: dealer ? undefined : b.tirgus,
    manualVendorBlocks: dealer ? [] : toPdfManualVendorBlocks(b),
    carfaxBlock: dealer ? null : toPdfCarfaxBlock(b.carfax),
    manualLtabBlock: dealer ? null : toPdfLtabManualBlock(b.ltab, { csdd: b.csdd }),
    autoRecordsBlock: b.auto_records,
    oneautoBlock: b.oneauto,
    ccVinBlock: dealer ? null : b.cc_vin,
    asvBlock: dealer ? null : b.asv,
    citiAvoti: dealer ? null : b.citi_avoti,
    listingAnalysis: dealer ? null : b.listing_analysis,
    pdfVisibility: dealer
      ? DEALER_ONLY_PDF_VISIBILITY
      : mergePdfVisibility({ csddPdfWarnings: true, csddPdfRestrictions: true, csddPdfMeasurements: true, csddPdfTaAnalysis: true, ...c.visibility }),
    pdfReportKind: c.kind ?? "full",
    ...c.order,
  } as ClientReportPayload;
}

export function pdfRegressionPhotos(c: PdfRegressionCase, url = PDF_REGRESSION_PHOTO): Map<string, string> {
  return new Map((c.auctions?.photos ? c.auctions.sales : []).flatMap((_, i) => [0, 1, 2].map((n) => [`ph_${i}_${n}`, url] as [string, string])));
}

/** Dīlera darbi, kā tos raksta mūsu LV formulējums, ar tulkojumu, kādu atdotu AI. */
const WORKS_TR: Record<string, Record<"en" | "ru" | "de", string>> = {
  "Regulārā apkope: eļļas un eļļas filtra maiņa": { en: "Scheduled service: engine oil and oil filter replacement", ru: "Плановое ТО: замена масла и масляного фильтра", de: "Regelwartung: Öl- und Ölfilterwechsel" },
  "Priekšējo bremžu disku un kluču maiņa": { en: "Front brake discs and pads replaced", ru: "Замена передних тормозных дисков и колодок", de: "Bremsscheiben und Beläge vorn ersetzt" },
  "Bremžu šķidruma maiņa": { en: "Brake fluid replacement", ru: "Замена тормозной жидкости", de: "Bremsflüssigkeitswechsel" },
  "Sadales ķēdes komplekta maiņa": { en: "Timing chain kit replaced", ru: "Замена комплекта цепи ГРМ", de: "Steuerkettensatz ersetzt" },
  "Garantija: EGR dzesētāja maiņa": { en: "Warranty: EGR cooler replaced", ru: "Гарантия: замена охладителя EGR", de: "Garantie: AGR-Kühler ersetzt" },
  "Ražotāja atsaukums: programmatūras atjaunošana": { en: "Recall: software update", ru: "Отзывная кампания: обновление ПО", de: "Rückruf: Software-Update" },
  "Ziemas riteņu uzstādīšana": { en: "Winter wheels fitted", ru: "Установка зимних колёс", de: "Winterräder montiert" },
  "Pirmsatdošanas pārbaude (PDI)": { en: "Pre-delivery inspection (PDI)", ru: "Предпродажная подготовка (PDI)", de: "Übergabeinspektion (PDI)" },
  "Diagnostika, kļūdu nolasīšana": { en: "Diagnostics, fault code readout", ru: "Диагностика, считывание ошибок", de: "Diagnose, Fehlerspeicher ausgelesen" },
  "Automātiskās pārnesumkārbas eļļas maiņa": { en: "Automatic transmission oil change", ru: "Замена масла АКПП", de: "Automatikgetriebeöl gewechselt" },
};

const FAKE_TEXT: Record<"en" | "ru" | "de", string> = {
  en: "Translated paragraph with figures",
  ru: "Переведённый абзац с данными",
  de: "Übersetzter Absatz mit Angaben",
};

/** AI tulkojuma vietā: tas pats lauku ceļš (`applyClientReportTranslatedTexts`), bez AI izsaukuma. */
export function pdfRegressionTranslated(p: ClientReportPayload, lang: ClientReportLang): ClientReportPayload {
  if (lang === "lv") return p;
  const texts = Object.fromEntries(
    Object.entries(collectClientReportTranslatableTexts(p)).map(([k, v]) => {
      if (/serviceWorks\.\d+\.works$/.test(k)) return [k, v.split("; ").map((w) => WORKS_TR[w]?.[lang] ?? w).join("; ")];
      return [k, v.split("\n").map((l) => (l.trim() ? `${FAKE_TEXT[lang]}: ${(l.match(/\d[\d .]*(?:km)?/g) ?? []).join("; ")}` : l)).join("\n")];
    }),
  );
  return applyClientReportTranslatedTexts(p, texts);
}

const OIL = "Regulārā apkope: eļļas un eļļas filtra maiņa";
const LONG_SENTENCE =
  "Automašīnas vēsturē redzami vairāki savstarpēji saistīti notikumi, tāpēc pirms darījuma ieteicams salīdzināt servisa ierakstus ar odometra rādījumiem un klātienē pārbaudīt virsbūves spraugas, metinājuma šuves, krāsas biezumu un elektronikas kļūdu atmiņu.";
const LONG_TEXT = Array.from({ length: 14 }, (_, i) => `${i + 1}. punkts. ${LONG_SENTENCE} ${LONG_SENTENCE}`).join("\n\n");

const TEXTS = {
  iriss: "Automašīnas vēsture kopumā ir izsekojama. Būtiskākais ir pārbaudīt virsbūvi un servisa grāmatu.",
  risks: "Sadales ķēde: pie šī nobraukuma ieteicams noklausīties motoru aukstā stāvoklī.\nEGR dzesētājs: pārbaudīt dzesēšanas šķidruma līmeni.",
  inspection: "Krāsas biezuma mērījums visiem paneļiem.\nDatordiagnostika visiem vadības blokiem.",
  price: "Cena atbilst tirgus vidējam līmenim.",
  mileage: "Nobraukuma rādījumi pieaug vienmērīgi.",
  incidents: "Reģistrēts viens bojājums priekšpusē.",
};

const BMW_EQUIP: [string, string][] = [
  ["S205A", "Automatic transmission"],
  ["S248A", "Steering wheel heating"],
  ["S255A", "Sports leather steering wheel"],
  ["S403A", "Glass roof, electrical"],
  ["S494A", "Seat heating driver/passenger"],
  ["S508A", "Park Distance Control (PDC)"],
  ["S522A", "Xenon light"],
  ["S609A", "Navigation system Professional"],
  ["S6NSA", "Comfort telephony with extended smartphone connection"],
  ["S853A", "Language version, English"],
];

const claim = (date: string, status: string, amount: string): LtabCertificateClaim => ({ date, time: "12:30", status, amount });

const owners = (n: number, startYear: number): string[] => Array.from({ length: n }, (_, i) => `${String((i * 5) % 28 + 1).padStart(2, "0")}.${String((i * 7) % 12 + 1).padStart(2, "0")}.${startYear + i}`);

export const PDF_REGRESSION_CASES: PdfRegressionCase[] = [
  {
    id: "bmw-audits-pilns",
    vin: "WBAJC31000G000001",
    csdd: {
      model: "BMW 530D XDRIVE", plate: "AA0001", vin: "WBAJC31000G000001", year: 2017, kw: 195, cm3: 2993, prev: "VĀCIJA", owners: ["12.04.2021", "03.06.2024"],
      mileage: [["10.04.2026", 201500], ["11.04.2025", 184200], ["09.04.2024", 166900], ["12.04.2021", 121300]],
      inspections: [{ date: "10.04.2026", rating: 1, defects: [["8.4.1.", 1, "Neveidojot piles, sūcas eļļa no motora (transmisijas)."]] }, { date: "11.04.2025", rating: 0 }],
    },
    dealer: {
      info: { model: "BMW 530d xDrive", modelSeries: "G30", vinCode: "WBAJC31000G000001", engineCode: "B57D30A", transmission: "automatic", body: "sedan", drive: "all-wheel drive", fuel: "diesel", power: "195 kW / 265 hp", countryRegion: "Germany", color: "Black Sapphire metallic", interior: "Leather Dakota black", productionDate: "14.02.2017", firstRegistration: "20.03.2017", steeringSide: "left-hand drive" },
      works: [
        ["20.03.2017", "12", "BMW Niederlassung Bonn, DE-53113", "Pirmsatdošanas pārbaude (PDI)"],
        ["14.05.2018", "31200", "BMW Niederlassung Bonn, DE-53113", OIL],
        ["22.09.2019", "68400", "BMW Niederlassung Bonn, DE-53113", `${OIL}; Bremžu šķidruma maiņa`],
        ["10.02.2020", "81000", "BMW Niederlassung Bonn, DE-53113", "Garantija: EGR dzesētāja maiņa"],
        ["03.11.2020", "112000", "BMW Niederlassung Bonn, DE-53113", "Priekšējo bremžu disku un kluču maiņa"],
      ],
      equipment: BMW_EQUIP,
    },
    autodna: { mileage: [["01.05.2018", "31200", "Vācija"]], timeline: [{ date: "20.03.2017", country: "Vācija", description: "Transportlīdzekļa reģistrācija" }] },
    carvertical: { mileage: [["01.09.2019", "68000", "Vācija"]], incidents: [["01.11.2019", "3500 €", "Vācija"]], damage: [["01.11.2019", "Vācija", "3500 €", "Priekšpuse", "Virsbūve"]] },
    ltab: { claims: [claim("14.02.2023", "Cietušais", "1240.50")] },
    listing: { url: "https://www.ss.lv/msg/lv/transport/cars/bmw/5-series/test.html", km: "203000", date: "18.11.2026", prices: [["15.12.2026", 23900], ["18.11.2026", 24900]] },
    texts: TEXTS,
  },
  { id: "bmw-dileris", kind: "dealer", vin: "WBAJC31000G000002", dealer: { info: { model: "BMW 530d xDrive", vinCode: "WBAJC31000G000002", engineCode: "B57D30A", transmission: "automatic", body: "sedan", drive: "all-wheel drive", fuel: "diesel", power: "195 kW / 265 hp", countryRegion: "Germany" }, works: [["14.05.2018", "31200", "BMW Niederlassung Bonn, DE-53113", OIL], ["22.09.2019", "68400", "BMW Niederlassung Bonn, DE-53113", "Sadales ķēdes komplekta maiņa"], ["01.12.2020", "90500", "BMW Niederlassung Bonn, DE-53113", "Ziemas riteņu uzstādīšana"], ["10.03.2021", "97000", "BMW Niederlassung Bonn, DE-53113", "Ražotāja atsaukums: programmatūras atjaunošana"], ["11.03.2022", "118000", "BMW Niederlassung Bonn, DE-53113", "Diagnostika, kļūdu nolasīšana"]], equipment: BMW_EQUIP } },
  {
    id: "bmw-business",
    kind: "business",
    vin: "WBA8E31000K000003",
    csdd: { model: "BMW 320I", vin: "WBA8E31000K000003", year: 2016, kw: 135, cm3: 1998, fuel: "Benzīns", prev: "ZVIEDRIJA", owners: ["05.05.2022"], mileage: [["04.05.2026", 143000], ["05.05.2022", 98000]] },
    registry: { carinfo: { owners: "3 īpašnieki", mileage: [["12.06.2019", "61000", "Zviedrija"], ["14.06.2021", "87000", "Zviedrija"]], timeline: [["03.03.2016", "", "Zviedrija", "Pirmā reģistrācija Zviedrijā"], ["10.09.2019", "", "Zviedrija", "Īpašnieka maiņa"]] } },
    order: { partnerId: "partner_test", notes: "Partneris: SIA Testa Auto", amountTotal: null, customerName: "SIA Testa Auto" },
    texts: TEXTS,
  },
  {
    id: "vw-audits-bez-dilera",
    vin: "WVWZZZAUZHP000004",
    csdd: { model: "VW GOLF", plate: "AA0004", vin: "WVWZZZAUZHP000004", year: 2017, kw: 85, cm3: 1598, prev: "BEĻĢIJA", owners: ["15.08.2020"], mileage: [["12.08.2026", 176400], ["14.08.2024", 142100], ["15.08.2020", 98700]], inspections: [{ date: "12.08.2026", rating: 0 }] },
    carvertical: { mileage: [["01.03.2018", "22000", "Beļģija"], ["01.03.2020", "91000", "Beļģija"]], timeline: [{ date: "01.02.2017", country: "Beļģija", description: "Pirmā reģistrācija" }] },
    texts: TEXTS,
  },
  { id: "vw-dileris-unvers", kind: "dealer", vin: "WVWZZZAUZHP000005", dealer: { info: { model: "Golf", vinCode: "WVWZZZAUZHP000005", engineCode: "DDYA", transmission: "5-speed manual transmission (G0C) · LEG", body: "UNIVERS", vehicleType: "Hatchback", fuel: "diesel", power: "85 kW", countryRegion: "Belgium" }, works: [["03.03.2018", "22100", "D'Ieteren Bruxelles, BE-1050", OIL], ["02.03.2020", "91300", "D'Ieteren Bruxelles, BE-1050", `${OIL}; Bremžu šķidruma maiņa`]], equipment: [["1AT", "Electronic stabilisation programme (ESP)"], ["4A3", "Heated front seats"], ["8T6", "Cruise control system"]] } },
  {
    id: "vw-business-lv",
    kind: "business",
    vin: "WVGZZZ5NZJW000006",
    csdd: { model: "VW TIGUAN", vin: "WVGZZZ5NZJW000006", year: 2018, kw: 110, cm3: 1968, prev: "FRANCIJA", owners: ["10.10.2023"], mileage: [["09.10.2025", 151000], ["10.10.2023", 121000]] },
    citi: [{ label: "Histovec", mileage: [["12.01.2022", "88000", "Francija"], ["14.01.2023", "109000", "Francija"]], timeline: [{ date: "12.01.2022", country: "Francija", description: "Tehniskā apskate (contrôle technique)" }, { date: "14.01.2023", country: "Francija", description: "Tehniskā apskate (contrôle technique)" }] }],
    order: { partnerId: "partner_test", amountTotal: null, customerName: "SIA Testa Auto" },
  },
  {
    id: "mercedes-audits-izsole-foto",
    vin: "WDD2130041A000007",
    csdd: { model: "MERCEDES BENZ E 220 D", plate: "AA0007", vin: "WDD2130041A000007", year: 2018, kw: 143, cm3: 1950, prev: "VĀCIJA", owners: ["02.02.2023", "19.09.2025"], mileage: [["01.02.2026", 219000], ["02.02.2023", 151000]] },
    dealer: { info: { model: "E 220 d", vinCode: "WDD2130041A000007", engineCode: "654.920", transmission: "9G-TRONIC", fuel: "diesel", power: "143 kW" }, works: [["11.01.2019", "24500", "Mercedes-Benz Köln, DE-50667", OIL], ["15.01.2021", "88000", "Mercedes-Benz Köln, DE-50667", `${OIL}; Automātiskās pārnesumkārbas eļļas maiņa`]] },
    auctions: { photos: true, sales: [["12.12.2022", "Autobid", "149 800 km", "14 200 €", "Pārdots"], ["03.11.2022", "Openlane", "149 500 km", "", ""]] },
    texts: TEXTS,
  },
  { id: "mercedes-izsole-bez-foto", vin: "WDD2050041R000008", csdd: { model: "MERCEDES BENZ C 200", vin: "WDD2050041R000008", year: 2016, kw: 135, cm3: 1991, fuel: "Benzīns", prev: "ITĀLIJA" }, auctions: { sales: [["12.10.2025", "BCA", "133 000 km", "9 900 €", "Pārdots"]] }, autodna: { mileage: [["01.06.2020", "71000", "Itālija"]] }, texts: { iriss: TEXTS.iriss } },
  { id: "mercedes-dileris-ru-darbi", kind: "dealer", vin: "WDD2130041A000009", dealer: { info: { model: "E 220 d", vinCode: "WDD2130041A000009", transmission: "9G-TRONIC", fuel: "diesel", power: "143 kW" }, works: [["01.03.2018", "10", "Mercedes-Benz Köln, DE-50667", "Pirmsatdošanas pārbaude (PDI)"], ["11.01.2019", "24500", "Mercedes-Benz Köln, DE-50667", OIL], ["12.06.2019", "38200", "Mercedes-Benz Köln, DE-50667", "Garantija: EGR dzesētāja maiņa"], ["15.01.2021", "88000", "Mercedes-Benz Köln, DE-50667", "Priekšējo bremžu disku un kluču maiņa"], ["15.10.2021", "101000", "Mercedes-Benz Köln, DE-50667", "Ziemas riteņu uzstādīšana"]] } },
  {
    id: "volvo-zviedrija",
    vin: "YV1LFA2BCL1000010",
    csdd: { model: "VOLVO XC90", vin: "YV1LFA2BCL1000010", year: 2019, kw: 173, cm3: 1969, prev: "ZVIEDRIJA", owners: ["20.05.2025"], mileage: [["20.05.2025", 128000]] },
    dealer: { info: { model: "XC90 D5 AWD", vinCode: "YV1LFA2BCL1000010", transmission: "automatic", drive: "all-wheel drive", fuel: "diesel", power: "173 kW" }, works: [["20.06.2020", "29500", "Volvo Car Stockholm, Sweden", OIL], ["18.06.2022", "71200", "Volvo Car Stockholm, Sweden", OIL]] },
    registry: { carinfo: { owners: "2 īpašnieki", mileage: [["22.06.2022", "71300", "Zviedrija"], ["10.06.2024", "111000", "Zviedrija"]], timeline: [["28.06.2019", "", "Zviedrija", "Pirmā reģistrācija Zviedrijā"], ["11.03.2023", "", "Zviedrija", "Īpašnieka maiņa"], ["02.05.2025", "", "Zviedrija", "Eksportēts"]] } },
    texts: TEXTS,
  },
  { id: "volvo-danija-business", kind: "business", vin: "YV1ZWA8UDL1000011", csdd: { model: "VOLVO V60", vin: "YV1ZWA8UDL1000011", year: 2020, kw: 140, cm3: 1969, prev: "DĀNIJA" }, registry: { tjekbil: { owners: "2 īpašnieki", mileage: [["10.02.2024", "68000", "Dānija"]], timeline: [["11.02.2020", "", "Dānija", "Pirmā reģistrācija Dānijā"], ["10.02.2024", "68000", "Dānija", "Tehniskā apskate: Godkendt"]] } }, order: { partnerId: "partner_test", amountTotal: null, customerName: "SIA Testa Auto" } },
  {
    id: "porsche-jauns-auto",
    vin: "WP1ZZZ9YZTDA00012",
    csdd: { model: "PORSCHE CAYENNE", plate: "AA0012", vin: "WP1ZZZ9YZTDA00012", year: 2026, kw: 260, cm3: 2995, fuel: "Benzīns", owners: ["18.06.2026"], mileage: [["18.06.2026", 15]], inspections: [{ date: "18.06.2026", rating: 0 }] },
    dealer: { info: { model: "Cayenne", vinCode: "WP1ZZZ9YZTDA00012", transmission: "Tiptronic S", fuel: "petrol", power: "260 kW" }, works: [["12.05.2026", "8", "Porsche Zentrum Leipzig, DE-04158", "Pirmsatdošanas pārbaude (PDI)"]] },
    carvertical: { timeline: [{ date: "01.06.2026", country: "Latvija", description: "Ražots" }] },
    texts: TEXTS,
  },
  { id: "porsche-dileris-jauda", kind: "dealer", vin: "WP0ZZZ97ZKL000013", dealer: { info: { model: "Panamera 4S", vinCode: "WP0ZZZ97ZKL000013", engineCode: "CSZ", transmission: "PDK", fuel: "petrol", power: "324 kW / 440 hp", drive: "all-wheel drive" }, works: [["02.04.2020", "19800", "Porsche Zentrum Leipzig, DE-04158", OIL]] } },
  { id: "porsche-jauda-atskiras", vin: "WP1ZZZ92ZGL000014", csdd: { model: "PORSCHE CAYENNE", vin: "WP1ZZZ92ZGL000014", year: 2016, kw: 240, cm3: 2967, prev: "VĀCIJA", owners: ["01.07.2021"], mileage: [["01.07.2021", 118000]] }, dealer: { info: { model: "Cayenne S Diesel", vinCode: "WP1ZZZ92ZGL000014", transmission: "Tiptronic S", fuel: "diesel", power: "250 kW / 340 hp" }, works: [["01.04.2018", "44000", "Porsche Zentrum Leipzig, DE-04158", OIL]] }, texts: TEXTS },
  { id: "toyota-audits-latvija", vin: "JTNKB3000L0000015", csdd: { model: "TOYOTA COROLLA", plate: "AA0015", vin: "JTNKB3000L0000015", year: 2020, kw: 72, cm3: 1798, fuel: "Benzīns", owners: ["10.01.2020"], mileage: [["09.01.2026", 88900], ["10.01.2024", 61200], ["10.01.2020", 10]], inspections: [{ date: "09.01.2026", rating: 0 }, { date: "10.01.2024", rating: 0 }] }, ltab: { claims: [], from: "10.01.2020" }, texts: TEXTS },
  { id: "toyota-dileris-dzintarzeme", kind: "dealer", vin: "JTNKB3000L0000016", dealer: { info: { model: "Corolla Hybrid", vinCode: "JTNKB3000L0000016", transmission: "CVT", fuel: "hybrid", power: "90 kW" }, works: [["10.01.2021", "14800", "Amserv Motors, Rīga, Latvija", OIL], ["12.01.2022", "29500", "Amserv Motors, Rīga, Latvija", OIL]] } },
  {
    id: "odometra-kritums",
    vin: "WBAKS41000N000017",
    csdd: { model: "BMW X5", plate: "AA0017", vin: "WBAKS41000N000017", year: 2014, kw: 190, cm3: 2993, prev: "POLIJA", owners: ["10.03.2022", "11.11.2023"], mileage: [["09.03.2026", 172000], ["10.03.2024", 158400], ["10.03.2022", 149800]] },
    dealer: { info: { model: "BMW X5 xDrive30d", vinCode: "WBAKS41000N000017", transmission: "automatic", fuel: "diesel", power: "190 kW" }, works: [["15.02.2017", "121000", "BMW Warszawa, Poland", OIL], ["19.05.2019", "221400", "BMW Warszawa, Poland", OIL], ["01.10.2020", "296000", "BMW Warszawa, Poland", "Sadales ķēdes komplekta maiņa"]] },
    autodna: { mileage: [["01.10.2020", "296000", "Polija"]] },
    texts: { ...TEXTS, mileage: "Fiksēts kritums no 296 000 km uz 149 800 km." },
  },
  { id: "nekadu-datu", vin: "WVWZZZ1KZ00000018" },
  { id: "nekadu-datu-dileris", kind: "dealer", vin: "WVWZZZ1KZ00000019", dealer: { info: { model: "Golf", vinCode: "WVWZZZ1KZ00000019" } } },
  { id: "nekadu-datu-business", kind: "business", vin: "WVWZZZ1KZ00000020", order: { partnerId: "partner_test", amountTotal: null } },
  {
    id: "furgons-komercauto",
    vin: "WV1ZZZ7HZJH000021",
    csdd: { model: "VW TRANSPORTER", plate: "AA0021", vin: "WV1ZZZ7HZJH000021", year: 2018, kw: 110, cm3: 1968, type: "Kravas (N1)", prev: "NĪDERLANDE", owners: ["12.09.2022"], mileage: [["11.09.2026", 312000], ["12.09.2022", 201000]] },
    registry: { finnik: { owners: "2 īpašnieki", mileage: [["12.03.2020", "118000", "Nīderlande"]], timeline: [["12.03.2018", "", "Nīderlande", "Pirmā reģistrācija Nīderlandē"]] } },
    carvertical: { incidents: [["01.05.2021", "līdz 100 €", "Nīderlande"]], damage: [["01.05.2021", "Nīderlande", "līdz 100 €", "Kreisā puse", "Durvis"]] },
    texts: TEXTS,
  },
  { id: "kravas-auto-daf", vin: "XLRTEH4300G000022", csdd: { model: "DAF XF 480", plate: "AA0022", vin: "XLRTEH4300G000022", year: 2019, kw: 355, cm3: 12902, type: "Kravas (N3)", owners: ["04.04.2023"], mileage: [["03.04.2026", 812000], ["04.04.2023", 498000]] }, texts: { iriss: TEXTS.iriss } },
  {
    id: "gari-teksti",
    vin: "WDC1660241A000023",
    csdd: { model: "MERCEDES BENZ GLE 350 D 4MATIC AMG LINE SPECIAL EDITION", plate: "AA0023", vin: "WDC1660241A000023", year: 2016, kw: 190, cm3: 2987, prev: "NĪDERLANDE", owners: ["05.05.2020"], mileage: [["05.05.2026", 199000], ["05.05.2020", 101000]] },
    dealer: { info: { model: "GLE 350 d 4MATIC", vinCode: "WDC1660241A000023", transmission: "9G-TRONIC", fuel: "diesel", power: "190 kW", color: "Designo diamond white metallic bright special paint finish", interior: "Designo Exclusive nappa leather porcelain/black with contrasting topstitching" }, works: [["11.01.2018", "44500", "Autohaus Mustermann Vertragswerkstatt und Service GmbH & Co. KG, Niederlassung Mönchengladbach-Rheydt, DE-41236", Array(12).fill(OIL).map((x, i) => (i % 3 ? "Priekšējo bremžu disku un kluču maiņa" : x)).join("; ")]], comments: LONG_TEXT },
    texts: { iriss: LONG_TEXT, risks: LONG_TEXT, inspection: LONG_TEXT, price: LONG_TEXT, mileage: LONG_TEXT, incidents: LONG_TEXT },
  },
  { id: "gari-vardi-bez-atstarpem", vin: "WAUZZZ4G0FN000024", csdd: { model: "AUDI A6 AVANT", vin: "WAUZZZ4G0FN000024", year: 2015, kw: 200, cm3: 2967 }, texts: { iriss: `https://www.example.com/${"loti-gara-saite-".repeat(18)} ${"Nepartraukts".repeat(20)}`, risks: TEXTS.risks } },
  { id: "viens-ipasnieks", vin: "TMBJJ7NE0J0000025", csdd: { model: "SKODA OCTAVIA", plate: "AA0025", vin: "TMBJJ7NE0J0000025", year: 2018, kw: 110, cm3: 1968, owners: ["15.03.2018"], mileage: [["14.03.2026", 141000], ["15.03.2020", 41000]] }, ltab: { claims: [claim("01.02.2020", "Vainīgais", "820.00"), claim("08.08.2022", "Cietušais", "2310.10")], from: "15.03.2018" }, texts: TEXTS },
  { id: "divpadsmit-ipasnieku", vin: "WVWZZZ3CZ7E000026", csdd: { model: "VW PASSAT", plate: "AA0026", vin: "WVWZZZ3CZ7E000026", year: 2007, kw: 103, cm3: 1968, prev: "VĀCIJA", owners: owners(12, 2012), mileage: [["12.06.2026", 398000], ["12.06.2020", 301000], ["01.01.2012", 154000]], inspections: [{ date: "12.06.2026", rating: 2, defects: [["5.3.4.", 2, "Priekšējais tilts. Palielināta brīvkustība balstiekārtas šarnīrā."], ["1.1.14.", 1, "Bremžu disks nodilis."]] }] }, texts: TEXTS },
  { id: "somija-registrs", vin: "WVWZZZAUZKP000027", csdd: { model: "VW GOLF GTE", vin: "WVWZZZAUZKP000027", year: 2019, kw: 110, cm3: 1395, fuel: "Benzīns", prev: "SOMIJA" }, registry: { traficom_fi: { owners: "3 īpašnieki", mileage: [["02.05.2023", "61000", "Somija"], ["04.05.2025", "88000", "Somija"]], timeline: [["04.04.2019", "", "Somija", "Pirmā reģistrācija Somijā"]] } }, texts: TEXTS },
  { id: "mini-paslepti-avoti", vin: "WBA1S51000V000028", csdd: { model: "BMW 118I", vin: "WBA1S51000V000028", year: 2017, kw: 100, cm3: 1499, fuel: "Benzīns", owners: ["07.07.2021"], mileage: [["07.07.2021", 60000]] }, carvertical: { incidents: [["01.05.2019", "4100 €", "Vācija"]] }, visibility: { carvertical: false, auto_records: false, cc_vin: false }, order: { amountTotal: 3999, checkoutLine: "mini" }, texts: { iriss: TEXTS.iriss } },
  { id: "izvilkums", vin: "WBAJC31000G000029", csdd: { model: "BMW 520D", vin: "WBAJC31000G000029", year: 2018, kw: 140, cm3: 1995, owners: ["01.02.2022"], mileage: [["01.02.2026", 154000], ["01.02.2022", 99000]] }, visibility: { izvilkums: true }, texts: TEXTS },
  { id: "pretruna-negadijumi", vin: "WVGZZZ5NZGW000030", csdd: { model: "VW TIGUAN", plate: "AA0030", vin: "WVGZZZ5NZGW000030", year: 2016, kw: 110, cm3: 1968, prev: "VĀCIJA", owners: ["10.10.2020"], mileage: [["09.10.2026", 188000], ["10.10.2020", 98000]] }, autodna: { incidents: [["05.2018", "1 000 - 2 000 €", "Vācija"]] }, carvertical: { incidents: [["01.05.2018", "1 800 €", "Vācija"], ["01.07.2019", "", "Vācija"]], damage: [["01.05.2018", "Vācija", "1 800 €", "Aizmugure", "Virsbūve"], ["01.07.2019", "Vācija", "", "", ""]] }, ltab: { claims: [claim("03.03.2022", "Cietušais", "15400.00")] }, texts: TEXTS },
  // Ceļi, ko mainīja pakete 23.12-a.
  { id: "nezinama-valsts", vin: "WBANX31000B000031", csdd: { model: "BMW 525D", vin: "WBANX31000B000031", year: 2008, kw: 145, cm3: 2993, prev: "VĀCIJA", owners: ["10.10.2015"], mileage: [["09.10.2025", 312000]] }, autodna: { timeline: [{ date: "05.05.2014", country: "Vācija", description: "Tehniskā apskate", odometer: "151000" }] }, carvertical: { timeline: [{ date: "05.05.2014", country: "Nezināma", description: "Tehniskā apskate", odometer: "151000" }] } },
  {
    id: "menesa-precizitate-mobile-de",
    vin: "WBANX31000B000032",
    csdd: { model: "BMW 525D", vin: "WBANX31000B000032", year: 2008, kw: 145, cm3: 2993, prev: "VĀCIJA", mileage: [["09.10.2025", 212000]] },
    dealer: { info: { model: "BMW 525d", power: "145 kW" }, works: [["14.05.2012", "98188", "Wagner Neunkirchen, Germany", OIL], ["11.10.2013", "121004", "Massagepraxis Muster, Germany", "Ziemas riteņu uzglabāšana; Maiņas auto kupons"]] },
    carvertical: { mileage: [["01.06.2012", "98000", "Vācija"], ["01.11.2013", "121000", "Vācija"]] },
    listing: { url: "https://suchen.mobile.de/fahrzeuge/details.html?id=1", km: "211500", date: "10.11.2026", prices: [["10.11.2026", 6900]] },
  },
  {
    id: "jauns-auto-cv-menesis",
    vin: "ZPBUA1ZL0TLA00033",
    csdd: { model: "LAMBORGHINI URUS", vin: "ZPBUA1ZL0TLA00033", year: 2026, kw: 478, cm3: 3996, fuel: "Benzīns", firstReg: "20.05.2026", prev: "VĀCIJA", owners: ["10.09.2026"], mileage: [["10.09.2026", 4100]] },
    carvertical: { mileage: [["01.05.2026", "20", "Vācija"]], timeline: [{ date: "01.05.2026", country: "Vācija", description: "Ražots" }, { date: "01.05.2026", country: "Vācija", description: "Reģistrēts" }, { date: "01.05.2026", country: "Vācija", description: "Odometra rādījums", odometer: "20" }] },
  },
  { id: "histovec-parnemsana", vin: "WVGZZZ5NZJW000034", csdd: { model: "VW TIGUAN", vin: "WVGZZZ5NZJW000034", year: 2018, prev: "FRANCIJA" }, citi: [{ label: "Histovec", mileage: [["12.01.2022", "88000", "Francija"]], timeline: [{ date: "04.02.2018", country: "Francija", description: "Pirmā reģistrācija Francijā" }, { date: "11.03.2021", country: "Francija", description: "Īpašnieka maiņa", details: "Tajā pašā dienā reģistrā fiksēta arī tirgotāja pārņemšana" }, { date: "12.01.2022", country: "Francija", description: "Tehniskā apskate (contrôle technique)" }] }], carvertical: { comments: "Īpašnieku skaits: 2" } },
  { id: "aprikojums-tulkots", kind: "dealer", vin: "WBAJC31000G000035", dealer: { info: { model: "BMW 530d" }, works: [["14.05.2018", "31200", "BMW Niederlassung Bonn, DE-53113", OIL]], equipment: BMW_EQUIP, translations: { "Steering wheel heating": "Stūres apsilde", "Glass roof, electrical": "Elektriskā stikla lūka" } } },
  { id: "x3-sludinajums-viena-diena", vin: "WBATX31000L000036", csdd: { model: "BMW X3", vin: "WBATX31000L000036", year: 2018, prev: "VĀCIJA", owners: ["01.08.2020"], mileage: [["01.08.2020", 62000]] }, autodna: { mileage: [["12.05.2020", "60500", "Vācija"]], timeline: [{ date: "12.05.2020", country: "Vācija", description: "Transportlīdzeklis reklamēts pārdošanai", odometer: "60500" }], incidents: [["03.2019", "<=100 €", "Vācija"]] } },
];
