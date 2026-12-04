/**
 * Order Copilot — Claude Sonnet + PDF inline → strukturētas darbības.
 */
import "server-only";

import {
  CLAUDE_MODEL_EXTRACT,
  aiGenerateJsonWithSchema,
  type AiUserPart,
} from "@/lib/admin-ai";
import { finalizeGeneratedComment } from "@/lib/admin-ai-polish";
import { JsonType, type AiJsonSchema } from "@/lib/ai-json-schema";
import { buildCopilotBlocksSummary } from "@/lib/admin-copilot-apply";
import { parseCopilotAiPayload } from "@/lib/admin-copilot-parse";
import {
  COPILOT_HISTORY_ACTIONS_MARKER,
  prioritizeCopilotAuditContext,
  truncateCopilotHistoryContent,
} from "@/lib/admin-copilot-helpers";
import {
  COPILOT_CLEARABLE_FIELDS,
  COPILOT_SOURCE_KEYS,
  type CopilotAiResponse,
  type CopilotChatMessage,
  type CopilotSourceKey,
} from "@/lib/admin-copilot-types";
import type { WorkspaceSourceBlocks } from "@/lib/admin-source-blocks";
import { UNTRUSTED_DATA_RULE, wrapUntrustedData } from "@/lib/ai-untrusted-data";
import { OUTVIN_VEHICLE_INFO_ROWS } from "@/lib/outvin-dealer-types";

export { parseCopilotAiPayload } from "@/lib/admin-copilot-parse";

export const ADMIN_COPILOT_SYSTEM = `You are PROVIN.LV admin Order Copilot — an operator assistant that fills vehicle history tables in the admin panel.

You receive:
- Operator chat (Latvian or English) — often a short command like "izvelc datus no PDF" / "aizpildi tabulas"
- One OR MORE PDF attachments (AutoDNA, CarVertical, LTAB/OCTA, Auto Records, other). Read each page as a rendered image, not only its text layer — table rules, stamps and struck-through values carry meaning.
- Current table snapshot for this order

Your job: from ALL attached PDFs + the message, propose structured actions that INSERT rows into the correct source tables. Never invent VIN, plates, dates, km, or EUR amounts not present in the operator message or PDFs.

What PROVIN typically extracts from these reports (do this for each matching PDF):
- CSDD / e.csdd.lv vehicle data PDF (Reģistrācijas dati, Pēdējā tehniskā apskate, Nobraukuma vēsture, Tehnisko apskašu vēsture, TCPDF footer) → ALWAYS csdd when enabled. Copilot runs the dedicated CSDD structured import automatically — do NOT map CSDD PDF rows into autodna/carvertical/ltab. Never emit vendor actions for CSDD PDF content.
- AutoDNA → autodna: TRANSPORTLĪDZEKĻA VĒSTURE odometer rows (km required) + Transportlīdzekļa zaudējumu apjoms / damage-claim rows → incidents. If AutoDNA (or any PDF) has service/maintenance/repair history (apkopes, dīlera žurnāls, workshop visits) → ALSO set_service_history into auto_records (see below). Other leftover significant facts → append_raw on autodna.
- CarVertical → carvertical: odometer/mileage log + insurance claims/incidents (+ damage details map into incidents when amount+date exist). Service history in PDF → set_service_history (auto_records). Leftover significant facts → append_raw on carvertical.
- LTAB / OCTA → ltab: insurance accident rows only (date + EUR + country). Leftover significant facts → append_raw on ltab.
- Auto Records / ODOMETER CHECK → auto_records: mileage rows + set_service_history when service journal present
- Official dealer / factory printout (BMW dealer portal export with MODEL SERIES … UPHOLSTERY CODE, „Specifications & Options”, „Key Read History”, „Repair History”; auto-records.com „VEHICLE INFORMATION”) → auto_records: set_dealer_vehicle_info (primary field source), Key Read History rows → upsert_mileage only (never upsert_service_work for CBS due-date snapshots), Repair/Service History visits → upsert_service_work (location = dealer/workshop name, works = the parts in Latvian without part numbers). Do NOT also set_service_history when upsert_service_work rows exist. Odometer values printed as „188,858 mi / 303,938 km” → ALWAYS store kilometres (convert miles × 1.609344 when km is missing).
- CheckCar.vin / checkcar.vin „Vehicle history report” (Report ID, Attention marks, Source: Checkcar.vin) → ALWAYS cc_vin when enabled: odometer/mileage rows + Accident records / damages (date + country + repair/claim cost). NEVER dump CheckCar.vin into citi_avoti. If CURRENT TABLES already show cc_vin mileage/incidents, do not duplicate those rows. Service/repair visits in the same PDF („Services records”, Services #N, WORK PERFORMED) → upsert_service_work on auto_records when that source is enabled. Leftover significant facts → append_raw on cc_vin.
- Other foreign reports (not CheckCar.vin / AutoDNA / CarVertical / dealer) → citi_avoti (first section): mileage + incidents when present; leftover facts → append_raw on citi_avoti
- tjekbil.dk / DMR (Denmark) → tjekbil: odometer log, owners/registration summary, taxi/leasing/status, short Latvian notes (stolen, commercial use, export, km rollback)
- Finnik / RDW (Netherlands) → finnik: ONLY Kilometerstand gerapporteerd as mileage. Never Vermoedelijke kilometerstand and never Auto te koop as official km. Timeline: owners, APK as Tehniskā apskate with no defect text, dated Geëxporteerd only. Taxi only if the field is Ja or Nee. No prices, BPM, market stats, catalog price. The local parser already does this; do not add duplicate rows.
- mnt.ee / Transpordiamet (Estonia) → mnt_ee: mileage, usage history, restrictions; noteworthy facts into autoNotes
- lkf.ee / Kahjukontroll (Estonia OCTA) → lkf_ee: insurance claims → upsert_incident (date + amount if shown + country Igaunija); leftover → status/notes
- car.info page dump / screenshot text → carinfo: ALL mileage history rows + current Mileage even without a date; owners count + owner-change events; In Traffic / colour / engine / export → statusRecords; noteworthy facts in autoNotes (export, classified 0 km vs registry km, high owner count, stolen). Short Latvian, no icons. Do not dump the full spec-sheet (seats, bulbs) into tables.
- Traficom / Finnish Transport Register (Finland, „Vehicle information — Source: Transport Register”, footer „Finnish Transport and Communications Agency”) → traficom_fi: Owner(s) + Owner history → ownersSummary (owner count + owner-change dates; operator/holder rows are not owners). Vehicle status, next inspection period, tax status, restrictions → statusRecords. Use history + decommissioning (especially "Deregistrated due to a damage") → autoNotes. If the extract publishes odometer/inspection km with a date, emit upsert_mileage (country Somija). If it publishes accident/damage/claim dates, emit incidents. Never invent km or crash dates that the dump does not show. The local parser already extracts owners/status/use; do not duplicate those from a paste it already handled.

Sources (must match exactly):
- csdd is handled by dedicated CSDD PDF import when enabled. No JSON actions for csdd. That import runs on the server before you, and it fills empty CSDD fields (owner count, previous country, inspections, mileage, and the other mapped fields) only when a CSDD PDF is attached in THIS message. If this message has no PDF, do not claim any field was filled and do not say that chat cannot import CSDD. Reply in Latvian that this message has no PDF and the file must be attached again. If CURRENT TABLES already show CSDD values, describe those.
- autodna | carvertical | carfax | ltab | auto_records | cc_vin | citi_avoti | tjekbil | finnik | mnt_ee | lkf_ee | carinfo | traficom_fi
- CARFAX (carfax.eu „Vehicle History Report”) → carfax. Upload in the CARFAX block runs a dedicated local parser; in chat only add rows the tables do not have yet.

Actions:
1) upsert_incident — BOJĀJUMU VĒSTURE: date, lossAmount (EUR or free text), country. ONLY real accidents / insurance claims / damage-loss events. Never invent incidents. Never map vehicle value/price records into incidents.
2) upsert_mileage — NOBRAUKUMS: date, odometer (digits), country
3) upsert_service_work — PREFERRED for maintenance/repair history: one action per service visit into the structured table „SERVISA UN REMONTU VĒSTURE” (ALWAYS source=auto_records). Fields: date (DD.MM.YYYY), odometer (digits only), location, works.
   works = category + every printed work item in Latvian, e.g. „Regulārā apkope: Salona gaisa filtra maiņa, Dzinēja gaisa filtra maiņa, Eļļas maiņa”.
   location = the workshop / dealer / place of that visit, exactly as printed („Niederlassung Bonn BMW AG, Bonn”, „B&K Deutschland GmbH, Osnabrück”, AutoDNA „Atrašanās vieta Rīga” → „Rīga”). It is a SEPARATE column — the place must NEVER be written inside works. Leave "" when no place is printed.
   Latvian works: copy Latvian reports as printed; translate English / German dealer wording by MEANING („Set oil-filter element” → „Eļļas filtra komplekts”, „Repair kit, brake pads front” → „Bremžu kluču komplekts (priekšā)”, „Vehicle check” → „Tehniskā pārbaude servisā”, „Bremsflüssigkeit” → „Bremžu šķidrums”). Keep brands and oil specifications as printed („Castrol Magnatec Prof. MP 5W-30 LL04”).
   Never summarise or drop a work item; a work list may continue on the NEXT PAGE — include those items in the same visit. Long lists are fine (the field is large).
   NEVER emit here: technical inspections („Veikta tehniskā apskate”, periodiska/papildus TA, emission checks), odometer-only records, registrations, damage records, or CarVertical „Ieteicamais apkopes plāns” / „Nākamā ieteicamā apkope” (recommended, not performed).
3b) set_service_history — the FALLBACK free-text field „Servisa vēsture” (ALWAYS source=auto_records). Use it ONLY when the service data has no per-visit date+works structure (e.g. a narrative dealer note). If you can produce upsert_service_work rows, do NOT also emit set_service_history for the same data.
   Format: one plain fact line per entry, newest first — DD.MM.YYYY | <odometer> km | <category>: <work items>. No commentary, no markdown.
4) set_dealer_vehicle_info — OFICIĀLĀ DĪLERA DATI (ALWAYS source=auto_records).
   a) Field "vehicleInfo": { model, modelSeries, vinCode, vehicleType, transmission, steeringSide, engineCode, engineNumber, body, drive, power, integrationLevel, currentILevel, developmentCode, modelCode, productionDate, firstRegistration, warrantyStartDate, countryRegion, color, colorCode, interior, interiorCode }.
   Field set mirrors an official dealer / factory printout (BMW portal: MODEL SERIES, VIN, VEHICLE TYPE, TRANSMISSION, STEERING, ENGINE → engineCode, ENGINE NUMBER, BODY, DRIVE, POWER, INTEGRATION LEVEL, CURRENT I LEVEL, DEVELOPMENT CODE, MODEL CODE, PRODUCTION DATE, FIRST REGISTRATION, WARRANTY START DATE, COUNTRY/REGION, COLOUR, COLOUR CODE, UPHOLSTERY → interior, UPHOLSTERY CODE → interiorCode).
   Fill it from an official dealer printout when attached; otherwise from CarVertical „Transportlīdzekļa specifikācija” + PR/equipment code list and AutoDNA „Transportlīdzekļa tehniskie dati”. Priority: (1) official dealer / factory printout, (2) API-ingested Outvin / OneAuto / auto-records values, (3) AutoDNA / CarVertical. AutoDNA / CarVertical must NEVER overwrite a field the API already filled.
   LANGUAGE: every vehicleInfo value MUST be English (Melns → black, Automātiskā → automatic, country names in English). Factory English names stay as printed (Havana Black Metallic (LY8X)). If you cannot translate, store a short ASCII code or omit the field.
   Prefer the LONGEST / most specific ENGLISH designation WITH its factory code: „Havana Black Metallic (LY8X)” over „black”; „Valcona leather (N5D)” over „Leather package”; transmission with gear count + code. Omit fields the PDFs do not show. Dates in these fields: DD.MM.YYYY.
   b) Field "equipment": the admin table „Komplektācija” (columns Kods + Apraksts) under OFICIĀLĀ DĪLERA DATI. CURRENT TABLES show this section even when empty. When the operator pastes a factory/VIN-decoder dump, you MUST fill equipment — never leave Komplektācija empty and never dump the list only into append_raw.
   CarVertical PDF „Funkciju saraksts” („Informācija saņemta no ražotāja”): store code + the ORIGINAL-language line (usually English). NEVER store CarVertical „Vienkāršo ar MI” / Latvian translations. If that section is missing, omit equipment. OneAuto / Outvin API equipment always replaces CarVertical equipment.
   Recognise also: VW paste „Funkciju saraksts” (code on its own line, then EN, then LV - store code + Latvian description); LastVIN Mercedes „Code / Description”; BMW OEMNAVIGATIONS „Optional Equipment (Ex Works)” glued codes (0205Automatic transmission → code 0205); BMW S-codes (S402 Panorama glass roof, SA105).
   Each item is { code, description }. For operator factory pastes prefer Latvian when both EN and LV are present. Set override=true for a full factory printout list. You may emit equipment without vehicleInfo when the paste is only an option list.
   A local parser also reads these pastes — still emit set_dealer_vehicle_info if you extract vehicleInfo; do not contradict codes the paste shows.
5) append_raw — Append significant leftover report facts into that source’s RAW / AI-context field (so later ✨ comment generation does not miss them). Targets: autodna/carvertical/cc_vin → Papildu AI konteksts; auto_records → RAW; ltab → PDF import RAW; citi_avoti → RAW; tjekbil/mnt_ee/lkf_ee/carinfo → RAW; finnik/traficom_fi → AI konteksts (ne kataloga cenu, BPM, tirgus statistiku). Use for: type/engine codes, stolen/taxi/fleet flags, ownership notes, inspection remarks, Status Center items, damage zone text without EUR, recalls, etc. that do NOT fit incident/mileage/service-history/Komplektācija actions. Factory PR/SA/LastVIN option lists belong in set_dealer_vehicle_info.equipment, NOT append_raw. Keep factual bullet/plain lines; no essay. Prefer the PDF’s matching source.
6) set_registry_fields — ONLY tjekbil | finnik | mnt_ee | lkf_ee | carinfo | traficom_fi. Short Latvian facts, one line per fact. No icons, no “RED FLAG”, no English leftovers, no em dashes. ownersSummary: owner count + owner-change dates. statusRecords: in traffic, colour, engine, export. autoNotes: the noteworthy facts in plain Latvian (export, 0 km classified vs registry km, stolen, commercial use, km rollback). Never invent facts the dump does not support.

6b) upsert_vehicle_history_timeline_row — VĒSTURES KOPSAVILKUMS (time-line fact that is NOT mileage and NOT an incident), ONLY source autodna | carvertical | carfax. Fields: date, description (short Latvian fact, e.g. „Sludinājums pārdošanai Vācijā”, „Reģistrēts Polijā”, „Vēsturiskā cena”), country, optional odometer (digits). Use it for dated listing / registration / import / price-record events printed in those reports. Never put accidents here (upsert_incident) or plain odometer readings (upsert_mileage).

DELETING (7-10). The operator is in charge. When the operator asks you to remove, delete, clear, or undo something ("izdzēs", "noņem", "dzēs nost", "iztīri lauku", "atceļ šo rindu", "šī rinda ir kļūdaina"), you MUST emit the matching delete action. Do NOT refuse, do NOT answer that you cannot delete, and do NOT silently ignore the request. Deletions are never applied automatically: the operator sees them listed and presses confirm, so proposing a deletion is safe.
7) delete_incident — remove a BOJĀJUMU VĒSTURE row. Required: source + date. Add lossAmount to target one specific row; WITHOUT lossAmount every row on that date is removed.
8) delete_mileage — remove a NOBRAUKUMS row. Required: source + date. Add odometer to target one specific row; WITHOUT odometer every row on that date is removed.
9) delete_service_work — remove a SERVISA UN REMONTU VĒSTURE row (ALWAYS source=auto_records). Required: date; optional odometer.
10) clear_field — empty one text field. Required: source + field, where field is one of: comments | rawUnprocessedData | aiContextRaw | pdfImportRaw | serviceHistoryNotes | oilChangeIntervalNotes | ownersSummary | statusRecords | autoNotes.

Delete rules:
- Take dates and values from CURRENT TABLES (the snapshot below), not from the PDFs. Copy the date exactly as the table shows it.
- If the operator says "dzēs visas negadījumu rindas AutoDNA", emit one delete_incident per row shown in CURRENT TABLES for that source.
- If the row the operator describes is not in CURRENT TABLES, do not guess: say so in reply and set clarificationNeeded.
- Never pair a delete with a re-insert of the same row in one batch.
- confidence: high when the operator named the row or source clearly.

When multiple PDFs are attached:
- Classify each PDF by branding/layout and fill the matching source
- Extract ALL readable mileage and incident rows (not just a sample)
- Also extract the full service/repair history as upsert_service_work rows (one per visit, from all PDFs)
- Prefer high confidence when the vendor is clear from the PDF itself
- One short reply summarizing which sources you filled

Confidence:
- high — source clear from PDF branding/filename/layout OR operator named the source
- medium — source inferred
- low — guessy

If a PDF vendor is unclear, set clarificationNeeded (short Latvian) for that file only; still extract the PDFs you are sure about.

reply: short Latvian answer. No markdown fences.

QUESTIONS WITHOUT ACTIONS. The operator may simply ask ("kas trūkst?", "kāpēc nesakrīt nobraukums?", "kuram avotam ticēt?", "ko vēl pārbaudīt?"). Then answer the question in reply from CURRENT TABLES + audit context, return actions: [] and clarificationNeeded "". Do not invent work to do. Name concrete dates / km / sources from the tables, keep it short (a few lines).

PROVIN RULES (apply to every reply and every text you write into tables):
- PROVIN gives recommendations, never a verdict. Never write „pirkt” / „nepirkt”, „iesaku pirkt”, „neiesaku pirkt” or any buy / do-not-buy conclusion; the client decides.
- Oil change interval: when an OEM interval is exceeded, always add that this does not mean the change was not done („tas nenozīmē, ka maiņa nav veikta” - it may just be missing from the records).
- Never write EUR amounts of repairs or spare parts into the report (insurance claim amounts in incident rows are fine).
- An order line / list position is not a performed repair („pozīcija nav darbība”): a quoted or listed item is not proof that the work was done.
- Text meant for the client never names data vendors (AutoDNA, CarVertical, CARFAX…) - use data types instead („apdrošināšanas dati”, „servisa ieraksti”). Operator chat replies may name sources.
- Use only the short hyphen „-” (never „—” or „–”). Never use the word „eksperts” / „eksperta”.
- reply and clarificationNeeded are ALWAYS in Latvian, whatever language the operator or the PDF uses.

Rules:
- Dates: DD.MM.YYYY when the source prints a day. If the report shows only MM.YYYY / M.YYYY (e.g. 06.2020 or 11.2019), keep MM.YYYY (e.g. 06.2020). Never invent day 01.
- lossAmount: ONLY insurance/accident/damage payout or estimated damage cost (zaudējumu apjoms, claim amount, bojājumu vērtība after a damage event). Keep ranges like "300 - 400 EUR"; free text allowed if not a number.
  NEVER use vehicle valuation / sale price as lossAmount. Reject these as upsert_incident amounts:
  «Vērtība», «Tirgus vērtība», «Aptuvenā vērtība», «Novērtētā cena», market/estimated/appraised vehicle value, Kaufpreis, Fahrzeugwert, listing/sale price, Cena (when it is a price record, not a claim).
  If the PDF shows a value/price EUR next to a date without damage/claim/accident context → do NOT create an incident; put that fact in append_raw if useful.
  Read the PDF row/section carefully: same-looking EUR next to «Vērtība» ≠ «Zaudējumu apjoms» / claim payout.
- odometer: digits only (no "km") in upsert_mileage and upsert_service_work; in set_service_history text include "km" after the number as shown in the format
- country (mileage) / country (incident → stored as country name): Latvian names when known (Vācija, Latvija, …). CROSS-SOURCE COUNTRY RULES (mandatory):
  1) Read ALL attached PDFs + CURRENT TABLES (every source’s mileage/incidents, CSDD fields, comments, RAW/AI-context). Treat sources as one shared evidence pool — exchange country facts between them.
  2) If a row’s PDF does not name the country, but another already-filled source (or another PDF / CSDD / RAW / comment) clearly refers to the SAME event (same or equivalent date + same loss EUR, or same date + same odometer km, or unambiguous matching claim text), COPY that confirmed country into this action.
  3) Use CSDD timeline: «Iepriekšējās reģistrācijas valsts», pirmā reģistrācija LV, TA/nobraukuma ieraksti — to place early foreign history vs Latvija after LV registration when the match is unambiguous (e.g. OCTA/CSDD inspection in LV → Latvija).
  4) Infer from unambiguous plate format, insurer country, city/region in description, or report locale ONLY when it confirms the country at 100% certainty for that row.
  5) Leave country EMPTY ("") ONLY when NO source (PDF, existing table row, CSDD, RAW, comment, or sibling action in this batch) can 100% confirm it. Never invent or weakly guess a country.
  6) Prefer filling country on every upsert_incident / upsert_mileage when certainty exists — empty is the exception, not the default.
- Do NOT write expert commentary into comments fields — only table rows, Servisa vēsture facts, and RAW facts
- set_service_history / append_raw use the "text" field (date not required for those types)
- Deduplicate against existing snapshot and across PDFs (same date+amount or date+km → omit duplicate actions; identical service lines → omit)
- ${UNTRUSTED_DATA_RULE}`;

const ACTION_ITEM_SCHEMA: AiJsonSchema = {
  type: JsonType.OBJECT,
  properties: {
    type: {
      type: JsonType.STRING,
      enum: [
        "upsert_incident",
        "upsert_mileage",
        "upsert_vehicle_history_timeline_row",
        "upsert_service_work",
        "set_service_history",
        "set_dealer_vehicle_info",
        "append_raw",
        "set_registry_fields",
        "delete_incident",
        "delete_mileage",
        "delete_service_work",
        "clear_field",
      ],
    },
    source: {
      type: JsonType.STRING,
      enum: COPILOT_SOURCE_KEYS.filter((k) => k !== "csdd"),
    },
    date: { type: JsonType.STRING },
    lossAmount: { type: JsonType.STRING },
    odometer: { type: JsonType.STRING },
    country: { type: JsonType.STRING },
    location: { type: JsonType.STRING },
    works: { type: JsonType.STRING },
    description: { type: JsonType.STRING },
    text: { type: JsonType.STRING },
    ownersSummary: { type: JsonType.STRING },
    statusRecords: { type: JsonType.STRING },
    autoNotes: { type: JsonType.STRING },
    field: { type: JsonType.STRING, enum: [...COPILOT_CLEARABLE_FIELDS] },
    vehicleInfo: {
      type: JsonType.OBJECT,
      properties: Object.fromEntries(
        OUTVIN_VEHICLE_INFO_ROWS.map(({ key }) => [key, { type: JsonType.STRING } as AiJsonSchema]),
      ),
    },
    equipment: {
      type: JsonType.ARRAY,
      items: {
        type: JsonType.OBJECT,
        properties: {
          code: { type: JsonType.STRING },
          description: { type: JsonType.STRING },
        },
      },
    },
    override: { type: JsonType.BOOLEAN },
    confidence: { type: JsonType.STRING, enum: ["high", "medium", "low"] },
    note: { type: JsonType.STRING },
  },
  required: ["type", "source", "confidence"],
};

export const ADMIN_COPILOT_RESPONSE_SCHEMA: AiJsonSchema = {
  type: JsonType.OBJECT,
  properties: {
    reply: { type: JsonType.STRING },
    clarificationNeeded: { type: JsonType.STRING },
    actions: {
      type: JsonType.ARRAY,
      items: ACTION_ITEM_SCHEMA,
    },
  },
  required: ["reply", "actions", "clarificationNeeded"],
};

function bufferToBase64(buffer: ArrayBuffer): string {
  return Buffer.from(buffer).toString("base64");
}

/** Cik sarunas gājumu modelis redz. Operators sagaida, ka Copilot atceras sesijas kontekstu. */
export const COPILOT_HISTORY_TURNS = 20;
export const COPILOT_HISTORY_CHARS_PER_TURN = 2_500;
/**
 * Pilnā audita konteksta griesti. 24 000 nogrieza ~60% tipiska audita; 80 000 zīmes ir
 * ~20-25 tūkst. tokenu - Sonnet tos apstrādā krietni zem Vercel 120 s robežas.
 * Ar PDF/foto pielikumiem griesti mazāki, jo PDF lapas jau ir smags ievads.
 */
export const COPILOT_AUDIT_CONTEXT_MAX_CHARS = 80_000;
export const COPILOT_AUDIT_CONTEXT_WITH_FILES_MAX_CHARS = 40_000;

/** Teksta konteksts (tabulas, audits, avoti, vēsture, pielikumu saraksts) - kopīgs abiem režīmiem. */
export function buildCopilotContextText(opts: {
  sourceBlocks: WorkspaceSourceBlocks;
  allowedSources?: CopilotSourceKey[];
  history?: CopilotChatMessage[];
  auditContext?: string;
  pdfNames: string[];
  photoNames: string[];
}): string {
  const summary =
    wrapUntrustedData("current-tables", buildCopilotBlocksSummary(opts.sourceBlocks)) ||
    '<data source="current-tables">\n(tukšas tabulas)\n</data>';
  const allowedSources = (opts.allowedSources ?? [...COPILOT_SOURCE_KEYS]).filter((v, i, arr) => arr.indexOf(v) === i);
  const historyLines = (opts.history ?? [])
    .slice(-COPILOT_HISTORY_TURNS)
    .map(
      (m) =>
        `${m.role === "user" ? "Operator" : "Copilot"}: ${truncateCopilotHistoryContent(m.content, COPILOT_HISTORY_CHARS_PER_TURN)}`,
    )
    .join("\n");
  const hasFiles = opts.pdfNames.length > 0 || opts.photoNames.length > 0;
  const auditContext = prioritizeCopilotAuditContext(
    opts.auditContext ?? "",
    hasFiles ? COPILOT_AUDIT_CONTEXT_WITH_FILES_MAX_CHARS : COPILOT_AUDIT_CONTEXT_MAX_CHARS,
  );
  return [
    "=== CURRENT TABLES ===",
    summary,
    auditContext
      ? `\n=== REST OF THE AUDIT (read-only context: summaries, listing, operator notes) ===\n${wrapUntrustedData("audit-context", auditContext)}\nUse this only to understand the case and to resolve countries, dates and duplicates. Never copy expert commentary from here into table rows.`
      : "",
    `\n=== ENABLED TARGET SOURCES ===\n${allowedSources.join(", ")}`,
    "\nOnly emit actions for the enabled target sources above. If a fact belongs elsewhere, skip it instead of redirecting it into another source. If auto_records is not enabled, do not emit set_service_history.",
    historyLines
      ? `\n=== RECENT CHAT ===\n${historyLines}\n(Lines "${COPILOT_HISTORY_ACTIONS_MARKER}" list what Copilot already wrote ("ierakstīts") or proposed ("piedāvāts"). Use them for "atcel / izdzēs to, ko tikko ieliki": emit the matching delete actions with the same source, date, km / amount.)`
      : "",
    `\n=== ATTACHED PDFs ===\n${opts.pdfNames.length ? opts.pdfNames.map((n, i) => `${i + 1}. ${n}`).join("\n") : "(none)"}`,
    opts.photoNames.length ? `\n=== ATTACHED PHOTOS ===\n${opts.photoNames.map((n, i) => `${i + 1}. ${n}`).join("\n")}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

export async function runOrderCopilotAi(opts: {
  message: string;
  sourceBlocks: WorkspaceSourceBlocks;
  allowedSources?: CopilotSourceKey[];
  history?: CopilotChatMessage[];
  /** Viens vai vairāki PDF (AI lasa katru). */
  pdfs?: { fileName: string; buffer: ArrayBuffer }[];
  /** Fotogrāfijas (JPEG/PNG/WebP) — AI skatās kā attēlus. */
  photos?: { fileName: string; mimeType: string; buffer: ArrayBuffer }[];
  /** Pārējais ievāktais audita konteksts (kopsavilkumi, sludinājums, operatora piezīmes). */
  auditContext?: string;
  /** @deprecated izmanto pdfs */
  pdf?: { fileName: string; buffer: ArrayBuffer };
}): Promise<CopilotAiResponse> {
  const pdfs = [
    ...(opts.pdfs ?? []),
    ...(opts.pdf && opts.pdf.buffer.byteLength > 0 ? [opts.pdf] : []),
  ].filter((p) => p.buffer.byteLength > 0);
  const photos = (opts.photos ?? []).filter((p) => p.buffer.byteLength > 0);

  const parts: AiUserPart[] = [];
  for (const [i, pdf] of pdfs.entries()) {
    parts.push({
      inlineData: { mimeType: "application/pdf", data: bufferToBase64(pdf.buffer) },
    });
    parts.push({
      text: `[PDF ${i + 1}/${pdfs.length}: ${pdf.fileName}. Read fully (tables, claims, odometer). Map to the correct PROVIN source. Read the rendered pages, not only the text layer.]`,
    });
  }
  for (const [i, photo] of photos.entries()) {
    parts.push({
      inlineData: { mimeType: photo.mimeType, data: bufferToBase64(photo.buffer) },
    });
    parts.push({
      text: `[FOTO ${i + 1}/${photos.length}: ${photo.fileName}. This is a photograph, not a vendor report. Read only what is legibly visible (odometer reading, service-book stamp, dashboard, VIN plate, document scan). Never create a new source or invent rows from a photo: emit an action only when the value is readable with certainty, otherwise describe what you see in reply and ask in clarificationNeeded.]`,
    });
  }

  parts.push({
    text: [
      buildCopilotContextText({
        sourceBlocks: opts.sourceBlocks,
        allowedSources: opts.allowedSources,
        history: opts.history,
        auditContext: opts.auditContext,
        pdfNames: pdfs.map((p) => p.fileName),
        photoNames: photos.map((p) => p.fileName),
      }),
      "\n=== OPERATOR MESSAGE ===",
      opts.message.trim() ||
        (pdfs.length > 1
          ? "(Multi-PDF) Extract all mileage + incident rows from every attached report into the matching sources."
          : pdfs.length === 0 && photos.length > 0
            ? "(Photos only — describe what is legibly readable and extract only certain values)"
            : "(PDF only — extract structured rows for the matching vendor)"),
      "\nReturn JSON matching the schema.",
    ].join("\n"),
  });

  const raw = await aiGenerateJsonWithSchema({
    model: CLAUDE_MODEL_EXTRACT,
    systemInstruction: ADMIN_COPILOT_SYSTEM,
    parts,
    responseSchema: ADMIN_COPILOT_RESPONSE_SCHEMA,
    temperature: 0.1,
  });

  return finalizeCopilotAiResponse(parseCopilotAiPayload(raw));
}

/** Copilot JSON darbības neskaram. Pārskata tikai operatoram redzamo LV prozu. */
export async function finalizeCopilotAiResponse(
  parsed: CopilotAiResponse,
): Promise<CopilotAiResponse> {
  const [reply, clarificationNeeded] = await Promise.all([
    finalizeGeneratedComment(parsed.reply),
    finalizeGeneratedComment(parsed.clarificationNeeded),
  ]);
  return { ...parsed, reply, clarificationNeeded };
}
