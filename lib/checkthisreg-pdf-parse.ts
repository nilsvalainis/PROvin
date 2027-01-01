/**
 * CheckThisReg dīlera PDF parsētājs (Nila «jā» 27.11.2026, A): Nila nopirktās atskaites PDF -> dīlera dati.
 *
 * Ievade - PDF teksta elementi ar koordinātām (pdfjs `getTextContent`), nevis salīmēts teksts: `pdf-parse`
 * salīmē kolonnas («2018-07-19163451CLIENT…»), tāpēc kolonnas nosakām pēc tabulas virsraksta x pozīcijām.
 *
 * Atbalstītie formāti (paraugi no Nila pasūtījumiem, 27.11):
 *  - Renault «Operation Detail» (viena vizīte vienā PDF; datums/km rinda var nebūt - tad datums no faila nosaukuma)
 *  - Renault «MAINTENANCE PROGRAM» (ražotāja intervāli km; gadu atzīmes ir grafika - tekstā nav)
 *  - BMW «Vehicle history» (auto dati, aprīkojums, Service History, Key Read History, Repair History)
 *  - VW grupa (Škoda, Volkswagen u.c.) digitālā servisa grāmata (02.12): kopsavilkuma tabula «Service records»
 *    + «Individual record» PDF katrai vizītei (vienas dienas ieraksti sapludināti, adrese no kopsavilkuma)
 * Cits formāts -> `unknown`: PDF + teksts saglabājas, adminā «jāapstrādā ar roku».
 *
 * Tīra funkcija (bez server-only) - testējama. Klienta tekstos avota nosaukums netiek lietots.
 */

export type CtrPdfTextItem = { page: number; x: number; y: number; w: number; str: string };

export type CtrPdfCell = { x: number; end: number; text: string };
export type CtrPdfRow = { page: number; y: number; cells: CtrPdfCell[] };

export type CtrDocFormat = "renault_operation" | "renault_maintenance" | "bmw_vehicle_history" | "vag_service_record" | "unknown";

export type CtrLabourLine = { code: string; hours: string; desc: string };
export type CtrPartLine = { partNo: string; qty: number | null; desc: string };
export type CtrCoverage = { renault: number; dreu: number; sigma: number; dealership: number; other: number };

export type CtrVisit = {
  /** YYYY-MM-DD */
  date: string;
  km: number | null;
  /** Operācijas apraksts (oriģinālvalodā). */
  titles: string[];
  notes: Array<{ label: CtrNoteLabel; value: string }>;
  labour: CtrLabourLine[];
  parts: CtrPartLine[];
  coverage: CtrCoverage | null;
  kind: "operation" | "service" | "repair";
  /** Servisa punkts, ja izdrukā norādīts (BMW Repair History, VW grupas servisa grāmata). */
  location?: string;
  /** Dīlera pasūtījuma nr. (BMW Repair History «Order: 127939-00|1120130» -> «127939-00»). */
  orderNo?: string;
  /** VW grupas kopsavilkuma tabulas rinda - ja tai dienai ir arī atsevišķs vizītes PDF, paliek tikai tas. */
  overview?: boolean;
};

export type CtrNoteLabel = "symptom" | "complaint" | "record" | "diagnostic";

export type CtrMileage = { date: string; km: number };

export type CtrMaintenanceItem = { label: string; km: number | null; years: number | null };

export type CtrMaintenance = {
  items: CtrMaintenanceItem[];
  /** Eļļas norma, tilpums, bremžu šķidrums, dzesēšanas šķidrums u.c. (oriģinālvalodā). */
  notes: string[];
};

export type ParsedCtrDoc = {
  fileName: string;
  format: CtrDocFormat;
  vin: string;
  /** Piem. «Trafic II (J83), 2.0 DCI DIESEL ENGINE, PF6, TED68» vai «BMW F 11». */
  vehicleLine: string;
  visits: CtrVisit[];
  mileage: CtrMileage[];
  maintenance: CtrMaintenance | null;
  vehicleInfo: Array<{ label: string; value: string }>;
  options: Array<{ code: string; desc: string }>;
  /** BMW Condition Based Service statusi pie atslēgas nolasījumiem (oriģinālvalodā). */
  cbs: Array<{ date: string; km: number; lines: string[] }>;
  /** Ražotāja eļļas intervāls, ja PDF to skaidri nosauc (BMW opcija «Oil service interval 24 mths / 30,000 km»). */
  oilInterval: { km: number | null; months: number | null } | null;
  /** Visas rindas teksta veidā («jāapstrādā ar roku» un RAW laukam). */
  textLines: string[];
};

const ROW_Y_TOLERANCE = 2.5;
/** Atstarpe (pt) starp elementiem, no kuras sākas jauna šūna. */
const CELL_GAP = 8;

/** Elementi -> rindas (augšā -> lejā, lapa pēc lapas) ar šūnām pēc x atstarpēm. */
export function groupCtrPdfRows(items: readonly CtrPdfTextItem[]): CtrPdfRow[] {
  const byPage = new Map<number, CtrPdfTextItem[]>();
  for (const it of items) {
    if (!it || typeof it.str !== "string" || !it.str.trim()) continue;
    const list = byPage.get(it.page) ?? [];
    list.push(it);
    byPage.set(it.page, list);
  }
  const rows: CtrPdfRow[] = [];
  for (const page of [...byPage.keys()].sort((a, b) => a - b)) {
    const pageRows: Array<{ y: number; items: CtrPdfTextItem[] }> = [];
    for (const it of byPage.get(page)!) {
      const hit = pageRows.find((r) => Math.abs(r.y - it.y) <= ROW_Y_TOLERANCE);
      if (hit) hit.items.push(it);
      else pageRows.push({ y: it.y, items: [it] });
    }
    pageRows.sort((a, b) => b.y - a.y);
    for (const r of pageRows) {
      const sorted = [...r.items].sort((a, b) => a.x - b.x);
      const cells: CtrPdfCell[] = [];
      for (const it of sorted) {
        const last = cells[cells.length - 1];
        const end = it.x + Math.max(0, it.w || 0);
        if (last && it.x - last.end <= CELL_GAP) {
          // Bez atstarpes, ja elementi pieskaras («B/» + «POST» -> «B/POST»).
          last.text = it.x - last.end <= 0.8 ? `${last.text}${it.str}` : `${last.text} ${it.str}`;
          last.end = Math.max(last.end, end);
        } else {
          cells.push({ x: it.x, end, text: it.str });
        }
      }
      const clean = cells
        .map((c) => ({ ...c, text: c.text.replace(/\s+/g, " ").trim() }))
        .filter((c) => c.text);
      if (clean.length) rows.push({ page, y: r.y, cells: clean });
    }
  }
  return rows;
}

export function ctrRowText(row: CtrPdfRow): string {
  return row.cells.map((c) => c.text).join(" | ");
}

const VIN_RE = /\b([A-HJ-NPR-Z0-9]{17})\b/;
const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DMY_DATE_RE = /^(\d{2})\/(\d{2})\/(\d{4})$/;
/** Lapas apakšas drukas laiks: «Friday, 27-Nov-2026 4:58:42 PM». */
const PRINT_FOOTER_RE = /^(Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day,/i;

function isoFromDmy(s: string): string {
  const m = s.trim().match(DMY_DATE_RE);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : "";
}

function validIso(s: string): string {
  const m = s.trim().match(ISO_DATE_RE);
  if (!m) return "";
  const mo = Number(m[2]);
  const d = Number(m[3]);
  return mo >= 1 && mo <= 12 && d >= 1 && d <= 31 ? s.trim() : "";
}

/** «2018-07-19.pdf», «2023-10-06 (2).pdf» -> 2018-07-19. */
export function ctrDateFromFileName(fileName: string): string {
  const m = fileName.match(/(\d{4}-\d{2}-\d{2})/);
  return m ? validIso(m[1]) : "";
}

function parseNumber(raw: string): number | null {
  const t = raw.replace(/[\s,]/g, "").replace(/km$/i, "");
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

function parsePercent(raw: string | undefined): number {
  const m = (raw ?? "").match(/(\d{1,3})\s*%/);
  return m ? Math.min(100, Number(m[1])) : 0;
}

/** «87,449 mi / 140,735 km» -> 140735. */
function kmFromMileageCell(raw: string): number | null {
  const km = raw.match(/([\d,.\s]+)\s*km\b/i);
  if (km) return parseNumber(km[1]);
  const mi = raw.match(/([\d,.\s]+)\s*mi\b/i);
  if (mi) {
    const n = parseNumber(mi[1]);
    return n == null ? null : Math.round(n * 1.609344);
  }
  return null;
}

type Col = { key: string; x: number };

/** Šūnu piesaiste kolonnām: lielākais virsraksta x, kas <= šūnas x + pielaide. */
function assignCells(row: CtrPdfRow, cols: readonly Col[], tolerance = 20): Record<string, string> {
  const out: Record<string, string> = {};
  const sorted = [...cols].sort((a, b) => a.x - b.x);
  for (const cell of row.cells) {
    let pick: Col | null = null;
    for (const c of sorted) if (c.x <= cell.x + tolerance) pick = c;
    const key = (pick ?? sorted[0]).key;
    out[key] = out[key] ? `${out[key]} ${cell.text}` : cell.text;
  }
  return out;
}

function findCellX(row: CtrPdfRow, re: RegExp): number | null {
  const c = row.cells.find((cell) => re.test(cell.text));
  return c ? c.x : null;
}

function emptyDoc(fileName: string): ParsedCtrDoc {
  return {
    fileName,
    format: "unknown",
    vin: "",
    vehicleLine: "",
    visits: [],
    mileage: [],
    maintenance: null,
    vehicleInfo: [],
    options: [],
    cbs: [],
    oilInterval: null,
    textLines: [],
  };
}

export function detectCtrDocFormat(rows: readonly CtrPdfRow[]): CtrDocFormat {
  const all = rows.map(ctrRowText).join("\n");
  if (/MODEL SERIES/.test(all) && /(Key Read History|Repair History|Service History|Specifications & Options)/.test(all)) {
    return "bmw_vehicle_history";
  }
  if (
    // 01.01.2027: Audi izdrukā «Your» un «Audi» ir atsevišķi teksta gabali («Your | Audi»).
    /^(Your[\s|]+(ŠKODA|SKODA|Volkswagen|Audi|SEAT|CUPRA)\b|.*Service History Report)/im.test(all) &&
    /(Individual record|Service records|Service history overview)/i.test(all)
  ) {
    return "vag_service_record";
  }
  if (/MAINTENANCE PROGRAM/i.test(all)) return "renault_maintenance";
  if (/Operation Detail/.test(all) || /Code \(labour \/ parts\)/.test(all)) return "renault_operation";
  return "unknown";
}

function headerInfo(rows: readonly CtrPdfRow[], doc: ParsedCtrDoc): number {
  // Pirmā rinda - modelis/dzinējs; VIN rinda tieši zem tās.
  let vinIdx = -1;
  for (let i = 0; i < Math.min(rows.length, 8); i++) {
    const m = ctrRowText(rows[i]).replace(/\s+/g, "").match(VIN_RE);
    if (m && rows[i].cells.length <= 2) {
      doc.vin = m[1];
      vinIdx = i;
      break;
    }
  }
  const above = vinIdx > 0 ? rows[vinIdx - 1].cells.map((c) => c.text).join(" ").slice(0, 200) : "";
  // Sadaļas virsraksts nav auto nosaukums.
  if (above && !/^vehicle data$/i.test(above.trim())) doc.vehicleLine = above;
  return vinIdx;
}

const NOTE_LABELS: Array<{ re: RegExp; label: CtrNoteLabel }> = [
  { re: /^Symptom$/i, label: "symptom" },
  { re: /^Customer Complaint$/i, label: "complaint" },
  { re: /^Customer Record$/i, label: "record" },
  { re: /^Repair Diagnostic$/i, label: "diagnostic" },
];

function parseRenaultOperation(rows: readonly CtrPdfRow[], doc: ParsedCtrDoc): void {
  const fallbackDate = ctrDateFromFileName(doc.fileName);
  let opCols: Col[] | null = null;
  let codeCols: Col[] | null = null;
  let section: "none" | "op" | "notes" | "codes" = "none";
  let current: CtrVisit | null = null;
  let lastNote: { label: CtrNoteLabel; value: string } | null = null;
  let lastLine: CtrLabourLine | CtrPartLine | null = null;

  const ensureVisit = (): CtrVisit => {
    if (!current) {
      current = { date: fallbackDate, km: null, titles: [], notes: [], labour: [], parts: [], coverage: null, kind: "operation" };
      doc.visits.push(current);
    }
    return current;
  };

  for (const row of rows) {
    const text = ctrRowText(row);
    const first = row.cells[0]?.text ?? "";
    if (PRINT_FOOTER_RE.test(first)) continue;
    if (/^Operation Detail$/.test(first)) continue;

    // Operāciju tabulas virsraksts: Date | km | OTS no. | Operation Description | Renault | DREU | SIGMA | Dealership | Other
    if (/^Date$/.test(first) && row.cells.some((c) => c.text === "km")) {
      const x = (re: RegExp, fb: number) => findCellX(row, re) ?? fb;
      opCols = [
        { key: "date", x: x(/^Date$/, 45) },
        { key: "km", x: x(/^km$/, 99) },
        { key: "ots", x: x(/^OTS/, 138) },
        { key: "desc", x: x(/^Operation Description/, 177) },
        { key: "renault", x: x(/^Renault/, 316) },
        { key: "dreu", x: x(/^DREU$/, 365) },
        { key: "sigma", x: x(/^SIGMA$/, 414) },
        { key: "dealership", x: x(/^Dealership$/, 463) },
        { key: "other", x: x(/^Other$/, 512) },
      ];
      section = "op";
      continue;
    }
    if (section === "op" && /^Incident$/.test(text)) continue;

    if (/^Code \(labour/.test(first)) {
      const x = (re: RegExp, fb: number) => findCellX(row, re) ?? fb;
      codeCols = [
        { key: "code", x: x(/^Code/, 45) },
        { key: "time", x: x(/^Time$/, 174) },
        { key: "qty", x: x(/^Quantity$/, 233) },
        { key: "desc", x: x(/^Descriptions/, 292) },
      ];
      section = "codes";
      lastLine = null;
      ensureVisit();
      continue;
    }

    const noteLabel = NOTE_LABELS.find((n) => n.re.test(first));
    if (noteLabel) {
      section = "notes";
      const value = row.cells
        .slice(1)
        .map((c) => c.text)
        .join(" ")
        .trim();
      const v = ensureVisit();
      lastNote = { label: noteLabel.label, value: value === "OTS" ? "" : value };
      v.notes.push(lastNote);
      continue;
    }

    if (section === "op" && opCols) {
      const cells = assignCells(row, opCols, 8);
      const date = validIso(cells.date ?? "");
      if (date) {
        current = {
          date,
          km: parseNumber(cells.km ?? ""),
          titles: [],
          notes: [],
          labour: [],
          parts: [],
          coverage: {
            renault: parsePercent(cells.renault),
            dreu: parsePercent(cells.dreu),
            sigma: parsePercent(cells.sigma),
            dealership: parsePercent(cells.dealership),
            other: parsePercent(cells.other),
          },
          kind: "operation",
        };
        doc.visits.push(current);
        const desc = [cells.ots && !/^[A-Z0-9]{2,8}$/.test(cells.ots) ? cells.ots : "", cells.desc ?? ""].filter(Boolean).join(" ").trim();
        if (desc) current.titles.push(desc);
        continue;
      }
      // Apraksta turpinājums nākamajā rindā («WHEEL», «14.02.2018 (A)»).
      if (current && cells.desc && Object.keys(cells).length === 1) {
        const v: CtrVisit = current;
        if (v.titles.length) v.titles[v.titles.length - 1] = `${v.titles[v.titles.length - 1]} ${cells.desc}`.trim();
        else v.titles.push(cells.desc);
        continue;
      }
    }

    if (section === "notes" && lastNote && row.cells.length === 1 && row.cells[0].x > 120) {
      lastNote.value = `${lastNote.value} ${row.cells[0].text}`.trim();
      continue;
    }

    if (section === "codes" && codeCols) {
      const cells = assignCells(row, codeCols, 20);
      const v = ensureVisit();
      const hours = (cells.time ?? "").match(/^(\d+(?:[.,]\d+)?)\s*h$/i);
      if (cells.code && hours) {
        lastLine = { code: cells.code, hours: hours[1].replace(",", "."), desc: (cells.desc ?? "").trim() };
        v.labour.push(lastLine);
        continue;
      }
      if (cells.code && cells.qty != null) {
        const q = cells.qty.replace(/\s+/g, "");
        // «000200» = 2,00 (dažās izdrukās daudzums bez komata).
        const qty = /^0\d{3,}$/.test(q) ? Number(q) / 100 : /^-?\d+(\.\d+)?$/.test(q) ? Number(q) : null;
        lastLine = { partNo: cells.code, qty, desc: (cells.desc ?? "").trim() };
        v.parts.push(lastLine);
        continue;
      }
      if (!cells.code && cells.desc && lastLine) {
        lastLine.desc = `${lastLine.desc} ${cells.desc}`.trim();
        continue;
      }
    }
  }
}

function parseRenaultMaintenance(rows: readonly CtrPdfRow[], doc: ParsedCtrDoc): void {
  const items: CtrMaintenanceItem[] = [];
  const notes: string[] = [];
  let kmX: number | null = null;
  let yearCols: Array<{ year: number; x: number }> = [];
  let mode: "head" | "items" | "checks" | "fluids" = "head";
  for (const row of rows) {
    const text = ctrRowText(row);
    const first = row.cells[0]?.text ?? "";
    if (PRINT_FOOTER_RE.test(first)) continue;
    if (/^KM$/.test(first) || row.cells.some((c) => c.text === "KM")) {
      kmX = findCellX(row, /^KM$/);
      continue;
    }
    const numeric = row.cells.filter((c) => /^\d{1,2}$/.test(c.text));
    if (numeric.length >= 6) {
      yearCols = numeric.map((c) => ({ year: Number(c.text), x: c.x }));
      mode = "items";
      continue;
    }
    if (/^THE FOLLOWING OPERATIONS/i.test(first)) {
      mode = "checks";
      continue;
    }
    if (/^FLUIDS/i.test(first)) {
      mode = "fluids";
      continue;
    }
    if (mode === "items") {
      const label = first;
      const kmCell = row.cells.find((c, i) => i > 0 && /^\d{4,6}$/.test(c.text) && (kmX == null || Math.abs(c.x - kmX) < 40));
      // Gada atzīmes, ja tās ir teksts (paraugos tās ir grafika - tad null).
      const marks = row.cells.filter((c, i) => i > 0 && c !== kmCell && yearCols.length > 0 && c.x > (yearCols[0]?.x ?? 0) - 10);
      let years: number | null = null;
      if (marks.length > 0 && yearCols.length > 0) {
        const nearest = (x: number) => yearCols.reduce((b, c) => (Math.abs(c.x - x) < Math.abs(b.x - x) ? c : b), yearCols[0]).year;
        years = nearest(marks[0].x);
      }
      if (kmCell || years != null) items.push({ label, km: kmCell ? Number(kmCell.text) : null, years });
      continue;
    }
    if (mode === "fluids") {
      notes.push(text.replace(/\s*\|\s*/g, " "));
      continue;
    }
    if (/oil quality|intermediate visit|Interim Health Check/i.test(text)) notes.push(text.replace(/\s*\|\s*/g, " "));
  }
  doc.maintenance = { items, notes: notes.filter((n) => !/^The use of engine oil additive/i.test(n)).slice(0, 40) };
}

/** BMW izdrukā atstarpes ap pieturzīmēm: «GmbH , Nienburg», «O - ring», «M + S». */
export function tidyCtrText(t: string): string {
  return t
    .replace(/\s+([,.;:)])/g, "$1")
    .replace(/([(])\s+/g, "$1")
    .replace(/([A-Za-z])\s+-\s+([A-Za-z])/g, "$1-$2")
    .replace(/\s*\+\s*/g, "+")
    .replace(/\s+/g, " ")
    .trim();
}

function parseBmw(rows: readonly CtrPdfRow[], doc: ParsedCtrDoc): void {
  let section: "vehicle" | "options" | "service" | "keyread" | "repair" = "vehicle";
  let headerRow: CtrPdfRow | null = null;
  let currentCbs: { date: string; km: number; lines: string[] } | null = null;
  let currentVisit: CtrVisit | null = null;
  let partCols: Col[] | null = null;
  doc.vehicleLine = tidyCtrText(rows[0]?.cells.map((c) => c.text).join(" ") ?? "").replace(/^BMW\s+([A-Z])\s+(\d+)/, "BMW $1$2").slice(0, 120);
  for (const row of rows.slice(1)) {
    const text = ctrRowText(row);
    const first = row.cells[0]?.text ?? "";
    if (/^Specifications & Options$/i.test(first)) {
      section = "options";
      continue;
    }
    if (/^Service History$/i.test(first)) {
      section = "service";
      currentVisit = null;
      continue;
    }
    if (/^Key Read History$/i.test(first)) {
      section = "keyread";
      continue;
    }
    if (/^Repair History$/i.test(first)) {
      section = "repair";
      currentVisit = null;
      continue;
    }
    if (section === "vehicle") {
      // Virsrakstu un vērtību rindas mijas: «MODEL SERIES | VIN | …» -> «F 11 | WBAXX 00000 XX 00000 | …».
      if (!headerRow) {
        headerRow = row;
        continue;
      }
      for (const cell of row.cells) {
        const h = headerRow.cells.reduce((b, c) => (Math.abs(c.x - cell.x) < Math.abs(b.x - cell.x) ? c : b), headerRow.cells[0]);
        if (Math.abs(h.x - cell.x) > 40) continue;
        const value = h.text === "VIN" ? cell.text.replace(/\s+/g, "") : tidyCtrText(cell.text);
        doc.vehicleInfo.push({ label: h.text, value });
        if (h.text === "VIN" && VIN_RE.test(value)) doc.vin = value.match(VIN_RE)![1];
      }
      headerRow = null;
      continue;
    }
    if (section === "options") {
      if (/^Code$/.test(first)) continue;
      for (let i = 0; i + 1 < row.cells.length; i += 2) {
        const code = row.cells[i].text.replace(/\s+/g, "");
        const desc = tidyCtrText(row.cells[i + 1].text);
        if (/^[0-9A-Z]{3,5}$/.test(code)) doc.options.push({ code, desc });
        const oil = desc.match(/Oil service interval\s*(\d{1,2})\s*mths?\s*\/\s*([\d,.]+)\s*km/i);
        if (oil) doc.oilInterval = { months: Number(oil[1]), km: parseNumber(oil[2]) };
      }
      continue;
    }
    const dmy = isoFromDmy(first);
    if (section === "keyread") {
      if (dmy) {
        const km = kmFromMileageCell(row.cells[1]?.text ?? "");
        if (km != null) {
          doc.mileage.push({ date: dmy, km });
          currentCbs = { date: dmy, km, lines: [] };
          doc.cbs.push(currentCbs);
        }
        continue;
      }
      if (/^Icon$/.test(first) || /Component/.test(text)) continue;
      if (currentCbs) currentCbs.lines.push(row.cells.map((c) => tidyCtrText(c.text)).join(" - "));
      continue;
    }
    // Service History / Repair History
    if (/^No (service|repair) history found/i.test(first)) continue;
    if (dmy) {
      const km = kmFromMileageCell(row.cells[1]?.text ?? "");
      const rest = row.cells.slice(2).map((c) => tidyCtrText(c.text));
      const location = rest.find((t) => !/^(Dealer ID|Order)\s*:/i.test(t)) ?? "";
      const orderNo = rest.map((t) => t.match(/\bOrder\s*:\s*([^|\s]+)/i)?.[1] ?? "").find(Boolean) ?? "";
      currentVisit = {
        date: dmy,
        km,
        titles: [],
        notes: [],
        labour: [],
        parts: [],
        coverage: null,
        kind: section === "repair" ? "repair" : "service",
        ...(location ? { location: location.slice(0, 200) } : {}),
        ...(orderNo ? { orderNo: orderNo.slice(0, 40) } : {}),
      };
      doc.visits.push(currentVisit);
      partCols = null;
      continue;
    }
    if (!currentVisit) continue;
    const v: CtrVisit = currentVisit;
    if (/^Part Name$/i.test(first)) {
      partCols = [
        { key: "name", x: row.cells[0].x },
        { key: "no", x: findCellX(row, /^Part Number$/i) ?? 290 },
        { key: "qty", x: findCellX(row, /^Quantity$/i) ?? 480 },
      ];
      continue;
    }
    if (partCols) {
      const cells = assignCells(row, partCols, 20);
      if (cells.name && (cells.no || cells.qty)) {
        v.parts.push({
          partNo: (cells.no ?? "").replace(/\s+/g, " ").trim(),
          qty: parseNumber(cells.qty ?? ""),
          desc: tidyCtrText(cells.name),
        });
        continue;
      }
    }
    v.titles.push(tidyCtrText(row.cells.map((c) => c.text).join(" ")));
  }
}

/** Viens PDF (teksta elementi) -> strukturēti dati. */
export function parseCtrPdfItems(fileName: string, items: readonly CtrPdfTextItem[]): ParsedCtrDoc {
  const doc = emptyDoc(fileName);
  const rows = groupCtrPdfRows(items);
  doc.textLines = rows.filter((r) => !PRINT_FOOTER_RE.test(r.cells[0]?.text ?? "")).map(ctrRowText);
  doc.format = detectCtrDocFormat(rows);
  if (doc.format === "bmw_vehicle_history") {
    parseBmw(rows, doc);
    return doc;
  }
  if (doc.format === "vag_service_record") {
    parseVag(rows, doc);
    return doc;
  }
  const vinIdx = headerInfo(rows, doc);
  const body = vinIdx >= 0 ? rows.slice(vinIdx + 1) : rows;
  if (doc.format === "renault_operation") parseRenaultOperation(body, doc);
  else if (doc.format === "renault_maintenance") parseRenaultMaintenance(body, doc);
  return doc;
}

/* ------------------------------------------------------------------ */
/* VW grupa (Škoda, Volkswagen, Audi, SEAT, CUPRA) - digitālā servisa grāmata */

const VAG_LABELS: Array<{ re: RegExp; label: string }> = [
  { re: /^(Vehicle identification number|VIN)$/i, label: "VIN" },
  { re: /^(Type designation|Model)$/i, label: "Modelis" },
  { re: /^Date of delivery$/i, label: "Piegādes datums" },
  { re: /^Manufacturer$/i, label: "Ražotājs" },
  { re: /^Year$/i, label: "Gads" },
  { re: /^Engine code$/i, label: "Dzinēja kods" },
  { re: /^Transmission code$/i, label: "Ātrumkārbas kods" },
  { re: /^Sales code$/i, label: "Pārdošanas kods" },
];

/** Kopsavilkuma tabulas dīlera kolonna: «Dealership» (viss vienā) vai «Service Center» + atsevišķa «Address» (Audi). */
const VAG_DEALER_COL_RE = /^(Dealership|Service Cent(er|re))$/i;

function vagLabel(text: string): string | null {
  return VAG_LABELS.find((l) => l.re.test(text.trim()))?.label ?? null;
}

function vagIso(raw: string): string {
  const t = raw.trim();
  return validIso(t) || isoFromDmy(t);
}

function vagKm(raw: string): number | null {
  const m = raw.match(/([\d\s.,]+)\s*km\b/i);
  return m ? parseNumber(m[1].replace(/\./g, "")) : null;
}

/** «✓ Water drain» -> «Water drain»; «-» -> "". */
function vagWork(raw: string): string {
  const t = tidyCtrText(raw.replace(/^[✓✔•]\s*/, ""));
  return t === "-" ? "" : t;
}

/** Dīlera adrese -> «Nosaukums, pilsēta, valsts» (bez ielas). Juridiskā atruna -> "". */
export function vagDealerLocation(raw: string): string {
  const t = tidyCtrText(raw.replace(/&amp;/g, "&").replace(/\bGmb H\b/g, "GmbH")).replace(/,\s*,/g, ",").replace(/^,|,$/g, "").trim();
  if (!t || /^For legal reasons/i.test(t) || t === "-") return "";
  const parts = t.split(",").map((p) => p.trim()).filter(Boolean);
  if (parts.length < 3) return t;
  const name: string[] = [parts[0]];
  let i = 1;
  // «GmbH & Co. KG» u.tml. sadalīti ar komatu - pievieno nosaukumam, līdz sākas iela/indekss.
  while (i < parts.length - 1 && /^(GmbH|KG|AG|Co\.|mbH|e\.K\.|OHG|SE|s\.r\.o\.|a\.s\.)\b/i.test(parts[i])) name.push(parts[i++]);
  const cityPart = parts.slice(i).find((p) => /^\d{4,5}\s+\S/.test(p));
  const city = cityPart ? cityPart.replace(/^\d{4,5}\s+/, "") : "";
  const country = parts[parts.length - 1];
  return [name.join(", "), city, country !== cityPart ? country : ""].filter(Boolean).join(", ");
}

function parseVag(rows: readonly CtrPdfRow[], doc: ParsedCtrDoc): void {
  const body = rows.filter((r) => !/^(Security code:|Page \d+ of \d+)/.test(r.cells[0]?.text ?? "") && !/Page \d+ of \d+$/.test(ctrRowText(r)));
  const headerIdx = body.findIndex((r) => r.cells.some((c) => /^Date$/.test(c.text)) && r.cells.some((c) => VAG_DEALER_COL_RE.test(c.text)));
  const individual = body.some((r) => /^Individual record$/i.test(r.cells[0]?.text ?? ""));

  // Auto dati: pāri «nosaukums | vērtība» (kopsavilkumā divi pāri rindā).
  const infoEnd = headerIdx >= 0 ? headerIdx : body.length;
  let valueX = 0;
  let labelX = 0;
  for (const r of body.slice(0, infoEnd)) {
    for (let i = 0; i + 1 < r.cells.length; i++) {
      const label = vagLabel(r.cells[i].text);
      if (!label) continue;
      const value = tidyCtrText(r.cells[i + 1].text);
      if (label === "VIN") {
        const m = value.match(VIN_RE);
        if (m) doc.vin = m[1];
        if (!valueX) {
          valueX = r.cells[i + 1].x;
          labelX = r.cells[i].x;
        }
        continue;
      }
      if (value && value !== "-" && !doc.vehicleInfo.some((v) => v.label === label)) doc.vehicleInfo.push({ label, value });
      if (label === "Modelis" && value && value !== "-") doc.vehicleLine = value;
    }
  }

  if (headerIdx >= 0) {
    // Kopsavilkuma tabula: viena vizīte = rinda ar datumu + turpinājuma rindas (darbi, adreses beigas).
    const h = body[headerIdx];
    const colX = (re: RegExp) => h.cells.find((c) => re.test(c.text))?.x ?? null;
    const cols: Col[] = [
      { key: "date", x: colX(/^Date$/) ?? 0 },
      { key: "km", x: colX(/^Mileage/i) ?? 0 },
      { key: "type", x: colX(/^Type of Service/i) ?? 0 },
      { key: "work", x: colX(/^(Work Performed|Additional Work)/i) ?? 0 },
      { key: "mobility", x: colX(/^Mobility Guarantee/i) ?? 0 },
      { key: "dealer", x: colX(VAG_DEALER_COL_RE) ?? 0 },
      { key: "address", x: colX(/^Address$/i) ?? 0 },
      { key: "order", x: colX(/^Order Number$/i) ?? 0 },
    ].filter((c, i) => i === 0 || c.x > 0);
    let cur: { visit: CtrVisit; dealer: string[]; address: string[] } | null = null;
    const flush = () => {
      if (!cur) return;
      cur.visit.location = vagDealerLocation([cur.dealer.join(" "), cur.address.join(" ")].filter(Boolean).join(", "));
      doc.visits.push(cur.visit);
      cur = null;
    };
    for (const r of body.slice(headerIdx + 1)) {
      const a = assignCells(r, cols, 6);
      const date = vagIso(a.date ?? "");
      if (date) {
        flush();
        const type = tidyCtrText(a.type ?? "");
        cur = {
          visit: { date, km: vagKm(a.km ?? ""), titles: type && type !== "-" ? [type] : [], notes: [], labour: [], parts: [], coverage: null, kind: "service", overview: true },
          dealer: [],
          address: [],
        };
      }
      if (!cur) continue;
      const c: { visit: CtrVisit; dealer: string[]; address: string[] } = cur;
      const w = vagWork(a.work ?? "");
      if (w && !c.visit.titles.includes(w)) c.visit.titles.push(w);
      if (a.dealer) c.dealer.push(a.dealer);
      if (a.address) c.address.push(a.address);
    }
    flush();
  }

  if (individual) {
    // «Individual record»: virsraksts (servisa veids), tad pāri Date / Mileage/km / Order number / Additional work /
    // Carried out by; brīvs teksts (piem. «Aktion 09E8 durchgeführt») - kā darbs.
    const start = body.findIndex((r) => /^Date$/.test(r.cells[0]?.text ?? "") && r.cells.length >= 2);
    if (start < 1) return;
    const titleRow = body[start - 1];
    const title = titleRow.cells.length === 1 && !vagLabel(titleRow.cells[0].text) ? tidyCtrText(titleRow.cells[0].text) : "";
    const visit: CtrVisit = { date: "", km: null, titles: title ? [title] : [], notes: [], labour: [], parts: [], coverage: null, kind: "service" };
    const dealer: string[] = [];
    let field: "work" | "dealer" | "other" | null = null;
    const vx = valueX || 250;
    for (const r of body.slice(start)) {
      const first = r.cells[0];
      const isValueOnly = r.cells.length === 1 && first.x >= vx - 20;
      if (isValueOnly) {
        if (field === "work") {
          const w = vagWork(first.text);
          if (w && !visit.titles.includes(w)) visit.titles.push(w);
        } else if (field === "dealer") dealer.push(first.text);
        continue;
      }
      const label = first.text.trim();
      const value = r.cells.slice(1).map((c) => c.text).join(" ");
      if (/^Date$/i.test(label)) {
        visit.date = vagIso(value);
        field = "other";
      } else if (/^Mileage/i.test(label)) {
        visit.km = vagKm(value);
        field = "other";
      } else if (/^Additional work/i.test(label)) {
        field = "work";
        const w = vagWork(value);
        if (w && !visit.titles.includes(w)) visit.titles.push(w);
      } else if (/^Carried out by$/i.test(label)) {
        field = "dealer";
        dealer.push(value);
      } else if (/^(Order number|Authorised .* (service partner|dealer)|Mobility guarantee)$/i.test(label)) {
        field = "other";
      } else if (r.cells.length === 1 && first.x <= (labelX || 80) + 20) {
        // Brīvs darbnīcas teksts.
        const w = tidyCtrText(label);
        if (w && !visit.titles.includes(w)) visit.titles.push(w);
        field = "other";
      }
    }
    if (!visit.date) visit.date = ctrDateFromFileName(doc.fileName);
    visit.location = vagDealerLocation(dealer.join(", ").replace(/,\s*,/g, ","));
    if (visit.date) doc.visits.push(visit);
  }
}

/** VW grupa: kopsavilkuma rinda + tās pašas dienas vizītes PDF -> viena vizīte (darbi apvienoti, adrese no kopsavilkuma). */
function dedupeOverviewVisits(all: readonly CtrVisit[]): CtrVisit[] {
  // Identiskas vizītes (BMW izdrukā Repair History var atkārtoties) - vienreiz.
  const keys = new Set<string>();
  const visits = all.filter((v) => {
    const k = JSON.stringify(v);
    if (keys.has(k)) return false;
    keys.add(k);
    return true;
  });
  const detailed = visits.filter((v) => !v.overview);
  const out: CtrVisit[] = detailed.map((v) => ({ ...v, titles: [...v.titles] }));
  for (const o of visits.filter((v) => v.overview)) {
    const same = out.find((v) => !v.overview && v.date === o.date && (v.km == null || o.km == null || v.km === o.km));
    if (!same) {
      out.push({ ...o, titles: [...o.titles] });
      continue;
    }
    for (const t of o.titles) if (!same.titles.some((x) => x.toLowerCase() === t.toLowerCase())) same.titles.push(t);
    if (same.km == null) same.km = o.km;
    if (!same.location && o.location) same.location = o.location;
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Vairāku PDF apvienošana un rindas pasūtījuma dīlera blokam          */

export type CtrCombined = {
  vin: string;
  vehicleLine: string;
  docs: ParsedCtrDoc[];
  visits: CtrVisit[];
  mileage: CtrMileage[];
  maintenance: CtrMaintenance | null;
  oilInterval: { km: number | null; months: number | null } | null;
  /** Vai bija kaut viens atpazīts formāts ar datiem. */
  hasStructuredData: boolean;
  unknownDocs: string[];
};

/** Šodiena +1 diena (ISO) - vēlāks datums nav rādījums. */
function ctrMaxReadingIso(): string {
  return new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export function combineCtrDocs(docs: readonly ParsedCtrDoc[]): CtrCombined {
  const visits = dedupeOverviewVisits(docs.flatMap((d) => d.visits).filter((v) => v.date)).sort((a, b) =>
    b.date.localeCompare(a.date),
  );
  const mileageMap = new Map<string, CtrMileage>();
  for (const v of visits) if (v.date && v.km != null) mileageMap.set(`${v.date}|${v.km}`, { date: v.date, km: v.km });
  for (const d of docs) for (const m of d.mileage) mileageMap.set(`${m.date}|${m.km}`, m);
  const maintenance = docs.find((d) => d.maintenance && d.maintenance.items.length > 0)?.maintenance ?? null;
  const oilFromMaint = maintenance?.items.find((i) => /engine oil|oil filter/i.test(i.label) && i.km != null) ?? null;
  const oilInterval =
    docs.find((d) => d.oilInterval)?.oilInterval ??
    (oilFromMaint ? { km: oilFromMaint.km, months: oilFromMaint.years != null ? oilFromMaint.years * 12 : null } : null);
  const hasStructuredData =
    visits.length > 0 || mileageMap.size > 0 || Boolean(maintenance) || docs.some((d) => d.options.length > 0);
  return {
    vin: docs.find((d) => d.vin)?.vin ?? "",
    vehicleLine: docs.find((d) => d.vehicleLine)?.vehicleLine ?? "",
    docs: [...docs],
    visits,
    // Nākotnes datums nevar būt odometra rādījums (tas ir servisa termiņš) - drošības filtrs.
    mileage: [...mileageMap.values()]
      .filter((m) => m.date <= ctrMaxReadingIso())
      .sort((a, b) => b.date.localeCompare(a.date)),
    maintenance,
    oilInterval,
    hasStructuredData,
    unknownDocs: docs.filter((d) => d.format === "unknown").map((d) => d.fileName),
  };
}

const NOTE_LV: Record<CtrNoteLabel, string> = {
  symptom: "Simptoms",
  complaint: "Klienta sūdzība",
  record: "Dīlera ieraksts",
  diagnostic: "Diagnoze",
};

function fmtHours(h: string): string {
  return h.replace(".", ",");
}

function fmtQty(q: number): string {
  return Number.isInteger(q) ? String(q) : String(q).replace(".", ",");
}

/** Renault pakešu prefikss «RMFNZF FORFAIT LLD REVISION RENAULT - SO Replace cabin filter» -> «Replace cabin filter». */
export function cleanRenaultWorkDesc(desc: string): string {
  let t = desc.replace(/\s+/g, " ").trim();
  t = t.replace(/^[A-Z0-9]{5,7}\s+FORFAIT\b.*?\s-\s+/, "");
  t = t.replace(/^(SO|GO)\s+/, "");
  return t.trim();
}

function coverageLine(c: CtrCoverage | null): string {
  if (!c) return "";
  const parts: string[] = [];
  if (c.renault > 0) parts.push(`ražotāja garantija ${c.renault}%`);
  if (c.dreu > 0) parts.push(`DREU ${c.dreu}%`);
  if (c.sigma > 0) parts.push(`SIGMA ${c.sigma}%`);
  if (c.dealership > 0) parts.push(`dīleris ${c.dealership}%`);
  if (c.other > 0) parts.push(`cits maksātājs ${c.other}%`);
  if (parts.length === 0) return "Apmaksāja klients (ražotāja garantija nesedza)";
  return `Apmaksa: ${parts.join(", ")}`;
}

/** Vienas vizītes darbu teksts (rindām «Servisa un remontu vēsture»). Oriģinālais apraksts paliek - tulko AI. */
export function ctrVisitWorksText(v: CtrVisit): string {
  const lines: string[] = [];
  // «Remonts:» ir kategorijas rinda - admin darbu kārtošanā paliek pirmā (`workSortRank` 0).
  if (v.kind === "repair" && v.parts.length > 0 && v.labour.length === 0) lines.push("Remonts:");
  for (const t of v.titles) {
    const s = t.replace(/\s+/g, " ").trim();
    // «CLIENT AU COMPTANT 19.07.2018 (A)» ir apmaksas veids, ne darbs.
    if (!s || /^CLIENT\b/i.test(s)) continue;
    if (!lines.includes(s)) lines.push(s);
  }
  for (const n of v.notes) if (n.value.trim()) lines.push(`${NOTE_LV[n.label]}: ${n.value.trim()}`);
  for (const l of v.labour) {
    const d = cleanRenaultWorkDesc(l.desc) || l.desc;
    lines.push(`${d} (${l.code}, ${fmtHours(l.hours)} h)`);
  }
  for (const p of v.parts) {
    if (/ECOPARTICIPATION/i.test(p.desc)) continue;
    if (p.qty != null && p.qty <= 0) continue;
    const d = cleanRenaultWorkDesc(p.desc) || p.desc;
    const q = p.qty != null && p.qty !== 1 ? ` x${fmtQty(p.qty)}` : "";
    lines.push(`${d}${q} (${p.partNo})`);
  }
  const cov = coverageLine(v.coverage);
  if (cov) lines.push(cov);
  if (v.orderNo) lines.push(`Dīlera pasūtījums Nr. ${v.orderNo}`);
  return lines.join("\n");
}

function dmyFromIso(iso: string): string {
  const m = iso.match(ISO_DATE_RE);
  return m ? `${m[3]}.${m[2]}.${m[1]}` : "";
}

export type CtrServiceWorkRow = { date: string; odometer: string; location: string; works: string };
export type CtrServiceHistoryRow = { date: string; odometer: string; country: string };

/**
 * Rindas «Servisa un remontu vēsture»: viena rinda dienā (vairākas tās dienas operācijas - viena vizīte,
 * katrai savs apmaksas teksts). Nobraukums - lielākais tās dienas ierakstā.
 */
export function ctrServiceWorkRows(c: CtrCombined, location: string): CtrServiceWorkRow[] {
  const byDate = new Map<string, { km: number | null; works: string[]; location: string }>();
  for (const v of c.visits) {
    if (!v.date) continue;
    const text = ctrVisitWorksText(v);
    if (!text.trim()) continue;
    const prev = byDate.get(v.date) ?? { km: null, works: [], location: "" };
    if (!prev.location && v.location) prev.location = v.location;
    if (v.km != null) prev.km = prev.km == null ? v.km : Math.max(prev.km, v.km);
    if (!prev.works.includes(text)) prev.works.push(text);
    byDate.set(v.date, prev);
  }
  const rows = [...byDate.entries()].map(([date, g]) => ({
    iso: date,
    date: dmyFromIso(date),
    odometer: g.km != null ? String(Math.round(g.km)) : "",
    location: g.location || location,
    works: g.works.join("\n"),
  }));
  // BMW atslēgas nolasījumi (CBS) - atsevišķa rinda «Key Read History», ja tajā dienā ar to pašu km nav vizītes
  // (tā pati konvencija kā dīlera PDF importā `lib/dealer-report-extract.ts`).
  for (const cb of c.docs.flatMap((d) => d.cbs)) {
    const km = String(Math.round(cb.km));
    if (rows.some((r) => r.iso === cb.date && r.odometer === km)) continue;
    rows.push({ iso: cb.date, date: dmyFromIso(cb.date), odometer: km, location: "", works: KEY_READ_WORKS });
  }
  return rows
    .sort((a, b) => b.iso.localeCompare(a.iso) || Number(b.odometer || 0) - Number(a.odometer || 0))
    .map(({ iso: _iso, ...r }) => r);
}

const KEY_READ_WORKS = "Key Read History";

const COUNTRY_LV: Array<{ re: RegExp; lv: string }> = [
  { re: /\b(Germany|Deutschland)$/i, lv: "Vācija" },
  { re: /\b(Austria|Österreich)$/i, lv: "Austrija" },
  { re: /\b(Netherlands|Nederland)$/i, lv: "Nīderlande" },
  { re: /\b(Belgium|Belgique|België)$/i, lv: "Beļģija" },
  { re: /\b(France)$/i, lv: "Francija" },
  { re: /\b(Czech Republic|Czechia)$/i, lv: "Čehija" },
  { re: /\b(Poland|Polska)$/i, lv: "Polija" },
  { re: /\b(Latvia|Latvija)$/i, lv: "Latvija" },
  { re: /\b(Lithuania|Lietuva)$/i, lv: "Lietuva" },
  { re: /\b(Estonia|Eesti)$/i, lv: "Igaunija" },
  { re: /\b(Sweden|Sverige)$/i, lv: "Zviedrija" },
  { re: /\b(Denmark|Danmark)$/i, lv: "Dānija" },
  { re: /\b(Italy|Italia)$/i, lv: "Itālija" },
  { re: /\b(Spain|España)$/i, lv: "Spānija" },
  { re: /\b(Switzerland|Schweiz)$/i, lv: "Šveice" },
  { re: /\b(United Kingdom)$/i, lv: "Apvienotā Karaliste" },
];

/** Valsts tikai, ja dīlera adresē tā ir tieši nosaukta (VW grupa: «…, Schierling, Germany»). */
export function ctrCountryFromLocation(location: string | undefined): string {
  const t = (location ?? "").trim();
  return COUNTRY_LV.find((c) => c.re.test(t))?.lv ?? "";
}

export function ctrServiceHistoryRows(c: CtrCombined): CtrServiceHistoryRow[] {
  return c.mileage.map((m) => {
    const visit = c.visits.find((v) => v.date === m.date && v.km === m.km && v.location);
    return { date: dmyFromIso(m.date), odometer: String(Math.round(m.km)), country: ctrCountryFromLocation(visit?.location) };
  });
}

/* ------------------------------------------------------------------ */
/* Dīlera specifikācija (`auto_records.outvinReport.vehicleInfo`) un CBS termiņi */

const SPEC_KEYS: Array<{ re: RegExp; key: string }> = [
  { re: /^MODEL SERIES$/i, key: "modelSeries" },
  { re: /^(VIN)$/i, key: "vinCode" },
  { re: /^VEHICLE TYPE$/i, key: "vehicleType" },
  { re: /^TRANSMISSION$/i, key: "transmission" },
  { re: /^STEERING$/i, key: "steeringSide" },
  { re: /^(ENGINE|Dzinēja kods)$/i, key: "engineCode" },
  { re: /^ENGINE NUMBER$/i, key: "engineNumber" },
  { re: /^BODY$/i, key: "body" },
  { re: /^DRIVE$/i, key: "drive" },
  { re: /^POWER$/i, key: "power" },
  { re: /^INTEGRATION LEVEL$/i, key: "integrationLevel" },
  { re: /^CURRENT I LEVEL$/i, key: "currentILevel" },
  { re: /^DEVELOPMENT CODE$/i, key: "developmentCode" },
  { re: /^MODEL CODE$/i, key: "modelCode" },
  { re: /^PRODUCTION DATE$/i, key: "productionDate" },
  { re: /^FIRST REGISTRATION$/i, key: "firstRegistration" },
  { re: /^WARRANTY START DATE$/i, key: "warrantyStartDate" },
  { re: /^COUNTRY\/REGION$/i, key: "countryRegion" },
  { re: /^COLOUR$/i, key: "color" },
  { re: /^COLOUR CODE$/i, key: "colorCode" },
  { re: /^UPHOLSTERY$/i, key: "interior" },
  { re: /^UPHOLSTERY CODE$/i, key: "interiorCode" },
  { re: /^Modelis$/i, key: "model" },
  { re: /^Ātrumkārbas kods$/i, key: "transmission" },
];

function specDate(v: string): string {
  const m = v.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/) ?? null;
  if (m) return `${m[1]}.${m[2]}.${m[3]}`;
  const iso = v.trim().match(ISO_DATE_RE);
  return iso ? `${iso[3]}.${iso[2]}.${iso[1]}` : v.trim();
}

/** PDF auto dati -> dīlera specifikācijas lauki (`OutvinVehicleInfo` atslēgas). Tikai tas, kas izdrukā ir. */
export function ctrSpecFields(c: CtrCombined): Record<string, string> {
  const out: Record<string, string> = {};
  for (const d of c.docs) {
    for (const i of d.vehicleInfo) {
      const key = SPEC_KEYS.find((k) => k.re.test(i.label.trim()))?.key;
      const value = tidyCtrText(i.value);
      if (!key || !value || value === "-" || out[key]) continue;
      out[key] = /Date|Registration/i.test(key) ? specDate(value) : value;
    }
  }
  if (c.vin && !out.vinCode) out.vinCode = c.vin;
  if (!out.model && c.vehicleLine) out.model = c.vehicleLine;
  return out;
}

const CBS_LV: Array<{ re: RegExp; lv: string }> = [
  { re: /^Standard scope/i, lv: "Standarta apkopes apjoms" },
  { re: /^Brake Fluid/i, lv: "Bremžu šķidrums" },
  { re: /^Rear brake/i, lv: "Aizmugurējās bremzes" },
  { re: /^Front brake/i, lv: "Priekšējās bremzes" },
  { re: /^Engine oil/i, lv: "Motoreļļa" },
  { re: /^Vehicle check/i, lv: "Transportlīdzekļa pārbaude" },
  { re: /^Statutory (vehicle )?inspection/i, lv: "Valsts tehniskā apskate" },
  { re: /^Statutory emissions/i, lv: "Izmešu pārbaude" },
  { re: /^Fuel filter/i, lv: "Degvielas filtrs" },
  { re: /^Air filter/i, lv: "Gaisa filtrs" },
  { re: /^Microfilter/i, lv: "Salona mikrofiltrs" },
  { re: /^Spark plugs?/i, lv: "Aizdedzes sveces" },
  { re: /^Coolant/i, lv: "Dzesēšanas šķidrums" },
];

/** CBS rinda «Engine oil - Not due - 01/05/2027 - 8,078 mi / 13,000 km» -> «Motoreļļa - termiņš 01.05.2027, atlikuši 13 000 km». */
export function ctrCbsLineLv(line: string): string | null {
  const parts = line.split(" - ").map((p) => p.trim());
  const name = parts[0] ?? "";
  const lv = CBS_LV.find((x) => x.re.test(name))?.lv ?? name;
  const due = parts.slice(1).find((p) => /^\d{2}\/\d{2}\/\d{4}$/.test(p));
  const km = parts.slice(1).map((p) => kmFromMileageCell(p)).find((n) => n != null);
  const bits = [due ? `termiņš ${specDate(due)}` : "", km != null ? `atlikuši ${fmtKm(km)} km` : ""].filter(Boolean);
  return bits.length ? `${lv} - ${bits.join(", ")}` : null;
}

/** Rūpnīcas aprīkojums (BMW «Specifications & Options») -> dīlera specifikācijas komplektācija. */
export function ctrEquipment(c: CtrCombined): Array<{ code: string; description: string }> {
  const seen = new Set<string>();
  const out: Array<{ code: string; description: string }> = [];
  for (const o of c.docs.flatMap((d) => d.options)) {
    if (seen.has(o.code)) continue;
    seen.add(o.code);
    out.push({ code: o.code, description: o.desc });
  }
  return out;
}

/** Fakti laukam «Servisa vēsture» (tikai, ja tas tukšs): spec. kopsavilkums, remonti, atslēgas nolasījumi + CBS termiņi. */
export function ctrServiceHistoryNotes(c: CtrCombined): string {
  const lines: string[] = [];
  const spec = ctrSpecFields(c);
  const head = [c.vehicleLine, c.vin ? `VIN ${c.vin}` : ""].filter(Boolean).join(", ");
  if (head) lines.push(`Oficiālā dīlera dati: ${head}.`);
  const info = (label: string) => c.docs.flatMap((d) => d.vehicleInfo).find((i) => i.label === label)?.value.trim() ?? "";
  const delivered = info("Piegādes datums");
  const build = [
    delivered ? `Piegādāts klientam ${dmyFromIso(delivered) || delivered}` : "",
    info("Gads") ? `modeļa gads ${info("Gads")}` : "",
    spec.productionDate ? `ražots ${spec.productionDate}` : "",
    spec.firstRegistration ? `pirmā reģistrācija ${spec.firstRegistration}` : "",
    spec.warrantyStartDate ? `garantija no ${spec.warrantyStartDate}` : "",
  ].filter(Boolean);
  if (build.length) lines.push(`${build.join(" · ")}.`);
  const visits = [...c.visits].sort((a, b) => a.date.localeCompare(b.date));
  if (visits.length) {
    const f = visits[0];
    const l = visits[visits.length - 1];
    const km = (v: CtrVisit) => (v.km != null ? ` (${fmtKm(v.km)} km)` : "");
    lines.push(`Dīlera ieraksti: ${visits.length} - no ${dmyFromIso(f.date)}${km(f)} līdz ${dmyFromIso(l.date)}${km(l)}.`);
  }
  const cbs = c.docs.flatMap((d) => d.cbs);
  if (cbs.length) {
    lines.push(`Atslēgas nolasījumi: ${cbs.map((r) => `${dmyFromIso(r.date)} (${fmtKm(r.km)} km)`).join("; ")}.`);
    for (const r of cbs) {
      const items = r.lines.map(ctrCbsLineLv).filter((x): x is string => Boolean(x));
      if (items.length) lines.push(`Servisa termiņi pēc nolasījuma ${dmyFromIso(r.date)} (${fmtKm(r.km)} km): ${items.join("; ")}.`);
    }
  }
  return lines.join("\n").slice(0, 8000);
}

/** Dīlera nosaukums vietas kolonnai (bez avota nosaukuma). */
export function ctrDealerLocation(make: string): string {
  const m = make.trim();
  return m ? `${m} dīleris` : "Dīleris";
}

function fmtKm(n: number): string {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

/** RAW lauks: oriģinālie dati (bez avota nosaukuma - klientam tas nav jāredz). */
export function ctrRawText(c: CtrCombined, args: { make: string; receivedDmy: string }): string {
  const out: string[] = [];
  out.push(
    `Avots: ${ctrDealerLocation(args.make)} - dīlera sistēmas izdrukas (${c.docs.length} PDF, saņemti ${args.receivedDmy}). ${c.vehicleLine ? `Transportlīdzeklis: ${c.vehicleLine}.` : ""}`.trim(),
  );
  for (const v of c.visits) {
    const cov = v.coverage
      ? ` | Renault Incident ${v.coverage.renault}%, DREU ${v.coverage.dreu}%, SIGMA ${v.coverage.sigma}%, Dealership ${v.coverage.dealership}%, Other ${v.coverage.other}%`
      : "";
    out.push("");
    out.push(`${v.date || "datums nav"} | ${v.km != null ? `${v.km} km` : "km nav"}${v.titles.length ? ` | ${v.titles.join(" / ")}` : ""}${cov}`);
    for (const n of v.notes) if (n.value) out.push(`  ${n.label}: ${n.value}`);
    for (const l of v.labour) out.push(`  ${l.code} ${l.hours} h ${l.desc}`);
    for (const p of v.parts) out.push(`  ${p.partNo} ${p.qty ?? ""} ${p.desc}`.replace(/\s+/g, " "));
  }
  const mileageOnly = c.mileage.filter((m) => !c.visits.some((v) => v.date === m.date));
  if (mileageOnly.length) {
    out.push("");
    out.push("Nobraukuma nolasījumi:");
    for (const m of mileageOnly) out.push(`  ${m.date} ${m.km} km`);
  }
  for (const d of c.docs) {
    for (const cb of d.cbs) {
      out.push("");
      out.push(`Servisa statusi ${cb.date} (${cb.km} km):`);
      for (const l of cb.lines) out.push(`  ${l}`);
    }
  }
  if (c.maintenance) {
    out.push("");
    out.push("MAINTENANCE PROGRAM (km vai laiks - kas pirmais):");
    for (const i of c.maintenance.items) out.push(`  ${i.label}${i.km != null ? ` ${i.km} km` : ""}${i.years != null ? ` / ik ${i.years} g.` : ""}`);
    for (const n of c.maintenance.notes) out.push(`  ${n}`);
  }
  const opts = c.docs.flatMap((d) => d.options);
  if (opts.length) {
    out.push("");
    out.push(`Aprīkojums (${opts.length}): ${opts.map((o) => `${o.code} ${o.desc}`).join("; ")}`);
  }
  for (const d of c.docs) {
    if (d.format !== "unknown") continue;
    out.push("");
    out.push(`[${d.fileName}] - formāts nav atpazīts, teksts:`);
    out.push(...d.textLines.slice(0, 400));
  }
  return out.join("\n").slice(0, 60_000);
}

/** AI konteksts: fakti īsi un skaidri (komentāru ģenerēšanai). */
export function ctrAiContext(c: CtrCombined, args: { make: string; receivedDmy: string }): string {
  const out: string[] = [];
  out.push(`Dīlera dati: ${ctrDealerLocation(args.make)} - dīlera sistēmas izdrukas (${c.docs.length} PDF), ievadīti automātiski ${args.receivedDmy}.`);
  if (c.vehicleLine) out.push(`Transportlīdzeklis pēc dīlera sistēmas: ${c.vehicleLine}.`);
  const info = c.docs
    .flatMap((d) => d.vehicleInfo)
    .filter((i, idx, all) => i.value && i.label !== "VIN" && all.findIndex((x) => x.label === i.label && x.value === i.value) === idx);
  if (info.length) out.push(`Auto dati: ${info.map((i) => `${i.label}: ${i.value}`).join("; ")}.`);
  if (c.maintenance?.items.length) {
    out.push(
      `Ražotāja apkopes programma šim VIN: ${c.maintenance.items
        .map((i) => `${i.label}${i.km != null ? ` ik ${fmtKm(i.km)} km` : ""}${i.years != null ? ` / ${i.years} g.` : ""}`)
        .join("; ")}. Gadu intervāli izdrukā ir tikai grafikā - tekstā nav, ja nav norādīti.`,
    );
  }
  if (c.oilInterval?.km) {
    out.push(`Ražotāja eļļas maiņas intervāls: ${fmtKm(c.oilInterval.km)} km${c.oilInterval.months ? ` / ${c.oilInterval.months} mēn.` : ""}.`);
  }
  if (c.visits.length) {
    out.push(`Fakti: ${c.visits.length} dīlera vizītes:`);
    for (const v of c.visits) {
      const works = ctrVisitWorksText(v).split("\n").join("; ");
      out.push(`- ${dmyFromIso(v.date) || "datums nav"}${v.km != null ? `, ${fmtKm(v.km)} km` : ", nobraukums ierakstā nav"}: ${works}`);
    }
    out.push("Pozīcijās bez darbības vārda (piem. tikai detaļas nosaukums) nav rakstīts, ka detaļa nomainīta - to neapgalvot.");
  } else if (c.unknownDocs.length) {
    // Nenolasīts PDF nav «ierakstu nav» (RS5 01.01.2027).
    out.push(`${c.unknownDocs.length} izdrukas automātiski nav nolasītas - par servisa ierakstu esamību vai trūkumu neko neapgalvot.`);
  } else {
    out.push("Dīlera izdrukās nav servisa vai remonta vizīšu ierakstu.");
  }
  const reads = c.mileage.filter((m) => !c.visits.some((v) => v.date === m.date));
  if (reads.length) out.push(`Nobraukuma nolasījumi (dīlera sistēma): ${reads.map((m) => `${dmyFromIso(m.date)} ${fmtKm(m.km)} km`).join("; ")}.`);
  return out.join("\n").slice(0, 20_000);
}
