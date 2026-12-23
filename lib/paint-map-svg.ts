/**
 * Lakas biezuma shēma PDF: tas pats auto siluets (`vehicle-top-drawing.ts`) un zonu ģeometrija kā IRISS piedāvājuma `PdPaintMap`
 * (`lib/paint-map-geometry.ts`), bet kā statisks SVG serverī ģenerētam HTML (druka, bez JS).
 * Siluets ir pagriezts SVG iekšā, bez baltas plāksnes - tāpat kā bojājumu kartītē.
 */
import { hatchInShapeSvg } from "@/lib/report-pdf-print-palette";
import { currentVehicleIsVan } from "@/lib/van-top-svg";
import { VEHICLE_TOP_W, vehicleTopImageSvg } from "@/lib/vehicle-top-drawing";
import type { ClientReportLang } from "@/lib/client-report-i18n";
import { IRISS_PD_PAINT_ZONE_LV, type IrissPdPaintZoneId } from "@/lib/iriss-piedavajumi-auto1";
import {
  PAINT_MAP_H,
  PAINT_MAP_IMG_H,
  PAINT_MAP_IMG_TOP,
  PAINT_MAP_SIDE,
  PAINT_MAP_TOP_CHIP_Y,
  PAINT_MAP_TOP_DOT_Y,
  PAINT_MAP_W,
  PAINT_MAP_ZONE_ORDER,
  paintMapLayout,
  type PaintMapLayout,
} from "@/lib/paint-map-geometry";

export type PaintMapTone = "ok" | "warn" | "alert";

/** Vieta shēmā: sānos 0 spārns, 1 priekšējās durvis, 2 aizmugurējās durvis, 3 sānu panelis; augšskatā 0 pārsegs/jumts/bagāžnieks, 1 buferis. */
export type PaintMapSlot = { zone: IrissPdPaintZoneId; slot: number };

export type PaintMapReading = { slot: PaintMapSlot; text: string; tone: PaintMapTone };

/** Zonu nosaukumi shēmā atskaites valodā (23.12: EN/RU/DE atskaitē palika «Labā puse»). */
const ZONE_LABELS: Record<ClientReportLang, Record<IrissPdPaintZoneId, string>> = {
  lv: IRISS_PD_PAINT_ZONE_LV,
  en: { front: "Front", roof: "Roof", rear: "Rear", left: "Left side", right: "Right side" },
  ru: { front: "Перед", roof: "Крыша", rear: "Зад", left: "Левая сторона", right: "Правая сторона" },
  de: { front: "Front", roof: "Dach", rear: "Heck", left: "Linke Seite", right: "Rechte Seite" },
};
const MAP_ARIA: Record<ClientReportLang, string> = {
  lv: "Virsbūves shēma pa zonām",
  en: "Body map by zone",
  ru: "Схема кузова по зонам",
  de: "Karosserieschema nach Zonen",
};

/** `hatch` - gaiša, necaurspīdīga svītra: rgba laukumu drukas palete padara blīvu, un tas aizsedz auto. */
const TONE: Record<PaintMapTone, { ink: string; hatch: string }> = {
  ok: { ink: "#15803d", hatch: "#8FC7A3" },
  warn: { ink: "#B45309", hatch: "#E0B27F" },
  alert: { ink: "#B91C1C", hatch: "#E39393" },
};
/** Svītrojums pārklāj visu 780×640 laukumu. */
const HATCH_AREA = { cx: PAINT_MAP_W / 2, cy: PAINT_MAP_H / 2, r: 520 };
const RANK: Record<PaintMapTone, number> = { ok: 0, warn: 1, alert: 2 };

/**
 * PDF shēmā «Labā puse» / «Kreisā puse» etiķetes tieši virs / zem µm etiķešu rindas, pie silueta
 * (siluets bildē aizņem y ≈ 154-489; maketa etiķetes y 28 / 612 bija tālu no auto). Ja sānā nav mērījumu - µm rindas vietā.
 * IRISS `PdPaintMap` ģeometrija nemainās.
 */
export const PAINT_MAP_SVG_SIDE_LABEL_Y: Record<"left" | "right", number> = { right: 88, left: 556 };

/** Avota detaļas nosaukums (`front-left-door`, `bonnet`, `global.paint.rearLeftSidePanel`) -> vieta shēmā. */
export function paintMapSlotOf(area: string): PaintMapSlot | null {
  const last = area.includes(".") ? area.slice(area.lastIndexOf(".") + 1) : area;
  const t = ` ${last
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/[^A-Za-z]+/g, " ")
    .toLowerCase()
    .trim()} `;
  const has = (re: RegExp): boolean => re.test(t);
  const side: IrissPdPaintZoneId | null = has(/ (left|links|lh) /) ? "left" : has(/ (right|rechts|rh) /) ? "right" : null;
  const front = has(/ front /);
  const rear = has(/ (rear|back) /);
  if (side) {
    if (has(/ (sill|rocker|mirror|pillar|wheel|window|glass|light|lamp|bumper) /)) return null;
    if (has(/ door /)) return { zone: side, slot: rear ? 2 : 1 };
    if (has(/ (fender|wing|mudguard) /)) return { zone: side, slot: rear ? 3 : 0 };
    if (has(/ (quarter|side panel|panel) /)) return { zone: side, slot: front ? 0 : 3 };
    return null;
  }
  if (has(/ roof /)) return { zone: "roof", slot: 0 };
  if (has(/ bumper /)) return front ? { zone: "front", slot: 1 } : rear ? { zone: "rear", slot: 1 } : null;
  if (has(/ (hood|bonnet|engine cover|engine lid) /)) return { zone: "front", slot: 0 };
  if (has(/ (tailgate|trunk|boot|hatch|deck lid|rear lid|liftgate) /)) return { zone: "rear", slot: 0 };
  return null;
}

/** Punkts uz virsbūves un etiķetes centrs katrai vietai. */
function slotPoint(slot: PaintMapSlot, layout: PaintMapLayout): { dot: [number, number]; chip: [number, number] } {
  if (slot.zone === "left" || slot.zone === "right") {
    const x = layout.sideX[Math.min(slot.slot, layout.sideX.length - 1)]!;
    const s = PAINT_MAP_SIDE[slot.zone];
    return { dot: [x, s.dot], chip: [x, s.chip] };
  }
  const [lx] = layout.zones[slot.zone].label;
  if (slot.slot === 0) return { dot: [lx, PAINT_MAP_TOP_DOT_Y], chip: [lx, PAINT_MAP_TOP_CHIP_Y] };
  // Buferis: punkts pašā priekšā / aizmugurē, etiķete zem pārsega / bagāžnieka etiķetes.
  const bx = slot.zone === "front" ? layout.bumperX.front : layout.bumperX.rear;
  return { dot: [bx, 320], chip: [lx, PAINT_MAP_TOP_CHIP_Y + 40] };
}

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function chip(cx: number, cy: number, text: string, ink: string, opts: { bold?: boolean; size?: number; pill?: boolean } = {}): string {
  const size = opts.size ?? 17;
  const w = Math.round(text.length * size * 0.56 + size * 0.9);
  const h = Math.round(size * 1.55);
  const rx = opts.pill ? h / 2 : 6;
  return `<rect x="${cx - w / 2}" y="${cy - h / 2}" width="${w}" height="${h}" rx="${rx}" fill="#ffffff" stroke="${ink}" stroke-width="${opts.bold ? 1.6 : 1.2}"/><text x="${cx}" y="${cy + size * 0.36}" text-anchor="middle" font-size="${size}" font-weight="${opts.bold ? 700 : 600}" fill="${ink}">${esc(text)}</text>`;
}

/**
 * Statisks SVG: bilde, zonas iekrāsotas pēc sliktākā mērījuma (bez mērījuma - neitrāla), punkti un krāsainas µm etiķetes.
 * `readings` ar vienu un to pašu vietu: tiek zīmēta pirmā (pārējās izsaucējs rāda zem shēmas).
 */
export function buildPaintMapSvg(readings: readonly PaintMapReading[], opts: { className?: string; lang?: ClientReportLang } = {}): string {
  const lang = opts.lang ?? "lv";
  const layout = paintMapLayout(currentVehicleIsVan());
  const worst = new Map<IrissPdPaintZoneId, PaintMapTone>();
  for (const r of readings) {
    const cur = worst.get(r.slot.zone);
    if (!cur || RANK[r.tone] > RANK[cur]) worst.set(r.slot.zone, r.tone);
  }
  const areas = PAINT_MAP_ZONE_ORDER.map((id) => {
    const [x1, y1, x2, y2] = layout.zones[id].area;
    const tone = worst.get(id);
    const box = `x="${x1}" y="${y1}" width="${x2 - x1}" height="${y2 - y1}" rx="14"`;
    const hatch = tone ? hatchInShapeSvg(`paint-map-${id}`, `<rect ${box}/>`, TONE[tone].hatch, 1.6, 6.4, HATCH_AREA) : "";
    const style = tone ? `fill="none" stroke="${TONE[tone].ink}" stroke-width="1.5"` : `fill="none" stroke="#c7c7cc" stroke-width="1.2" stroke-dasharray="6 5"`;
    return `${hatch}<rect data-zone="${id}" data-tone="${tone ?? "neutral"}" ${box} ${style}/>`;
  }).join("");
  const labels = PAINT_MAP_ZONE_ORDER.map((id) => {
    const [lx, zoneLy] = layout.zones[id].label;
    // Sānā bez mērījumiem etiķete ieņem µm rindas vietu - vēl tuvāk siluetam.
    const ly = id === "left" || id === "right" ? (worst.has(id) ? PAINT_MAP_SVG_SIDE_LABEL_Y[id] : PAINT_MAP_SIDE[id].chip) : zoneLy;
    return chip(lx, ly, ZONE_LABELS[lang][id], "#6e6e73", { size: 16, pill: true });
  }).join("");
  const seen = new Set<string>();
  const marks = readings
    .filter((r) => {
      const key = `${r.slot.zone}:${r.slot.slot}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .map((r) => {
      const { dot, chip: at } = slotPoint(r.slot, layout);
      const ink = TONE[r.tone].ink;
      const lead =
        r.slot.slot === 1 && (r.slot.zone === "front" || r.slot.zone === "rear")
          ? `<line x1="${dot[0]}" y1="${dot[1]}" x2="${at[0]}" y2="${at[1]}" stroke="${ink}" stroke-width="1.2"/>`
          : "";
      return `<g data-paint-slot="${r.slot.zone}-${r.slot.slot}" data-tone="${r.tone}">${lead}<circle cx="${dot[0]}" cy="${dot[1]}" r="5" fill="${ink}" stroke="#ffffff" stroke-width="2"/>${chip(at[0], at[1], r.text, ink, { bold: true })}</g>`;
    })
    .join("");
  // Kopīgais zīmējums (rāmis 180×270, priekšpuse augšā) palielināts un pagriezts par -90°: priekšpuse pa kreisi, labā puse augšā.
  const img = `<g transform="translate(0 ${PAINT_MAP_IMG_TOP + PAINT_MAP_IMG_H}) rotate(-90) scale(${PAINT_MAP_IMG_H / VEHICLE_TOP_W})">${vehicleTopImageSvg()}</g>`;
  return `<svg class="${opts.className ?? "pdf-paint-map"}" viewBox="0 0 ${PAINT_MAP_W} ${PAINT_MAP_H}" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" font-family="Inter, ui-sans-serif, system-ui, sans-serif" role="img" aria-label="${MAP_ARIA[lang]}">${img}${areas}${labels}${marks}</svg>`;
}
