/**
 * Klienta PDF: dīlera aprīkojums (Nila «jā» 03.12, variants B) - svarīgākās opcijas augšā dīlera joslās,
 * pārējās sagrupētas pilītēs, kods mazā pelēkā tekstā; nezināmie / tehniskie kodi - rindā «Citi kodi».
 *
 * Klasifikācija: 1) zināmo kodu tabula pa zīmoliem (BMW S-kodi, Mercedes kodi, VW grupas PR kodi);
 * 2) atslēgvārdi aprakstā (EN/DE/LV/RU) - der jebkuram zīmolam. Apraksts paliek oriģinālā (netulko).
 */

import type { ClientReportLang } from "@/lib/client-report-i18n";
import { textIndicatesSunroof } from "@/lib/sunroof-equipment";

export type EquipmentGroupId = "safety" | "comfort" | "media" | "drive" | "other";

export type EquipmentFeatureId =
  | "sport"
  | "roof"
  | "lights"
  | "cruise"
  | "hud"
  | "audio"
  | "camera360"
  | "suspension"
  | "awd"
  | "tow"
  | "seatsPremium"
  | "navigation";

export type EquipmentItem = { code: string; description: string };

export type ClassifiedEquipment = EquipmentItem & {
  group: EquipmentGroupId;
  /** Svarīgākā opcija (augšējās joslas), ja ir. */
  feature: EquipmentFeatureId | null;
};

export type EquipmentLayout = {
  highlights: ClassifiedEquipment[];
  groups: { id: Exclude<EquipmentGroupId, "other">; items: ClassifiedEquipment[] }[];
  other: ClassifiedEquipment[];
  total: number;
};

export type EquipmentBrand = "bmw" | "mercedes" | "vw" | "other";

type Tx = Record<ClientReportLang, string>;

export const EQUIPMENT_TX = {
  title: { lv: "Aprīkojums", en: "Equipment", ru: "Комплектация", de: "Ausstattung" },
  highlights: { lv: "Svarīgākais aprīkojums", en: "Key equipment", ru: "Главное в комплектации", de: "Wichtigste Ausstattung" },
  safety: { lv: "Drošība un asistenti", en: "Safety and assistance", ru: "Безопасность и ассистенты", de: "Sicherheit und Assistenz" },
  comfort: { lv: "Komforts un salons", en: "Comfort and interior", ru: "Комфорт и салон", de: "Komfort und Innenraum" },
  media: {
    lv: "Multimēdijs un savienojamība",
    en: "Multimedia and connectivity",
    ru: "Мультимедиа и связь",
    de: "Multimedia und Konnektivität",
  },
  drive: {
    lv: "Dzinējs, šasija un virsbūve",
    en: "Drivetrain, chassis and body",
    ru: "Двигатель, шасси и кузов",
    de: "Antrieb, Fahrwerk und Karosserie",
  },
  other: { lv: "Citi kodi", en: "Other codes", ru: "Прочие коды", de: "Weitere Codes" },
  options: { lv: "opcijas", en: "options", ru: "опций", de: "Optionen" },
} satisfies Record<string, Tx>;

export function equipmentT(key: keyof typeof EQUIPMENT_TX, lang: ClientReportLang): string {
  return EQUIPMENT_TX[key][lang] || EQUIPMENT_TX[key].lv;
}

export function equipmentBrandOf(makeModel: string): EquipmentBrand {
  const t = (makeModel ?? "").toUpperCase().replace(/Š/g, "S");
  if (/\b(BMW|MINI)\b/.test(t)) return "bmw";
  if (/MERCEDES|\bBENZ\b|\bMB\b|SMART/.test(t)) return "mercedes";
  if (/\b(VW|VOLKSWAGEN|AUDI|SKODA|ŠKODA|SEAT|CUPRA|PORSCHE)\b/.test(t)) return "vw";
  return "other";
}

/** BMW «S0337A» / «S337A» / «337» -> «337». */
export function normalizeEquipmentCode(code: string, brand: EquipmentBrand): string {
  const c = (code ?? "").trim().toUpperCase().replace(/\s+/g, "");
  if (brand === "bmw") {
    const m = c.match(/^S0?([0-9A-Z]{3})A?$/);
    if (m) return m[1]!;
  }
  return c;
}

type CodeInfo = { g: EquipmentGroupId; f?: EquipmentFeatureId };

/** Zināmie kodi (tikai droši zināmie; pārējos klasificē pēc apraksta). */
const CODE_TABLE: Record<Exclude<EquipmentBrand, "other">, Record<string, CodeInfo>> = {
  bmw: {
    "337": { g: "drive", f: "sport" },
    "33B": { g: "drive", f: "sport" },
    "402": { g: "comfort", f: "roof" },
    "403": { g: "comfort", f: "roof" },
    "407": { g: "comfort", f: "roof" },
    "552": { g: "safety", f: "lights" },
    "5A2": { g: "safety", f: "lights" },
    "5A4": { g: "safety", f: "lights" },
    "544": { g: "safety", f: "cruise" },
    "5DF": { g: "safety", f: "cruise" },
    "610": { g: "media", f: "hud" },
    "676": { g: "media", f: "audio" },
    "688": { g: "media", f: "audio" },
    "6F1": { g: "media", f: "audio" },
    "5DL": { g: "safety", f: "camera360" },
    "3AH": { g: "safety", f: "camera360" },
    "2VR": { g: "drive", f: "suspension" },
    "2VF": { g: "drive", f: "suspension" },
    "3AC": { g: "drive", f: "tow" },
    "3AB": { g: "drive", f: "tow" },
    "453": { g: "comfort", f: "seatsPremium" },
    "4MA": { g: "comfort", f: "seatsPremium" },
    "609": { g: "media", f: "navigation" },
    "5AS": { g: "safety" },
    "5AT": { g: "safety" },
    "5AU": { g: "safety" },
    "5DM": { g: "safety" },
    "5DN": { g: "safety" },
    "3AG": { g: "safety" },
    "508": { g: "safety" },
    "5AC": { g: "safety" },
    "2VB": { g: "safety" },
    "8TF": { g: "safety" },
    "6AC": { g: "safety" },
    "302": { g: "safety" },
    "258": { g: "safety" },
    "521": { g: "safety" },
    "459": { g: "comfort" },
    "481": { g: "comfort" },
    "494": { g: "comfort" },
    "248": { g: "comfort" },
    "534": { g: "comfort" },
    "430": { g: "comfort" },
    "4NE": { g: "comfort" },
    "775": { g: "comfort" },
    "4UR": { g: "comfort" },
    "319": { g: "comfort" },
    "323": { g: "comfort" },
    "6U3": { g: "media" },
    "6NW": { g: "media" },
    "6WD": { g: "media" },
    "6AE": { g: "media" },
    "6AK": { g: "media" },
    "205": { g: "drive" },
    "2TB": { g: "drive" },
    "715": { g: "drive" },
    "760": { g: "drive" },
    "1CA": { g: "other" },
    "8KA": { g: "other" },
    "230": { g: "other" },
  },
  mercedes: {
    "413": { g: "comfort", f: "roof" },
    "414": { g: "comfort", f: "roof" },
    "P31": { g: "drive", f: "sport" },
    "950": { g: "drive", f: "sport" },
    "233": { g: "safety", f: "cruise" },
    "239": { g: "safety", f: "cruise" },
    "463": { g: "media", f: "hud" },
    "810": { g: "media", f: "audio" },
    "642": { g: "safety", f: "lights" },
    "489": { g: "drive", f: "suspension" },
    "550": { g: "drive", f: "tow" },
    "218": { g: "safety" },
    "220": { g: "safety" },
    "235": { g: "safety" },
    "873": { g: "comfort" },
    "275": { g: "comfort" },
    "580": { g: "comfort" },
    "581": { g: "comfort" },
    "440": { g: "safety" },
  },
  vw: {
    "3FU": { g: "comfort", f: "roof" },
    "3FB": { g: "comfort", f: "roof" },
    "1M6": { g: "drive", f: "tow" },
    "1D2": { g: "drive", f: "tow" },
  },
};

/** Tehniskās / administratīvās rindas - vienmēr «Citi kodi». */
const TECH_RE =
  /\b(oil (service|change)|service interval|wartungsintervall|eļļas maiņa|co2|emission|emisij|homolog|country|länder|version|market|marķ|identif|class differentiation|weight range|plate|nameplate|label|typschild|documentation|manual|bedienungsanleitung|instruction|language|sprach|left[- ]hand drive|lhd|refrigerant|kältemittel|production|selection of cop|eu[- ]specific|ec |coc)\b/i;

const FEATURE_RES: [EquipmentFeatureId, RegExp][] = [
  ["sport", /\bM[ -]?sport|M sporta|\bAMG\b|AMG[ -]?line|\bS[ -]?line\b|\bR[ -]?line\b|\bRS\b|sport(s)? ?(package|paket)|sporta pakete|\bGTI\b|\bST[ -]?line\b|\bN[ -]?line\b|\bGT[ -]?line\b/i],
  ["lights", /matrix|laser ?light|laser(scheinwerfer)?\b|adaptive (led|headl|light)|adaptīv\S* (led|lukt)|intelligent light|multibeam|pixel|LED[- ]?(headl|scheinw|hauptsch|lukt)|bi-?xenon|xenon/i],
  ["cruise", /adaptive cruise|active cruise|distronic|stop ?& ?go|abstandsregel|\bACC\b|adaptīv\S* kruīz|kruīza kontrole ar/i],
  ["hud", /head[- ]?up|projekcijas displ/i],
  ["audio", /harman|kardon|bowers|wilkins|burmester|bang ?& ?olufsen|\bB ?& ?O\b|meridian|hi-?fi|premium (sound|audio)|soundsystem|surround sound|dynaudio|\bbose\b|beats audio|fender audio/i],
  ["camera360", /360|surround view|top view|bird|area view|umgebungskamera|panoramic (view )?camera|panorāmas kamera|kameru sistēma/i],
  ["suspension", /air suspension|airmatic|luftfeder|pneimatisk|adaptive (m )?(suspension|chassis|damp)|dynamic chassis|dynamic drive|active body control|magic body|adaptīv\S* (balst|piek)/i],
  ["awd", /xdrive|4matic|quattro|4motion|all[- ]?wheel|four[- ]?wheel|allrad|pilnpiedz|\b4x4\b|\bAWD\b/i],
  ["tow", /\btow|trailer (hitch|coupling)|anhängevorr|anhängerkupp|sakabes|vilkšanas āķ/i],
  ["seatsPremium", /massage|masāž|ventilat\S* seat|seat ventil|sitzbelüft|sēdekļu ventil|active seat|multicontour|komfortsitz|comfort seats/i],
  ["navigation", /navigation (system )?(professional|plus|pro)|comand|navi(gation)? professional|discover pro/i],
];

const GROUP_RES: [Exclude<EquipmentGroupId, "other">, RegExp][] = [
  ["media", /navi|radio|audio|sound|speaker|skaļ|lautspr|display|displej|cockpit|carplay|android auto|bluetooth|telephon|telefon|phone|usb|wlan|wi-?fi|connect|internet|\bdab\b|\btv\b|media|multimed|wireless charg|bezvadu|uzlād|ladeschale|voice|sprachsteuer|apps|remote services|teleservice|hotspot|hud|head[- ]?up|infotain/i],
  ["comfort", /seat|sēdek|sitz|heat(ed|ing)|apsild|heiz|ventil|massage|climat|klimat|air ?con|kondicion|steering wheel|stūre|lenkrad|leather|āda|leder|upholster|polster|trim|apdare|dekor|interior|salon|innen|mirror|spogu|spiegel|garage|garāž|ambient|headlin|himmel|griest|sun ?blind|rollo|armrest|armlehne|roku balst|keyless|comfort access|komfort|soft[- ]?close|tailgate|heckklappe|bagāž|boot|window|fenster|logu|sunshade|floor mat|parking heater|standheiz|webasto|storage|ablage|roof|dach|jumt|lūka|cup ?holder|lighting/i],
  ["safety", /assist|camera|kamera|park|\bpdc\b|sensor|airbag|alarm|signaliz|emergency|e-?call|lane|spur|blind|tot[- ]?winkel|tyre pressure|tire pressure|reifendruck|riepu spied|run-?flat|night vision|isofix|collision|pedestrian|gājēj|rain|regen|lietus|high[- ]?beam|fernlicht|tālo gaismu|drošīb|safety|sicherheit|immobil|warn|headl|scheinw|lukt|light|licht|cruise|tempomat|distronic|abstand|fog|miglas/i],
  ["drive", /transmission|gearbox|getriebe|ātrumkārb|automatic|automatik|steptronic|dsg|s tronic|tiptronic|engine|motor|dzinēj|suspension|chassis|fahrwerk|šasij|brake|bremse|brem|wheel|rim|felge|disk|tyre|tire|reifen|riep|xdrive|4matic|quattro|4motion|diff|exhaust|auspuff|izplūd|sport|aero|bumper|stoßf|bufer|paint|lack|krāsa|colou?r|metallic|metāl|shadow ?line|rail|reling|reliņ|tow|hitch|anhänger|sakab|spoiler|body|karosser|virsbūv|steering|lenkung|stūrēš|axle|achse|tilts|drive|antrieb|piedziņ|tank|battery|akumul|batterie|charging cable|ladekabel|heat pump|wärmepumpe|siltumsūkn/i],
];

export function classifyEquipmentItem(item: EquipmentItem, brand: EquipmentBrand): ClassifiedEquipment {
  const code = normalizeEquipmentCode(item.code, brand);
  const desc = (item.description ?? "").trim();
  const known = brand !== "other" && code ? CODE_TABLE[brand][code] : undefined;
  if (known) return { ...item, group: known.g, feature: known.f ?? null };
  if (!desc || TECH_RE.test(desc)) return { ...item, group: "other", feature: null };
  let feature: EquipmentFeatureId | null = null;
  if (textIndicatesSunroof(desc)) feature = "roof";
  else feature = FEATURE_RES.find(([, re]) => re.test(desc))?.[0] ?? null;
  let group: EquipmentGroupId = "other";
  if (feature === "roof" || feature === "seatsPremium") group = "comfort";
  else if (feature === "audio" || feature === "hud" || feature === "navigation") group = "media";
  else if (feature === "lights" || feature === "cruise" || feature === "camera360") group = "safety";
  else if (feature) group = "drive";
  else group = GROUP_RES.find(([, re]) => re.test(desc))?.[0] ?? "other";
  return { ...item, group, feature };
}

/** Augšējo joslu secība (vērtīgākās pirmās). */
const FEATURE_ORDER: EquipmentFeatureId[] = [
  "sport",
  "roof",
  "lights",
  "cruise",
  "hud",
  "audio",
  "camera360",
  "suspension",
  "awd",
  "navigation",
  "seatsPremium",
  "tow",
];

export const EQUIPMENT_HIGHLIGHTS_MAX = 6;
/** Mazāk opciju - grupēšana nav vajadzīga, rāda vienkāršu sarakstu (bez joslām). */
export const EQUIPMENT_GROUPING_MIN = 8;

export function buildEquipmentLayout(items: readonly EquipmentItem[], makeModel: string): EquipmentLayout {
  const brand = equipmentBrandOf(makeModel);
  const all = items.filter((i) => (i.code ?? "").trim() || (i.description ?? "").trim()).map((i) => classifyEquipmentItem(i, brand));
  const highlights: ClassifiedEquipment[] = [];
  const seen = new Set<EquipmentFeatureId>();
  for (const f of FEATURE_ORDER) {
    const hit = all.find((i) => i.feature === f && i.description.trim());
    if (hit && !seen.has(f) && highlights.length < EQUIPMENT_HIGHLIGHTS_MAX) {
      highlights.push(hit);
      seen.add(f);
    }
  }
  const rest = all.filter((i) => !highlights.includes(i));
  const groups = (["safety", "comfort", "media", "drive"] as const)
    .map((id) => ({ id, items: rest.filter((i) => i.group === id) }))
    .filter((g) => g.items.length > 0);
  return { highlights, groups, other: rest.filter((i) => i.group === "other"), total: all.length };
}

/* -------------------------------------------------------------------------- */
/* Ikonas (bez rāmja un fona apļa)                                             */
/* -------------------------------------------------------------------------- */

const ICON_PATHS: Record<EquipmentFeatureId, string> = {
  sport: '<path d="M4 15a8 8 0 0 1 16 0"/><path d="M12 15l4-5"/><path d="M4 19h16"/>',
  roof: '<rect x="5" y="3" width="14" height="18" rx="4"/><rect x="8" y="7" width="8" height="7" rx="1.5"/>',
  lights: '<path d="M10 6c-4 0-6 2.7-6 6s2 6 6 6c1.5 0 2-1 2-3V9c0-2-.5-3-2-3z"/><path d="M15 8h5M15 12h5M15 16h5"/>',
  cruise: '<path d="M4 16a8 8 0 1 1 16 0"/><path d="M12 16l3-5"/><path d="M8 20h8"/>',
  hud: '<path d="M3 17l3-11h12l3 11z"/><path d="M9 10h6M10 13h4"/>',
  audio: '<rect x="6" y="3" width="12" height="18" rx="2"/><circle cx="12" cy="14" r="3"/><circle cx="12" cy="7.5" r="1"/>',
  camera360: '<path d="M4 12a8 4 0 0 0 16 0"/><path d="M4 12a8 4 0 0 1 16 0"/><circle cx="12" cy="12" r="2"/>',
  suspension: '<path d="M12 3v3M12 18v3"/><path d="M8 7l8 2-8 2 8 2-8 2 8 2"/>',
  awd: '<circle cx="6" cy="6" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="M8.5 6h7M8.5 18h7M12 6v12"/>',
  tow: '<path d="M4 8h9v6"/><circle cx="16" cy="16" r="3"/><path d="M13 14l1 1"/>',
  seatsPremium: '<path d="M7 4h5a2 2 0 0 1 2 2v7H9a2 2 0 0 1-2-2z"/><path d="M5 13h12a2 2 0 0 1 2 2v1H7a2 2 0 0 1-2-2z"/><path d="M8 16v4M16 16v4"/>',
  navigation: '<path d="M12 2l7 19-7-4-7 4z"/>',
};

export function equipmentFeatureIconSvg(f: EquipmentFeatureId): string {
  return `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON_PATHS[f]}</svg>`;
}

/* -------------------------------------------------------------------------- */
/* HTML                                                                        */
/* -------------------------------------------------------------------------- */

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function codeHtml(code: string): string {
  const c = code.trim();
  return c ? `<span class="pdf-eqx-code">${esc(c)}</span>` : "";
}

function chipHtml(i: EquipmentItem): string {
  const d = i.description.trim() || i.code.trim();
  return `<li class="pdf-eqx-chip">${esc(d)}${i.description.trim() ? codeHtml(i.code) : ""}</li>`;
}

/**
 * Grupētais aprīkojums. `items` - jau sadalīti (kods + viens apraksts katrā rindā).
 * Maz opciju (< EQUIPMENT_GROUPING_MIN) - vienkāršas pilītes bez joslām.
 */
export function buildGroupedEquipmentPdfHtml(
  items: readonly EquipmentItem[],
  opts: { makeModel?: string; lang?: ClientReportLang } = {},
): string {
  const lang = opts.lang ?? "lv";
  const layout = buildEquipmentLayout(items, opts.makeModel ?? "");
  if (layout.total === 0) return "";
  const head = `<p class="pdf-subhead pdf-eqx-head"><span>${esc(equipmentT("title", lang))}</span><span class="pdf-eqx-count">${layout.total} ${esc(equipmentT("options", lang))}</span></p>`;
  if (layout.total < EQUIPMENT_GROUPING_MIN) {
    const flat = items.filter((i) => i.code.trim() || i.description.trim());
    return `<div class="pdf-eqx" data-eq-layout="flat">${head}<ul class="pdf-eqx-chips">${flat.map(chipHtml).join("")}</ul></div>`;
  }
  const hl = layout.highlights.length
    ? `<div class="pdf-eqx-hl"><p class="pdf-eqx-lab">${esc(equipmentT("highlights", lang))}</p><div class="pdf-eqx-sig">${layout.highlights
        .map(
          (i) =>
            `<div class="pdf-eqx-sr"><span class="pdf-eqx-ico">${equipmentFeatureIconSvg(i.feature!)}</span><b>${esc(i.description.trim())}</b>${codeHtml(i.code)}</div>`,
        )
        .join("")}</div></div>`
    : "";
  const groups = layout.groups.length
    ? `<div class="pdf-eqx-gb">${layout.groups
        .map(
          (g) =>
            `<div class="pdf-eqx-g"><p class="pdf-eqx-gl"><span class="pdf-eqx-dot"></span><span>${esc(equipmentT(g.id, lang))}</span><span class="pdf-eqx-code">${g.items.length}</span></p><ul class="pdf-eqx-chips">${g.items.map(chipHtml).join("")}</ul></div>`,
        )
        .join("")}</div>`
    : "";
  const other = layout.other.length
    ? `<p class="pdf-eqx-oth"><span class="pdf-eqx-lab">${esc(equipmentT("other", lang))}</span>${layout.other
        .map((i) => `<span class="pdf-eqx-oi">${esc(i.description.trim() || i.code.trim())}${i.description.trim() ? codeHtml(i.code) : ""}</span>`)
        .join('<span class="pdf-eqx-sep"> · </span>')}</p>`
    : "";
  return `<div class="pdf-eqx" data-eq-layout="grouped">${head}${hl}${groups}${other}</div>`;
}

export const EQUIPMENT_PDF_CSS = `
.pdf-eqx{margin:0;}
.pdf-eqx-hl{break-inside:avoid;page-break-inside:avoid;}
.pdf-eqx-head{display:flex;justify-content:space-between;align-items:baseline;gap:10px;}
.pdf-eqx-count{font-size:9.5px;font-weight:600;letter-spacing:0;text-transform:none;color:#64748B;}
.pdf-eqx-lab{display:block;margin:2px 0 6px;font-size:9.5px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#64748B;}
.pdf-eqx-code{margin-left:6px;font-size:8.5px;font-weight:500;color:#94A3B8;font-variant-numeric:tabular-nums;letter-spacing:.02em;}
.pdf-eqx-sig{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px 8px;margin:0 0 12px;}
.pdf-eqx-sr{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:10px;align-items:center;border:1px solid #D7E4F5;border-radius:8px;padding:8px 10px;
  background:linear-gradient(90deg,#E8F1FC 0%,#fff 85%);break-inside:avoid;-webkit-print-color-adjust:exact;print-color-adjust:exact;}
.pdf-eqx-sr b{font-size:11px;font-weight:650;color:#0F172A;line-height:1.3;}
.pdf-eqx-ico{display:grid;place-items:center;color:#0061D2;}
.pdf-eqx-ico svg{width:20px;height:20px;}
.pdf-eqx-gb{display:grid;gap:10px;}
.pdf-eqx-g{break-inside:avoid;}
.pdf-eqx-gl{display:flex;align-items:center;gap:8px;margin:0 0 5px;font-size:9.5px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#0F172A;}
.pdf-eqx-gl .pdf-eqx-code{margin-left:0;}
.pdf-eqx-dot{width:7px;height:7px;border-radius:999px;background:#94A3B8;-webkit-print-color-adjust:exact;print-color-adjust:exact;}
.pdf-eqx-chips{display:flex;flex-wrap:wrap;gap:4px;margin:0;padding:0;list-style:none;}
.pdf-eqx-chip{border:1px solid #E9EDF3;border-radius:999px;padding:3px 9px;font-size:9.5px;line-height:1.35;color:#0F172A;background:#fff;}
.pdf-eqx-oth{margin:10px 0 0;font-size:9px;line-height:1.6;color:#64748B;}
.pdf-eqx-oth .pdf-eqx-lab{display:inline;margin:0 6px 0 0;}
.pdf-eqx-oi{color:#0F172A;}
`;
