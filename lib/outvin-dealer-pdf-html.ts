import { translateClientReportStatic, type ClientReportLang } from "@/lib/client-report-i18n";
import {
  formatDealerEngineCode,
  formatDealerTransmissionCode,
  isBareTrimCode,
  stripPaintWord,
  translateDealerVehicleValue,
} from "@/lib/dealer-vehicle-value-i18n";
import { isPdfEmptyPlaceholder } from "@/lib/pdf-odometer-display";
import { buildPdfDataGridHtml } from "@/lib/pdf-data-grid";
import {
  OUTVIN_VEHICLE_INFO_ROWS,
  outvinDealerReportHasContent,
  outvinEquipmentLineHasData,
  type OutvinDealerReport,
  type OutvinVehicleInfo,
} from "@/lib/outvin-dealer-types";
import { capitalizeFactValue } from "@/lib/vin-sources/translate-lv";
import { buildGroupedEquipmentPdfHtml, dealerEquipmentItemsFromLines, type EquipmentHighlightMap } from "@/lib/pdf-equipment-groups";

/** „1950 cc” - capitalize padarīja par „1950 Cc” (23.11.2026); tilpuma vienība paliek ar mazo burtu. */
export function keepVolumeUnitLowercase(v: string): string {
  return v.replace(/^(\d[\d\s.,]*)Cc(m)?(?![\p{L}])/u, "$1cc$2");
}
import { translateDealerVehicleCodeLv } from "@/lib/dealer-vehicle-code-lv";
import { maskVinForDemo } from "@/lib/demo-vin-mask";

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function collapseSpaces(s: string): string {
  return s.replace(/\s+/g, " ").trim();
}

function pdfSubLabel(title: string): string {
  return `<p class="pdf-subhead">${escapeHtml(title)}</p>`;
}

const DEALER_GRID_SOURCE_KEYS: ReadonlySet<keyof OutvinVehicleInfo> = new Set([
  "vinCode", "model", "modelSeries", "vehicleType", "body", "engineCode", "displacement", "fuel", "power",
  "transmission", "drive", "steeringSide", "firstRegistration", "color", "colorCode", "interior",
]);

/**
 * Makets 4B (Nils, 09.12): 12 sakārtoti lauki datu režģī. Modelis = modelis + sērija + tips («320 G21 Touring»),
 * Dzinējs = kods + tilpums («B47D 2.0»), Krāsa = krāsa + kods iekavās («Melns (668)»). Tukšos izlaiž.
 */
export function composeDealerVehicleGridRows(
  v: Partial<Record<keyof OutvinVehicleInfo, string>>,
): { k: string; v: string }[] {
  const get = (key: keyof OutvinVehicleInfo) => collapseSpaces(v[key] ?? "");
  const join = (parts: string[]): string => {
    const out: string[] = [];
    const seen = new Set<string>();
    for (const part of parts) {
      for (const tok of part.split(/\s+/).filter(Boolean)) {
        // «3'» (BMW sērijas prefikss tipā) un jau parādītie vārdi netiek atkārtoti.
        if (/^\d+['\u2019]$/.test(tok)) continue;
        const low = tok.toLowerCase();
        if (seen.has(low)) continue;
        seen.add(low);
        out.push(tok);
      }
    }
    return out.join(" ");
  };
  const engineCode = get("engineCode");
  const displacement = get("displacement");
  const engine =
    engineCode && displacement && !engineCode.toLowerCase().includes(displacement.toLowerCase())
      ? `${engineCode} ${displacement}`
      : engineCode || displacement;
  const color = get("color");
  const colorCode = get("colorCode");
  const colorShown = color && colorCode && !color.includes(colorCode) ? `${color} (${colorCode})` : color || colorCode;
  return [
    { k: "VIN kods", v: get("vinCode") },
    { k: "Modelis", v: join([get("model"), get("modelSeries"), get("vehicleType")]) },
    { k: "Virsbūve", v: get("body") },
    { k: "Dzinējs", v: engine },
    { k: "Degviela", v: get("fuel") },
    { k: "Jauda", v: get("power") },
    { k: "Ātrumkārba", v: get("transmission") },
    { k: "Piedziņa", v: get("drive") },
    { k: "Stūre", v: get("steeringSide") },
    { k: "Pirmā reģistrācija", v: get("firstRegistration") },
    { k: "Krāsa", v: colorShown },
    { k: "Interjers", v: get("interior") },
  ].filter((r) => r.v);
}

function vehicleInfoTable(
  vi: OutvinVehicleInfo,
  opts?: { maskDemoVin?: boolean; lang?: ClientReportLang },
): string {
  const lang = opts?.lang ?? "lv";
  const shown: Partial<Record<keyof OutvinVehicleInfo, string>> = {};
  let engineHasDisplacement = false;
  const translated = (key: keyof OutvinVehicleInfo): string => {
    const raw = vi[key].trim();
    if (!raw || isPdfEmptyPlaceholder(raw)) return "";
    return translateDealerVehicleValue(key, translateDealerVehicleCodeLv(key, raw), lang);
  };
  const bodyShown = translated("body");
  for (const { key } of OUTVIN_VEHICLE_INFO_ROWS) {
    if (!DEALER_GRID_SOURCE_KEYS.has(key)) continue;
    let v = vi[key].trim();
    if (!v || isPdfEmptyPlaceholder(v)) continue;
    let keepCase = key === "power";
    if (key === "vinCode" && opts?.maskDemoVin) v = maskVinForDemo(v);
    else if (key === "transmission" && formatDealerTransmissionCode(v, lang)) {
      v = formatDealerTransmissionCode(v, lang)!;
    } else if (key === "engineCode") {
      const formatted = formatDealerEngineCode(v, vi.displacement, lang);
      if (!formatted) continue;
      keepCase = formatted !== collapseSpaces(v);
      if (keepCase) engineHasDisplacement = true;
      v = formatted;
    } else if (key === "interior" && isBareTrimCode(v)) {
      continue;
    } else {
      if (key === "color") v = stripPaintWord(v);
      v = translateDealerVehicleCodeLv(key, v);
      v = translateDealerVehicleValue(key, v, lang);
      // B27: „Transportlīdzekļa tips: Furgons” + „Virsbūve: Furgons” - viens lauks.
      if (key === "vehicleType" && bodyShown && v.toLowerCase() === bodyShown.toLowerCase()) continue;
    }
    if (!v) continue;
    // Jaudai vienība „kW” paliek ar mazo burtu (capitalize to padarītu par „KW”).
    shown[key] = keepCase ? v : keepVolumeUnitLowercase(capitalizeFactValue(v));
  }
  // Formatētais dzinējs («2,0 dīzelis DW10FE, 90 kW») jau satur tilpumu - atsevišķi neatkārto.
  if (engineHasDisplacement) delete shown.displacement;
  const table = buildPdfDataGridHtml(
    composeDealerVehicleGridRows(shown).map((r) => ({ ...r, k: translateClientReportStatic(r.k, lang) })),
  );
  if (!table) return "";
  return `<div class="pdf-dealer-vehicle-kv">${table}</div>`;
}

/** Aprīkojuma bloks (kods + apraksts) - dīlera PDF liek zem komentāra. */
export function buildOutvinDealerEquipmentPdfHtml(
  report: OutvinDealerReport | undefined | null,
  opts?: {
    lang?: ClientReportLang;
    makeModel?: string;
    highlights?: EquipmentHighlightMap | null;
    /** 22.12: nosaukums -> tulkojums (kešs pēc nosaukuma); nav - oriģināls. */
    translations?: Readonly<Record<string, string>> | null;
  },
): string {
  if (!report) return "";
  const equip = report.equipment.filter(outvinEquipmentLineHasData);
  if (equip.length === 0) return "";
  const lang = opts?.lang ?? "lv";
  // 24.11 audits #34: «S0» atliekas un salipušas rindas - atsevišķas pozīcijas; 03.12: admina zvaigzne pirmajai.
  const items = dealerEquipmentItemsFromLines(equip, opts?.highlights);
  // 03.12 (Nils, variants A): svarīgākais augšā, pārējais pa grupām divkolonnu sarakstā, kodi pelēki.
  return buildGroupedEquipmentPdfHtml(items, { makeModel: opts?.makeModel ?? report.vehicleInfo?.model ?? "", lang, translations: opts?.translations });
}

export function buildOutvinDealerReportPdfInnerHtml(
  report: OutvinDealerReport | undefined | null,
  opts?: { omitEquipment?: boolean; maskDemoVin?: boolean; lang?: ClientReportLang },
): string {
  if (!outvinDealerReportHasContent(report) || !report) return "";

  const parts: string[] = [];
  const vi = report.vehicleInfo;
  const lang = opts?.lang ?? "lv";

  const vehicleTable = vehicleInfoTable(vi, { maskDemoVin: opts?.maskDemoVin, lang });
  if (vehicleTable) {
    parts.push(
      `<div class="pdf-keep-head pdf-keep-head--vehicle">${pdfSubLabel(translateClientReportStatic("Transportlīdzekļa informācija", lang))}${vehicleTable}</div>`,
    );
  }

  if (!opts?.omitEquipment) {
    const equipHtml = buildOutvinDealerEquipmentPdfHtml(report, { lang });
    if (equipHtml) parts.push(equipHtml);
  }

  return parts.join("\n");
}
