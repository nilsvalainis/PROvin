/* eslint-disable @typescript-eslint/no-require-imports -- CommonJS: lieto gan waybill-adapter.cjs, gan csdd-registrs (ESM) */
// CSDD TTR pieslēgšanās drošinātājs - VIENS abiem servisiem (iriss-waybill-worker un csdd-registrs), atsevišķi katram kontam.
// Incidents 19.-22.12.2026: serveris ar veco paroli pieslēdzās 20-31 reizi dienā un bloķēja kontus.
//
// Stāvoklis: <CSDD_LOGIN_GUARD_DIR, nokl. /var/lib/csdd-login-guard>/<IRISS|DZA>.json (root 600):
//   ok         - pēdējā pieslēgšanās izdevās, drīkst pieslēgties;
//   once       - cilvēks atļāva VIENU mēģinājumu (csdd-login-ctl.mjs allow-once);
//   attempting - mēģinājums sākts (ierakstīts diskā PIRMS formas nosūtīšanas);
//   stopped    - apturēts. Pats nekad neatsākas: ne pēc laika, ne pēc restarta, ne pēc paroles faila maiņas.
// Fail-closed: faila nav / bojāts / nenolasāms / nevar ierakstīt -> forma netiek nosūtīta.
// Jebkas, kas pēc nosūtīšanas nav skaidri izdevusies pieslēgšanās -> stopped.
// Žurnālā nekad nav lietotājvārda, paroles vai lauku vērtību (sanitizePageText). Testi: lib/csdd-login-guard.test.ts.

const { randomUUID } = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const DEFAULT_GUARD_DIR = "/var/lib/csdd-login-guard";
const DEFAULT_CREDENTIALS_DIR = "/etc/iriss-ttr";
const DEFAULT_TTR_DIR = "/root/iriss-ttr";
/** Pēc šī laika nepabeigts mēģinājums ir neskaidrs arī tad, ja process vēl dzīvs (soļa timeout ir 180 s). */
const ATTEMPT_MAX_MS = 10 * 60_000;
const LOCK_WAIT_MS = 2_000;

/** Konti. file - vienīgais ieteicamais piekļuves avots (CSDD_CREDENTIALS_DIR); legacy - vecās vietas IRISS_TTR_DIR. */
const ACCOUNTS = Object.freeze({
  IRISS: Object.freeze({ name: "ĪRISS", ctx: 1, envVar: "CSDD_TTR_ENV_FILE", file: "csdd-iriss.env", legacy: [".env", "creds"] }),
  DZA: Object.freeze({ name: "DZINTARZEME AUTO", ctx: 2, envVar: "CSDD_TTR_ENV_FILE_DZA", file: "csdd-dza.env", legacy: ["creds-autoapkope-dza"] }),
});

const KIND_TEXT = Object.freeze({
  rejected: "CSDD noraidīja pieslēgšanos",
  password_expired: "Beigusies CSDD parole. Nomaini to my.csdd.gov.lv",
  password_change: "CSDD prasa paroles maiņu",
  unexpected_page: "pēc pieslēgšanās atvērās neparedzēta lapa",
  unclear: "pieslēgšanās rezultāts nav zināms",
  manual: "apturēts ar roku",
});

/** Pieslēgties nedrīkst. code: "csdd_login_stopped" (vajag cilvēku) vai "csdd_login_busy" (cits mēģinājums notiek). */
class CsddLoginError extends Error {
  constructor(code, account, message) {
    super(message);
    this.name = "CsddLoginError";
    this.code = code;
    this.account = account;
  }
}

function accountOf(account) {
  const a = Object.prototype.hasOwnProperty.call(ACCOUNTS, account) ? ACCOUNTS[account] : null;
  if (!a) throw new Error(`nezināms CSDD konts: ${String(account).slice(0, 20)}`);
  return a;
}

/** Pavadzīmju ctx (1, 2, "ctx1", "ctx2") -> konts. */
function accountForCtx(ctx) {
  const n = Number(String(ctx == null ? "" : ctx).replace(/^ctx/i, ""));
  const hit = Object.keys(ACCOUNTS).find((k) => ACCOUNTS[k].ctx === n);
  if (!hit) throw new Error("ctx nederīgs");
  return hit;
}

function rigaTime(iso) {
  const ms = Date.parse(iso || "");
  if (!Number.isFinite(ms)) return "";
  return new Intl.DateTimeFormat("lv-LV", { timeZone: "Europe/Riga", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(ms));
}

/** Procesa sākuma laiks (/proc), lai pēc PID atkārtotas izmantošanas svešu procesu neuzskatītu par savējo. */
function processStart(pid) {
  try {
    const stat = fs.readFileSync(`/proc/${pid}/stat`, "utf8");
    return stat.slice(stat.lastIndexOf(")") + 2).split(" ")[19] || "";
  } catch {
    return "";
  }
}

function processAlive(pid, start) {
  try {
    process.kill(pid, 0);
  } catch (err) {
    if (!err || err.code !== "EPERM") return false;
  }
  return !start || processStart(pid) === start;
}

function sleepSync(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

/** Raksta tā, lai pēc avārijas diskā ir vai nu vecais, vai jaunais pilnais saturs (fsync failam un mapei). */
function writeDurable(file, data) {
  const tmp = `${file}.${process.pid}.tmp`;
  const fd = fs.openSync(tmp, "w", 0o600);
  try {
    fs.writeFileSync(fd, `${JSON.stringify(data, null, 2)}\n`);
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  fs.renameSync(tmp, file);
  const dfd = fs.openSync(path.dirname(file), "r");
  try {
    fs.fsyncSync(dfd);
  } finally {
    fs.closeSync(dfd);
  }
}

function validState(raw, account) {
  if (!raw || typeof raw !== "object" || raw.version !== 1 || raw.account !== account) return false;
  if (!["ok", "once", "attempting", "stopped"].includes(raw.status)) return false;
  if (raw.status !== "attempting") return true;
  const a = raw.attempt;
  return Boolean(a && typeof a.id === "string" && a.id && Number.isInteger(a.pid) && Number.isFinite(Date.parse(a.at)));
}

/**
 * @param {{ env?: Record<string, string | undefined>, service?: string, log?: (msg: string, extra?: object) => void, now?: () => number }} opts
 */
function createLoginGuard({ env = process.env, service = "", log = () => {}, now = () => Date.now() } = {}) {
  const dir = env.CSDD_LOGIN_GUARD_DIR || DEFAULT_GUARD_DIR;
  const fileOf = (account) => path.join(dir, `${account}.json`);
  const lockOf = (account) => path.join(dir, `${account}.lock`);
  const iso = () => new Date(now()).toISOString();

  const blockedState = (account, why) =>
    new CsddLoginError("csdd_login_stopped", account, `CSDD konts ${accountOf(account).name} apturēts: ${why}. Vajag manuālu atļauju serverī.`);

  /** Nolasa un pārbauda stāvokli; jebkura problēma -> kļūda (pieslēgšanās nenotiek). */
  function read(account) {
    accountOf(account);
    let text;
    try {
      text = fs.readFileSync(fileOf(account), "utf8");
    } catch (err) {
      throw blockedState(account, err && err.code === "ENOENT" ? "nav drošinātāja stāvokļa" : "drošinātāja stāvoklis nav nolasāms");
    }
    let raw = null;
    try {
      raw = JSON.parse(text);
    } catch {
      // bojāts JSON - zemāk
    }
    if (!validState(raw, account)) throw blockedState(account, "drošinātāja stāvoklis ir bojāts");
    return raw;
  }

  /** Īsa kritiskā sekcija starp procesiem. Avārijā palicis lock bloķē (fail-closed), līdz cilvēks dod allow-once. */
  function withLock(account, fn) {
    const lock = lockOf(account);
    const until = Date.now() + LOCK_WAIT_MS;
    for (;;) {
      try {
        fs.writeFileSync(lock, JSON.stringify({ pid: process.pid, start: processStart(process.pid) }), { flag: "wx", mode: 0o600 });
        break;
      } catch (err) {
        if (!err || err.code !== "EEXIST") throw blockedState(account, "drošinātāja stāvokli nevar ierakstīt");
        if (Date.now() >= until) throw blockedState(account, "drošinātāja stāvoklis ir aizslēgts");
        sleepSync(25);
      }
    }
    try {
      return fn();
    } finally {
      fs.rmSync(lock, { force: true });
    }
  }

  function write(account, data) {
    try {
      writeDurable(fileOf(account), { version: 1, account, ...data });
    } catch {
      throw blockedState(account, "drošinātāja stāvokli nevar ierakstīt");
    }
  }

  /** Pāreja uz stopped. Paziņojums žurnālā tieši vienreiz - tikai pārejas brīdī. */
  function writeStopped(account, { kind, pageText = "", attempt = null }) {
    const rec = { status: "stopped", kind, at: iso(), service: (attempt && attempt.service) || service, attemptAt: attempt ? attempt.at : "", pageText };
    write(account, rec);
    log("csdd_konts_apturets", {
      konts: account,
      iemesls: KIND_TEXT[kind],
      veids: kind,
      csddTeksts: pageText,
      serviss: rec.service,
      atsaksana: `csdd-login-ctl.mjs allow-once ${account} (README: droša atsākšana)`,
    });
    return rec;
  }

  function stoppedError(account, st) {
    const when = rigaTime(st.at);
    return blockedState(account, `${KIND_TEXT[st.kind] || "iemesls nav zināms"}${when ? ` (${when})` : ""}`);
  }

  const attemptRunning = (st) =>
    now() - Date.parse(st.attempt.at) < ATTEMPT_MAX_MS && processAlive(st.attempt.pid, st.attempt.start);

  /** Nepabeigts mēģinājums, kura process vairs nav (avārija, restarts, kill) -> neskaidrs, apturēts. */
  function settleAbandoned(account) {
    return withLock(account, () => {
      const st = read(account);
      if (st.status !== "attempting" || attemptRunning(st)) return st;
      return writeStopped(account, { kind: "unclear", attempt: st.attempt });
    });
  }

  /** Vai kontam drīkst pieslēgties. Nemet kļūdu: { allowed, status, message }. Notiekošs cits mēģinājums nav aizliegums. */
  function check(account) {
    try {
      let st = read(account);
      if (st.status === "attempting" && !attemptRunning(st)) st = settleAbandoned(account);
      if (st.status === "stopped") return { allowed: false, status: "stopped", kind: st.kind, message: stoppedError(account, st).message };
      return { allowed: true, status: st.status, message: "" };
    } catch (err) {
      return { allowed: false, status: "blocked", message: err instanceof Error ? err.message : "CSDD konts apturēts" };
    }
  }

  /** Met kļūdu, ja kontam pieslēgties nedrīkst (pirms VPN / pārlūka). */
  function assertAllowed(account) {
    const c = check(account);
    if (!c.allowed) throw new CsddLoginError("csdd_login_stopped", account, c.message);
  }

  /** Aizņem mēģinājumu un ieraksta to diskā. Jāsauc tieši PIRMS formas nosūtīšanas. Atgriež mēģinājuma id. */
  function begin(account) {
    if (check(account).status === "attempting") {
      throw new CsddLoginError("csdd_login_busy", account, `CSDD konts ${accountOf(account).name}: šobrīd notiek cita pieslēgšanās, mēģini vēlreiz`);
    }
    return withLock(account, () => {
      const st = read(account);
      if (st.status === "stopped") throw stoppedError(account, st);
      if (st.status === "attempting") {
        throw new CsddLoginError("csdd_login_busy", account, `CSDD konts ${accountOf(account).name}: šobrīd notiek cita pieslēgšanās, mēģini vēlreiz`);
      }
      const attempt = { id: randomUUID(), service, pid: process.pid, start: processStart(process.pid), at: iso() };
      write(account, { status: "attempting", attempt });
      return attempt.id;
    });
  }

  /** Sava mēģinājuma rezultāts: "ok" vai apturēšanas veids. Ja stāvokli tikmēr mainīja cits, to nepārraksta. */
  function finish(account, attemptId, kind, pageText = "") {
    return withLock(account, () => {
      const st = read(account);
      if (st.status !== "attempting" || st.attempt.id !== attemptId) {
        if (st.status === "stopped") throw stoppedError(account, st);
        throw blockedState(account, "mēģinājuma stāvokli mainīja cits process");
      }
      if (kind === "ok") return write(account, { status: "ok", at: iso(), service });
      throw stoppedError(account, writeStopped(account, { kind, pageText, attempt: st.attempt }));
    });
  }

  /** Pieslēgšanās jau pieņemta, bet CSDD sadaļas vietā raksta, ka parole beigusies: aptur kontu un met kļūdu. */
  function stopExpired(account, pageText) {
    return withLock(account, () => {
      const st = read(account);
      if (st.status === "stopped") throw stoppedError(account, st);
      throw stoppedError(account, writeStopped(account, { kind: "password_expired", pageText }));
    });
  }

  /**
   * TIKAI cilvēka lēmums: csdd-login-ctl.mjs vai Nila spiediens portālā (vienreizēja atļauja, csdd-portal-job.mjs).
   * Atļauj tieši vienu mēģinājumu vienam kontam.
   */
  function allowOnce(account) {
    accountOf(account);
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    fs.chmodSync(dir, 0o700);
    clearDeadLock(account);
    return withLock(account, () => {
      let st = null;
      try {
        st = read(account);
      } catch {
        // nav vai bojāts: tieši šī komanda to izveido no jauna
      }
      if (st && st.status === "attempting" && attemptRunning(st)) throw new Error(`${account}: šobrīd notiek pieslēgšanās, pagaidi`);
      write(account, { status: "once", at: iso() });
    });
  }

  /** Atļautais mēģinājums netika izmantots (piem. VPN): atjauno tieši iepriekšējo apturēšanu, lai to neizlieto cits darbs. */
  function revokeOnce(account, previous) {
    return withLock(account, () => {
      if (read(account).status !== "once") return false;
      if (!validState(previous, account) || previous.status !== "stopped") writeStopped(account, { kind: "manual" });
      else write(account, previous);
      return true;
    });
  }

  function clearDeadLock(account) {
    let holder = null;
    try {
      holder = JSON.parse(fs.readFileSync(lockOf(account), "utf8"));
    } catch (err) {
      if (err && err.code === "ENOENT") return;
    }
    if (holder && Number.isInteger(holder.pid) && processAlive(holder.pid, holder.start)) return;
    fs.rmSync(lockOf(account), { force: true });
  }

  /** Cilvēka komanda: apturēt kontu uzreiz. */
  function stop(account) {
    accountOf(account);
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    return withLock(account, () => writeStopped(account, { kind: "manual" }));
  }

  return { dir, read, check, assertAllowed, begin, finish, stopExpired, allowOnce, revokeOnce, stop };
}

// ---------------------------------------------------------------- piekļuves avots

/** KEY=VALUE fails (userVar/passVar) vai divu rindu formāts (1. rinda lietotājs, 2. parole). Vērtības netiek logotas. */
function readCredentialFile(file, userVar = "CSDD_USER", passVar = "CSDD_PASS") {
  if (!file || !fs.existsSync(file)) return null;
  const text = fs.readFileSync(file, "utf8");
  const kv = {};
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (m) kv[m[1]] = m[2].replace(/^(['"])(.*)\1$/, "$2");
  }
  if (kv[userVar] && kv[passVar]) return { user: kv[userVar], pass: kv[passVar] };
  const lines = text.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
  if (lines.length >= 2 && !lines[0].includes("=")) return { user: lines[0], pass: lines[1] };
  return null;
}

/**
 * Viens piekļuves fails kontam ABIEM servisiem. Secība: CSDD_TTR_ENV_FILE[_DZA] (ja iestatīts, tikai tas) ->
 * <CSDD_CREDENTIALS_DIR, nokl. /etc/iriss-ttr>/csdd-iriss.env|csdd-dza.env -> vecās vietas IRISS_TTR_DIR (atpakaļsaderībai).
 * Atgriež ceļu (arī ja faila nav - tad lasīšana dod null) un vecās kopijas, kas vēl ir diskā.
 */
function credentialSource(account, env = process.env, ttrDir = "") {
  const a = accountOf(account);
  const canonical = path.join(env.CSDD_CREDENTIALS_DIR || DEFAULT_CREDENTIALS_DIR, a.file);
  const legacy = a.legacy.map((f) => path.join(ttrDir || env.IRISS_TTR_DIR || DEFAULT_TTR_DIR, f)).filter((f) => fs.existsSync(f));
  const file = env[a.envVar] || (fs.existsSync(canonical) ? canonical : legacy[0] || canonical);
  const others = [canonical, ...legacy].filter((f) => f !== file && fs.existsSync(f));
  return { file, envVar: a.envVar, others };
}

// ---------------------------------------------------------------- CSDD lapas nolasīšana

/** Izpilda PĀRLŪKĀ (page.evaluate). CSDD kļūdas ir #err (main.js show_err / doAnswer), saturs #p1, izvēlne #menu. */
/* global document */
function readLoginPageInBrowser() {
  const text = (el) => (el ? String(el.innerText || "") : "");
  const p1 = document.getElementById("p1");
  const visible = (el) => Boolean(el.offsetWidth || el.offsetHeight || el.getClientRects().length);
  const fields = [...document.querySelectorAll("input, textarea")];
  return {
    userField: Boolean(document.getElementById("vards")),
    companyChoice: Boolean(document.querySelector("select[name=kiest_id]")),
    passwordFields: fields.filter((e) => e.type === "password" && visible(e)).length,
    formInContent: Boolean(p1 && p1.querySelector("form")),
    err: text(document.getElementById("err")),
    p1: text(p1 || document.body),
    menu: text(document.getElementById("menu")),
    values: fields.map((e) => String(e.value || "")).filter((v) => v.length >= 3),
  };
}

const AUTHORIZED_RE = /autorizācijas process ir izpildīts/i;
const LOGOUT_RE = /beigt darbu/i;
const CONNECTION_RE = /traucēti sakari|serveris šobrīd nav pieejams|pieprasījums tika pārtraukts/i;
/**
 * «Beidzies Jūsu tekošās paroles maksimālais izmantošanas termiņš! ... dodieties uz portālu my.csdd.gov.lv» (DZA, 18.12.2026).
 * CSDD to var parādīt arī PĒC pieņemtas paroles, sadaļas vietā, tāpēc to skata pirms «izdevās».
 */
const PASSWORD_EXPIRED_RE = /(?:beidzies|beigusies|beidzās)[^.!?]{0,40}parol[^.!?]{0,60}termiņ/i;
const PASSWORD_CHANGE_RE =
  /parol\S*\s+(?:ir\s+|obligāti\s+)?(?:jāmaina|jānomaina|derīgum\S*|termiņ\S*|novecoj\S*)|(?:jāmaina|jānomaina|nomainiet|nomainīt|mainiet)\s+(?:\S+\s+)?parol|(?:beidzies|beidzās)\s+(?:\S+\s+)?parol|jaun[āaou]\S*\s+parol/i;

const lines = (s) => String(s || "").split(/\r?\n/).map((l) => l.trim().replace(/\t+/g, ": ").replace(/\s+/g, " ")).filter(Boolean);

/** Redzamais teksts, kas radās pēc nosūtīšanas: #err + #p1 rindas, kuru pirms tam nebija. */
function newPageText(before, after) {
  const old = new Set([...lines(before && before.err), ...lines(before && before.p1)]);
  return [...lines(after.err), ...lines(after.p1).filter((l) => !old.has(l))].join(" | ");
}

const passwordExpired = (page) => PASSWORD_EXPIRED_RE.test([page.err, page.p1].map((s) => String(s || "").replace(/\s+/g, " ")).join(" | "));

/** Pēc nosūtīšanas: "ok" | "password_expired" | "rejected" | "password_change" | "unexpected_page" | "unclear". */
function classifyLogin(before, after) {
  const fresh = newPageText(before, after);
  if (passwordExpired({ err: "", p1: fresh })) return "password_expired";
  if (after.userField) {
    if (CONNECTION_RE.test(fresh)) return "unclear";
    return PASSWORD_CHANGE_RE.test(fresh) ? "password_change" : "rejected";
  }
  if (after.passwordFields > 0) return "password_change";
  if (after.companyChoice || AUTHORIZED_RE.test(after.p1) || (LOGOUT_RE.test(after.menu) && !after.formInContent)) return "ok";
  if (PASSWORD_CHANGE_RE.test(fresh)) return "password_change";
  return CONNECTION_RE.test(fresh) ? "unclear" : "unexpected_page";
}

const PERSON_LABEL_RE = /^(vārds|uzvārds|e-pasts|iestāde|amats|tālr\S*|personas kods|lietotāj\S*(?: vārds)?|parole)\s*:\s*.+$/i;
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Teksts žurnālam: bez lietotājvārda, paroles, lauku vērtībām, e-pastiem, kontrolsummām un personas datiem. */
function sanitizePageText(text, secrets = []) {
  const forms = new Set();
  for (const s of secrets.map((v) => String(v || "").trim()).filter(Boolean)) {
    for (const v of [s, encodeURIComponent(s), s.replace(/&/g, "&amp;").replace(/</g, "&lt;")]) forms.add(v);
  }
  let out = String(text || "")
    .split(" | ")
    .map((l) => l.replace(PERSON_LABEL_RE, "$1: [izņemts]"))
    .join(" | ");
  for (const v of [...forms].sort((a, b) => b.length - a.length)) out = out.replace(new RegExp(escapeRe(v), "giu"), "[izņemts]");
  return out
    .replace(/\S+@\S+/g, "[izņemts]")
    .replace(/\b[0-9a-f]{16,}\b/gi, "[izņemts]")
    .replace(/\b\d{6}-?\d{5}\b/g, "[izņemts]")
    .slice(0, 300);
}

/**
 * Vienīgais ceļš, kā nosūtīt CSDD pieslēgšanās formu (abi servisi). Lapā jau jābūt #vards.
 * ops: { fill, click(sel, "login"), waitJx, loginPage }. credentials() tiek saukts tikai, ja konts nav apturēts.
 * Izdodas -> atgriežas; viss cits -> CsddLoginError un konts apturēts.
 */
async function guardedLogin({ guard, account, ops, credentials, busyWaitMs = 60_000, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
  guard.assertAllowed(account);
  const cred = credentials();
  const before = await ops.loginPage();
  await ops.fill("#vards", cred.user);
  await ops.fill("#parole", cred.pass);
  let id = "";
  for (let waited = 0; !id; waited += 1_000) {
    try {
      id = guard.begin(account);
    } catch (err) {
      if (!err || err.code !== "csdd_login_busy" || waited >= busyWaitMs) throw err;
      await sleep(1_000);
    }
  }
  // No šejienes mēģinājums ir diskā: jebkura kļūda = neskaidrs rezultāts = apturēts.
  let after;
  let kind;
  try {
    await ops.click("button[name=submit]", "login");
    await ops.waitJx();
    after = await ops.loginPage();
    kind = classifyLogin(before, after);
  } catch {
    return guard.finish(account, id, "unclear");
  }
  const text = kind === "ok" ? "" : sanitizePageText(newPageText(before, after), [cred.user, cred.pass, ...before.values, ...after.values]);
  return guard.finish(account, id, kind, text);
}

/** Pēc firmas izvēles un tad, kad gaidītās sadaļas nav: beigusies parole aptur kontu, jaunu mēģinājumu nav. */
async function assertPasswordValid({ guard, account, ops }) {
  const page = await ops.loginPage();
  if (!passwordExpired(page)) return;
  guard.stopExpired(account, sanitizePageText([...lines(page.err), ...lines(page.p1)].join(" | "), page.values));
}

module.exports = {
  ACCOUNTS,
  assertPasswordValid,
  CsddLoginError,
  KIND_TEXT,
  accountForCtx,
  classifyLogin,
  createLoginGuard,
  credentialSource,
  guardedLogin,
  readCredentialFile,
  readLoginPageInBrowser,
  rigaTime,
  sanitizePageText,
};
