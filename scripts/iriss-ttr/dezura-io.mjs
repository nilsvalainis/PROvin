// Dežūras kopīgā ievade un izvade: ceļi, faili, portāla API, slēdzene. Noslēpumus nekad nedrukā.
import fs from "node:fs";
import path from "node:path";

export const TTR_DIR = process.env.IRISS_TTR_DIR || "/root/iriss-ttr";
export const DUTY_DIR = path.join(TTR_DIR, "state", "dezura");
export const LEDGER_DIR = process.env.IRISS_WAYBILL_LEDGER_DIR || path.join(TTR_DIR, "state", "waybill-jobs");
export const files = {
  state: path.join(DUTY_DIR, "state.json"),
  pause: path.join(DUTY_DIR, "PAUZE"),
  spool: process.env.IRISS_DEZURA_SPOOL_DIR || path.join(DUTY_DIR, "csdd"),
  reports: path.join(DUTY_DIR, "zinojumi"),
  watchLock: path.join(DUTY_DIR, "uzraugs.lock"),
  agentLock: path.join(DUTY_DIR, "agents.lock"),
  agentTask: path.join(DUTY_DIR, "agents-uzdevums.json"),
  agentResult: path.join(DUTY_DIR, "agents-rezultats.json"),
  agentActed: path.join(DUTY_DIR, "agents-darbiba.json"),
  agentHome: path.join(DUTY_DIR, "claude-home"),
  agentCwd: path.join(DUTY_DIR, "tukss"),
};

export const log = (msg, extra = {}) => console.log(JSON.stringify({ t: new Date().toISOString(), msg, ...extra }));

export function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return null;
  }
}

export function writeJson(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 1), { mode: 0o600 });
  fs.renameSync(tmp, file);
}

/** Viena mainīgā vērtība no KEY=VALUE faila (pārējo saturu nekur nenodod). */
export function envFileValue(file, key) {
  try {
    const line = fs.readFileSync(file, "utf8").split(/\r?\n/).find((l) => new RegExp(`^\\s*(export\\s+)?${key}\\s*=`).test(l));
    return line ? line.slice(line.indexOf("=") + 1).trim().replace(/^(['"])(.*)\1$/, "$2") : "";
  } catch {
    return "";
  }
}

/** Slēdzene ar PID: mirušu procesu slēdzeni pārņem. Atgriež atbrīvošanas funkciju vai null. */
export function takeLock(file) {
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  for (let i = 0; i < 2; i++) {
    try {
      fs.writeFileSync(file, String(process.pid), { flag: "wx", mode: 0o600 });
      return () => fs.rmSync(file, { force: true });
    } catch {
      if (lockHeld(file)) return null;
      fs.rmSync(file, { force: true });
    }
  }
  return null;
}

export function lockHeld(file) {
  let pid = 0;
  try {
    pid = Number(fs.readFileSync(file, "utf8"));
  } catch {
    return false;
  }
  if (!pid) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err?.code === "EPERM";
  }
}

export function createApi({ base, token, fetchImpl = fetch }) {
  const url = `${(base || "https://www.provin.lv").replace(/\/+$/, "")}/api/iriss/aivars/waybill-duty`;
  async function call(method, query = "", body = undefined) {
    const res = await fetchImpl(`${url}${query}`, {
      method,
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(60_000),
    });
    const data = await res.json().catch(() => ({}));
    if (res.status >= 500 || res.status === 401) throw new Error(`portals_http_${res.status}`);
    return data;
  }
  return {
    snapshot: () => call("GET"),
    async detail(id) {
      const r = await call("GET", `?id=${encodeURIComponent(id)}`);
      if (!r.request) throw new Error("pieprasījums nav atrasts");
      return r.request;
    },
    search: (q) => call("GET", `?${new URLSearchParams(q)}`),
    act: (id, expected, act) => call("POST", "", { id, expected, act }),
    pdf: (id, waybillNo, base64) => call("POST", "", { id, pdf: { waybillNo, base64 } }),
    problems: (problems) => call("POST", "", { problems }),
    digest: (digest) => call("POST", "", { digest }),
  };
}

/** Ziņojums galvenajam par to, ko jālabo kodā. Aģenta teksts ir dati: glabā failā, nevienam nesūta. */
export function saveReport(r, nowMs = Date.now()) {
  fs.mkdirSync(files.reports, { recursive: true, mode: 0o700 });
  if (fs.readdirSync(files.reports).length > 200) return;
  writeJson(path.join(files.reports, `${new Date(nowMs).toISOString().replace(/[:.]/g, "-")}-${r.code}.json`), { ...r, at: new Date(nowMs).toISOString() });
}
