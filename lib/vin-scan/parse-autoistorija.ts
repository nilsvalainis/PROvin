/**
 * autoistorija.lt (Alma Classifieds, LT/EE/LV sludinājumu portālu tīkls) bezmaksas priekšskatījums pēc VIN.
 *
 * Publiskā lapa `/istorijos-patikra-pagal-vin/<VIN>` (robots.txt atļauta) rāda: marku/modeli, 1. reģ. gadu,
 * dzinēju, degvielu, ātrumkārbu, kopējo ierakstu skaitu («Rasta 25+ įrašų») un sadaļas ar stāvokli:
 * «Rasta [N]» (atrasts), «Bus patikrinta» (tiek pārbaudīts tikai maksas atskaitē), «Neprieinama» (nav pieejams).
 *
 * Ja priekšskatījums šim VIN vēl nav sagatavots, lapa ar 302 pārsūta uz `/lookup/<VIN>`. To robots.txt aizliedz,
 * tāpēc serveris tur neiet: rinda paliek kā saite pārlūkā (operators atver, meklēšana notiek viņa pārlūkā).
 *
 * Pilno atskaiti (no 16,99 €) NEKAD nepērk. Lietošanas noteikumi aizliedz satura kopēšanu bez atļaujas,
 * tāpēc dati ir tikai iekšējs signāls adminā (VIN SCAN), nevis klienta PDF teksts.
 *
 * Tīra loģika bez tīkla (testējama ar fikstūrām).
 */

import type { VinScanParse } from "@/lib/vin-scan/types";

export const AUTOISTORIJA_BASE_URL = "https://autoistorija.lt";

export function autoistorijaPreviewUrl(vin: string): string {
  return `${AUTOISTORIJA_BASE_URL}/istorijos-patikra-pagal-vin/${encodeURIComponent(vin.trim().toUpperCase())}`;
}

/** Sadaļu atslēgas no lapas klasēm (`record f-mileage`) -> latviskais nosaukums. */
export const AUTOISTORIJA_SECTION_LABELS: Readonly<Record<string, string>> = {
  mileage: "Nobraukuma ieraksti",
  price: "Cenas izmaiņas",
  history: "Sludinājumu vēsture",
  damage: "Negadījumi un bojājumi",
  image: "Bildes",
  criminal: "Zādzību ieraksti",
  service: "Apkopes",
  recall: "Iespējamie norakstījumi",
  technical_data: "Tehniskie dati",
  other: "Cita informācija",
  carfax: "CARFAX atskaite",
};

/** Īsie nosaukumi kopsavilkuma rindai (tikai atrastajām sadaļām). */
const SHORT_LABELS: Readonly<Record<string, string>> = {
  mileage: "nobraukums",
  price: "cenas",
  history: "sludinājumi",
  damage: "bojājumi",
  image: "bildes",
  criminal: "zādzība",
  service: "apkopes",
  recall: "norakstījumi",
  technical_data: "tehniskie dati",
  other: "cits",
  carfax: "CARFAX",
};

/** Svarīgākās sadaļas kopsavilkumā vispirms. */
const SUMMARY_ORDER = ["damage", "criminal", "recall", "mileage", "history", "image", "price", "service", "carfax", "technical_data", "other"];

export type AutoistorijaSectionState = "found" | "pending" | "unavailable" | "other";

export type AutoistorijaSection = {
  key: string;
  /** Lapas nosaukums (lietuviski). */
  title: string;
  state: AutoistorijaSectionState;
  /** «Rasta 8» -> 8; «Rasta» bez skaita -> null. */
  count: number | null;
  /** Neatpazīts stāvokļa teksts (piem. CARFAX «Automobiliams iš JAV ir ES»). */
  note: string;
};

export type AutoistorijaPreview = {
  vin: string;
  make: string;
  model: string;
  year: string;
  engine: string;
  fuel: string;
  gearbox: string;
  /** «25+» -> 25; null - skaits lapā nav. */
  records: number | null;
  recordsLabel: string;
  sections: AutoistorijaSection[];
};

function decodeEntities(s: string): string {
  return s
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCharCode(Number(n)));
}

function textOf(html: string): string {
  return decodeEntities(html.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
}

function metaItemprop(html: string, prop: string): string {
  const re = new RegExp(`<meta[^>]*itemprop=["']${prop}["'][^>]*content=["']([^"']*)["']`, "i");
  return decodeEntities(re.exec(html)?.[1] ?? "").trim();
}

/** `<div class="item-label">Variklis</div><div class="item-value">…</div>` -> vērtība. */
function summaryItem(html: string, label: RegExp): string {
  const re = /<div class="item-label">([\s\S]*?)<\/div>\s*<div class="item-value"[^>]*>([\s\S]*?)<\/div>/gi;
  for (const m of html.matchAll(re)) {
    if (label.test(textOf(m[1] ?? ""))) return textOf(m[2] ?? "");
  }
  return "";
}

function sectionState(raw: string): Pick<AutoistorijaSection, "state" | "count" | "note"> {
  const t = raw.trim();
  const found = /^Rasta\b\s*(\d+)?/i.exec(t);
  if (found) return { state: "found", count: found[1] ? Number(found[1]) : null, note: "" };
  if (/^Bus patikrinta/i.test(t)) return { state: "pending", count: null, note: "" };
  if (/^Neprieinama/i.test(t)) return { state: "unavailable", count: null, note: "" };
  return { state: "other", count: null, note: t };
}

/** Lapa ir šī VIN priekšskatījums (nevis cita lapa, captcha vai cits VIN). null - nav atpazīts. */
export function parseAutoistorijaPreview(html: string, vin: string): AutoistorijaPreview | null {
  const want = vin.trim().toUpperCase();
  const h1 = /<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(html)?.[1] ?? "";
  const h1Vin = /<span[^>]*>\s*([A-HJ-NPR-Z0-9]{11,17})\s*<\/span>/i.exec(h1)?.[1]?.toUpperCase() ?? "";
  if (!h1Vin || h1Vin !== want) return null;
  if (!/summary-container|found-records/i.test(html)) return null;

  const recordsRaw = /found-records-note[^>]*>\s*Rasta\s*<b>\s*([^<]+?)\s*<\/b>/i.exec(html)?.[1]?.trim() ?? "";
  const recordsNum = /(\d+)/.exec(recordsRaw)?.[1];

  const sections: AutoistorijaSection[] = [];
  const seen = new Set<string>();
  const re =
    /<div class="record f-([a-z_]+)[^"]*">\s*<div class="title">([\s\S]*?)<\/div>\s*<div class="note">([\s\S]*?)<\/div>/gi;
  for (const m of html.matchAll(re)) {
    const key = (m[1] ?? "").toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    sections.push({ key, title: textOf(m[2] ?? ""), ...sectionState(textOf(m[3] ?? "")) });
  }

  const titleText = textOf(h1.replace(/<span[\s\S]*?<\/span>/i, " ")).replace(/\s*istorijos ataskaita\s*$/i, "").trim();
  const make = metaItemprop(html, "brand") || titleText.split(/\s+/)[0] || "";
  const model = metaItemprop(html, "model") || titleText.split(/\s+/).slice(1).join(" ");
  const yearItem = summaryItem(html, /registracijos metai/i);
  const year = /itemprop="modelDate"[^>]*content="(\d{4})"/i.exec(html)?.[1] ?? (/^\d{4}$/.test(yearItem) ? yearItem : "");

  return {
    vin: want,
    make,
    model,
    year,
    engine: summaryItem(html, /^Variklis$/i),
    fuel: summaryItem(html, /^Kuro tipas$/i),
    gearbox: summaryItem(html, /^Pavarų dėžė$/i),
    records: recordsNum ? Number(recordsNum) : null,
    recordsLabel: recordsRaw,
    sections,
  };
}

const FUEL_LV: ReadonlyArray<[RegExp, string]> = [
  [/^dyzelinas$/i, "Dīzelis"],
  [/^benzinas$/i, "Benzīns"],
  [/^elektra$/i, "Elektrība"],
  [/^benzinas\s*\/\s*dujos$/i, "Benzīns / gāze"],
  [/^benzinas\s*\/\s*elektra$/i, "Benzīns / elektrība (hibrīds)"],
  [/^dyzelinas\s*\/\s*elektra$/i, "Dīzelis / elektrība (hibrīds)"],
  [/^hibridas$/i, "Hibrīds"],
];

function fuelLv(raw: string): string {
  for (const [re, lv] of FUEL_LV) if (re.test(raw.trim())) return lv;
  return raw;
}

function gearboxLv(raw: string): string {
  return raw
    .replace(/^Automatinė/i, "Automātiskā")
    .replace(/^Mechaninė/i, "Manuālā")
    .trim();
}

function engineLv(raw: string): string {
  return raw.replace(/\bHP\b/g, "ZS");
}

function sectionLine(s: AutoistorijaSection): string {
  const label = AUTOISTORIJA_SECTION_LABELS[s.key] ?? s.title;
  if (s.state === "found") return `${label}: atrasts${s.count != null ? ` (${s.count})` : ""}`;
  if (s.state === "pending") return `${label}: tikai maksas atskaitē`;
  if (s.state === "unavailable") return `${label}: nav pieejams`;
  return `${label}: ${s.note}`;
}

/** Atrastās sadaļas (svarīgākās vispirms). */
export function autoistorijaFoundSections(preview: AutoistorijaPreview): AutoistorijaSection[] {
  const rank = (key: string) => {
    const i = SUMMARY_ORDER.indexOf(key);
    return i < 0 ? SUMMARY_ORDER.length : i;
  };
  return preview.sections.filter((s) => s.state === "found").sort((a, b) => rank(a.key) - rank(b.key));
}

/** Detail rindas (saglabājas VIN SCAN rindā). Pirmā rinda «Ieraksti: N+» - mašīnlasāma. */
export function formatAutoistorijaDetail(preview: AutoistorijaPreview): string {
  const car = [[preview.make, preview.model].filter(Boolean).join(" "), preview.year].filter(Boolean).join(", ");
  return [
    preview.recordsLabel ? `Ieraksti: ${preview.recordsLabel}` : "",
    car ? `Auto: ${car}` : "",
    preview.engine ? `Dzinējs: ${engineLv(preview.engine)}` : "",
    preview.fuel ? `Degviela: ${fuelLv(preview.fuel)}` : "",
    preview.gearbox ? `Ātrumkārba: ${gearboxLv(preview.gearbox)}` : "",
    ...preview.sections.map(sectionLine),
    "Bezmaksas priekšskatījums; pilnā atskaite ir maksas (nepērkam).",
  ]
    .filter(Boolean)
    .join("\n");
}

export function autoistorijaPreviewToParse(preview: AutoistorijaPreview, openUrl: string): VinScanParse {
  const found = autoistorijaFoundSections(preview);
  const vehicle =
    preview.make || preview.model || preview.year
      ? { make: preview.make, model: preview.model, year: preview.year }
      : undefined;
  const detail = formatAutoistorijaDetail(preview);
  if ((preview.records ?? 0) <= 0 && found.length === 0) {
    return { status: "none", summary: "autoistorija.lt: ierakstu nav", detail, openUrl, ...(vehicle ? { vehicle } : {}) };
  }
  const bits = [
    preview.recordsLabel ? `${preview.recordsLabel} ieraksti` : "",
    ...found.map((s) => `${SHORT_LABELS[s.key] ?? s.title}${s.count != null ? ` ${s.count}` : ""}`),
  ].filter(Boolean);
  return {
    status: "found",
    summary: `autoistorija.lt priekšskatījums: ${bits.join(" · ")}`,
    detail,
    openUrl,
    ...(vehicle ? { vehicle } : {}),
  };
}

const AUTOISTORIJA_NO_DATA_RE = /nerad(?:ome|ta)\s+pakankamai\s+duomen/i;

/** HTTP atbilde (bez sekošanas pārsūtījumam) -> VIN SCAN rinda. */
export function classifyAutoistorijaResponse(input: {
  vin: string;
  status: number;
  html: string;
  location?: string;
  isChallenge?: boolean;
}): VinScanParse {
  const openUrl = autoistorijaPreviewUrl(input.vin);
  if (input.isChallenge) {
    return { status: "blocked", summary: "autoistorija.lt: Cloudflare bloķē serveri - atver pārlūkā", openUrl };
  }
  if (input.status >= 300 && input.status < 400) {
    if (/\/lookup\//i.test(input.location ?? "")) {
      return {
        status: "browser_only",
        summary: "autoistorija.lt: priekšskatījums šim VIN vēl nav sagatavots - atver pārlūkā",
        openUrl,
      };
    }
    return { status: "unknown", summary: `autoistorija.lt: neparedzēts pārsūtījums (HTTP ${input.status})`, openUrl };
  }
  if (input.status === 404) return { status: "none", summary: "autoistorija.lt: šim VIN lapas nav", openUrl };
  if (input.status === 403 || input.status === 429 || input.status === 503) {
    return { status: "blocked", summary: `autoistorija.lt: serveris bloķēts (HTTP ${input.status}) - atver pārlūkā`, openUrl };
  }
  if (input.status !== 200) return { status: "unknown", summary: `autoistorija.lt: HTTP ${input.status}`, openUrl };
  const preview = parseAutoistorijaPreview(input.html, input.vin);
  // «Neradome pakankamai duomenų» = avots atbildēja, ka par šo auto datu nav (nevis nolasīšanas kļūda).
  if (!preview && AUTOISTORIJA_NO_DATA_RE.test(textOf(input.html.replace(/<(script|style|template)\b[\s\S]*?<\/\1>/gi, " ")))) {
    return { status: "none", summary: "autoistorija.lt: par šo auto nav pietiekami datu", openUrl };
  }
  if (!preview) return { status: "unknown", summary: "autoistorija.lt: lapa nav atpazīta - atver pārlūkā", openUrl };
  return autoistorijaPreviewToParse(preview, openUrl);
}

/** Detail rindas atpakaļ: kopējais ierakstu skaits un atrasto sadaļu atslēgas (signāliem / testiem). */
export function parseAutoistorijaDetail(detail: string | undefined): { records: number | null; found: string[] } | null {
  const lines = String(detail ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
  if (lines.length === 0) return null;
  const recordsLine = lines.find((l) => /^Ieraksti:/.test(l)) ?? "";
  const n = /(\d+)/.exec(recordsLine)?.[1];
  const byLabel = new Map(Object.entries(AUTOISTORIJA_SECTION_LABELS).map(([k, v]) => [v, k] as const));
  const found = lines
    .map((l) => /^(.+?): atrasts\b/.exec(l)?.[1] ?? "")
    .map((label) => byLabel.get(label) ?? "")
    .filter(Boolean);
  return { records: n ? Number(n) : null, found };
}
