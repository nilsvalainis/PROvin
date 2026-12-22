// CSDD TTR Playwright draiveris refill.js / save.js vajadzībām (līgums: waybill-scripts-core.mjs, "Draivera līgums").
// Selektori un adreses: <IRISS_TTR_DIR>/waybill-ui.json (paraugs waybill-ui.example.json). Bez tā - kļūda pirms jebkādas darbības.
// CSDD soļi: <IRISS_TTR_DIR>/waybill-adapter.cjs (waybill-adapter.cjs, Aivara jaunas standarta pavadzīmes soļi) pārraksta
// draivera soļus. main.js netiek importēts automātiski: tā augšējā līmeņa kods var palaist citu plūsmu.
// Aizsardzība (vienmēr, arī adaptera soļiem): tīkla bloķētājs, DOM klikšķu sargs, dialogu sargs (waybill-scripts-core.mjs).

import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import * as addresses from "./csdd-address-core.mjs";
import * as company from "./csdd-company-core.mjs";
import * as models from "./csdd-models-core.mjs";
import * as csdd from "./csdd-waybills-core.mjs";
import {
  ANNUL_BUTTON_RE,
  ANNUL_NEVER_RE,
  dialogDecision,
  extractWaybillNo,
  FORBIDDEN_ACTION_RE,
  isClickAllowed,
  isRequestForbidden,
  SAVE_ACTION_RE,
} from "./waybill-scripts-core.mjs";

const FIELD_KEYS = ["plate", "brandModel", "vin", "routeFrom", "routeTo", "validFrom", "validUntil", "validHours"];

export function loadConfig(ttrDir) {
  const file = path.join(ttrDir, "waybill-ui.json");
  if (!fs.existsSync(file)) throw new Error("nav waybill-ui.json (selektori nav uzstādīti)");
  const cfg = JSON.parse(fs.readFileSync(file, "utf8"));
  if (!cfg.startUrl) throw new Error("waybill-ui.json: nav startUrl");
  return cfg;
}

async function loadPlaywright(ttrDir) {
  try {
    return await import("playwright");
  } catch {
    return createRequire(path.join(ttrDir, "package.json"))("playwright");
  }
}

/** "label:Regex" -> getByLabel, "text:Regex" -> getByText, citādi Playwright selektors. "{vin}" aizvieto. */
function loc(page, sel, vars = {}) {
  const s = String(sel).replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ""));
  if (s.startsWith("label:")) return page.getByLabel(new RegExp(s.slice(6), "i")).first();
  if (s.startsWith("text:")) return page.getByText(new RegExp(s.slice(5), "i")).first();
  return page.locator(s).first();
}

/**
 * Lapā: klikšķu sargs (capture fāzē), kas bloķē pārtraukšanas/anulēšanas un - ārpus save fāzes - saglabāšanas vadīklas.
 * Pārtraukšanas fāzē (tikai annul.js) atļauta TIKAI poga "Pārtraukt!".
 */
function domGuardScript({ forbidden, save, phase, annulBtn, annulNever }) {
  const F = new RegExp(forbidden, "i");
  const S = new RegExp(save, "i");
  const A = new RegExp(annulBtn, "i");
  const N = new RegExp(annulNever, "i");
  window.__irissPhase = window.__irissPhase || phase;
  if (window.__irissGuard) return;
  window.__irissGuard = true;
  const label = (el) =>
    [el.innerText, el.value, el.id, el.name, el.title, el.getAttribute && el.getAttribute("aria-label"), el.getAttribute && el.getAttribute("onclick"), el.getAttribute && el.getAttribute("href")]
      .filter(Boolean)
      .join(" ");
  const block = (e) => {
    const el =
      e.type === "submit"
        ? e.submitter || e.target
        : e.target && e.target.closest
          ? e.target.closest("button,a,input,[onclick],[role=button]")
          : null;
    const text = el ? label(el) : "";
    const p = window.__irissPhase;
    const own = el ? String(el.innerText || el.value || "").trim() : "";
    if (p === "annul" && A.test(own) && !N.test(text)) return;
    if (F.test(text) || (p !== "save" && p !== "login" && S.test(text))) {
      e.preventDefault();
      e.stopImmediatePropagation();
      console.warn("[iriss-guard] bloķēts:", text.slice(0, 80));
    }
  };
  document.addEventListener("click", block, true);
  document.addEventListener("submit", block, true);
}

const STEPS = new Set(["fill", "save", "sync", "annul", "stop"]);

/** Adapteris: siltajā režīmā katram solim svaigs stāvoklis (createAdapter), tieši kā atsevišķā procesā. */
function loadAdapter(ttrDir, fresh) {
  const adapterFile = path.join(ttrDir, "waybill-adapter.cjs");
  if (!fs.existsSync(adapterFile)) return {};
  const mod = createRequire(adapterFile)(adapterFile);
  return fresh && typeof mod.createAdapter === "function" ? mod.createAdapter() : mod;
}

/**
 * Sargi: tīkla bloķētājs + init skripts (uz kontekstu, vienreiz), DOM klikšķu sargs + dialogu sargs (uz lapu, vienreiz).
 * Fāzi, soli un pārtraukšanas adresi lasa no session.guard (siltajā režīmā tos pārslēdz katram solim, aukstajā - viens solis).
 */
async function installGuards(session, log) {
  const g = session.guard;
  const args = {
    forbidden: FORBIDDEN_ACTION_RE.source,
    save: SAVE_ACTION_RE.source,
    phase: "fill",
    annulBtn: ANNUL_BUTTON_RE.source,
    annulNever: ANNUL_NEVER_RE.source,
  };
  if (session.guardedContext !== session.context) {
    session.guardedContext = session.context;
    await session.context.route("**/*", (route) => {
      const req = route.request();
      if (isRequestForbidden({ url: req.url(), postData: req.postData() }, g.phase, g.annulOrigin)) {
        log("blocked_request", { method: req.method(), url: req.url().slice(0, 120) });
        return route.abort();
      }
      return route.fallback();
    });
    await session.context.addInitScript(domGuardScript, args);
  }
  if (session.guardedPage !== session.page) {
    session.guardedPage = session.page;
    await session.page.evaluate(domGuardScript, args).catch(() => {});
    session.page.on("dialog", (d) => {
      const decision = dialogDecision(d.message(), g.phase);
      log("dialog", { decision, text: g.phase === "login" ? "(pieslēgšanās)" : d.message().slice(0, 80) });
      void (decision === "accept" ? d.accept() : d.dismiss()).catch(() => {});
    });
  }
}

/**
 * Viena soļa draiveris uz sesijas (pārlūks/konteksts/lapa). Visas atļaujas ir piesaistītas `step`:
 * Saglabāt tikai "save", «Pārtraukt!» fāze tikai "stop"/"annul" (stopWaybill tikai "stop", annulWaybill tikai "annul").
 * @param {string} step
 * @param {{ cfg: any, adapter: any, session: any, ttrDir: string, log: Function, prepare: (input: any) => Promise<void>, finish: (o: {keepPage: boolean}) => Promise<void> }} o
 */
function stepDriver(step, { cfg, adapter, session, ttrDir, log, prepare, finish, noLogin = false }) {
  if (!STEPS.has(step)) throw new Error(`nezināms solis: ${step}`);
  const sel = cfg.selectors || {};
  const timeout = Number(cfg.timeoutMs || 30000);
  const g = session.guard;
  /** Pārtraukšanas ("Pārtraukt!") fāze atļauta tikai stop.js (aizstāšana, 20.11) un annul.js (izslēgts ar ANNUL_LIVE). */
  const stopStep = step === "annul" || step === "stop";
  let closed = false;
  g.step = step;
  g.phase = "fill";
  g.annulOrigin = stopStep ? new URL(cfg.startUrl).origin : "";
  const page = () => {
    if (closed) throw new Error("draiveris jau aizvērts");
    if (!session.page) throw new Error("draiveris: open nav izsaukts");
    return session.page;
  };

  async function setPhase(p) {
    if (p === "annul" && !stopStep) throw new Error("pārtraukšana drīkst tikai stop.js / annul.js");
    if (g.step !== step) throw new Error("sesiju lieto cits solis");
    g.phase = p;
    await page().evaluate((v) => {
      window.__irissPhase = v;
    }, p).catch(() => {});
  }

  /** Vienīgais klikšķu ceļš skriptā: pārbauda nozīmi pirms klikšķa. */
  async function safeClick(locator, why) {
    if (g.step !== step) throw new Error("sesiju lieto cits solis");
    await locator.waitFor({ state: "visible", timeout });
    const el = await locator.evaluate((n) => ({
      text: (n.innerText || n.textContent || "").trim().slice(0, 120),
      value: n.value || "",
      id: n.id || "",
      name: n.getAttribute("name") || "",
      title: n.getAttribute("title") || "",
      ariaLabel: n.getAttribute("aria-label") || "",
      onclick: n.getAttribute("onclick") || "",
      href: n.getAttribute("href") || "",
    }));
    const verdict = isClickAllowed(el, g.phase);
    if (!verdict.allowed) throw new Error(`klikšķis aizliegts (${why}: ${verdict.reason})`);
    await locator.click({ timeout });
  }

  /** Pieslēgties drīkst tikai waybill-adapter.cjs ar drošinātāju (csdd-login-guard.cjs). */
  async function refuseLogin() {
    if ((await loc(page(), sel.pass || "input[type=password]").count()) > 0) {
      throw new Error("nav waybill-adapter.cjs - pieslēgšanās bez drošinātāja aizliegta");
    }
  }

  const helpers = { loc: (s, v) => loc(page(), s, v), safeClick, setPhase, log, cfg, ttrDir, csdd, models, addresses, company, noLogin };

  return {
    async open(input) {
      adapter.beforeBrowser?.(input, log);
      const reuse = await prepare(input);
      page().setDefaultTimeout(timeout);
      await installGuards(session, log);
      if (adapter.open) return adapter.open(page(), input, helpers);
      if (!reuse) {
        await page().goto(cfg.startUrl, { waitUntil: "domcontentloaded", timeout });
        await page().evaluate((n) => {
          window.name = n;
        }, `iriss-job-${input.jobId}`);
        await refuseLogin();
        const company = sel.company?.[String(input.ctx)];
        if (company) await safeClick(loc(page(), company), "company");
      }
    },
    async findActiveWaybill(input) {
      if (adapter.findActiveWaybill) return adapter.findActiveWaybill(page(), input, helpers);
      return null;
    },
    // Tikai adapteris (CSDD TTR) prot lasīt pavadzīmju kartītes un pārtraukt; bez tā - nav (worker tad neko nedara).
    readActiveWaybills: adapter.readActiveWaybills ? (q) => adapter.readActiveWaybills(page(), q, helpers) : undefined,
    readCompanyInfo: adapter.readCompanyInfo && step === "sync" ? () => adapter.readCompanyInfo(page(), helpers) : undefined,
    // Katalogs (csdd-catalog-read.mjs): tikai solī "sync", kur Saglabāt un «Pārtraukt» nav iespējami.
    readFormLists: adapter.readFormLists && step === "sync" ? () => adapter.readFormLists(page(), helpers) : undefined,
    readMakeModels: adapter.readMakeModels && step === "sync" ? (id) => adapter.readMakeModels(page(), id, helpers) : undefined,
    readTreeNode: adapter.readTreeNode && step === "sync" ? (id) => adapter.readTreeNode(page(), id, helpers) : undefined,
    /** Sesijas sīkdatnes failā (600), lai to pašu CSDD sesiju turpinātu bez jaunas pieslēgšanās. */
    async saveSession(file) {
      const state = await session.context.storageState();
      fs.writeFileSync(file, JSON.stringify(state), { mode: 0o600 });
    },
    lookupWaybill: adapter.lookupWaybill ? (no) => adapter.lookupWaybill(page(), no, helpers) : undefined,
    verifySavedWaybill: adapter.verifySavedWaybill ? (input) => adapter.verifySavedWaybill(page(), input, helpers) : undefined,
    annulWaybill: adapter.annulWaybill && step === "annul" ? (q) => adapter.annulWaybill(page(), q, helpers) : undefined,
    // stop.js: tas pats CSDD «Pārtraukt» solis (kartīte -> lapv_par -> "Pārtraukt!" -> vairs nav Derīga), nekad «Anulēt».
    stopWaybill: adapter.stopWaybill && step === "stop" ? (q) => adapter.stopWaybill(page(), q, helpers) : undefined,
    // Aizstāšana: viss jaunajai pavadzīmei atrasts PIRMS vecās pārtraukšanas (tikai lasa un izvēlas formā).
    preflightNew: adapter.preflightNew ? (input) => adapter.preflightNew(page(), input, helpers) : undefined,
    async openFromTradeAct(input) {
      if (adapter.openFromTradeAct) return adapter.openFromTradeAct(page(), input, helpers);
      if (!sel.tradeActList || !sel.tradeActRow || !sel.tradeActIssue) return false;
      await page().goto(new URL(sel.tradeActList, cfg.startUrl).toString(), { waitUntil: "domcontentloaded", timeout });
      const row = loc(page(), sel.tradeActRow, { vin: input.vin });
      if ((await row.count()) === 0) return false;
      await safeClick(row.locator(sel.tradeActIssue).first(), "trade_act");
      await page().waitForLoadState("domcontentloaded", { timeout });
      return true;
    },
    async openNewWaybill(input) {
      if (adapter.openNewWaybill) return adapter.openNewWaybill(page(), input, helpers);
      if (!sel.newWaybill) throw new Error("waybill-ui.json: nav selectors.newWaybill");
      await safeClick(loc(page(), sel.newWaybill), "new_waybill");
      await page().waitForLoadState("domcontentloaded", { timeout });
    },
    async fillForm(values) {
      if (adapter.fillForm) return adapter.fillForm(page(), values, helpers);
      const fields = sel.fields || {};
      for (const key of FIELD_KEYS) {
        if (!fields[key] || values[key] === "" || values[key] == null) continue;
        const el = loc(page(), fields[key]);
        if ((await el.count()) === 0) continue;
        const tag = await el.evaluate((n) => n.tagName.toLowerCase());
        if (tag === "select") await el.selectOption({ label: values[key] }).catch(() => el.selectOption(values[key]));
        else if ((await el.inputValue()) !== values[key]) await el.fill(values[key]);
      }
    },
    async readForm() {
      if (adapter.readForm) return adapter.readForm(page(), helpers);
      const out = {};
      for (const [key, s] of Object.entries(sel.fields || {})) {
        const el = loc(page(), s);
        if ((await el.count()) === 0) continue;
        out[key] = await el.evaluate((n) => (n.tagName === "SELECT" ? n.options[n.selectedIndex]?.text || "" : "value" in n ? n.value : n.textContent || ""));
      }
      return out;
    },
    async formMode() {
      if (adapter.formMode) return adapter.formMode(page(), helpers);
      const plate = sel.fields?.plate ? loc(page(), sel.fields.plate) : null;
      return plate && (await plate.count()) > 0 ? "open" : "";
    },
    async clickSave() {
      if (step !== "save") throw new Error("Saglabāt drīkst tikai save.js");
      await setPhase("save");
      try {
        if (adapter.clickSave) await adapter.clickSave(page(), helpers);
        else await safeClick(loc(page(), sel.save || "button:has-text('Saglabāt'), input[value='Saglabāt']"), "save");
        await page().waitForLoadState("domcontentloaded", { timeout });
      } finally {
        await setPhase("pdf");
      }
    },
    async readWaybillNo() {
      if (adapter.readWaybillNo) return adapter.readWaybillNo(page(), helpers);
      const re = cfg.waybillNoRe ? new RegExp(cfg.waybillNoRe, "i") : undefined;
      if (sel.waybillNo) {
        const el = loc(page(), sel.waybillNo);
        await el.waitFor({ timeout }).catch(() => {});
        const t = ((await el.textContent().catch(() => "")) || "").trim();
        if (t) return re ? extractWaybillNo(t, re) : t;
      }
      return extractWaybillNo(await page().innerText("body"), re);
    },
    async downloadPdf(name) {
      if (adapter.downloadPdf) return adapter.downloadPdf(page(), name, helpers);
      if (!sel.pdf) return "";
      const dir = path.join(ttrDir, "pdf");
      fs.mkdirSync(dir, { recursive: true });
      const [download] = await Promise.all([page().waitForEvent("download", { timeout }), safeClick(loc(page(), sel.pdf), "pdf")]);
      const rel = path.join("pdf", `${name}.pdf`);
      await download.saveAs(path.join(ttrDir, rel));
      return rel;
    },
    /** Ekrānuzņēmums pārbaudei (csdd-check.mjs): <ttrDir>/shots/<name>.png. */
    async screenshot(name) {
      const safe = String(name).replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 60);
      fs.mkdirSync(path.join(ttrDir, "shots"), { recursive: true });
      const rel = path.join("shots", `${safe}.png`);
      await page().screenshot({ path: path.join(ttrDir, rel), fullPage: true });
      return rel;
    },
    async close({ keepPage } = { keepPage: false }) {
      if (closed) return;
      closed = true;
      // Solis beidzies: atpakaļ drošajā fāzē (nekas nav atļauts ārpus soļa), pārtraukšanas adrese noņemta.
      if (g.step === step) {
        g.phase = "fill";
        g.annulOrigin = "";
        g.step = "";
        if (session.page) {
          await session.page.evaluate(() => {
            window.__irissPhase = "fill";
          }).catch(() => {});
        }
      }
      await finish({ keepPage: Boolean(keepPage) });
    },
  };
}

function newSession(env) {
  return { browser: null, context: null, page: null, guard: { phase: "fill", step: "", annulOrigin: "" }, guardedContext: null, guardedPage: null, env };
}

/**
 * Aukstais režīms (vecā uzvedība, IRISS_WAYBILL_WARM_BROWSER=0 vai refill.js/save.js kā atsevišķs process):
 * katram solim savs pārlūks (vai CDP cilne, ja waybill-ui.json browserUrl) un sava pieslēgšanās.
 * @param {"fill" | "save" | "sync" | "annul" | "stop"} step
 * @param {{ ttrDir: string, env: Record<string, string | undefined>, log: (m: string, e?: object) => void, storageState?: string, noLogin?: boolean }} opts
 *   storageState - saglabātas sesijas fails (tikai savā pārlūkā, ne CDP); noLogin - ja sesija beigusies, nepieslēdzas, bet met kļūdu.
 */
export async function createPlaywrightDriver(step, { ttrDir, env, log, storageState = "", noLogin = false }) {
  const cfg = loadConfig(ttrDir);
  const adapter = loadAdapter(ttrDir, false);
  const { chromium } = await loadPlaywright(ttrDir);
  const session = newSession(env);
  let own = false;
  return stepDriver(step, {
    cfg,
    adapter,
    session,
    ttrDir,
    log,
    noLogin,
    async prepare(input) {
      if (cfg.browserUrl) {
        session.browser = cfg.browserUrl.startsWith("ws") ? await chromium.connect(cfg.browserUrl) : await chromium.connectOverCDP(cfg.browserUrl);
        session.context = session.browser.contexts()[0] || (await session.browser.newContext());
        // Katram darbam sava cilne (window.name), lai refill un save strādā vienā un tajā pašā formā.
        for (const p of session.context.pages()) {
          if ((await p.evaluate(() => window.name).catch(() => "")) === `iriss-job-${input.jobId}`) session.page = p;
        }
      } else {
        own = true;
        session.browser = await chromium.launch({ headless: true });
        session.context = await session.browser.newContext({ ignoreHTTPSErrors: cfg.ignoreTls === true, ...(storageState ? { storageState } : {}) });
      }
      const reuse = Boolean(session.page);
      session.page = session.page || (await session.context.newPage());
      return reuse;
    },
    async finish({ keepPage }) {
      if (session.page && !keepPage && !own) await session.page.close().catch(() => {});
      if (session.browser) await session.browser.close().catch(() => {});
    },
  });
}

/**
 * Siltais pārlūks (worker procesā, IRISS_WAYBILL_WARM_BROWSER noklusējumā ieslēgts): viens Chromium, katrai firmai (ctx)
 * savs konteksts (savas sīkdatnes = sava CSDD sesija) ar vienu lapu. Sargi uzstādīti vienreiz uz kontekstu un pārslēdzas
 * pēc aktīvā soļa (stepDriver). Sesija paliek starp soļiem un darbiem; adapteris pats pārbauda pieslēgšanos (#vards ->
 * pieslēdzas vēlreiz). Dīkstāvē (idleMs) konteksts un pārlūks tiek aizvērti (RAM). Kļūda solī -> discard(ctx).
 * Ar waybill-ui.json browserUrl (CDP) siltais režīms netiek lietots (supported() = false).
 * @param {{ ttrDir: string, env: Record<string, string | undefined>, log: Function, idleMs?: number, now?: () => number, loadPw?: () => Promise<any>, loadCfg?: () => any }} opts
 */
export function createWarmBrowserPool({ ttrDir, env, log, idleMs = 10 * 60_000, now = () => Date.now(), loadPw, loadCfg }) {
  const getCfg = loadCfg || (() => loadConfig(ttrDir));
  const getPw = loadPw || (() => loadPlaywright(ttrDir));
  /** @type {Map<number, any>} */
  const sessions = new Map();
  let browser = null;
  let launching = null;
  let launches = 0;

  async function ensureBrowser() {
    if (browser && (typeof browser.isConnected !== "function" || browser.isConnected())) return browser;
    if (!launching) {
      launching = (async () => {
        const { chromium } = await getPw();
        const b = await chromium.launch({ headless: true });
        launches += 1;
        b.on?.("disconnected", () => {
          if (browser === b) {
            browser = null;
            sessions.clear();
          }
        });
        browser = b;
        log("warm_browser_launched", { launches });
        return b;
      })().finally(() => {
        launching = null;
      });
    }
    return launching;
  }

  async function discard(ctx, reason = "") {
    const s = sessions.get(ctx);
    if (!s) return;
    sessions.delete(ctx);
    log("warm_session_closed", { ctx, reason });
    await s.context?.close().catch(() => {});
    if (!sessions.size && browser) {
      const b = browser;
      browser = null;
      await b.close().catch(() => {});
    }
  }

  async function closeAll(reason = "shutdown") {
    for (const ctx of [...sessions.keys()]) await discard(ctx, reason);
    if (browser) {
      const b = browser;
      browser = null;
      await b.close().catch(() => {});
    }
  }

  return {
    /** CDP (browserUrl) režīmā silto pārlūku nelieto. */
    supported() {
      try {
        return !getCfg().browserUrl;
      } catch {
        return false;
      }
    },
    stats() {
      return { launches, sessions: [...sessions.keys()], browser: Boolean(browser) };
    },
    /** Draiveris vienam solim uz firmas (ctx 1/2) siltās sesijas. Vienlaikus tikai viens solis uz sesiju. */
    async driverFor(ctx, step) {
      const n = Number(String(ctx ?? "").replace(/^ctx/i, ""));
      if (n !== 1 && n !== 2) throw new Error("ctx nederīgs");
      if (!STEPS.has(step)) throw new Error(`nezināms solis: ${step}`);
      const cfg = getCfg();
      if (cfg.browserUrl) throw new Error("siltais pārlūks nav pieejams CDP režīmā");
      let s = sessions.get(n);
      if (s && s.guard.step) throw new Error(`siltā sesija ctx${n} aizņemta (${s.guard.step})`);
      if (!s) {
        s = newSession(env);
        s.lastUsed = now();
        sessions.set(n, s);
      }
      const session = s;
      session.guard.step = step; // aizņem uzreiz (pirms async), stepDriver to apstiprina
      const adapter = loadAdapter(ttrDir, true);
      return stepDriver(step, {
        cfg,
        adapter,
        session,
        ttrDir,
        log,
        async prepare() {
          if (!session.context) {
            const b = await ensureBrowser();
            session.context = await b.newContext({ ignoreHTTPSErrors: cfg.ignoreTls === true });
            session.page = await session.context.newPage();
          } else if (!session.page || (typeof session.page.isClosed === "function" && session.page.isClosed())) {
            // Jaunai lapai installGuards uzliek savu dialogu un DOM sargu (tīkla sargs un init skripts jau ir uz konteksta).
            session.page = await session.context.newPage();
          }
          // Adapteris pats izlemj: tā paša darba forma (window.name) -> turpina; citādi atver sākumu un pieslēdzas, ja vajag.
          return false;
        },
        async finish() {
          session.lastUsed = now();
        },
      });
    },
    discard,
    /** Drošībai pēc katra soļa: ja solis draiveri neaizvēra (agrs return pirms open), sesija atkal brīva drošajā fāzē. */
    release(ctx) {
      const s = sessions.get(Number(String(ctx ?? "").replace(/^ctx/i, "")));
      if (!s) return;
      s.guard.step = "";
      s.guard.phase = "fill";
      s.guard.annulOrigin = "";
      s.lastUsed = now();
    },
    /** Aizver sesijas, kas dīkstāvē ilgāk par idleMs (un pārlūku, ja vairs nav sesiju). */
    async closeIdle() {
      for (const [ctx, s] of [...sessions.entries()]) {
        if (!s.guard.step && now() - (s.lastUsed || 0) >= idleMs) await discard(ctx, "idle");
      }
    },
    closeAll,
  };
}
