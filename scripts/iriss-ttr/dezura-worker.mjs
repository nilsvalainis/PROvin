// Dežūras daļa worker procesā: TIKAI LASA CSDD, starp darbiem, tajā pašā sesijā un ar to pašu drošinātāju (testi: lib/iriss-dezura.test.ts).
// Uzraugs ieliek failu state/dezura/csdd/<jobId>.json; bez faila šis kods neko nedara. Divi darbi:
//   verify - pēc neskaidra «Saglabāt» / «Pārtraukt»: vai CSDD ir pavadzīme. «Nav» drīkst teikt tikai pēc divām lasīšanām ar 15 min atstarpi;
//   pdf    - izdotas pavadzīmes PDF vēlreiz no CSDD (GET), ja serverī faila nav.

import fs from "node:fs";
import path from "node:path";
import { closedStatus, dealerPlate, DEALER_PLATES, isActiveStatus, MAX_LOOKUPS } from "./csdd-waybills-core.mjs";
import { formatRigaDate } from "./waybill-scripts-core.mjs";
import { syncInput } from "./waybill-worker-core.mjs";

export const SECOND_CHECK_MS = 15 * 60_000;
const RETRY_MS = 5 * 60_000;
const MAX_FAILURES = 3;
const ID_RE = /^wbr_[a-z0-9]+$/i;

export function createSpool(dir) {
  const file = (id) => {
    if (!ID_RE.test(id)) throw new Error("nederīgs darba id");
    return path.join(dir, `${id}.json`);
  };
  const read = (id) => {
    try {
      return JSON.parse(fs.readFileSync(file(id), "utf8"));
    } catch {
      return null;
    }
  };
  return {
    read,
    write(rec) {
      fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
      fs.writeFileSync(`${file(rec.id)}.tmp`, JSON.stringify(rec), { mode: 0o600 });
      fs.renameSync(`${file(rec.id)}.tmp`, file(rec.id));
    },
    open() {
      if (!fs.existsSync(dir)) return [];
      return fs
        .readdirSync(dir)
        .map((n) => /^(wbr_[a-z0-9]+)\.json$/i.exec(n)?.[1])
        .filter(Boolean)
        .map(read)
        .filter((r) => r?.state === "open");
    },
  };
}

/** Kad nākamā lasīšana. */
export function nextCheckAt(rec) {
  if (rec.failedAt) return Date.parse(rec.failedAt) + RETRY_MS;
  if (rec.checks?.length) return Date.parse(rec.checks.at(-1).at) + SECOND_CHECK_MS;
  return 0;
}

/**
 * Ko viena lasīšana pierāda. read: sync.js rezultāts ar `details` (visas atvērtās kartītes).
 *   found  - tieši viena derīga pavadzīme uz šīs numurzīmes ar gaidīto derīgumu;
 *   absent - meklēšana strādā (atrada zināmu kartīti), beidzās ar neesošiem numuriem, un šai numurzīmei nav nekā līdzīga;
 *   maybe  - viss pārējais.
 */
export function judgeSave(rec, read) {
  const plate = dealerPlate(rec.plate);
  if (!read?.ok || !plate || !Array.isArray(read.details)) return { verdict: "maybe" };
  const clicked = Date.parse(rec.clickedAt);
  const want = clicked + Number(rec.validHours) * 3_600_000;
  // Bez pulksteņa laika kartītē derīgums ir dienas beigas (23:59): tad nesakritību drīkst apgalvot tikai ar dienas pielaidi.
  const dateOnly = (d) => formatRigaDate(d.validUntil, "HH:mm") === "23:59";
  const until = (d) => Date.parse(d.validUntil);
  const near = (d) => !Number.isFinite(until(d)) || Math.abs(until(d) - want) <= (dateOnly(d) ? 26 : 2) * 3_600_000;
  const close = (d) => Number.isFinite(until(d)) && near(d);
  const mine = read.details.filter((d) => !d.plate || dealerPlate(d.plate) === plate).filter((d) => d.waybillNo !== rec.oldNo);
  const active = mine.filter((d) => isActiveStatus(d.status));
  if (active.length === 1 && dealerPlate(active[0].plate) === plate && close(active[0])) return { verdict: "found", waybillNo: active[0].waybillNo };
  if (active.length || mine.some(near)) return { verdict: "maybe" };
  const finished = read.checked < MAX_LOOKUPS;
  return read.details.length > 0 && finished ? { verdict: "absent" } : { verdict: "maybe" };
}

export function judgeStop(rec, read) {
  const card = read?.ok ? (read.details || []).find((d) => d.waybillNo === rec.oldNo && dealerPlate(d.plate) === dealerPlate(rec.plate)) : null;
  if (!card) return { verdict: "maybe" };
  if (closedStatus(card.status)) return { verdict: "stop_closed" };
  return isActiveStatus(card.status) ? { verdict: "stop_active" } : { verdict: "maybe" };
}

/**
 * Viens spool darbs (ne vairāk kā viens reizē). deps: { spool, journal, api, runScript, fetchPdf, readPdfBase64, accountBlocked,
 * vpnStatus, vpnLease, vpnRelease, now, log }. Atgriež iznākumu vai "".
 */
export async function runDutySpool(deps) {
  const rec = deps.spool.open().find((r) => deps.now() >= nextCheckAt(r));
  if (!rec) return "";
  const plate = dealerPlate(rec.plate);
  const ctx = DEALER_PLATES[plate];
  if (!ctx || (rec.oldNo && !/^P\d{5,6}$/.test(rec.oldNo)) || rec.oldNo === "P00746") return end({ ...rec, state: "human" }, "nederīgs");
  // Apturēts konts vai cilvēks VPN: nepieslēdzas, gaida.
  if (deps.accountBlocked(ctx)) return "";
  const vpn = await deps.vpnStatus().catch(() => null);
  if (!vpn || vpn.blockedForWaybill || vpn.blocked || Number(vpn.startFailures) > 0) return "";
  const at = () => new Date(deps.now()).toISOString();

  function end(next, outcome) {
    deps.spool.write(next);
    deps.log("dezura_csdd", { id: next.id, outcome, state: next.state });
    return outcome;
  }
  const fail = (err) => {
    const failures = (rec.failures || 0) + 1;
    deps.log("dezura_csdd_failed", { id: rec.id, err: err instanceof Error ? err.message.slice(0, 120) : "error" });
    return end({ ...rec, failures, failedAt: at(), state: failures >= MAX_FAILURES ? "human" : "open" }, "failed");
  };

  try {
    await deps.vpnLease();
    if (rec.kind === "pdf") {
      const pdfPath = await deps.fetchPdf({ ctx, plate, waybillNo: rec.waybillNo, name: `${rec.id}-${rec.waybillNo}` });
      return pdfPath ? end({ ...rec, state: "pdf_ready", pdfPath }, "pdf_ready") : fail(new Error("PDF nav atrasts"));
    }
    const read = await deps.runScript("sync", syncInput(ctx, rec.oldNo ? [rec.oldNo] : []));
    if (!read?.ok) return fail(new Error(read?.error || "nav nolasīts"));
    let { verdict, waybillNo = "" } = rec.kind === "stop" ? judgeStop(rec, read) : judgeSave(rec, read);
    // Pa to laiku šai numurzīmei rakstīja cits darbs: atrastā pavadzīme var būt viņa, un «nav» vairs neko nenozīmē.
    if (rec.kind === "save" && deps.journal.recentSameplate(rec.id, plate)) verdict = "maybe";
    if (verdict === "maybe") return end({ ...rec, state: "human" }, "maybe");
    const checks = [...(rec.checks || []), { at: at(), verdict }];
    const next = { ...rec, checks, failedAt: "", failures: 0 };

    if (verdict === "found") {
      deps.journal.markSaved(rec.id, { waybillNo, pdfPath: "" });
      const pdfPath = await deps.fetchPdf({ ctx, plate, waybillNo, name: `${rec.id}-${waybillNo}` }).catch(() => "");
      if (pdfPath) deps.journal.markSaved(rec.id, { waybillNo, pdfPath });
      const body = { ok: true, waybillNo, pdfPath, by: "auto" };
      // Rezultāts vispirms diskā: ja portāls neatbild, to nosūta recoverJobs.
      deps.journal.setJobResult(rec.id, body);
      return end({ ...next, state: "issued", waybillNo }, "issued");
    }
    if (verdict === "absent") {
      if (checks.length < 2) return end(next, "absent_1");
      // Divreiz pierādīts: šis darbs drīkst «Saglabāt» vēlreiz (worker pirms tam numuru pārbauda no jauna).
      deps.journal.abortSave(rec.id, "CSDD divreiz pārbaudīts: pavadzīmes nav", { provenNotCreated: true });
      return end({ ...next, state: "absent" }, "absent");
    }
    // «Pārtraukt»: kartīte pasaka droši.
    const stopped = verdict === "stop_closed";
    deps.journal.writeStop(rec.id, { waybillNo: rec.oldNo, plate, started: stopped, ...(stopped ? { done: true } : {}) });
    if (stopped && rec.stopOnly) {
      deps.journal.setJobResult(rec.id, { ok: true, waybillNo: rec.oldNo, by: "auto" });
      return end({ ...next, state: "issued", waybillNo: rec.oldNo }, "issued");
    }
    return end({ ...next, state: verdict }, verdict);
  } catch (err) {
    return fail(err);
  } finally {
    await deps.vpnRelease().catch(() => {});
  }
}

/** PDF tikai lasot: kartīte pēc numura uz pareizās numurzīmes, tad GET. Saglabāt un «Pārtraukt» solī "sync" nav iespējami. */
export function createPdfFetcher(pool) {
  return async ({ ctx, plate, waybillNo, name }) => {
    const driver = await pool.driverFor(ctx, "sync");
    try {
      await driver.open({ jobId: `pdf-${name}`, plate, ctx, flow: "new", brandModel: "-", representative: "" });
      const card = await driver.lookupWaybill(waybillNo);
      if (!card || card.waybillNo !== waybillNo || dealerPlate(card.plate) !== plate || !card.lapvId) return "";
      return await driver.downloadPdf(name);
    } finally {
      await driver.close({ keepPage: true }).catch(() => {});
      pool.release(ctx);
    }
  };
}
