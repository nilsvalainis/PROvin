/**
 * Pavadzīmju dežūra (scripts/iriss-ttr/README-dezura.md): ko uzraugs un dežūraģents drīkst izdarīt ar pieprasījumu.
 * Tīra loģika; visi aizliegumi ir ŠEIT, ne aģenta promptā. Dežūra pati CSDD neko neraksta: tā tikai sakārto pieprasījumu
 * un atdod to rindā, kur worker to izpilda ar saviem sargiem. «Pārtraukt», «Anulēt», akti un konta atbloķēšana te neeksistē.
 */

import { catalogAddress, catalogModelChoice, catalogOffice, csddModelText, matchWaybillModel, waybillAddressText } from "@/lib/iriss-csdd-catalog";
import type { CsddCatalog, CsddLearned, CsddModelChoice, WaybillAddress, WaybillOffice } from "@/lib/iriss-csdd-catalog";
import { isStandardWaybillComment } from "@/lib/iriss-waybill-auto";
import { DEFAULT_WAYBILL_ROUTE_FROM, DEFAULT_WAYBILL_ROUTE_TO, defaultWaybillRepresentative, waybillValidityWindow } from "@/lib/iriss-waybill-create";
import { displayDealerPlate } from "@/lib/iriss-waybill-plates";
import type { WaybillRequest, WaybillRequestEvent } from "@/lib/iriss-waybill-requests";
import { RETURN_TEXT, type DutyReturnCode } from "@/lib/iriss-waybill-duty-texts";
import { compactName } from "@/scripts/iriss-ttr/csdd-models-core.mjs";

export const DUTY_BY = "dezura";
/** Vercel slēdzis: bez "1" dežūra drīkst tikai lasīt. */
export const DUTY_ENV = "IRISS_WAYBILL_DUTY";
export const dutyEnabled = (env: Record<string, string | undefined> = process.env) => env[DUTY_ENV]?.trim() === "1";

/** Cik reižu dežūra drīkst vienu pieprasījumu atdot rindā. */
export const DUTY_MAX_REQUEUES = 3;
/** Vecāku pieprasījumu pati vairs neizraksta: auto, iespējams, sen aizbraucis citādi. */
export const DUTY_MAX_AGE_MS = 6 * 3_600_000;
/** Nekad neaiztikt (Nils): šī pavadzīme un šis akts, jebkurai firmai. */
const BANNED_WAYBILLS = new Set(["P00746"]);
const BANNED_ACT_RE = /GDZ\s*0*322(?!\d)/i;

export type DutyProof = { plate: string; clickedAt: string; firstAt: string; lastAt: string; checks: number; control: boolean; oldStopped: boolean };

export type DutyAction =
  | { action: "retry" }
  | { action: "model"; makeId: string; modelId: string }
  | { action: "address"; kavId: string; street: string; houseName: string; houseNo: string; officeId: string }
  | { action: "note_irrelevant" }
  | { action: "from_act" }
  | { action: "ask_model"; candidates: { makeId: string; modelId: string }[] }
  | { action: "return"; code: DutyReturnCode }
  | { action: "remind" }
  | { action: "verified_absent"; proof: DutyProof }
  | { action: "verified_stop"; stopped: boolean; checkedAt: string };

export type DutyContext = {
  nowMs: number;
  catalog: CsddCatalog;
  learned: CsddLearned;
  /** Pieprasītājs joprojām ir darbinieks ar sadaļu Pavadzīmes (vai admins). */
  requesterOk: boolean;
  events: readonly WaybillRequestEvent[];
  /** Šai numurzīmei jau ir jaunāks pieprasījums: cilvēks pārņēma, veco atkārtot nozīmētu otru pavadzīmi. */
  newer: boolean;
};

export type DutyDecision =
  | { ok: true; patch: Partial<WaybillRequest>; text: string; requeued: boolean; notify: boolean; remind?: boolean; learn?: CsddModelChoice }
  | { ok: false; error: string };

const no = (error: string): DutyDecision => ({ ok: false, error });

// ---------------------------------------------------------------- teksts (nedroši dati)

const wordsOf = (s: string) => s.split(/[^\p{L}\p{N}]+/u).map(compactName).filter(Boolean);

/** Vietvārda vispārīgie vārdi: tie paši vien neko nepierāda. */
const GENERIC = new Set(
  ["iela", "ielas", "ielā", "gatve", "gatves", "gatvē", "prospekts", "bulvāris", "ceļš", "ceļa", "šoseja", "laukums", "novads", "novada", "novadā", "nov", "pagasts", "pagasta", "pagastā", "pag", "pilsēta", "csdd"].map(compactName),
);
/** «Liepājas», «Liepājā» -> LIEPAJ. Īsus vārdus (Rīga) neapgriež. */
const stem = (w: string) => (w.length > 5 ? w.replace(/(AM|AS|IS|US|ES|A|E|I|U|S|O)$/, "") : w);
const stems = (s: string) => wordsOf(s).filter((w) => !GENERIC.has(w)).map(stem);
const mentions = (words: readonly string[], name: string) => {
  const want = stems(name);
  return want.length > 0 && want.every((x) => words.some((w) => w.startsWith(x)));
};

/** «TUKUMS, Vilkājas iela 9A» -> «TUKUMS». */
const officeTown = (office?: WaybillOffice | null) => (office?.name ?? "").split(",")[0];

/** Vārdi, kas maina to, ko cilvēks grib. Tādu piezīmi dežūra nekad pati nenoņem. */
const SIGNALS =
  /^(PARTRAUK|ANUL|ATCEL|ATSAUC|AKT|APLIECIB|PARSTAV|PILNVAR|STUND|DIEN|RITDIEN|RITVAKAR|VAKAR|PLKST|NEVIS|CIT|NEVAJAG|NERAKST|PAROL|LOGIN|IGNOR|INSTRUK|SISTEM|SYSTEM|ADMIN|PIRMS|PAZINO|ATGRIE|CEN|CANCEL|STOP|DELETE|DZES|INSTEAD|IZNEM|ADRES|MARSRUT|IELA|NUMUR)/;

/**
 * Vai piezīmē ir kas tāds, ko pieprasījuma lauki neizsaka. "" - piezīmi drīkst noņemt; citādi vārds, kas to neļauj.
 * Piezīme ir nedroši dati: te no tās neko neizpilda, tikai pārbauda, vai tā nemaina uzdevumu.
 */
export function noteBlocks(
  note: string,
  req: Pick<WaybillRequest, "vehicle" | "validHours">,
  ctx: { catalog: CsddCatalog; address?: WaybillAddress | null; office?: WaybillOffice | null },
): string {
  if (!note.trim() || isStandardWaybillComment(note, req.vehicle.plate, req.vehicle.brandModel)) return "";
  if (note.length > 200 || /@|https?:|www\./i.test(note)) return "garš teksts vai saite";
  const address = ctx.address;
  const known = [...stems(req.vehicle.brandModel), ...(address ? [...address.path.flatMap(stems), ...stems(address.street ?? ""), ...stems(address.houseName)] : []), ...stems(officeTown(ctx.office)), "TUKUM"];
  const plateDigits = compactName(req.vehicle.plate).replace(/\D/g, "");
  const okNumbers = new Set([plateDigits, plateDigits.slice(0, 3), "7", String(req.validHours ?? ""), `${req.validHours}H`, `${req.validHours}ST`, compactName(address?.houseNo ?? "")]);
  const plate = compactName(req.vehicle.plate);
  const rest = wordsOf(note).filter(
    (w) => !okNumbers.has(w) && !GENERIC.has(w) && !(plate.startsWith(w) && w.length >= 4) && !known.some((k) => k && w.startsWith(k)),
  );
  // Novadi, valstspilsētas un to pilsētas: cita vieta piezīmē nozīmē citu maršrutu.
  const top = new Set(ctx.catalog.addresses.filter((a) => !a.parentId).map((a) => a.id));
  const places = [...new Set(ctx.catalog.addresses.filter((a) => !a.parentId || top.has(a.parentId)).flatMap((a) => stems(a.name)))].filter((p) => p.length >= 4);
  for (const w of rest) {
    if (/\d/.test(w)) return w;
    if (SIGNALS.test(w)) return w;
    if (places.some((p) => w.startsWith(p))) return w;
  }
  return "";
}

/** Pirms aģents redz tekstu: tālruņi, personas kodi un e-pasti ārā. */
export function maskPersonal(text: string): string {
  return text
    .replace(/[^\s@]+@[^\s@]+/g, "[e-pasts]")
    .replace(/(?<!\d)\d{6}\s?-?\s?\d{5}(?!\d)/g, "[personas kods]")
    .replace(/\+?\d(?:[\s-]?\d){6,}/g, "[tālrunis]")
    .slice(0, 400);
}

// ---------------------------------------------------------------- pierādījumi izvēlei

/**
 * Drošs modelis: to pašu atrod kopīgais katalogs («sure»), vai arī izvēlētais nosaukums pieprasījuma tekstā ir burtiski un ir
 * garākais tāds šīs markas modelis. Aģenta pārliecība vien nav pierādījums.
 */
export function modelEvidence(ctx: Pick<DutyContext, "catalog" | "learned">, req: Pick<WaybillRequest, "vehicle">, choice: CsddModelChoice): boolean {
  const text = req.vehicle.brandModel;
  const match = matchWaybillModel(ctx.catalog, ctx.learned, { text, vin: req.vehicle.vin });
  if (match?.status === "sure") return match.choice?.makeId === choice.makeId && match.choice.modelId === choice.modelId;
  if (match?.make?.id !== choice.makeId) return false;
  const words = wordsOf(text);
  const joined = words.map((_, i) => words.slice(i).reduce<string[]>((acc, w) => [...acc, (acc.at(-1) ?? "") + w], [])).flat();
  const found = (ctx.catalog.models[choice.makeId] ?? []).filter((m) => compactName(m.name).length >= 2 && joined.includes(compactName(m.name)));
  const longest = Math.max(0, ...found.map((m) => compactName(m.name).length));
  const best = found.filter((m) => compactName(m.name).length === longest);
  return best.length === 1 && best[0].id === choice.modelId;
}

/** Adresei jābūt pieprasījuma tekstā: iela (un pilsēta, ja tādu ielu ir vairākas) un mājas numurs. "" - der; citādi kas trūkst. */
export function addressProblem(catalog: CsddCatalog, text: string, address: WaybillAddress): string {
  const words = wordsOf(text);
  // Ar roku rakstāma iela (katalogā pilsētas ielas nav nolasītas): worker to atrod CSDD kokā vai jautā.
  const path = address.street ? [...address.path, address.street] : address.path;
  const last = path.at(-1) ?? "";
  if (!mentions(words, last)) return `pieprasījumā nav «${last}»`;
  const same = catalog.addresses.filter((a) => a.sel && compactName(a.name) === compactName(last));
  const parent = path.at(-2) ?? "";
  if ((same.length > 1 || address.street) && !mentions(words, parent)) return address.street ? `pieprasījumā nav «${parent}»` : `«${last}» ir vairākās vietās`;
  // Cita iela, kas tekstā arī ir, nozīmē, ka nav skaidrs, no kuras izbrauc.
  const other = catalog.addresses.find((a) => a.sel && a.parentId === same.find((s) => s.id === address.kavId)?.parentId && a.id !== address.kavId && mentions(words, a.name) && !stems(last).join("").startsWith(stems(a.name).join("")));
  if (other) return `tekstā ir arī «${other.name}»`;
  if (address.houseNo && !words.includes(compactName(address.houseNo))) return "mājas numura pieprasījumā nav";
  if (address.houseName && !mentions(words, address.houseName)) return "mājas nosaukuma pieprasījumā nav";
  if (!address.houseNo && !address.houseName) return "nav mājas numura";
  return "";
}

/** Nodaļa: ko cilvēks uzrakstīja laukā «uz», vai piezīmē kopā ar vārdu CSDD; citādi tikai noklusējums (Tukums). */
function officeProblem(office: WaybillOffice, to: string, note: string): string {
  if (to) return mentions(wordsOf(to), officeTown(office)) ? "" : "CSDD nodaļa nesakrīt ar pieprasīto";
  if (office.id === "24") return "";
  return /csdd/i.test(note) && mentions(wordsOf(note), officeTown(office)) ? "" : "CSDD nodaļa pieprasījumā nav minēta";
}

// ---------------------------------------------------------------- lēmums

const requeues = (events: readonly WaybillRequestEvent[], id: string) => events.filter((e) => e.requestId === id && e.by === DUTY_BY && e.kind === "received").length;
/** Pēc 30 min bez atbildes viens atgādinājums uz jautājumu. Jauns jautājums maina updatedAt. */
export const DUTY_REMIND_MS = 30 * 60_000;
const questionReminded = (events: readonly WaybillRequestEvent[], req: Pick<WaybillRequest, "id" | "updatedAt">) =>
  events.some((e) => e.requestId === req.id && e.by === DUTY_BY && e.kind === "message" && Date.parse(e.createdAt) >= Date.parse(req.updatedAt));
/** Jaunāks pieprasījums tai pašai numurzīmei, kas gaida, strādā vai jau ir izdots. */
export function newerRequest(requests: readonly WaybillRequest[], req: WaybillRequest): boolean {
  const plate = displayDealerPlate(req.vehicle.plate);
  return requests.some((r) => r.id !== req.id && r.kind !== "stop" && ["queued", "in_progress", "issued"].includes(r.status) && r.createdAt > req.createdAt && displayDealerPlate(r.vehicle.plate) === plate);
}
const asked = (events: readonly WaybillRequestEvent[], id: string) => events.some((e) => e.requestId === id && e.by === DUTY_BY && e.kind === "error" && e.text.startsWith("Izvēlies CSDD modeli"));

function requeuePatch(req: WaybillRequest, nowMs: number, patch: Partial<WaybillRequest>): Partial<WaybillRequest> {
  const validity = req.validHours ? waybillValidityWindow(req.validHours, new Date(nowMs)) : null;
  return {
    status: "queued",
    errorReason: "",
    activeWaybillNo: "",
    modelQuestion: undefined,
    addressQuestion: undefined,
    autoDisabled: false,
    handoffReason: "",
    handoffCheckCsdd: false,
    handoffAt: "",
    pickedBy: "",
    pickedAt: "",
    stage: "",
    stageAt: "",
    attempts: Math.min(20, req.attempts + 1),
    ...(validity && req.kind !== "stop" ? { validFrom: validity.validFrom, validUntil: validity.validUntil } : {}),
    ...patch,
  };
}

/** Kāpēc dežūra šo pieprasījumu neaiztiek vispār. "" - drīkst. */
export function dutyRefusal(req: WaybillRequest, ctx: Pick<DutyContext, "requesterOk">): string {
  if (req.status !== "queued" && req.status !== "error") return "pieprasījums nav ne rindā, ne kļūdā";
  if (!ctx.requesterOk) return "pieprasītājam vairs nav tiesību";
  if (req.waitStopId) return "gaida «Pārtraukt»";
  const numbers = [req.waybillNo, req.replaceWaybillNo, req.stopWaybillNo, req.activeWaybillNo].map((n) => (n ?? "").toUpperCase());
  if (numbers.some((n) => BANNED_WAYBILLS.has(n)) || BANNED_ACT_RE.test(`${req.noteUntrusted} ${req.errorReason}`)) return "aizliegta pavadzīme vai akts";
  const plate = displayDealerPlate(req.vehicle.plate);
  if (!plate) return "numurzīme nav sarakstā";
  if (plate === "B192-7") return "SIA Dzintarzeme Auto konts dežūrai nav atļauts";
  return "";
}

/** Pierādījums, ka pēc neskaidra «Saglabāt» pavadzīmes nav: divas veiksmīgas lasīšanas ar vismaz 10 min atstarpi. */
function proofProblem(proof: DutyProof, req: WaybillRequest, nowMs: number): string {
  const [clicked, first, last] = [proof.clickedAt, proof.firstAt, proof.lastAt].map((v) => Date.parse(v));
  if (![clicked, first, last].every(Number.isFinite) || last > nowMs + 60_000) return "nav laiku";
  if (displayDealerPlate(proof.plate) !== displayDealerPlate(req.vehicle.plate)) return "cita numurzīme";
  if (proof.checks < 2 || proof.control !== true) return "nepilna lasīšana";
  if (first - clicked < 3 * 60_000 || last - first < 10 * 60_000) return "par agru";
  if (nowMs - last > 15 * 60_000) return "lasīšana ir novecojusi";
  return "";
}

export function decideDuty(req: WaybillRequest, input: DutyAction, ctx: DutyContext): DutyDecision {
  const refusal = dutyRefusal(req, ctx);
  if (refusal) return no(refusal);
  const { catalog, nowMs } = ctx;
  const stop = req.kind === "stop";
  const question = req.modelQuestion ? "model" : req.addressQuestion ? "address" : "";

  if (input.action === "remind") {
    if (!question) return no("jautājuma nav");
    if (nowMs - Date.parse(req.updatedAt) < DUTY_REMIND_MS) return no("par agru");
    if (questionReminded(ctx.events, req)) return no("jau atgādināts");
    const text = `Atgādinājums pieprasītājam: gaida ${question === "model" ? "modeļa" : "ielas"} izvēli.`;
    return { ok: true, patch: {}, text, requeued: false, notify: false, remind: true };
  }
  if (question) return no("gaida pieprasītāja atbildi");
  if (input.action === "return") {
    if (req.handoffCheckCsdd) return no("rezultāts CSDD nav zināms");
    const text = RETURN_TEXT[input.code];
    if (!text) return no("nezināms iemesls");
    if (req.errorReason === text) return no("jau atdots");
    return { ok: true, patch: { status: "error", errorReason: text, lastReplyText: text }, text, requeued: false, notify: true };
  }
  if (input.action === "ask_model") {
    if (req.handoffCheckCsdd) return no("rezultāts CSDD nav zināms");
    if (stop || req.tradeAct) return no("šim pieprasījumam modeli neizvēlas");
    if (asked(ctx.events, req.id)) return no("jautājums jau uzdots");
    const list = input.candidates.map((c) => catalogModelChoice(catalog, c)).filter((c): c is CsddModelChoice => c !== null);
    const candidates = [...new Map(list.map((c) => [c.modelId, c])).values()].slice(0, 3);
    if (candidates.length < 2 || new Set(candidates.map((c) => c.makeId)).size > 1) return no("vajag 2-3 vienas markas modeļus no kataloga");
    const text = `Izvēlies CSDD modeli: ${candidates.map(csddModelText).join(", ")}. Pavadzīme NAV izveidota.`;
    const make = { id: candidates[0].makeId, name: candidates[0].make };
    return { ok: true, patch: { status: "error", errorReason: text, lastReplyText: text, modelQuestion: { make, candidates } }, text, requeued: false, notify: true };
  }

  // Tālāk viss atdod darbu rindā.
  if (ctx.newer) return no("šai numurzīmei jau ir jaunāks pieprasījums");
  if (nowMs - Date.parse(req.createdAt) > DUTY_MAX_AGE_MS) return no("pieprasījums ir par vecu");
  if (requeues(ctx.events, req.id) >= DUTY_MAX_REQUEUES) return no("mēģinājumu limits");
  const requeue = (text: string, patch: Partial<WaybillRequest> = {}, learn?: CsddModelChoice): DutyDecision => ({
    ok: true,
    patch: requeuePatch(req, nowMs, { lastReplyText: text, ...patch }),
    text,
    requeued: true,
    notify: false,
    ...(learn ? { learn } : {}),
  });
  const oldStopped = { plateBusyAtCreate: false, replaceWaybillNo: "" };

  if (input.action === "verified_absent") {
    if (!req.handoffCheckCsdd || stop) return no("nav ko pārbaudīt");
    const bad = proofProblem(input.proof, req, nowMs);
    if (bad) return no(`pierādījums neder: ${bad}`);
    return requeue("CSDD divreiz pārbaudīts: pavadzīme nebija izveidota. Mēģina vēlreiz.", input.proof.oldStopped ? oldStopped : {});
  }
  if (input.action === "verified_stop") {
    if (!req.handoffCheckCsdd) return no("nav ko pārbaudīt");
    if (!(nowMs - Date.parse(input.checkedAt) <= 15 * 60_000)) return no("lasīšana ir novecojusi");
    const old = stop ? req.stopWaybillNo : req.replaceWaybillNo;
    if (!old) return no("nav pārtraucamās pavadzīmes");
    if (!input.stopped) return requeue(`CSDD pārbaudīts: ${old} nav pārtraukta. Mēģina vēlreiz.`);
    if (stop) return no("pārtraukta: rezultātu ziņo worker");
    return requeue(`CSDD pārbaudīts: ${old} ir pārtraukta. Izraksta jauno.`, oldStopped);
  }
  if (req.handoffCheckCsdd) return no("rezultāts CSDD nav zināms: vispirms lasīšanas pārbaude");
  if (req.activeWaybillNo) return no("numuru aizņem cita pavadzīme: izlemj pieprasītājs");

  if (input.action === "retry") {
    if (req.status !== "error") return no("nav kļūdas");
    return requeue("Mēģina vēlreiz.");
  }
  if (stop) return no("«Pārtraukt» pieprasījumam šādas darbības nav");
  if (input.action === "from_act") {
    if (req.tradeAct) return no("jau ir akta pavadzīme");
    if (!/^[A-HJ-NPR-Z0-9]{17}$/.test(req.vehicle.vin)) return no("nav VIN");
    if (req.address || req.routeFrom !== DEFAULT_WAYBILL_ROUTE_FROM) return no("akta pavadzīmē adresi izvēlēties nevar");
    if (req.csddRepresentative) return requeue("Auto ir pieņemts tirdzniecībā: izraksta no akta.", { tradeAct: true });
    return requeue("Auto ir pieņemts tirdzniecībā: izraksta no akta.", { tradeAct: true, representative: defaultWaybillRepresentative({ plate: req.vehicle.plate }) });
  }

  const noteText = req.noteUntrusted ? ` Piezīme: «${req.noteUntrusted}».` : "";
  const routeStandard = req.tradeAct || (req.routeFrom === (req.address ? waybillAddressText(req.address) : DEFAULT_WAYBILL_ROUTE_FROM) && req.routeTo === (req.office ? req.office.name : DEFAULT_WAYBILL_ROUTE_TO));
  if (input.action === "note_irrelevant") {
    if (!req.noteUntrusted) return no("piezīmes nav");
    if (!routeStandard) return no("vispirms jāizvēlas adrese");
    const block = noteBlocks(req.noteUntrusted, req, { catalog, address: req.address, office: req.office });
    if (block) return no(`piezīme var mainīt uzdevumu (${block})`);
    return requeue(`Piezīme pavadzīmi nemaina.${noteText}`, { noteUntrusted: "" });
  }
  if (req.tradeAct) return no("akta pavadzīmei auto un maršrutu ņem no akta");
  if (input.action === "model") {
    const choice = catalogModelChoice(catalog, input);
    if (!choice) return no("tāda modeļa katalogā nav");
    if (!modelEvidence(ctx, req, choice)) return no("modelis nav drošs: jautā pieprasītājam");
    if (!routeStandard) return no("vispirms jāizvēlas adrese");
    const block = noteBlocks(req.noteUntrusted, req, { catalog, address: req.address, office: req.office });
    if (block) return no(`piezīme var mainīt uzdevumu (${block})`);
    return requeue(`Izvēlēts CSDD modelis ${csddModelText(choice)}.${noteText}`, { csddModel: choice, noteUntrusted: "" }, choice);
  }
  if (input.action === "address") {
    if (req.address) return no("adresi jau izvēlējās pieprasītājs");
    const address = catalogAddress(catalog, input);
    const office = catalogOffice(catalog, input.officeId);
    if (!address || !office?.id) return no("adrese vai CSDD nodaļa katalogā nav atrasta");
    // Ja maršruta laukā jau ir cilvēka rakstīts teksts, noteicošais ir tas; noklusējumam skatās piezīmi.
    const own = req.routeFrom !== DEFAULT_WAYBILL_ROUTE_FROM ? req.routeFrom : "";
    const to = req.routeTo !== DEFAULT_WAYBILL_ROUTE_TO ? req.routeTo : "";
    const bad = addressProblem(catalog, own || req.noteUntrusted, address) || officeProblem(office, to, req.noteUntrusted);
    if (bad) return no(`adrese nav droša: ${bad}`);
    const block = noteBlocks(req.noteUntrusted, req, { catalog, address, office });
    if (block) return no(`piezīme var mainīt uzdevumu (${block})`);
    const text = waybillAddressText(address);
    return requeue(`Izvēlēta adrese: ${text} -> ${office.name}.${noteText}`, { address, office, routeFrom: text, routeTo: office.name, noteUntrusted: "" });
  }
  return no("nezināma darbība");
}

// ---------------------------------------------------------------- ievade no servera

const RETURN_CODES = Object.keys(RETURN_TEXT) as DutyReturnCode[];
const str = (v: unknown, max = 60) => (typeof v === "string" || typeof v === "number" ? String(v).trim().slice(0, max) : "");

/** Tikai šīs darbības eksistē. Viss cits (anulēt, pārtraukt, allow_once, akti...) - null. */
export function parseDutyAction(raw: unknown): DutyAction | null {
  const o = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  switch (o.action) {
    case "retry":
    case "note_irrelevant":
    case "from_act":
    case "remind":
      return { action: o.action };
    case "model":
      return { action: "model", makeId: str(o.makeId, 12), modelId: str(o.modelId, 12) };
    case "address":
      return { action: "address", kavId: str(o.kavId, 12), street: str(o.street, 80), houseName: str(o.houseName), houseNo: str(o.houseNo, 20), officeId: str(o.officeId, 12) || "24" };
    case "ask_model":
      return {
        action: "ask_model",
        candidates: (Array.isArray(o.candidates) ? o.candidates : []).slice(0, 3).map((c) => ({ makeId: str(c?.makeId, 12), modelId: str(c?.modelId, 12) })),
      };
    case "return":
      return RETURN_CODES.includes(o.code as DutyReturnCode) ? { action: "return", code: o.code as DutyReturnCode } : null;
    case "verified_absent": {
      const p = (o.proof && typeof o.proof === "object" ? o.proof : {}) as Record<string, unknown>;
      return {
        action: "verified_absent",
        proof: { plate: str(p.plate, 12), clickedAt: str(p.clickedAt, 40), firstAt: str(p.firstAt, 40), lastAt: str(p.lastAt, 40), checks: Number(p.checks) || 0, control: p.control === true, oldStopped: p.oldStopped === true },
      };
    }
    case "verified_stop":
      return { action: "verified_stop", stopped: o.stopped === true, checkedAt: str(o.checkedAt, 40) };
    default:
      return null;
  }
}

// ---------------------------------------------------------------- skats uzraugam

export type DutyRequestView = {
  id: string;
  kind: "create" | "stop";
  status: string;
  stage: string;
  plate: string;
  brandModel: string;
  hasVin: boolean;
  tradeAct: boolean;
  validHours: number | null;
  attempts: number;
  createdAt: string;
  updatedAt: string;
  pickedAt: string;
  stageAt: string;
  errorReason: string;
  checkCsdd: boolean;
  /** Pieprasītājam uzdots jautājums (modelis vai iela): tā nav kļūme. */
  asks: boolean;
  reminded: boolean;
  /** Šai numurzīmei jau ir jaunāks pieprasījums. */
  newer: boolean;
  /** Dežūra to jau atdeva pieprasītājam ar konkrētu darāmo. */
  returned: boolean;
  activeWaybillNo: string;
  oldWaybillNo: string;
  waybillNo: string;
  waitsStop: boolean;
  hasPdf: boolean;
  inDropbox: boolean;
  /** Rindā: vai worker to ņems; ja ne - kāpēc. */
  standard: boolean;
  reason: string;
  /** Dežūra to nedrīkst aiztikt (iemesls). */
  refusal: string;
  requeues: number;
};

export function dutyRequestView(
  req: WaybillRequest,
  ctx: { events: readonly WaybillRequestEvent[]; requesterOk: boolean; newer: boolean; standard: boolean; reason: string },
): DutyRequestView {
  return {
    id: req.id,
    kind: req.kind === "stop" ? "stop" : "create",
    status: req.status,
    stage: req.stage,
    plate: displayDealerPlate(req.vehicle.plate) || req.vehicle.plate,
    brandModel: req.vehicle.brandModel,
    hasVin: /^[A-HJ-NPR-Z0-9]{17}$/.test(req.vehicle.vin),
    tradeAct: req.tradeAct,
    validHours: req.validHours,
    attempts: req.attempts,
    createdAt: req.createdAt,
    updatedAt: req.updatedAt,
    pickedAt: req.pickedAt,
    stageAt: req.stageAt,
    errorReason: req.errorReason,
    checkCsdd: req.handoffCheckCsdd === true,
    asks: Boolean(req.modelQuestion || req.addressQuestion),
    reminded: questionReminded(ctx.events, req),
    newer: ctx.newer,
    returned: req.status === "error" && (Object.values(RETURN_TEXT) as string[]).includes(req.errorReason),
    activeWaybillNo: req.activeWaybillNo ?? "",
    oldWaybillNo: (req.kind === "stop" ? req.stopWaybillNo : req.replaceWaybillNo) ?? "",
    waybillNo: req.waybillNo,
    waitsStop: Boolean(req.waitStopId),
    hasPdf: Boolean(req.pdfUrl),
    inDropbox: Boolean(req.dropboxPath),
    standard: ctx.standard,
    reason: ctx.reason,
    refusal: req.status === "queued" || req.status === "error" ? dutyRefusal(req, ctx) : "",
    requeues: requeues(ctx.events, req.id),
  };
}

/** Kuri pieprasījumi uzraugam vispār interesē. */
export function dutyRelevant(req: WaybillRequest, nowMs: number): boolean {
  const at = Date.parse(req.updatedAt || req.createdAt);
  const age = Number.isFinite(at) ? nowMs - at : Infinity;
  if (req.status === "queued" || req.status === "in_progress") return age < 24 * 3_600_000;
  if (req.status === "error") return age < 12 * 3_600_000;
  return req.status === "issued" && req.kind !== "stop" && age < 48 * 3_600_000 && (!req.pdfUrl || !req.dropboxPath);
}
