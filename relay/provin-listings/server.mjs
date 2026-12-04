#!/usr/bin/env node
/**
 * PROVIN IRISS LIST pārlūka relejs (Hetzner). Atsevišķs serviss no CSDD (8787) un mnt.ee (8788).
 *
 * PROVIN (Vercel) -> Caddy /listings/* -> šis serviss 127.0.0.1:8789 -> īsts Chrome (Xvfb) ar
 * pastāvīgiem profiliem /var/lib/provin-listings/profiles/{openlane,auto1,autobid,ecarstrade}.
 *
 * Vide (/etc/provin-listings.env, root 600):
 *   LISTINGS_RELAY_TOKEN        obligāts; tas pats, kas Vercel IRISS_LISTINGS_RELAY_TOKEN
 *   LISTINGS_RELAY_HOST/PORT    noklusējums 127.0.0.1 / 8789
 *   LISTINGS_PROFILES_DIR       noklusējums /var/lib/provin-listings/profiles
 *   LISTINGS_STATE_FILE         noklusējums /var/lib/provin-listings/state.json
 *   LISTINGS_MAX_PAGES          noklusējums 5 (lapas vienam avotam)
 *   LISTINGS_MAX_FETCHES_PER_DAY noklusējums 300 uz platformu (1 pilna diena + Nolasīt tagad)
 *   LISTINGS_VINSCAN_MAX_FETCHES_PER_DAY noklusējums 400 (POST /listings/page)
 *   LISTINGS_LOTVIN_MAX_PER_DAY noklusējums 300 (POST /listings/lot-vins, skaita katru loti)
 *   LISTINGS_MAX_QUEUE          noklusējums 40 (garāka rinda -> 503)
 *   LISTINGS_VINSCAN_CONCURRENCY noklusējums 2 (VIN SCAN Chrome joslas; car.info un bid.cars pirmie)
 *   LISTINGS_MANUAL_LOGIN_MINUTES noklusējums 15
 *   LISTINGS_FETCH_BACKOFF_MIN  noklusējums 15 (pēc 3 secīgām platformas kļūdām pauze, dubultojas līdz 240 min)
 *   OPENLANE_USER / OPENLANE_PASS, AUTOBID_USER / AUTOBID_PASS, ECARSTRADE_USER / ECARSTRADE_PASS
 *   Auto1 tikai manuāli. eCarsTrade: cenas no logged-in /search (Vercel future_api paliek inventāram).
 *   OPENLANE_ALLOW_PUBLIC_FALLBACK=1  lasīt Openlane arī bez login (daļējas cenas)
 *   DISPLAY                     Xvfb displejs (systemd): :98, jo :99 jau lieto provin-mnt
 *
 * API (viss zem /listings, prefiksu Caddy nenoņem):
 *   GET  /listings/health                 bez auth: tikai { ok: true }; ar Bearer: sesiju stāvoklis, rinda, dienas skaitītāji
 *   POST /listings/fetch                  {platform, sourceUrl, orderId, maxPages?}
 *   POST /listings/page                   {url}  VIN SCAN izsoļu HTML (stat.vin, bid.cars, …)
 *   POST /listings/vinsource              {source, vin, nocache?}  bid.cars / CARFAX.eu pēc VIN (Chrome ≤40 s, kešs 24 h; nocache - lasa no jauna)
 *                                         {source: "kfz_at", vin, date: TT.MM.GGGG}  kfzgutachten.at §57a saraksts
 *                                         (≤1 vaicājums / 2 min, rinda, reCAPTCHA atdzišana 20 min -> 3 h, kešs 7 d)
 *   POST /listings/http                   {url}  car.info super-search JSON (plain HTTP, ne Chrome)
 *   POST /listings/detail                 {platform, url}  j56: viena Auto1/Openlane auto detaļu lapa
 *   POST /listings/lot-vins               {platform: openlane|autobid, urls[<=12]}  VIN no ielogotām lotes lapām
 *   POST /listings/session/check          {platform}
 *   POST /listings/login/:platform        atver redzamu Chrome + īslaicīgs noVNC tokens adminam
 *   POST /listings/login/:platform/close  aizver manuālo login un pārbauda sesiju
 *   GET  /listings/vnc/:token/...         noVNC (tokens ceļā, bez Bearer; tikai kamēr login atvērts)
 */
import { createServer } from "node:http";

import { browserQueue, hasCaptchaOrChallenge, openProfile, profileExists, randomPause } from "./lib/browser.mjs";
import {
  createVncToken,
  ensureNovnc,
  parseVncRequestPath,
  proxyVncHttp,
  proxyVncUpgrade,
  stopNovncIfStarted,
  tokensEqual,
  vncViewerPath,
} from "./lib/novnc.mjs";
import { bearerTokenMatches, healthResponseBody } from "./lib/health-auth.mjs";
import { envPositiveInt, FetchBackoff, shouldReadPublic } from "./lib/policy.mjs";
import { auto1 } from "./lib/platforms/auto1.mjs";
import { autobid } from "./lib/platforms/autobid.mjs";
import { ecarstrade } from "./lib/platforms/ecarstrade.mjs";
import { openlane } from "./lib/platforms/openlane.mjs";
import { sanitizeAutobidRelayRaw } from "./lib/sanitize-autobid.mjs";
import { PLATFORMS, RelayState } from "./lib/state.mjs";
import { listingsFetchKey, listingsUrlLog } from "./lib/urls.mjs";
import { formatLogLine, redactLogText } from "../lib/log-redact.mjs";
import { fetchAuctionDetail, validDetailUrl } from "./lib/detail-page.mjs";
import { LOT_VIN_MAX_URLS, LOT_VIN_PLATFORMS, lotVinResult, validLotUrl } from "./lib/lot-vin-logic.mjs";
import { fetchLotVins } from "./lib/lot-vin-page.mjs";
import { createVinScanLanes, vinScanPageHost, vinScanProfileName } from "./lib/vinscan-lanes.mjs";
import { fetchCarinfoSuperSearchHttp, validCarinfoSuperSearchUrl } from "./lib/vinscan-http.mjs";
import { fetchVinScanPageHtml, validVinScanPageUrl, vinScanFinalUrlAllowed } from "./lib/vinscan-page.mjs";
import {
  CARFAX_CACHE_MS,
  createCarfaxCooldown,
  createKfzScheduler,
  createVinSourceCache,
  validVinSourceRequest,
  KFZ_MIN_INTERVAL_MS,
  VINSOURCE_TIMEOUT_MS,
  vinSourceLaneKey,
} from "./lib/vinsource-logic.mjs";
import { readCarfaxWithSolver, readVinSource } from "./lib/vinsource-page.mjs";
import { captchaSolverConfig, captchaSourceEnabled, createCaptchaBudget } from "./lib/captcha-solver.mjs";

const HOST = process.env.LISTINGS_RELAY_HOST || "127.0.0.1";
const PORT = Number(process.env.LISTINGS_RELAY_PORT || 8789);
const TOKEN = (process.env.LISTINGS_RELAY_TOKEN ?? "").trim();
const STATE_FILE = process.env.LISTINGS_STATE_FILE || "/var/lib/provin-listings/state.json";
const MAX_PAGES = envPositiveInt(process.env.LISTINGS_MAX_PAGES, 5);
const MAX_FETCHES_PER_DAY = envPositiveInt(process.env.LISTINGS_MAX_FETCHES_PER_DAY, 300);
const inflightFetches = new Map();
const VINSCAN_MAX_FETCHES_PER_DAY = envPositiveInt(process.env.LISTINGS_VINSCAN_MAX_FETCHES_PER_DAY, 400);
const MAX_QUEUE = envPositiveInt(process.env.LISTINGS_MAX_QUEUE, 40);
const DETAIL_MAX_FETCHES_PER_DAY = envPositiveInt(process.env.LISTINGS_DETAIL_MAX_FETCHES_PER_DAY, 60);
const LOTVIN_MAX_PER_DAY = envPositiveInt(process.env.LISTINGS_LOTVIN_MAX_PER_DAY, 300);
const VINSCAN_CONCURRENCY = envPositiveInt(process.env.LISTINGS_VINSCAN_CONCURRENCY, 2, 3);
const vinScanLanes = createVinScanLanes({ limit: VINSCAN_CONCURRENCY });
const vinSourceCache = createVinSourceCache({ ttlBySource: { carfax_eu: CARFAX_CACHE_MS, kfz_at: CARFAX_CACHE_MS } });
const carfaxCooldown = createCarfaxCooldown();
/** kfzgutachten.at: tā pati atdzišana kā CARFAX (20 min -> dubulto līdz 3 h), + ≥2 min starp vaicājumiem un rinda. */
const kfzCooldown = createCarfaxCooldown();
const kfzScheduler = createKfzScheduler();
const MANUAL_LOGIN_MINUTES = Math.max(1, Number(process.env.LISTINGS_MANUAL_LOGIN_MINUTES || 15));
const fetchBackoff = new FetchBackoff({
  threshold: 3,
  baseMs: envPositiveInt(process.env.LISTINGS_FETCH_BACKOFF_MIN, 15, 240) * 60_000,
  maxMs: 240 * 60_000,
});
const OPENLANE_PUBLIC_FALLBACK = /^(1|true|yes)$/i.test(process.env.OPENLANE_ALLOW_PUBLIC_FALLBACK ?? "");

if (!TOKEN || TOKEN.length < 16) {
  console.error("LISTINGS_RELAY_TOKEN nav iestatīts vai par īsu (>= 16). Relejs nestartē.");
  process.exit(1);
}

const platforms = { openlane, auto1, autobid, ecarstrade };
const state = new RelayState(STATE_FILE);
await state.load();

const manual = { platform: "", startedAt: "", vncToken: "", vncReady: false, close: null, finished: null };

function log(msg) {
  const safe = typeof msg === "string" ? redactLogText(msg) : formatLogLine([msg]);
  console.log(`[listings-relay] ${new Date().toISOString()} ${safe}`);
}

/** Maksas captcha (2Captcha): karogi noklusējumā OFF, dienas limiti, skaitītājs failā (sk. lib/captcha-solver.mjs). */
const captchaCfg = captchaSolverConfig(process.env);
const captchaBudget = createCaptchaBudget({
  cfg: captchaCfg,
  file: process.env.CAPTCHA_BUDGET_FILE || "/var/lib/provin-listings/captcha-budget.json",
  log,
});
const captchaFor = (source) => (captchaSourceEnabled(captchaCfg, source) ? { cfg: captchaCfg, budget: captchaBudget } : undefined);

function bearerOk(req) {
  return bearerTokenMatches(req.headers.authorization, TOKEN);
}

function sendJson(res, status, body) {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
  res.end(JSON.stringify(body));
}

async function readJson(req, limitBytes = 256_000) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limitBytes) throw new Error("body par lielu");
    chunks.push(chunk);
  }
  const text = Buffer.concat(chunks).toString("utf8").trim();
  return text ? JSON.parse(text) : {};
}

function rigaTime(iso) {
  return new Date(iso).toLocaleTimeString("lv-LV", { timeZone: "Europe/Riga", hour: "2-digit", minute: "2-digit" });
}

/** Viens īsts kfzgutachten.at vaicājums (Chrome josla kopā ar pārējiem vinsource avotiem). */
async function runKfzQuery(key, vin, date) {
  kfzScheduler.markRun();
  const out = await vinScanLanes.run(key, async () => {
    const started = Date.now();
    const { page, close } = await openProfile("vinsource-kfz_at", { headless: false, timeoutMs: 20_000 });
    try {
      const budget = Math.max(5_000, VINSOURCE_TIMEOUT_MS - (Date.now() - started));
      const got = await readVinSource(page, "kfz_at", vin, { timeoutMs: budget, date });
      return { ...got, elapsedMs: Date.now() - started };
    } finally {
      await close();
    }
  });
  vinSourceCache.set(key, out);
  kfzCooldown.record(out);
  log(`vinsource kfz_at ${out.kind} ${out.elapsedMs} ms${out.rows ? ` ${out.rows.length} rindas` : ""}${out.note ? ` (${out.note})` : ""}`);
  return out;
}

/** Fona rinda: kad intervāls pagājis un nav atdzišanas, nolasa nākamo (rezultāts nonāk kešā). */
let kfzWorkerBusy = false;
setInterval(async () => {
  if (kfzWorkerBusy) return;
  const job = kfzScheduler.takeNext(kfzCooldown.remainingMs());
  if (!job) return;
  if (vinSourceCache.get(job.key)) return;
  if (state.countFetch("vinscan", VINSCAN_MAX_FETCHES_PER_DAY)) {
    log("vinsource kfz_at rinda: dienas limits, darbs izmests");
    return;
  }
  kfzWorkerBusy = true;
  try {
    log(`vinsource kfz_at rinda -> vaicājums (atlikušas ${kfzScheduler.size})`);
    await runKfzQuery(job.key, job.vin, job.date);
  } catch (e) {
    log(`vinsource kfz_at rinda kļūda: ${e instanceof Error ? e.message.split("\n")[0].slice(0, 200) : "nezināma"}`);
  } finally {
    kfzWorkerBusy = false;
  }
}, 15_000).unref();

/**
 * kfz_at pieprasījums: kešs -> (atdzišana | intervāls) -> rinda, citādi viens vaicājums uzreiz.
 * Atbilde vienmēr 200 ar `kind`: found | none | queued | blocked | error.
 */
async function handleKfzVinSource(res, vin, date, noCache = false) {
  const key = vinSourceLaneKey("kfz_at", vin, date);
  const base = { ok: true, source: "kfz_at", vin, date };
  if (noCache) vinSourceCache.delete(key);
  const hit = vinSourceCache.get(key);
  if (hit) {
    log(`vinsource kfz_at kešs ${hit.kind}`);
    return sendJson(res, 200, { ...base, ...hit });
  }
  if (vinScanLanes.peek(key)) {
    // Tas pats VIN + datums jau tiek lasīts - gaidām to pašu rezultātu (otru vaicājumu nesūtām).
    const out = await vinScanLanes.run(key, async () => vinSourceCache.get(key) ?? { kind: "error", note: "kfzgutachten.at: dalītais vaicājums bez rezultāta" });
    return sendJson(res, 200, { ...base, cached: false, ...out });
  }
  const cooldownMs = kfzCooldown.remainingMs();
  const waitMs = kfzScheduler.waitMs();
  if (cooldownMs > 0 || waitMs > 0 || kfzWorkerBusy) {
    const pos = kfzScheduler.enqueue(key, vin, date);
    if (cooldownMs > 0) {
      const until = kfzCooldown.untilIso();
      log(`vinsource kfz_at atdziest līdz ${until} (reCAPTCHA), rindā ${pos || "pilna"}`);
      return sendJson(res, 200, {
        ...base,
        cached: false,
        kind: "blocked",
        note: `kfzgutachten.at: pēc reCAPTCHA atteikuma pauze līdz ${rigaTime(until)}${pos ? ` (rindā ${pos}.)` : ""} - izmanto pārlūka joslu`,
        cooldownUntil: until,
        queued: pos > 0,
        elapsedMs: 0,
      });
    }
    if (!pos) return sendJson(res, 200, { ...base, cached: false, kind: "error", note: "kfzgutachten.at: rinda pilna", elapsedMs: 0 });
    const eta = new Date(Date.now() + waitMs + (pos - 1) * KFZ_MIN_INTERVAL_MS).toISOString();
    log(`vinsource kfz_at rindā ${pos}. (ap ${eta})`);
    return sendJson(res, 200, {
      ...base,
      cached: false,
      kind: "queued",
      note: `kfzgutachten.at: rindā ${pos}. - nolasīs ap ${rigaTime(eta)}`,
      position: pos,
      etaIso: eta,
      elapsedMs: 0,
    });
  }
  if (vinScanLanes.queueLength >= MAX_QUEUE) return sendJson(res, 503, { ok: false, error: "rinda pilna" });
  if (state.countFetch("vinscan", VINSCAN_MAX_FETCHES_PER_DAY)) {
    return sendJson(res, 429, { ok: false, error: `dienas limits ${VINSCAN_MAX_FETCHES_PER_DAY} nolasīšanas VIN SCAN` });
  }
  kfzScheduler.forget(key);
  log(`vinsource kfz_at (rinda ${vinScanLanes.queueLength})`);
  try {
    const out = await runKfzQuery(key, vin, date);
    return sendJson(res, 200, { ...base, cached: false, ...out });
  } catch (e) {
    const note = e instanceof Error ? e.message.split("\n")[0].slice(0, 200) : "nezināma kļūda";
    log(`vinsource kfz_at kļūda: ${note}`);
    return sendJson(res, 500, { ok: false, error: note });
  }
}

function stripPrefix(pathname) {
  return pathname.replace(/^\/listings(?=\/|$)/, "") || "/";
}

function validSourceUrl(raw, platform) {
  try {
    const u = new URL(String(raw));
    if (u.protocol !== "https:") return "";
    const host = u.hostname.toLowerCase();
    const allowed = {
      openlane: /(^|\.)openlane\.(eu|com)$/,
      auto1: /(^|\.)auto1\.(com|eu)$/,
      autobid: /(^|\.)autobid\.(de|eu)$/,
      ecarstrade: /(^|\.)ecarstrade\.com$/,
    }[platform];
    return allowed && allowed.test(host) ? u.toString() : "";
  } catch {
    return "";
  }
}

/** Sesijas pārbaude + auto-login (ja ir paroles). Atgriež {status: ok|login_required|blocked|error, note}. */
async function ensureSession(platform, page) {
  const p = platforms[platform];
  try {
    await page.goto(p.probeUrl, { waitUntil: "domcontentloaded", timeout: 45_000 });
    await randomPause(1_000, 2_000);
    const challenge = await hasCaptchaOrChallenge(page);
    if (challenge === "cloudflare_challenge") {
      await randomPause(6_000, 9_000);
      if ((await hasCaptchaOrChallenge(page)) === "cloudflare_challenge") {
        state.setSession(platform, "unknown", "Cloudflare challenge nepāriet.");
        return { status: "blocked", note: `${p.label}: Cloudflare challenge nepāriet arī īstā pārlūkā.` };
      }
    }
    if (await p.isLoggedIn(page)) {
      if (typeof p.persistSession === "function") await p.persistSession(page).catch(() => undefined);
      state.setSession(platform, "ok");
      return { status: "ok", note: "session_ok" };
    }
    if (!p.hasCredentials()) {
      state.setSession(platform, "login_required", `${p.label}: sesija beigusies, nav auto-login.`);
      return { status: "login_required", note: `${p.label}: sesija beigusies, jāielogojas no jauna (noVNC).` };
    }
    log(`${platform}: sesija beigusies, mēģinu auto-login`);
    const r = await p.login(page);
    state.setLogin(platform, r.note);
    if (r.ok) {
      if (typeof p.persistSession === "function") await p.persistSession(page).catch(() => undefined);
      state.setSession(platform, "ok");
      return { status: "ok", note: r.note };
    }
    state.setSession(platform, "login_required", r.note);
    return { status: r.status, note: r.note };
  } catch (e) {
    const note = e instanceof Error ? e.message.split("\n")[0].slice(0, 200) : "nezināma kļūda";
    state.setSession(platform, "unknown", note);
    return { status: "error", note };
  }
}

async function runFetch({ platform, sourceUrl, orderId, maxPages, needPriceIds }) {
  const started = Date.now();
  const p = platforms[platform];
  const { page, close } = await openProfile(platform);
  try {
    const session = await ensureSession(platform, page);
    /** Autobid/eCarsTrade publiskie dati ir bāze; Openlane pēc izvēles; Auto1 bez login nav nekā. */
    const publicFallback = shouldReadPublic(platform, session.status, OPENLANE_PUBLIC_FALLBACK);
    if (session.status !== "ok" && !publicFallback) {
      state.setFetch(platform, session.status, session.note);
      return { ok: false, status: session.status, note: session.note, items: [], raw: null, pagesFetched: 0, pageCount: 0, orderId, elapsedMs: Date.now() - started };
    }
    await randomPause(800, 1_800);
    const r = await p.fetchSource(page, sourceUrl, { maxPages, log, state, needPriceIds });
    if (publicFallback && r.status === "ok") {
      r.note = `${session.note} ${r.note}`.trim();
      state.setFetch(platform, "ok", session.note);
    } else {
      state.setFetch(platform, r.status, r.status === "ok" ? "" : r.note);
    }
    return { ok: r.status === "ok", ...r, orderId, elapsedMs: Date.now() - started };
  } finally {
    if (typeof p.persistSession === "function") await p.persistSession(page).catch(() => undefined);
    await close();
  }
}

function resetManual() {
  manual.platform = "";
  manual.startedAt = "";
  manual.vncToken = "";
  manual.vncReady = false;
  manual.close = null;
  manual.finished = null;
}

function loginView(extra = {}) {
  return {
    ok: true,
    platform: manual.platform,
    display: process.env.DISPLAY ?? "",
    minutes: MANUAL_LOGIN_MINUTES,
    startedAt: manual.startedAt,
    vncToken: manual.vncToken,
    vncPath: manual.vncToken ? vncViewerPath(manual.vncToken) : "",
    vncReady: manual.vncReady,
    ...extra,
  };
}

async function startManualLogin(platform) {
  if (manual.close) {
    if (manual.platform === platform && manual.vncToken) return loginView({ reused: true });
    return { ok: false, error: `manuālais login jau atvērts (${manual.platform})` };
  }
  const p = platforms[platform];
  const vnc = await ensureNovnc();
  const vncToken = createVncToken();
  manual.platform = platform;
  manual.startedAt = new Date().toISOString();
  manual.vncToken = vncToken;
  manual.vncReady = vnc.ok;
  let resolveDone;
  const done = new Promise((resolve) => {
    resolveDone = resolve;
  });
  let resolveFinished;
  const finished = new Promise((resolve) => {
    resolveFinished = resolve;
  });
  manual.close = () => resolveDone("closed");
  manual.finished = finished;
  void browserQueue.run(`manual-login:${platform}`, async () => {
    let settled = false;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      resolveFinished(result);
    };
    let page = null;
    let close = async () => undefined;
    try {
      ({ page, close } = await openProfile(platform, { headless: false }));
      await page.goto(p.loginUrl, { waitUntil: "domcontentloaded", timeout: 45_000 }).catch(() => undefined);
      log(`${platform}: manuālais login atvērts uz DISPLAY=${process.env.DISPLAY ?? "?"}, ${MANUAL_LOGIN_MINUTES} min, vnc=${vnc.ok}`);
      const timer = setTimeout(() => resolveDone("timeout"), MANUAL_LOGIN_MINUTES * 60_000);
      const why = await done;
      clearTimeout(timer);
      const loggedIn = await p.isLoggedIn(page).catch(() => false);
      state.setSession(platform, loggedIn ? "ok" : "login_required", loggedIn ? "" : `manuālais login beidzās (${why}) bez aktīvas sesijas`);
      state.setLogin(platform, `manual:${why}:${loggedIn ? "ok" : "not_logged_in"}`);
      log(`${platform}: manuālais login aizvērts (${why}), loggedIn=${loggedIn}`);
      finish({ loggedIn, why });
    } catch (e) {
      const note = e instanceof Error ? e.message.split("\n")[0].slice(0, 160) : "nezināma";
      state.setSession(platform, "unknown", note);
      finish({ loggedIn: false, why: "error", note });
    } finally {
      await close();
      resetManual();
      stopNovncIfStarted();
      finish({ loggedIn: false, why: "closed" });
    }
  });
  return loginView({
    vncReady: vnc.ok,
    ...(vnc.ok ? {} : { vncError: vnc.error || "noVNC nav pieejams" }),
  });
}

async function closeManualLogin(platform) {
  if (!manual.close || manual.platform !== platform) return { ok: false, error: "nav atvērta manuālā login" };
  const finished = manual.finished;
  manual.close();
  const result = await Promise.race([
    finished,
    new Promise((resolve) => {
      setTimeout(() => resolve({ loggedIn: false, why: "wait_timeout" }), 90_000);
    }),
  ]);
  return {
    ok: true,
    platform,
    loggedIn: Boolean(result?.loggedIn),
    why: result?.why ?? "closed",
    session: result?.loggedIn ? "ok" : "login_required",
    note: result?.note ?? "",
  };
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", `http://${HOST}:${PORT}`);
  const path = stripPrefix(url.pathname);

  const vncReq = parseVncRequestPath(path) || parseVncRequestPath(url.pathname);
  if (vncReq && (req.method === "GET" || req.method === "HEAD")) {
    if (!manual.vncToken || !tokensEqual(vncReq.token, manual.vncToken)) {
      return sendJson(res, 401, { ok: false, error: "nederīgs vai beidzies noVNC tokens" });
    }
    return proxyVncHttp(req, res, vncReq.rest, url.search);
  }

  if (path === "/health" && req.method === "GET") {
    const body = await healthResponseBody(bearerOk(req), async () => {
      const profiles = Object.fromEntries(await Promise.all(PLATFORMS.map(async (p) => [p, await profileExists(p)])));
      return state.healthView({
        profiles,
        credentials: Object.fromEntries(PLATFORMS.map((p) => [p, platforms[p].hasCredentials()])),
        queue: { length: browserQueue.queueLength, current: browserQueue.current },
        vinscan: { waiting: vinScanLanes.queueLength, running: vinScanLanes.runningCount, limit: VINSCAN_CONCURRENCY },
        backoff: Object.fromEntries(PLATFORMS.map((p) => [p, fetchBackoff.blocked(p)])),
        captcha: captchaBudget.snapshot(),
        kfzAt: { pending: kfzScheduler.size, nextInMs: kfzScheduler.waitMs(), cooldownUntil: kfzCooldown.untilIso(), strikes: kfzCooldown.strikes },
        manualLogin: manual.close
          ? { platform: manual.platform, startedAt: manual.startedAt, vncReady: manual.vncReady }
          : null,
        display: process.env.DISPLAY ?? "",
      });
    });
    return sendJson(res, 200, body);
  }

  if (req.method !== "POST") return sendJson(res, 405, { ok: false, error: "tikai POST" });
  if (!bearerOk(req)) return sendJson(res, 401, { ok: false, error: "nederīgs tokens" });

  let body;
  try {
    body = await readJson(req);
  } catch (e) {
    return sendJson(res, 400, { ok: false, error: e instanceof Error ? e.message : "nederīgs JSON" });
  }

  if (path === "/http") {
    const superUrl = validCarinfoSuperSearchUrl(body.url);
    if (!superUrl) return sendJson(res, 400, { ok: false, error: "url nav car.info super-search" });
    log(`vinscan http ${listingsUrlLog(superUrl)}`);
    const out = await fetchCarinfoSuperSearchHttp(superUrl);
    log(`vinscan http ${out.ok ? `HTTP ${out.status}` : "kļūda"} ${out.elapsedMs ?? 0} ms`);
    return sendJson(res, 200, out);
  }

  if (path === "/page") {
    const pageUrl = validVinScanPageUrl(body.url);
    if (!pageUrl) return sendJson(res, 400, { ok: false, error: "url nav atļauts VIN SCAN hosts" });
    const superUrl = validCarinfoSuperSearchUrl(pageUrl);
    if (superUrl) {
      // JSON XHR. Chrome page.goto te saņem 403 un gaida ~52 s. Plain HTTP atdod JSON.
      log(`vinscan http (page) ${listingsUrlLog(superUrl)}`);
      const out = await fetchCarinfoSuperSearchHttp(superUrl);
      log(`vinscan http ${out.ok ? `HTTP ${out.status}` : "kļūda"} ${out.elapsedMs ?? 0} ms`);
      return sendJson(res, 200, out);
    }
    const shared = vinScanLanes.peek(pageUrl);
    if (!shared && vinScanLanes.queueLength >= MAX_QUEUE) return sendJson(res, 503, { ok: false, error: "rinda pilna" });
    if (!shared && state.countFetch("vinscan", VINSCAN_MAX_FETCHES_PER_DAY)) {
      return sendJson(res, 429, { ok: false, error: `dienas limits ${VINSCAN_MAX_FETCHES_PER_DAY} nolasīšanas VIN SCAN` });
    }
    const pageHost = vinScanPageHost(pageUrl);
    log(`vinscan page ${listingsUrlLog(pageUrl)} (rinda ${vinScanLanes.queueLength} host ${pageHost})`);
    try {
      const out = await vinScanLanes.run(pageUrl, async () => {
        const started = Date.now();
        const { page, context, close } = await openProfile(vinScanProfileName(pageHost), { headless: false, timeoutMs: 55_000 });
        try {
          const captcha = pageHost === "adify.lv" ? captchaFor("adify") : undefined;
          const got = await fetchVinScanPageHtml(page, pageUrl, { context, timeoutMs: 52_000, captcha, captchaSource: "adify" });
          return { ok: true, ...got, elapsedMs: Date.now() - started };
        } finally {
          await close();
        }
      });
      log(`vinscan page HTTP ${out.status} ${out.elapsedMs} ms ${out.finalUrl ? listingsUrlLog(out.finalUrl) : ""}`);
      if (!vinScanFinalUrlAllowed(out.finalUrl)) {
        log("vinscan page: novirze ārpus atļautajiem hostiem, HTML neatdod");
        return sendJson(res, 502, { ok: false, error: "novirze ārpus atļautajiem hostiem" });
      }
      return sendJson(res, 200, out);
    } catch (e) {
      const note = e instanceof Error ? e.message.split("\n")[0].slice(0, 200) : "nezināma kļūda";
      log(`vinscan page kļūda: ${note}`);
      return sendJson(res, 500, { ok: false, error: note });
    }
  }

  if (path === "/vinsource") {
    const reqd = validVinSourceRequest(body);
    if (!reqd.ok) return sendJson(res, 400, { ok: false, error: reqd.error });
    if (reqd.source === "kfz_at") return handleKfzVinSource(res, reqd.vin, reqd.date, reqd.noCache);
    const { source, vin } = reqd;
    const key = vinSourceLaneKey(source, vin);
    if (reqd.noCache) {
      vinSourceCache.delete(key);
      log(`vinsource ${source} nocache (pārskenēt)`);
    }
    const hit = vinSourceCache.get(key);
    if (hit) {
      log(`vinsource ${source} kešs ${hit.kind}`);
      return sendJson(res, 200, { ok: true, source, vin, ...hit });
    }
    const shared = vinScanLanes.peek(key);
    if (!shared && source === "carfax_eu" && carfaxCooldown.remainingMs() > 0 && captchaFor("carfax_eu")) {
      // Atdzišanas laikā Chrome neatveram; ja risinātājs ieslēgts - tikai HTTP + reCAPTCHA v2 Enterprise.
      const started = Date.now();
      const solved = await readCarfaxWithSolver(vin, captchaFor("carfax_eu"));
      if (solved && (solved.kind === "found" || solved.kind === "none")) {
        const out = { ...solved, elapsedMs: Date.now() - started };
        vinSourceCache.set(key, out);
        carfaxCooldown.record(out);
        log(`vinsource ${source} ${out.kind} ${out.elapsedMs} ms (risinātājs atdzišanas laikā)`);
        return sendJson(res, 200, { ok: true, source, vin, cached: false, ...out });
      }
    }
    if (!shared && source === "carfax_eu" && carfaxCooldown.remainingMs() > 0) {
      const until = carfaxCooldown.untilIso();
      log(`vinsource ${source} atdziest līdz ${until} (reCAPTCHA)`);
      return sendJson(res, 200, {
        ok: true,
        source,
        vin,
        cached: false,
        kind: "blocked",
        note: `CARFAX.eu: pēc reCAPTCHA atteikuma pauze līdz ${new Date(until).toLocaleTimeString("lv-LV", { timeZone: "Europe/Riga", hour: "2-digit", minute: "2-digit" })} - pārbaudi pārlūka joslā`,
        cooldownUntil: until,
        elapsedMs: 0,
      });
    }
    if (!shared && vinScanLanes.queueLength >= MAX_QUEUE) return sendJson(res, 503, { ok: false, error: "rinda pilna" });
    if (!shared && state.countFetch("vinscan", VINSCAN_MAX_FETCHES_PER_DAY)) {
      return sendJson(res, 429, { ok: false, error: `dienas limits ${VINSCAN_MAX_FETCHES_PER_DAY} nolasīšanas VIN SCAN` });
    }
    log(`vinsource ${source} (rinda ${vinScanLanes.queueLength})`);
    try {
      // Visi vinsource darbi dala vienu joslu (viens hosts) - viens Chrome vienlaikus šiem avotiem.
      const out = await vinScanLanes.run(key, async () => {
        const started = Date.now();
        const { page, close } = await openProfile(`vinsource-${source}`, { headless: false, timeoutMs: 20_000 });
        try {
          const budget = Math.max(5_000, VINSOURCE_TIMEOUT_MS - (Date.now() - started));
          const got = await readVinSource(page, source, vin, { timeoutMs: budget, captcha: captchaFor(source) });
          return { ...got, elapsedMs: Date.now() - started };
        } finally {
          await close();
        }
      });
      vinSourceCache.set(key, out);
      if (source === "carfax_eu" && !shared) carfaxCooldown.record(out);
      log(`vinsource ${source} ${out.kind} ${out.elapsedMs} ms${out.note ? ` (${out.note})` : ""}`);
      return sendJson(res, 200, { ok: true, source, vin, cached: false, ...out });
    } catch (e) {
      const note = e instanceof Error ? e.message.split("\n")[0].slice(0, 200) : "nezināma kļūda";
      log(`vinsource ${source} kļūda: ${note}`);
      return sendJson(res, 500, { ok: false, error: note });
    }
  }

  const loginMatch = path.match(/^\/login\/(openlane|auto1|autobid|ecarstrade)(\/close)?$/);
  if (loginMatch) {
    const platform = loginMatch[1];
    if (loginMatch[2]) {
      const closed = await closeManualLogin(platform);
      return sendJson(res, closed.ok ? 200 : 404, closed);
    }
    if (browserQueue.queueLength > 0 && !manual.close) return sendJson(res, 503, { ok: false, error: "pārlūks aizņemts, mēģini pēc brīža" });
    return sendJson(res, 200, await startManualLogin(platform));
  }

  const platform = String(body.platform ?? "").trim();
  if (!PLATFORMS.includes(platform)) return sendJson(res, 400, { ok: false, error: "platform: openlane | auto1 | autobid | ecarstrade" });

  if (path === "/session/check") {
    if (browserQueue.queueLength >= MAX_QUEUE) return sendJson(res, 503, { ok: false, error: "rinda pilna" });
    const out = await browserQueue.run(`session:${platform}`, async () => {
      const { page, close } = await openProfile(platform);
      try {
        return await ensureSession(platform, page);
      } finally {
        await close();
      }
    });
    return sendJson(res, 200, { ok: out.status === "ok", ...out });
  }

  if (path === "/detail") {
    const detailUrl = validDetailUrl(platform, body.url);
    if (!detailUrl) return sendJson(res, 400, { ok: false, status: "error", error: "url nav Auto1/Openlane auto detaļu lapa" });
    if (browserQueue.queueLength >= MAX_QUEUE) return sendJson(res, 503, { ok: false, status: "error", error: "rinda pilna" });
    if (state.countFetch("detail", DETAIL_MAX_FETCHES_PER_DAY)) {
      return sendJson(res, 429, { ok: false, status: "error", error: `dienas limits ${DETAIL_MAX_FETCHES_PER_DAY} detaļu lapas` });
    }
    log(`${platform} detail ${listingsUrlLog(detailUrl)} (rinda ${browserQueue.queueLength})`);
    try {
      const out = await browserQueue.run(`detail:${platform}`, async () => {
        const started = Date.now();
        const p = platforms[platform];
        const { page, close } = await openProfile(platform);
        try {
          const session = await ensureSession(platform, page);
          if (session.status !== "ok") return { ok: false, status: session.status, note: session.note, detail: null, elapsedMs: Date.now() - started };
          const r = await fetchAuctionDetail(page, platform, detailUrl, { log, hasChallenge: hasCaptchaOrChallenge });
          return { ok: r.status === "ok", status: r.status, note: r.note, detail: r.detail, apis: r.apis, elapsedMs: Date.now() - started };
        } finally {
          if (typeof p.persistSession === "function") await p.persistSession(page).catch(() => undefined);
          await close();
        }
      });
      log(`${platform} detail ${out.status} ${out.elapsedMs} ms ${out.note ?? ""}`);
      return sendJson(res, 200, out);
    } catch (e) {
      const note = e instanceof Error ? e.message.split("\n")[0].slice(0, 200) : "nezināma kļūda";
      log(`${platform} detail kļūda: ${note}`);
      return sendJson(res, 500, { ok: false, status: "error", note, detail: null });
    }
  }

  if (path === "/lot-vins") {
    if (!LOT_VIN_PLATFORMS.includes(platform)) return sendJson(res, 400, { ok: false, status: "error", error: "platform: openlane | autobid" });
    const asked = Array.isArray(body.urls) ? body.urls.slice(0, LOT_VIN_MAX_URLS).map((u) => String(u ?? "").slice(0, 600)) : [];
    if (asked.length === 0) return sendJson(res, 400, { ok: false, status: "error", error: `urls: 1-${LOT_VIN_MAX_URLS} lotes saites` });
    if (browserQueue.queueLength >= MAX_QUEUE) return sendJson(res, 503, { ok: false, status: "error", error: "rinda pilna" });
    const slots = asked.map((raw) => ({ raw, url: validLotUrl(platform, raw) }));
    const validCount = slots.filter((slot) => slot.url).length;
    const errorResults = () => slots.map((slot) => lotVinResult(slot.raw, null, { status: "error" }));
    if (validCount === 0) return sendJson(res, 200, { ok: true, status: "ok", note: "nevienas derīgas lotes saites", results: errorResults(), elapsedMs: 0 });
    const limitNote = `dienas limits ${LOTVIN_MAX_PER_DAY} lotu VIN`;
    if (state.fetchLimitReached("lotvin", LOTVIN_MAX_PER_DAY)) return sendJson(res, 429, { ok: false, status: "error", error: limitNote });
    log(`${platform} lot-vins ${validCount} lotes (rinda ${browserQueue.queueLength})`);
    try {
      const out = await browserQueue.run(`lot-vins:${platform}`, async () => {
        const started = Date.now();
        const p = platforms[platform];
        const { page, close } = await openProfile(platform);
        try {
          const session = await ensureSession(platform, page);
          if (session.status !== "ok") return { ok: true, status: session.status, note: session.note, results: [], elapsedMs: Date.now() - started };
          const r = await fetchLotVins(page, platform, slots, {
            log,
            hasChallenge: hasCaptchaOrChallenge,
            countOpen: () => state.countFetch("lotvin", LOTVIN_MAX_PER_DAY),
            limitNote,
          });
          return { ok: true, status: r.status, note: r.note, results: r.results, elapsedMs: Date.now() - started };
        } finally {
          if (typeof p.persistSession === "function") await p.persistSession(page).catch(() => undefined);
          await close();
        }
      });
      log(`${platform} lot-vins ${out.status} ${out.results.length} rezultāti ${out.elapsedMs} ms`);
      return sendJson(res, 200, out);
    } catch (e) {
      const note = e instanceof Error ? e.message.split("\n")[0].slice(0, 200) : "nezināma kļūda";
      log(`${platform} lot-vins kļūda: ${note}`);
      return sendJson(res, 500, { ok: false, status: "error", note, results: [] });
    }
  }

  if (path === "/fetch") {
    const sourceUrl = validSourceUrl(body.sourceUrl, platform);
    if (!sourceUrl) return sendJson(res, 400, { ok: false, error: "sourceUrl neatbilst platformas hostam" });
    const orderId = String(body.orderId ?? "").slice(0, 80);
    const maxPages = Math.min(MAX_PAGES, Math.max(1, Number(body.maxPages) || MAX_PAGES));
    const needPriceIds = Array.isArray(body.needPriceIds)
      ? body.needPriceIds.map((id) => String(id ?? "").replace(/\D/g, "")).filter(Boolean).slice(0, 200)
      : [];
    if (browserQueue.queueLength >= MAX_QUEUE) return sendJson(res, 503, { ok: false, error: "rinda pilna" });
    const fetchKey = listingsFetchKey(platform, sourceUrl);
    const reuse = inflightFetches.get(fetchKey);
    if (reuse) {
      log(`${platform} fetch ${orderId} ${listingsUrlLog(sourceUrl)} reuse in-flight (rinda ${browserQueue.queueLength})`);
      try {
        const out = await reuse;
        return sendJson(res, 200, { ...out, orderId });
      } catch (e) {
        const note = e instanceof Error ? e.message.split("\n")[0].slice(0, 200) : "nezināma kļūda";
        return sendJson(res, 500, { ok: false, status: "error", note, items: [], orderId });
      }
    }
    const paused = fetchBackoff.blocked(platform);
    if (paused) {
      const note = `${platforms[platform].label}: atkāpe līdz ${paused.until} pēc secīgām kļūdām (${paused.note}).`;
      log(`${platform} fetch ${orderId} izlaists - ${note}`);
      return sendJson(res, 200, { ok: false, status: paused.status, note, backoffUntil: paused.until, items: [], raw: null, pagesFetched: 0, pageCount: 0, orderId });
    }
    if (state.countFetch(platform, MAX_FETCHES_PER_DAY)) {
      return sendJson(res, 429, { ok: false, status: "error", error: `dienas limits ${MAX_FETCHES_PER_DAY} nolasīšanas šai platformai` });
    }
    log(`${platform} fetch ${orderId} ${listingsUrlLog(sourceUrl)} (rinda ${browserQueue.queueLength})`);
    const job = browserQueue.run(`fetch:${platform}`, () => runFetch({ platform, sourceUrl, orderId, maxPages, needPriceIds }));
    inflightFetches.set(fetchKey, job);
    try {
      const out = await job;
      if (out.raw) out.raw = sanitizeAutobidRelayRaw(out.raw);
      log(`${platform} ${out.status} ${out.items.length} auto ${out.elapsedMs} ms ${out.note ?? ""}`);
      const pauseUntil = fetchBackoff.record(platform, { status: out.status, itemCount: out.items.length, note: out.note });
      if (pauseUntil) log(`${platform} atkāpe līdz ${pauseUntil} (${out.status}: ${out.note ?? ""})`);
      return sendJson(res, 200, out);
    } catch (e) {
      const note = e instanceof Error ? e.message.split("\n")[0].slice(0, 200) : "nezināma kļūda";
      state.setFetch(platform, "error", note);
      log(`${platform} kļūda: ${note}`);
      fetchBackoff.record(platform, { status: "error", note });
      return sendJson(res, 500, { ok: false, status: "error", note, items: [], orderId });
    } finally {
      inflightFetches.delete(fetchKey);
    }
  }

  return sendJson(res, 404, { ok: false, error: "nezināms ceļš" });
});

server.requestTimeout = 0;
server.headersTimeout = 65_000;
server.on("upgrade", (req, socket, head) => {
  const url = new URL(req.url ?? "/", `http://${HOST}:${PORT}`);
  const path = stripPrefix(url.pathname);
  const vncReq = parseVncRequestPath(path) || parseVncRequestPath(url.pathname);
  if (!vncReq || !manual.vncToken || !tokensEqual(vncReq.token, manual.vncToken)) {
    try {
      socket.write("HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n");
    } catch {
      /* ignore */
    }
    socket.destroy();
    return;
  }
  proxyVncUpgrade(req, socket, head, vncReq.rest, url.search);
});
server.listen(PORT, HOST, () => {
  log(`klausās http://${HOST}:${PORT}, profili ${process.env.LISTINGS_PROFILES_DIR || "/var/lib/provin-listings/profiles"}, DISPLAY=${process.env.DISPLAY ?? "nav"}`);
});

for (const sig of ["SIGINT", "SIGTERM"]) {
  process.on(sig, async () => {
    log(`${sig}, saglabāju stāvokli`);
    await state.save();
    process.exit(0);
  });
}
