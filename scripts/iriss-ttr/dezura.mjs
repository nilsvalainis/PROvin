#!/usr/bin/env node
// Pavadzīmju dežūras uzraugs: viens cikls (iriss-dezura.timer, ik 2 min). Bez AI; dežūraģentu modina tikai, ja pats netiek galā.
// Bez IRISS_DEZURA_LIVE=1 tikai raksta žurnālā, ko darītu. Apraksts un slēdži: README-dezura.md.
import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import loginGuardMod from "./csdd-login-guard.cjs";
import { applyAgentOutcome, applyStep, emptyState, ledgerFacts, planCycle, VPN_CTL, WORKER } from "./dezura-core.mjs";
import { createApi, files, LEDGER_DIR, lockHeld, log, readJson, takeLock, TTR_DIR, writeJson } from "./dezura-io.mjs";
import { createSpool } from "./dezura-worker.mjs";
import { createLedger } from "./waybill-scripts-core.mjs";

const run = promisify(execFile);
const UNITS = [WORKER, VPN_CTL];
const AGENT_UNIT = "iriss-dezura-agents.service";
const AGENT_STALE_MS = 10 * 60_000;

function rigaClock(ms) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Riga", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(new Date(ms))
      .map((x) => [x.type, x.value]),
  );
  return { day: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) + Number(p.minute) / 60 };
}

const systemctl = {
  async show(unit) {
    const { stdout } = await run("systemctl", ["show", unit, "-p", "ActiveState", "-p", "UnitFileState"], { timeout: 15_000 });
    const v = Object.fromEntries(stdout.trim().split("\n").map((l) => l.split("=")));
    return { enabled: v.UnitFileState === "enabled", active: ["active", "activating", "reloading"].includes(v.ActiveState) };
  },
  async restart(unit) {
    if (!UNITS.includes(unit)) throw new Error("serviss nav atļauts");
    await run("systemctl", ["reset-failed", unit], { timeout: 15_000 }).catch(() => {});
    await run("systemctl", ["restart", unit], { timeout: 150_000 });
  },
  startAgent: () => run("systemctl", ["start", "--no-block", AGENT_UNIT], { timeout: 15_000 }),
};

async function vpnStatus() {
  const res = await fetch("http://127.0.0.1:9334/status", { signal: AbortSignal.timeout(5_000) });
  if (!res.ok) throw new Error(`vpn_${res.status}`);
  return res.json();
}

/** Tikai nolasa drošinātāja failu. Uzraugs kontu nekad neatbloķē un neaptur. */
function accountStates(guard) {
  return Object.fromEntries(
    ["IRISS", "DZA"].map((name) => {
      try {
        const st = guard.read(name);
        return [name, { allowed: st.status !== "stopped", status: st.status, kind: st.kind || "" }];
      } catch {
        return [name, { allowed: false, status: "blocked", kind: "" }];
      }
    }),
  );
}

/** deps testiem; noklusējumā īstie. */
export async function runCycle(deps = {}) {
  const env = deps.env || process.env;
  const now = deps.now || (() => Date.now());
  const ctl = deps.systemctl || systemctl;
  const say = deps.log || log;
  const live = env.IRISS_DEZURA_LIVE === "1";
  const nowMs = now();
  const { day, hour } = rigaClock(nowMs);
  if (fs.existsSync(files.pause)) return say("dezura_pauze");
  const release = takeLock(files.watchLock);
  if (!release) return say("dezura_jau_strada");
  try {
    const api = deps.api || createApi({ base: env.IRISS_API_BASE, token: env.IRISS_AIVARS_API_TOKEN });
    const spool = createSpool(files.spool);
    let state = { ...emptyState(), ...(readJson(files.state) || {}) };

    const result = readJson(files.agentResult);
    if (live && result) {
      state = applyAgentOutcome(state, result, nowMs);
      fs.rmSync(files.agentResult, { force: true });
    }
    // Aģenta serviss uzdevumu nepaņēma: tas pats, kas «nav pieejams».
    const task = readJson(files.agentTask);
    if (live && task && nowMs - Date.parse(task.at) > AGENT_STALE_MS && !lockHeld(files.agentLock)) {
      fs.rmSync(files.agentTask, { force: true });
      state = applyAgentOutcome(state, { down: true, acted: false }, nowMs);
    }

    const units = Object.fromEntries(await Promise.all(UNITS.map(async (u) => [u, await ctl.show(u).catch(() => ({ enabled: false, active: false }))])));
    const server = await api.snapshot().catch((err) => {
      say("dezura_portals_neatbild", { err: err instanceof Error ? err.message : "error" });
      return null;
    });
    const ledger = fs.existsSync(LEDGER_DIR) ? createLedger(LEDGER_DIR) : null;
    const ids = (server?.requests || []).map((r) => r.id).filter((id) => /^wbr_[a-z0-9]+$/i.test(id));
    const snap = {
      nowMs,
      day,
      hour,
      units,
      vpn: await (deps.vpnStatus || vpnStatus)().catch(() => null),
      accounts: accountStates(deps.guard || loginGuardMod.createLoginGuard({ service: "dezura", log: say })),
      quietAccounts: (env.IRISS_DEZURA_QUIET_ACCOUNTS ?? "DZA").split(",").map((s) => s.trim()),
      server,
      ledger: Object.fromEntries(ids.map((id) => [id, ledger ? ledgerFacts(ledger.read(id), ledger.readStop(id), ledger.hasLock(id)) : { kind: "", unsafe: false, saved: null }])),
      verify: Object.fromEntries(ids.map((id) => [id, spool.read(id)]).filter(([, v]) => v && v.kind !== "pdf")),
      agentReady: env.IRISS_DEZURA_AGENT === "1",
      agentBusy: lockHeld(files.agentLock) || Boolean(readJson(files.agentTask)),
    };
    const plan = planCycle(snap, state);
    state = plan.state;
    if (plan.note) say("dezura_piezime", { teksts: plan.note });
    const brief = plan.steps.map((s) => ({ type: s.type, id: s.id || s.unit || "", act: s.act?.action || s.why || "" }));
    if (!live) {
      if (brief.length || plan.problems.length) say("dezura_daritu", { soli: brief, problemas: plan.problems.map((p) => p.key) });
      return plan;
    }

    const save = () => writeJson(files.state, state);
    for (const step of plan.steps) {
      let res = { ok: false, error: "" };
      if (step.type === "agent") {
        // Mēģinājumu ieraksta pirms palaišanas: avārija nevar radīt bezgalīgu cilpu.
        state = applyStep(state, step, { ok: true }, nowMs, day);
        save();
      }
      try {
        res = await execute(step, { api, ctl, spool, snap });
      } catch (err) {
        res = { ok: false, error: err instanceof Error ? err.message.slice(0, 160) : "kļūda" };
      }
      if (step.type !== "agent") state = applyStep(state, step, res, nowMs, day);
      save();
      say("dezura_solis", { type: step.type, id: step.id || step.unit || "", act: step.act?.action || "", ok: res.ok, error: res.error || "" });
    }
    save();
    if (server) await api.problems(plan.problems).catch((err) => say("dezura_problemas_nenosutitas", { err: err instanceof Error ? err.message : "error" }));
    cleanSpool(nowMs);
    return plan;
  } finally {
    release();
  }
}

async function execute(step, { api, ctl, spool, snap }) {
  if (step.type === "restart") {
    await ctl.restart(step.unit);
    return { ok: true };
  }
  if (step.type === "act") return api.act(step.id, step.expected, step.act);
  if (step.type === "verify") {
    spool.write(step.request);
    return { ok: true };
  }
  if (step.type === "digest") return api.digest(step.fixed);
  if (step.type === "agent") {
    writeJson(files.agentTask, { id: step.id, why: step.why, at: new Date(snap.nowMs).toISOString() });
    await ctl.startAgent();
    return { ok: true };
  }
  if (step.type === "pdf") {
    if (!step.needPdf) return api.pdf(step.id, step.waybillNo, "");
    const own = snap.ledger[step.id]?.saved;
    const rec = spool.read(step.id);
    const rel = own?.waybillNo === step.waybillNo && own.pdfPath ? own.pdfPath : rec?.state === "pdf_ready" && rec.waybillNo === step.waybillNo ? rec.pdfPath : "";
    const file = path.resolve(TTR_DIR, rel || "-");
    if (rel && file.startsWith(path.join(TTR_DIR, "pdf") + path.sep) && file.endsWith(".pdf") && fs.existsSync(file)) {
      return api.pdf(step.id, step.waybillNo, fs.readFileSync(file).toString("base64"));
    }
    if (!/^P\d{5,6}$/.test(step.waybillNo)) return { ok: false, error: "nav numura" };
    if (rec?.state !== "open") spool.write({ id: step.id, kind: "pdf", plate: step.plate, waybillNo: step.waybillNo, oldNo: "", state: "open", checks: [], failures: 0 });
    return { ok: true, queued: true };
  }
  return { ok: false, error: "nezināms solis" };
}

function cleanSpool(nowMs) {
  if (!fs.existsSync(files.spool)) return;
  for (const n of fs.readdirSync(files.spool)) {
    const f = path.join(files.spool, n);
    if (nowMs - fs.statSync(f).mtimeMs > 7 * 24 * 3_600_000) fs.rmSync(f, { force: true });
  }
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await runCycle().catch((err) => {
    log("dezura_kluda", { err: err instanceof Error ? err.message : "error" });
    process.exitCode = 1;
  });
}
