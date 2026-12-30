/**
 * Automātiska CSDD pavadzīmes izrakstīšana (Hetzner `iriss-waybill-worker`), divas plūsmas kā telefona formā (PR #504):
 * - "tradeAct": tirdzniecībā pieņemts auto (VIN zināms) -> akts -> "Noformēt pavadzīmi"; tikai laiks + pārstāvis;
 * - "new": jauna pavadzīme ar noklusējuma maršrutu (Tukums, Rīgas iela -> Tukuma CSDD) vai adresi un nodaļu no CSDD kataloga.
 * Laiks: jebkuras veselas stundas 1..48 (WAYBILL_VALID_MAX_HOURS, Nils 07.11: max 48 h). Drošība: numurs no saraksta un brīvs, nav cita darba ar šo numuru,
 * termiņš nav beidzies, komentārs tukšs vai pēc šablona. Viss pārējais -> cilvēks (22.12; Nils un pieprasītājs saņem paziņojumu).
 * - "stop" (22.12): poga «Pārtraukt» / «Pārrakstīt» 1. solis - CSDD «Pārtraukt» tikai lietotāja apstiprinātajai pavadzīmei.
 * «Atkārtot» automātika ņem, ja iepriekš pierādīti nekas nav izveidots (handoffCheckCsdd = nav zināms -> cilvēks).
 * Serveris nekad nepārtrauc un neanulē aktīvu pavadzīmi: aizņemts numurs vienmēr ir nestandarta.
 * Tā pati pārbaude ir worker pusē (scripts/iriss-ttr/waybill-worker-core.mjs localStandardCheck).
 * j31: B192-7 nekad nav standarta (sk. classifyWaybillForAuto) - tā ir SIA Dzintarzeme Auto (ne ĪRISS) numurzīme;
 * worker nekad nesaņem šo darbu `?scope=auto` sarakstā, vienmēr Aivaram ar roku (komentāra lauks formā).
 */

import {
  DEFAULT_WAYBILL_ROUTE_FROM,
  DEFAULT_WAYBILL_ROUTE_TO,
  WAYBILL_REPRESENTATIVES,
  WAYBILL_VALID_MAX_HOURS,
  sanitizeNoteUntrusted,
} from "@/lib/iriss-waybill-create";
import { compactDealerPlate, displayDealerPlate, type IrissDealerPlate } from "@/lib/iriss-waybill-plates";
import { waybillAddressText } from "@/lib/iriss-csdd-catalog";
import { inProgressIsStale, waybillPendingExpired, type WaybillRequest } from "@/lib/iriss-waybill-requests";

export const AUTO_WAYBILL_WORKER = "auto";
export const IRISS_WAYBILL_AUTO_ENV = "IRISS_WAYBILL_AUTO";
/**
 * Cik ilgi standarta darbu Aivars neredz (worker poll ir ~10 s); pēc tam tas ir Aivaram kā rezerve.
 * j16: 2 min - tas pats brīdis, kad UI saka "automātika darbu nesāka, nodots Aivaram" (WAYBILL_AUTO_CLAIM_TIMEOUT_MS).
 */
export const AUTO_WAYBILL_GRACE_MS = 2 * 60 * 1000;

export type AutoWaybillCompany = "iriss" | "dzintarzeme";

/** CSDD konteksts: ĪRISS (ctx1) vai Dzintarzeme Auto (ctx2). */
export const AUTO_WAYBILL_PLATES: Record<IrissDealerPlate, { company: AutoWaybillCompany; ctx: "ctx1" | "ctx2" }> = {
  "B193-7": { company: "iriss", ctx: "ctx1" },
  "B762-7": { company: "iriss", ctx: "ctx1" },
  "B192-7": { company: "dzintarzeme", ctx: "ctx2" },
};

export type AutoWaybillFlow = "tradeAct" | "new" | "stop";

export type AutoWaybillTarget = {
  plate: IrissDealerPlate;
  company: AutoWaybillCompany;
  ctx: "ctx1" | "ctx2";
  flow: AutoWaybillFlow;
  /** "Anulēt iepriekšējo un izveidot jaunu" (lietotājs apstiprināja tieši šo pavadzīmi). */
  replace?: { waybillNo: string };
};

/** Vercel slēdzis: aizņemta numura darbu ("anulēt un izveidot") dod automātikai. Noklusējumā izslēgts -> Aivars. */
export const IRISS_WAYBILL_AUTO_REPLACE_ENV = "IRISS_WAYBILL_AUTO_REPLACE";

export function autoWaybillReplaceEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env[IRISS_WAYBILL_AUTO_REPLACE_ENV]?.trim() === "1";
}

export type AutoWaybillClassification =
  | ({ standard: true } & AutoWaybillTarget)
  | { standard: false; reason: string };

function norm(s: string): string {
  return s.toLocaleLowerCase("lv").replace(/\s+/g, " ").trim();
}

/** Pārstāvja vārds bez diakritikas ("Taivo Batiņš" = "Taivo Batins" - CSDD sarakstā bez garumzīmēm). */
function normName(s: string): string {
  return norm(s.normalize("NFD").replace(/[\u0300-\u036f]/g, ""));
}

/** Komentārs der automātikai: tukšs, "Tukums" vai "<numurs> uz <šī pieprasījuma auto>". */
export function isStandardWaybillComment(comment: string, plate: string, brandModel: string): boolean {
  const c = norm(sanitizeNoteUntrusted(comment));
  if (!c || c === "tukums") return true;
  const digits = compactDealerPlate(plate).replace(/\D/g, "").slice(0, 3);
  const m = /^b?\s?(\d{3})(?:\s?-\s?7)?\s+uz\s+(.+)$/u.exec(c);
  if (!m || m[1] !== digits) return false;
  return Boolean(brandModel.trim()) && m[2] === norm(brandModel);
}

const VIN_RE = /^[A-HJ-NPR-Z0-9]{17}$/;

/** Pārstāvis atbilst numura firmai (ĪRISS - Nils Valainis, Dzintarzeme - Taivo Batins). "Cits" -> Aivars. */
export function isAllowedAutoRepresentative(plate: IrissDealerPlate, representative: string): boolean {
  const want = normName(representative);
  return Boolean(want) && WAYBILL_REPRESENTATIVES[plate].some((name) => normName(name) === want);
}

type ClassifyRequest = Pick<
  WaybillRequest,
  | "status"
  | "vehicle"
  | "routeFrom"
  | "routeTo"
  | "validHours"
  | "noteUntrusted"
  | "plateBusyAtCreate"
  | "autoDisabled"
> &
  Partial<Pick<WaybillRequest, "id" | "tradeAct" | "representative" | "validUntil" | "replaceWaybillNo" | "kind" | "stopWaybillNo" | "handoffCheckCsdd" | "address" | "office" | "csddRepresentative">>;

/** Pavadzīmju numuri firmai aug secīgi: `no` ir tā pati vai agrāk izdota pavadzīme nekā `limit`. Nederīgs numurs - nē. */
function waybillNoAtMost(no: string, limit: string): boolean {
  const num = (v: string) => Number(/^P(\d{5,6})$/.exec(v.trim().toUpperCase())?.[1] ?? NaN);
  return num(no) <= num(limit);
}

/**
 * Cits pieprasījums ar to pašu numuru jau ir darbā vai (ja CSDD/indekss to apstiprina) tikko izdots.
 * `plateBusyNow === false` (Numurs panelis Brīvs): izdotie spoki (FABLE testi, CSDD jau pārtraucis) nebloķē;
 * in_progress joprojām bloķē. Bez 4. arg vai `true` - kā līdz šim (drošais noklusējums).
 */
export function plateTakenByOtherRequest(
  requests: ReadonlyArray<Pick<WaybillRequest, "id" | "status" | "vehicle" | "validUntil" | "pickedAt"> & Partial<Pick<WaybillRequest, "waybillNo">>>,
  req: Pick<WaybillRequest, "id" | "vehicle"> & Partial<Pick<WaybillRequest, "replaceWaybillNo" | "kind">>,
  nowMs = Date.now(),
  plateBusyNow?: boolean,
): boolean {
  const plate = compactDealerPlate(req.vehicle.plate);
  const replaceNo = (req.replaceWaybillNo ?? "").trim().toUpperCase();
  return requests.some((other) => {
    if (other.id === req.id || compactDealerPlate(other.vehicle.plate) !== plate) return false;
    if (other.status === "in_progress") return !inProgressIsStale(other as WaybillRequest, nowMs);
    // «Pārtraukt» numuru neaizņem: izdotā pavadzīme ir tieši tā, ko pārtrauc.
    if (req.kind === "stop") return false;
    // j16 (Audi 23.10): lietotājs apstiprināja anulēt tieši šo izdoto pavadzīmi - tā nav "cits darbs" (citādi darbs
    // gaida līdz tās derīguma beigām). Worker CSDD pārbauda vēlreiz, ka numuru aizņem tieši šī viena pavadzīme.
    // 30.12 (B762-7): vecākas šī numura pavadzīmes, kas jau pārtrauktas, bet kuru derīguma laiks vēl nav beidzies, arī nebloķē -
    // lietotājs apstiprināja jaunāko, un worker CSDD to pārbauda vēlreiz. Jaunāka par apstiprināto joprojām bloķē.
    if (other.status === "issued" && replaceNo && waybillNoAtMost(other.waybillNo ?? "", replaceNo)) return false;
    if (other.status === "issued") {
      const until = Date.parse(other.validUntil);
      if (!(Number.isFinite(until) && until > nowMs)) return false;
      // B762-7 26.10: CSDD/index Brīvs - issued rinda ir spoks, ne reāla aizņemtība.
      if (plateBusyNow === false) return false;
      return true;
    }
    return false;
  });
}

export function classifyWaybillForAuto(
  req: ClassifyRequest,
  opts: { plateBusyNow: boolean; plateInOtherRequest?: boolean; nowMs?: number; replaceEnabled?: boolean },
): AutoWaybillClassification {
  const nowMs = opts.nowMs ?? Date.now();
  if (req.status !== "queued") return { standard: false, reason: "nav rindā" };
  if (req.handoffCheckCsdd) return { standard: false, reason: "vispirms jāpārbauda CSDD" };
  if (req.autoDisabled) return { standard: false, reason: "automātika to atdeva" };
  if (req.kind === "stop") {
    const plate = displayDealerPlate(req.vehicle.plate);
    if (!plate) return { standard: false, reason: "numurs nav sarakstā" };
    if (plate === "B192-7") return { standard: false, reason: "B192 - tikai ar roku" };
    if (!/^P\d{5,6}$/.test(req.stopWaybillNo ?? "")) return { standard: false, reason: "nav pārtraucamās pavadzīmes numura" };
    if (!opts.replaceEnabled) return { standard: false, reason: "pārtraukšana automātikai izslēgta" };
    if (opts.plateInOtherRequest) return { standard: false, reason: "numurs jau citā darbā" };
    return { standard: true, plate, ...AUTO_WAYBILL_PLATES[plate], flow: "stop" };
  }
  // Aizņemts numurs nozīmē beigt aktīvu pavadzīmi. Automātikai tikai, ja lietotājs apstiprināja tieši šo pavadzīmi
  // ("Vai tiešām anulēt iepriekšējo un izveidot jaunu?" -> Jā) un ieslēgts IRISS_WAYBILL_AUTO_REPLACE; citādi Aivars.
  const replaceNo = req.plateBusyAtCreate && /^P\d{5,6}$/.test(req.replaceWaybillNo ?? "") ? (req.replaceWaybillNo as string) : "";
  const replace = Boolean(replaceNo && opts.replaceEnabled);
  if (!replace && (req.plateBusyAtCreate || opts.plateBusyNow)) return { standard: false, reason: "numurs aizņemts" };
  if (opts.plateInOtherRequest) return { standard: false, reason: "numurs jau citā darbā" };
  const plate = displayDealerPlate(req.vehicle.plate);
  if (!plate) return { standard: false, reason: "numurs nav sarakstā" };
  // j31: B192-7 (SIA Dzintarzeme Auto, nevis ĪRISS) nekad automātiski - vienmēr Aivaram ar roku, pat ja citādi standarta.
  if (plate === "B192-7") return { standard: false, reason: "B192 - tikai ar roku" };
  if (!req.vehicle.brandModel.trim()) return { standard: false, reason: "nav auto" };
  const hours = req.validHours;
  if (hours == null || !Number.isInteger(hours) || hours < 1 || hours > WAYBILL_VALID_MAX_HOURS) {
    return { standard: false, reason: "nederīgs laiks" };
  }
  if (req.validUntil && waybillPendingExpired({ status: req.status, validUntil: req.validUntil }, nowMs)) {
    return { standard: false, reason: "termiņš beidzies" };
  }
  if (!isStandardWaybillComment(req.noteUntrusted, plate, req.vehicle.brandModel)) {
    return { standard: false, reason: "komentārs" };
  }
  // No CSDD saraksta izvēlēts pārstāvis der tikai ĪRISS numuriem (saraksts ir ĪRISS konta).
  const chosen = req.csddRepresentative;
  if (chosen && (AUTO_WAYBILL_PLATES[plate].company !== "iriss" || normName(req.representative ?? "") !== normName(chosen.name))) {
    return { standard: false, reason: "cits pārstāvis" };
  }
  if (req.tradeAct) {
    // Pieņemts auto: CSDD akts pēc VIN -> "Noformēt pavadzīmi". Maršrutu CSDD ņem no akta.
    if (!VIN_RE.test(req.vehicle.vin.trim().toUpperCase())) return { standard: false, reason: "aktam vajag VIN" };
    if (!chosen && !isAllowedAutoRepresentative(plate, req.representative ?? "")) return { standard: false, reason: "cits pārstāvis" };
    return { standard: true, plate, ...AUTO_WAYBILL_PLATES[plate], flow: "tradeAct", ...(replace ? { replace: { waybillNo: replaceNo } } : {}) };
  }
  // Jauna pavadzīme: noklusējuma maršruts (Tukums, Rīgas iela 75 -> CSDD Tukums) vai no CSDD kataloga izvēlēta adrese un nodaļa.
  // Brīva teksta adresi automātika neatmin.
  const routeFrom = req.address ? waybillAddressText(req.address) : DEFAULT_WAYBILL_ROUTE_FROM;
  const routeTo = req.office ? req.office.name : DEFAULT_WAYBILL_ROUTE_TO;
  if (req.routeFrom !== routeFrom || req.routeTo !== routeTo) {
    return { standard: false, reason: "cits maršruts" };
  }
  return { standard: true, plate, ...AUTO_WAYBILL_PLATES[plate], flow: "new", ...(replace ? { replace: { waybillNo: replaceNo } } : {}) };
}

export function autoWaybillEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env[IRISS_WAYBILL_AUTO_ENV]?.trim() === "1";
}

/** Vai Aivaram šo darbu vēl nerādīt (to ņems automātika). */
export function hiddenFromAivars(
  classification: AutoWaybillClassification,
  createdAt: string,
  nowMs: number,
  enabled: boolean,
): boolean {
  if (!enabled || !classification.standard) return false;
  const t = Date.parse(createdAt);
  return Number.isFinite(t) && nowMs - t < AUTO_WAYBILL_GRACE_MS;
}
