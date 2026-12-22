#!/usr/bin/env node
// TIKAI LASA: CSDD markas, modeļi, CSDD nodaļas, tirdzniecības vietas, pārstāvji un adrešu koka daļa -> state/csdd-catalog.json.
// Viena pieslēgšanās caur drošinātāju (tikai ar --login), pēc tam to pašu sesiju var turpināt no diska bez jaunas pieslēgšanās.
// Atļautās darbības: tukšas formas atvēršana, modeļu saraksts, adrešu koka GET (waybill-adapter.cjs ALLOWED_EX). Saglabāt un
// «Pārtraukt» šajā solī nav iespējami (draivera solis "sync").
//
//   node csdd-catalog-read.mjs                       tikai plāns un aplēse, nekur nepieslēdzas
//   node csdd-catalog-read.mjs --live --login        lasa (palaišana tikai ar Nila vai galvenā ziņu, kad rindā nav darbu)
//   node csdd-catalog-read.mjs --live                turpina iepriekšējo sesiju; ja tā beigusies - apstājas
//   node csdd-catalog-read.mjs --push                nosūta jau nolasīto portālam (CSDD neaiztiek)
//   --seed=<csdd-ttr-saraksti.json>  pirmajā reizē: sāk no jau nolasītā (5493 markas, 19 marku modeļi, nodaļas)
//   --makes=common|all|none (common)  --places  --streets=TUKUMS,RĪGA  --max=150
// Env no /etc/iriss-ttr/env (systemd-run -p EnvironmentFile=...), vērtības netiek drukātas.

import fs from "node:fs";
import path from "node:path";
import { buildCatalog, DEFAULT_MAX_REQUESTS, emptyCatalogState, estimatePlan, HARD_MAX_REQUESTS, runCatalogRead, seedCatalogState } from "./csdd-catalog-core.mjs";
import loginGuardMod from "./csdd-login-guard.cjs";
import { createPlaywrightDriver } from "./waybill-driver.mjs";
import { createLedger } from "./waybill-scripts-core.mjs";

const args = process.argv.slice(2);
const has = (n) => args.includes(`--${n}`);
const val = (n, d) => args.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3) ?? d;
const TTR_DIR = process.env.IRISS_TTR_DIR || "/root/iriss-ttr";
const STATE_DIR = path.join(TTR_DIR, "state");
const STATE_FILE = path.join(STATE_DIR, "csdd-catalog.json");
const SESSION_FILE = path.join(STATE_DIR, "csdd-catalog-session.json");
const VPN_CTL = "http://127.0.0.1:9334";
const LEASE_EVERY_MS = 120_000;
const log = (msg, extra = {}) => console.log(JSON.stringify({ t: new Date().toISOString(), msg, ...extra }));

const makes = val("makes", "common");
if (!["common", "all", "none"].includes(makes)) throw new Error("--makes=common|all|none");
const plan = { makes, places: has("places"), streets: val("streets", "").split(",").map((s) => s.trim()).filter(Boolean) };
const maxRequests = Math.min(Number(val("max", DEFAULT_MAX_REQUESTS)) || DEFAULT_MAX_REQUESTS, HARD_MAX_REQUESTS);

/** Diskā sāktais; pirmajā reizē ar --seed - jau nolasītie saraksti. */
function readState() {
  if (fs.existsSync(STATE_FILE)) return JSON.parse(fs.readFileSync(STATE_FILE, "utf8"));
  const seed = val("seed", "");
  return seed ? seedCatalogState(JSON.parse(fs.readFileSync(seed, "utf8"))) : emptyCatalogState();
}
const saveState = (s) => {
  fs.writeFileSync(`${STATE_FILE}.tmp`, JSON.stringify(s), { mode: 0o600 });
  fs.renameSync(`${STATE_FILE}.tmp`, STATE_FILE);
};

/** Bez purpose "waybill": ja VPN lieto cilvēks, katalogs pagaida (409). */
async function vpn(p) {
  const res = await fetch(`${VPN_CTL}${p}`, {
    method: "POST",
    signal: AbortSignal.timeout(45_000),
  });
  if (!res.ok) throw new Error(res.status === 409 ? "VPN lieto cilvēks" : `vpn_${res.status}`);
  return res.json().catch(() => ({}));
}

async function push(state) {
  const base = (process.env.IRISS_API_BASE || "https://www.provin.lv").replace(/\/+$/, "");
  const res = await fetch(`${base}/api/iriss/aivars/csdd-catalog`, {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.IRISS_AIVARS_API_TOKEN || ""}`, "Content-Type": "application/json" },
    body: JSON.stringify(buildCatalog(state)),
    signal: AbortSignal.timeout(60_000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`portāls ${res.status} ${data.error || ""}`.trim());
  log("catalog_pushed", data);
}

async function live(state) {
  const guard = loginGuardMod.createLoginGuard({ service: "csdd-catalog-read", log });
  guard.assertAllowed("IRISS");
  const login = has("login");
  if (!login && !fs.existsSync(SESSION_FILE)) throw new Error("nav saglabātas sesijas - pirmajai reizei vajag --login");
  // Darbs rindā ir svarīgāks: tas pats CSDD konts, tāpēc paralēli nelasa.
  const journal = createLedger(path.join(STATE_DIR, "waybill-jobs"));
  const jobRunning = () => (journal.openJobs().length ? "worker pilda pavadzīmes darbu - turpini vēlāk" : "");
  if (jobRunning()) throw new Error(jobRunning());

  await vpn("/lease");
  let leasedAt = Date.now();
  const driver = await createPlaywrightDriver("sync", { ttrDir: TTR_DIR, env: process.env, log, noLogin: !login, storageState: login ? "" : SESSION_FILE });
  try {
    await driver.open({ jobId: "catalog", plate: "B193-7", ctx: 1, flow: "new", brandModel: "-", representative: "" });
    if (login) state.logins += 1;
    await driver.saveSession(SESSION_FILE);
    const res = await runCatalogRead({
      reader: driver,
      state,
      plan,
      save: saveState,
      maxRequests,
      sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
      log,
      shouldStop: async () => {
        if (jobRunning()) return jobRunning();
        if (Date.now() - leasedAt > LEASE_EVERY_MS) {
          await vpn("/lease");
          leasedAt = Date.now();
        }
        return "";
      },
    });
    if (res.done) fs.rmSync(SESSION_FILE, { force: true });
    log("catalog_done", { ...res, totalRequests: state.requests, makes: state.lists?.makes.length || 0, makesRead: Object.keys(state.models).length, addresses: Object.keys(state.nodes).length });
    if (!res.done) process.exitCode = 1;
  } finally {
    await driver.close({ keepPage: false }).catch(() => {});
    // Ja tikmēr sācies pavadzīmes darbs, VPN vajag tam: /release saīsinātu arī tā lease (VPN atslēdz worker vai idle).
    if (!jobRunning()) await vpn("/release").catch((e) => log("vpn_release_failed", { err: e instanceof Error ? e.message : "error" }));
  }
}

try {
  const state = readState();
  if (has("live")) await live(state);
  else if (has("push")) await push(state);
  else log("plan", { plan, maxRequests, estimate: estimatePlan(plan, state), read: { makes: Object.keys(state.models).length, addresses: Object.keys(state.nodes).length } });
} catch (err) {
  log("catalog_failed", { err: err instanceof Error ? err.message : String(err) });
  process.exitCode = 1;
}
