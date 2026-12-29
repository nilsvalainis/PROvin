/**
 * Rūpnīcas komplektācijas ielīmējumi → OFICIĀLĀ DĪLERA DATI „Komplektācija” (kods + apraksts).
 * VW PR saraksts, LastVIN Mercedes, BMW OEMNAVIGATIONS (salīmēts kods) un S-kodi.
 */
import type { CopilotAction, CopilotDealerVehicleInfoAction } from "@/lib/admin-copilot-types";
import {
  outvinEquipmentLineHasData,
  type OutvinEquipmentLine,
} from "@/lib/outvin-dealer-types";

export const FACTORY_EQUIPMENT_MAX_ROWS = 400;
const DESC_MAX = 400;

const NOISE_LINE_RE =
  /^(funkciju saraksts|informācija saņemta|vienkāršo ar mi|code\s*$|description\s*$|code\s+description|optional equipment|editions and packages|available upgrades|skip to content|share this vin|vehicle details|basic information|comfort and interior|driver assistance|wheels and drive|environment and safety|individual equipment|other equipment|multimedia)$/i;

const STOP_CODES = new Set([
  "VIN",
  "EUR",
  "PDF",
  "API",
  "FAQ",
  "NBT",
  "THE",
  "AND",
  "FOR",
  "CAR",
  "GET",
  "OFF",
  "ALL",
  "USB",
  "GPS",
  "WWW",
  "HTTP",
  "HTTPS",
]);

function normalizeLines(text: string): string[] {
  return text
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((l) => l.replace(/\u00a0/g, " ").trim())
    .filter((l) => l.length > 0);
}

function looksLatvian(s: string): boolean {
  return /[āēīūčģķļņšžĀĒĪŪČĢĶĻŅŠŽ]/.test(s);
}

function isNoiseLine(line: string): boolean {
  if (NOISE_LINE_RE.test(line)) return true;
  if (/^https?:\/\//i.test(line)) return true;
  return false;
}

function isPrCode(line: string): boolean {
  if (!/^[0-9A-Z][0-9A-Z0-9]{2,3}$/.test(line)) return false;
  if (STOP_CODES.has(line)) return false;
  return true;
}

function pushLine(
  out: OutvinEquipmentLine[],
  seen: Set<string>,
  codeRaw: string,
  descriptionRaw: string,
): void {
  const code = codeRaw.trim().toUpperCase();
  const description = descriptionRaw.replace(/\s+/g, " ").trim().slice(0, DESC_MAX);
  if (!code || !description) return;
  const key = code || description.toLowerCase();
  if (seen.has(key)) return;
  seen.add(key);
  out.push({ code, description });
}

function pickDescription(candidates: string[]): string {
  const cleaned = candidates.map((c) => c.replace(/\s+/g, " ").trim()).filter(Boolean);
  const lv = [...cleaned].reverse().find(looksLatvian);
  return (lv || cleaned[cleaned.length - 1] || cleaned[0] || "").slice(0, DESC_MAX);
}

function looksTranslatedScript(s: string): boolean {
  return looksLatvian(s) || /[\u0400-\u04FF]/.test(s);
}

/** CarVertical „Funkciju saraksts”: kods + oriģinālā (parasti EN) rinda, bez MI tulkojuma. */
function isCvFeatureCode(line: string): boolean {
  const t = line.trim().toUpperCase();
  if (!t || STOP_CODES.has(t)) return false;
  if (/^\d{1,2}$/.test(t)) return false;
  if (/^[A-Z]$/.test(t)) return true;
  return /^[0-9A-Z]{2,5}$/.test(t);
}

function pickOriginalDescription(candidates: string[]): string {
  const cleaned = candidates
    .map((c) => c.replace(/\s+/g, " ").trim())
    .filter((c) => c && !isNoiseLine(c) && !isCvFeatureCode(c) && !/^[-–—]+$/.test(c));
  const original = cleaned.find((c) => !looksTranslatedScript(c));
  return (original ?? "").slice(0, DESC_MAX);
}

const CV_FUNCTION_STOP_RE =
  /^(laikposms$|odometra\s+r[āa]d[īi]j|boj[āa]jumu\s+ieraksti|transportl[īi]dzek[ļl]a\s+specifik|ieteicamais\s+apkopes|datu\s+avoti|nov[ēe]rt[ēe]jums|tirgus\s+v[ēe]rt|juridisk[āa]|fiks[ēe]ts\s+nov[ēe]rt)/i;

/**
 * CarVertical PDF sadaļa „Funkciju saraksts” / „Informācija saņemta no ražotāja”.
 * Tukšs, ja sadaļas nav. AI/MI latviešu tulkojumus izlaiž.
 */
export function parseCarverticalFunctionList(text: string): OutvinEquipmentLine[] {
  const lines = normalizeLines(text);
  const start = cvFunctionListStart(lines);
  // 17.12 (5. kārta, Opel): GM/Opel RPO kodi salīmēti lielajiem burtiem (bez sadaļas virsraksta) - tikai, ja ≥ 8.
  const gm = parseGmGluedRpoLines(lines);
  if (start < 0) return gm.length >= 8 ? uniqueByCode(gm) : [];

  const slice: string[] = [];
  for (let i = start + 1; i < lines.length; i++) {
    const line = lines[i]!;
    if (CV_FUNCTION_STOP_RE.test(line)) break;
    if (isNoiseLine(line) && !isCvFeatureCode(line)) continue;
    slice.push(line);
  }

  const bmw = parseCvBmwSaColumns(slice);
  if (bmw.length >= 8) return bmw;

  const glued = parseCvGluedPrColumns(slice);

  const out: OutvinEquipmentLine[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < slice.length; i++) {
    const line = slice[i]!;
    const sameLine = line.match(/^([0-9A-Z]{2,5}|[A-Z])\s+(.{3,})$/i);
    if (sameLine && isCvFeatureCode(sameLine[1]!) && !isCvFeatureCode(sameLine[2]!.trim())) {
      const desc = pickOriginalDescription([sameLine[2]!]);
      if (desc) pushLine(out, seen, sameLine[1]!, desc);
      continue;
    }
    if (!isCvFeatureCode(line)) continue;
    if (/^[A-Z]$/.test(line.trim()) && (slice[i + 1] ?? "").trim().length < 8) continue;
    const following: string[] = [];
    let j = i + 1;
    while (j < slice.length && following.length < 3) {
      const next = slice[j]!;
      if (isCvFeatureCode(next)) break;
      following.push(next);
      j += 1;
    }
    const desc = pickOriginalDescription(following);
    if (!desc) continue;
    pushLine(out, seen, line, desc);
  }
  const lineBased = uniqueByCode(out);
  const best = glued.length > lineBased.length ? glued : lineBased;
  return gm.length >= 8 && gm.length > best.length ? uniqueByCode(gm) : best;
}

/** BMW SA kods carVertical PDF: «S0» + 3 zīmes (S01CB, S0205, S04UR) - platums nemainīgs, tāpēc kolonnas dala pēc koda. */
const CV_BMW_SA_CODE_RE = /S0[0-9A-Z]{3}/g;

/**
 * 22.12 (BMW F11, 59 no 71 koda): servera PDF teksts salīmē kodu ar aprakstu un abas kolonnas -
 * `S01CBCO2 equipmentS01CCAuto start/stop function`. VW dalītājs nolasīja «S01» + «CBCO2…» un atstāja astes «…S0».
 * Rindu dala pie katra koda; pārlauztu angļu aprakstu turpina nākamajā rindā, LV tulkojumu izlaiž.
 */
function parseCvBmwSaColumns(slice: string[]): OutvinEquipmentLine[] {
  const out: OutvinEquipmentLine[] = [];
  const seen = new Set<string>();
  let last: OutvinEquipmentLine | null = null;
  for (const line of slice) {
    const hits = /^S0[0-9A-Z]{3}/.test(line) ? [...line.matchAll(CV_BMW_SA_CODE_RE)] : [];
    if (hits.length === 0) {
      if (last && !looksTranslatedScript(line) && DANGLING_END_RE.test(last.description)) {
        last.description = `${last.description} ${line.trim()}`.replace(/\s+/g, " ").slice(0, DESC_MAX);
      }
      last = null;
      continue;
    }
    for (let k = 0; k < hits.length; k++) {
      const from = hits[k]!.index!;
      const code = hits[k]![0];
      const before = out.length;
      pushLine(out, seen, code, line.slice(from + code.length, hits[k + 1]?.index ?? line.length));
      last = out.length > before ? out[out.length - 1]! : null;
    }
  }
  return out;
}

/**
 * 28.12 (VW/Audi carVertical): PDF ir divas «Funkciju saraksts» sadaļas - vispirms latviskās grupas
 * («Drošība», «ESPImobilaizers»), tad ražotāja kodi ar MI piezīmi. Kodus lasa no tās, kurai seko MI / ražotāja
 * rinda; vecajā formā (viena sadaļa) - pirmā.
 */
function cvFunctionListStart(lines: readonly string[]): number {
  const heads: number[] = [];
  lines.forEach((l, i) => {
    if (/funkciju\s+saraksts/i.test(l)) heads.push(i);
  });
  if (heads.length <= 1) return heads[0] ?? -1;
  const withNote = heads.find((h) =>
    lines.slice(h + 1, h + 4).some((l) => /m[āa]ksl[īi]g[āa]\s+intelekt|\(MI\)|sa[ņn]emta\s+no\s+ra[žz]ot[āa]ja/i.test(l)),
  );
  return withNote ?? heads[0]!;
}

/** VW PR kods: 3 zīmes (0AG, 1X1, KK2, EA0; arī bez cipara - PNB, WFK, PQR). */
const CV_PR_CODE_RE = /^[0-9A-Z]{3}$/;

/** Akronīms, ar ko sākas apraksts aiz koda bez cipara rindas sākumā («PXFLED headlamps»). */
const CV_DESC_ACRONYM_RE = /^(?:LED|USB|ESP|DAB|ACC|ABS|ESC|TDI|TSI|TFSI|GPS|SD|MMI|ISOFIX)(?![a-z])/;

/**
 * Cik droši pozīcijā `i` sākas salīmēts PR kods: 0 - nē, 1 - vāji (aiz koda akronīms, var būt nobīde par zīmi),
 * 2 - droši. Kods sākas rindas sākumā vai tieši pēc ne-atstarpes zīmes (otrā kolonna pielīp pie pirmās).
 *
 * 28.12 (Passat 177/196, Audi A3 167/174, Multivan 186/202): apraksts sākas ar ciparu («0A25 doors», «D384-cyl.»,
 * «heater4C22 swivel»), ar mazo burtu («rear1N3servotronic»), ar pēdiņām («lightingPI4"Nivelles"»), ar akronīmu
 * («UG3ESP with», «180 A8ITLED»), vai kods bez cipara («capacityPNBNavigation», «fittingWFKPro»).
 */
function cvGluedCodeStrength(line: string, i: number): 0 | 1 | 2 {
  const code = line.slice(i, i + 3);
  if (!CV_PR_CODE_RE.test(code) || STOP_CODES.has(code)) return 0;
  const after = line.slice(i + 3);
  if (after.length < 2) return 0;
  const hasDigit = /[0-9]/.test(code);
  const upperLower = /^[A-Z][a-z]/.test(after);
  const numericDesc = /^\d{1,2}(?:-[A-Za-z]| [A-Za-z"])/.test(after);
  const lowerDesc = /^[a-z]{3}/.test(after);
  const quoteDesc = /^"[A-Z]/.test(after);
  const acronymDesc = /^[A-Z]{2}/.test(after);
  if (i === 0) {
    if (hasDigit) return upperLower || numericDesc || lowerDesc || quoteDesc || acronymDesc ? 2 : 0;
    return upperLower || CV_DESC_ACRONYM_RE.test(after) ? 2 : 0;
  }
  const prev = line[i - 1]!;
  if (/\s/.test(prev)) return 0;
  const prevLower = /[a-z)]/.test(prev);
  if (!hasDigit) return /[a-z)+]/.test(prev) && upperLower ? 2 : 0;
  if (upperLower) return 2;
  if (prevLower && (numericDesc || lowerDesc || quoteDesc)) return 2;
  // «week 45TR14-cylinder»: iepriekšējais apraksts beidzas ar skaitli, kods sākas ar burtu.
  if (/[0-9]/.test(prev) && /^[A-Z]/.test(code) && numericDesc) return 2;
  // «8IZLED» pēc apraksta beigām; «180 A8ITLED» - pirms koda viena burta vārds (ampēri) un aiz koda zināms
  // akronīms (citādi «A4QUATTRO» tiktu pārdalīts).
  const singleLetterWord =
    /[A-Z]/.test(prev) && (i === 1 || /\s/.test(line[i - 2]!)) && /^[0-9]/.test(code) && CV_DESC_ACRONYM_RE.test(after);
  if (acronymDesc && (prevLower || singleLetterWord)) return 1;
  return 0;
}

/**
 * Servera PDF teksts (pdf-parse) salīmē divas kolonnas un kodu ar EN aprakstu:
 * `0AGFront stabilizer0BCRear stabilizer`. Kods sākas rindas sākumā vai tieši pēc
 * ne-atstarpes zīmes, un tam seko lielais + mazais burts. LV tulkojuma rindas izlaiž.
 */
function parseCvGluedPrColumns(slice: string[]): OutvinEquipmentLine[] {
  const out: OutvinEquipmentLine[] = [];
  const seen = new Set<string>();
  /** Pēdējais šajā virknē izveidotais ieraksts - turpinājuma rindai (pārlauzts teikums). */
  let last: OutvinEquipmentLine | null = null;
  for (const line of slice) {
    if (looksTranslatedScript(line)) {
      last = null;
      continue;
    }
    const starts: number[] = [];
    for (let i = 0; i + 4 < line.length; i++) {
      const strength = cvGluedCodeStrength(line, i);
      if (strength === 0) continue;
      // «kWE0ANo special»: vājš «WE0»+«ANo», bet par zīmi tālāk drošs «E0A»+«No» - ņem drošo.
      if (strength === 1) {
        const shift = [1, 2].find((d) => cvGluedCodeStrength(line, i + d) === 2);
        if (shift) i += shift;
      }
      starts.push(i);
      i += 2;
    }
    if (starts.length === 0) {
      // Turpinājuma rinda: iepriekšējais apraksts beidzas teikuma vidū («... in a medical» / «emergency»).
      const t = line.trim();
      if (last && t && !isNoiseLine(t) && !isCvFeatureCode(t) && (/^[a-z]/.test(t) || DANGLING_END_RE.test(last.description))) {
        last.description = `${last.description} ${t}`.replace(/\s+/g, " ").slice(0, DESC_MAX);
      } else last = null;
      continue;
    }
    for (let k = 0; k < starts.length; k++) {
      const from = starts[k]!;
      const code = line.slice(from, from + 3);
      const desc = line.slice(from + 3, starts[k + 1] ?? line.length).trim();
      if (STOP_CODES.has(code) || desc.length < 3) continue;
      pushLine(out, seen, code, desc);
      const row = out[out.length - 1];
      last = row && row.code === code ? row : null;
    }
  }
  return out;
}

/** Apraksts beidzas ar artikulu / prievārdu - teikums nav pabeigts. */
const DANGLING_END_RE = /\b(?:a|an|the|in|of|to|for|with|and|or|on|at|by|from|as|if|is|are)$/i;

/** VW: kods savā rindā, tad EN, tad LV. */
function parseVwPrList(lines: string[]): OutvinEquipmentLine[] {
  const out: OutvinEquipmentLine[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    if (isNoiseLine(line) || !isPrCode(line)) continue;
    const following: string[] = [];
    let j = i + 1;
    while (j < lines.length && following.length < 3) {
      const next = lines[j]!;
      if (isNoiseLine(next) || isPrCode(next)) break;
      following.push(next);
      j += 1;
    }
    if (following.length === 0) continue;
    pushLine(out, seen, line, pickDescription(following));
  }
  return out;
}

/** LastVIN / tabula: `000A	FABRIC` pēc „Code Description”. */
function parseTabCodeDescription(lines: string[]): OutvinEquipmentLine[] {
  const start = lines.findIndex((l) => /^code(\s+|\t+)description$/i.test(l));
  const slice = start >= 0 ? lines.slice(start + 1) : lines;
  const out: OutvinEquipmentLine[] = [];
  const seen = new Set<string>();
  const rowRe = /^([0-9A-Z][0-9A-Z]{0,4})\t+(.+)$/;
  const spacedRe = /^([0-9A-Z]{2,5})\s{2,}(.{4,})$/;
  for (const line of slice) {
    if (isNoiseLine(line)) continue;
    if (/^mercedes benz vin decoded/i.test(line)) break;
    const tab = line.match(rowRe);
    const spaced = tab ? null : line.match(spacedRe);
    const m = tab ?? spaced;
    if (!m) continue;
    const code = m[1]!;
    const description = m[2]!;
    if (STOP_CODES.has(code.toUpperCase())) continue;
    pushLine(out, seen, code, description);
  }
  return out;
}

/** BMW OEMNAVIGATIONS: `0205Automatic transmission`. */
function parseGluedFourChar(lines: string[]): OutvinEquipmentLine[] {
  const start = lines.findIndex((l) => /optional equipment/i.test(l));
  const slice = start >= 0 ? lines.slice(start + 1) : lines;
  const out: OutvinEquipmentLine[] = [];
  const seen = new Set<string>();
  // 17.12 (5. kārta, Opel): apraksts sākas ar «Lielais+mazais» («0205Automatic»). GM/Opel rinda lielajiem burtiem
  // («RMKMOULDING REAR PILLAR») šeit deva kodu «RMKM» un «OULDING …» - to lasa `parseGmGluedRpoLines`.
  const gluedRe = /^([0-9A-Z]{4})([A-Za-z].+)$/;
  for (const line of slice) {
    if (/^(share this vin|payment methods|vehicle details|editions and packages)/i.test(line)) {
      if (out.length > 8) break;
    }
    if (isNoiseLine(line)) continue;
    const m = line.match(gluedRe);
    if (!m) continue;
    // Rinda tikai lielajiem burtiem (GM/Opel) vai kods bez cipara ar apraksta sākumu lielajiem burtiem - nav BMW.
    if (!/[a-z]/.test(m[2]!) || (!/[0-9]/.test(m[1]!) && !/^[A-Z][a-z]/.test(m[2]!))) continue;
    pushLine(out, seen, m[1]!, m[2]!);
  }
  return out;
}

/** GM / Opel RPO kods: 3 zīmes (RMK, T3U, UB4, ZF*). */
const GM_RPO_AT_RE = /^[0-9A-Z][0-9A-Z*]{2}/;
/** Vārds, kas garāks par šo bez atstarpes, ir divu salīmētu pozīciju salikums («PRIMEDSBKRESTRAINT»). */
const GM_GLUED_TOKEN_MIN = 15;

/** Biežākie GM/Opel apraksta sākuma vārdi - salīmētas otrās pozīcijas atpazīšanai bez cipara kodā («LENSUTJFOR …»). */
const GM_DESC_START_WORDS =
  "FOR|FRONT|REAR|INTERIOR|EXTERIOR|RESTRAINT|LAMP|LAMPS|HEADLAMPS|BUMPER|SPEAKER|SPEAKERS|SEAT|SEATS|DOOR|WINDOW|MIRROR|MIRRORS|WHEEL|WHEELS|TYRE|TYRES|PANEL|MOULDING|MOLDING|ORNAMENTATION|NAMEPLATE|SHORT|LONG|RADIO|SPEEDOMETER|INFORMATION|TAIL|AIR|CRUISE|HEATER|GLASS|TRIM|STEERING|ENGINE|TRANSMISSION|AXLE|BATTERY|ALTERNATOR|CONSOLE|CARPET|ROOF|WIPER|WASHER|THEFT|LOCK|REMOTE|KEY|CHROME|PAINT|COLOUR|COLOR|SUSPENSION|EMISSION|POWER|OUTLET|BRAKE|BRAKES|SPARE|JACK|ANTENNA|DRIVER|PASSENGER|SENSOR|CAMERA|CLIMATE|CONDITIONING|HEATED|ELECTRIC|MANUAL|AUTOMATIC";
const GM_WORD_AFTER_RE = new RegExp(`^(?:${GM_DESC_START_WORDS})(?![A-Z])`);

/**
 * Otrās pozīcijas sākums salīmētā rindā (vārda vidū): 3 zīmju kods (a) ar ciparu, aiz tā ≥ 3 lielie burti - no
 * blakus kandidātiem pēdējais («BASET3UFRONT» -> T3U); vai (b) bez cipara, ja aiz tā zināms apraksta vārds
 * («PRIMEDSBKRESTRAINT» -> SBK). -1 - nav viennozīmīga.
 */
function gmSecondItemStart(line: string): number {
  for (let i = 4; i + 6 <= line.length; i++) {
    if (!/[A-Z0-9).,]/.test(line[i - 1]!)) continue;
    const code = line.slice(i, i + 3);
    if (!/^[0-9A-Z]{3}$/.test(code)) continue;
    const rest = line.slice(i + 3);
    if (/[0-9]/.test(code) && /^[A-Z]{3}/.test(rest)) {
      // Blakus kandidāti (ET3/T3U): tas, aiz kura ir zināms vārds; citādi pirmais.
      for (let j = i; j <= i + 2 && j + 6 <= line.length; j++) {
        const c = line.slice(j, j + 3);
        if (/^[0-9A-Z]{3}$/.test(c) && /[0-9]/.test(c) && GM_WORD_AFTER_RE.test(line.slice(j + 3))) return j;
      }
      return i;
    }
    // Bez cipara: kodam priekšā jābūt ≥ 3 burtu vārda galam («PRIMED|SBK|RESTRAINT»), ne «H|EAD|LAMPS».
    const before = line.slice(3, i).match(/[A-Z]+$/)?.[0] ?? "";
    if (before.length >= 3 && GM_WORD_AFTER_RE.test(rest)) return i;
  }
  return -1;
}

/** Apraksts bez salīmētā astes vārda: līdz pēdējam komatam pirms pārāk gara vārda. */
function trimGluedTail(desc: string): string {
  const tokens = desc.split(/\s+/);
  const bad = tokens.findIndex((t) => (t.match(/[A-Z]+/g) ?? []).some((run) => run.length >= GM_GLUED_TOKEN_MIN));
  if (bad < 0) return desc.trim();
  const head = tokens.slice(0, bad).join(" ");
  const comma = head.lastIndexOf(",");
  return (comma > 0 ? head.slice(0, comma) : head).trim();
}

/**
 * 17.12 (5. kārta, Opel Vivaro carVertical): divas kolonnas salīmētas lielajiem burtiem -
 * `RMKMOULDING REAR PILLAR, UPPER, PRIMEDSBKRESTRAINT SEAT BELT …`, `SWBSHORT WHEEL BASET3UFRONT FOGLAMP`.
 * Pirmā pozīcija - 3 zīmju kods + apraksts; otrā - tikai, ja tās kods viennozīmīgs (ar ciparu, «T3U»);
 * neatdalāms salikums («PRIMEDSBK…») tiek nogriezts, nevis izdomāts. Nekad «OULDING».
 */
export function parseGmGluedRpoLines(lines: readonly string[]): OutvinEquipmentLine[] {
  const out: OutvinEquipmentLine[] = [];
  const seen = new Set<string>();
  for (const raw of lines) {
    const line = raw.trim();
    // Tikai lielie burti / cipari / pieturzīmes (EN OEM teksts), sākas ar kodu un uzreiz apraksts.
    if (!/^[0-9A-Z*]{3}[A-Z][A-Z0-9 ,./()&+*'-]{2,}$/.test(line) || /[a-z]/.test(line)) continue;
    if (!GM_RPO_AT_RE.test(line) || STOP_CODES.has(line.slice(0, 3))) continue;
    const second = gmSecondItemStart(line);
    const firstDesc = trimGluedTail(line.slice(3, second > 0 ? second : undefined));
    if (firstDesc.length >= 3) pushLine(out, seen, line.slice(0, 3), firstDesc);
    if (second > 0) {
      const desc2 = trimGluedTail(line.slice(second + 3));
      if (desc2.length >= 3) pushLine(out, seen, line.slice(second, second + 3), desc2);
    }
  }
  return out;
}

/** BMW: `S402	Panorama glass roof` / `SA105	105 Ah AGM battery`. */
function parseBmwSCodes(lines: string[]): OutvinEquipmentLine[] {
  const out: OutvinEquipmentLine[] = [];
  const seen = new Set<string>();
  const re = /^(S[0-9A-Z]{3,5})\s+(.+)$/;
  for (const line of lines) {
    if (isNoiseLine(line)) continue;
    const m = line.match(re);
    if (!m) continue;
    pushLine(out, seen, m[1]!, m[2]!);
  }
  return out;
}

function uniqueByCode(rows: OutvinEquipmentLine[]): OutvinEquipmentLine[] {
  const seen = new Set<string>();
  const out: OutvinEquipmentLine[] = [];
  for (const row of rows) {
    const key = row.code.trim().toUpperCase() || row.description.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(row);
  }
  return out.slice(0, FACTORY_EQUIPMENT_MAX_ROWS);
}

/** Atgriež visgarāko atpazīto komplektācijas sarakstu. */
export function parseFactoryEquipmentPaste(text: string): OutvinEquipmentLine[] {
  const raw = text.trim();
  if (raw.length < 40) return [];
  const lines = normalizeLines(raw).filter((l) => !isNoiseLine(l) || /optional equipment|code\s+description|funkciju saraksts/i.test(l));
  const candidates = [
    parseVwPrList(lines),
    parseTabCodeDescription(lines),
    parseGluedFourChar(lines),
    parseBmwSCodes(lines),
    parseGmGluedRpoLines(lines),
  ];
  let best: OutvinEquipmentLine[] = [];
  for (const list of candidates) {
    if (list.length > best.length) best = list;
  }
  return uniqueByCode(best);
}

export function looksLikeFactoryEquipmentPaste(text: string): boolean {
  return parseFactoryEquipmentPaste(text).length >= 8;
}

export function factoryEquipmentPasteHasVehicleHeader(text: string): boolean {
  return /LastVIN|Mercedes-Benz VIN Decoder|BMW VIN Decoder|Vehicle Details|Vehicle information|Order Number|Upholstery Code|\bFIN\t|\bInterior\t/i.test(
    text,
  );
}

export function buildFactoryEquipmentCopilotAction(text: string): CopilotDealerVehicleInfoAction | null {
  const equipment = parseFactoryEquipmentPaste(text).filter(outvinEquipmentLineHasData);
  if (equipment.length < 5) return null;
  return {
    type: "set_dealer_vehicle_info",
    source: "auto_records",
    vehicleInfo: {},
    equipment,
    override: true,
    confidence: "high",
    note: `Komplektācija: ${equipment.length} pozīcijas no ielīmētā saraksta`,
  };
}

/** Ielīmētais PR/SA saraksts vienmēr aizpilda tabulu, arī ja modelis to izlaida. */
export function mergeFactoryEquipmentIntoCopilotActions(
  actions: CopilotAction[],
  message: string,
): CopilotAction[] {
  const parsed = parseFactoryEquipmentPaste(message).filter(outvinEquipmentLineHasData);
  if (parsed.length < 5) return actions;
  const idx = actions.findIndex((a) => a.type === "set_dealer_vehicle_info");
  if (idx >= 0) {
    const current = actions[idx]!;
    if (current.type !== "set_dealer_vehicle_info") return actions;
    const incoming = (current.equipment ?? []).filter(outvinEquipmentLineHasData);
    const equipment = parsed.length >= incoming.length ? parsed : incoming;
    const next = [...actions];
    next[idx] = { ...current, equipment, override: true };
    return next;
  }
  const created = buildFactoryEquipmentCopilotAction(message);
  return created ? [...actions, created] : actions;
}
