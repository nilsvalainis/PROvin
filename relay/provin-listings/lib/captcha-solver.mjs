/**
 * Maksas captcha risinātājs relejam (2Captcha, atslēga TWOCAPTCHA_API_KEY - nekad nedrukāt).
 * Nila norāde 03.12: CARFAX.eu, Adify un bid.cars bloķē serveri ar reCAPTCHA / Cloudflare -
 * izmantojam esošo apmaksāto captcha pakalpojumu, bet ar karogiem (noklusējumā OFF),
 * dienas skaita limitu katram avotam un kopējo dienas USD griestu.
 *
 * Avoti un aizsardzība (pārbaudīts dzīvi 03.12):
 *  - carfax_eu: reCAPTCHA Enterprise v3 (vērtējums), backend pieņem arī v2 Enterprise žetonu
 *    `g-recaptcha-token` (lapas pašas rezerve). v3 risinātāja žetons -> 403, v2 Enterprise -> 200.
 *  - adify, bid_cars: Cloudflare managed challenge (Turnstile challenge lapā). Risinām
 *    `TurnstileTaskProxyless` ar action/cData/chlPageData un izsaucam lapas callback -> cf_clearance.
 *
 * Karogi: CARFAX_CAPTCHA_SOLVER, ADIFY_CAPTCHA_SOLVER, BIDCARS_CAPTCHA_SOLVER (=1 ieslēdz).
 * Limiti: <AVOTS>_CAPTCHA_DAILY_MAX (noklusējums 20), CAPTCHA_DAILY_USD_CAP (noklusējums 1).
 */
import fs from "node:fs";
import path from "node:path";

export const CAPTCHA_SOURCES = {
  carfax_eu: { flag: "CARFAX_CAPTCHA_SOLVER", max: "CARFAX_CAPTCHA_DAILY_MAX", estUsd: 0.003, label: "CARFAX.eu" },
  adify: { flag: "ADIFY_CAPTCHA_SOLVER", max: "ADIFY_CAPTCHA_DAILY_MAX", estUsd: 0.0015, label: "Adify" },
  bid_cars: { flag: "BIDCARS_CAPTCHA_SOLVER", max: "BIDCARS_CAPTCHA_DAILY_MAX", estUsd: 0.0015, label: "bid.cars" },
};

export const CAPTCHA_DEFAULT_DAILY_MAX = 20;
export const CAPTCHA_DEFAULT_DAILY_USD_CAP = 1;

/** CARFAX.eu (no lapas JS 03.12). v3 = Enterprise vērtējums, v2 = Enterprise rezerve. */
export const CARFAX_RECAPTCHA_V3_SITEKEY = "6LdxU7wpAAAAAPm40M_x_ootvpGonaf30A1ik0G0";
export const CARFAX_RECAPTCHA_V2_SITEKEY = "6LftkLwpAAAAAKa110Q0b713J19LK4xOGiKwdf8g";

const TWOCAPTCHA_BASE = "https://api.2captcha.com";

function flagOn(raw) {
  return /^(1|true|yes|on)$/i.test(String(raw ?? "").trim());
}

function positiveNumber(raw, fallback) {
  const n = Number(String(raw ?? "").trim());
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

export function captchaSolverConfig(env = process.env) {
  const apiKey = String(env.TWOCAPTCHA_API_KEY ?? "").trim();
  const sources = {};
  for (const [id, meta] of Object.entries(CAPTCHA_SOURCES)) {
    sources[id] = {
      enabled: flagOn(env[meta.flag]),
      dailyMax: Math.floor(positiveNumber(env[meta.max], CAPTCHA_DEFAULT_DAILY_MAX)),
    };
  }
  return {
    hasKey: apiKey.length > 8,
    apiKey,
    dailyUsdCap: positiveNumber(env.CAPTCHA_DAILY_USD_CAP, CAPTCHA_DEFAULT_DAILY_USD_CAP),
    sources,
  };
}

/** Vai avotam drīkst saukt risinātāju (karogs + atslēga). Limitus pārbauda budžets. */
export function captchaSourceEnabled(cfg, source) {
  return Boolean(cfg?.hasKey && cfg.sources?.[source]?.enabled);
}

function rigaDay(ms) {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Riga" }).format(new Date(ms));
}

/**
 * Dienas skaitītājs (Rīgas datums): kopā USD + risinājumi pa avotiem. Glabā JSON failā,
 * lai restarts limitu neatiestata. Žurnālā tikai skaitļi, bez atslēgām.
 */
export function createCaptchaBudget(opts = {}) {
  const cfg = opts.cfg ?? captchaSolverConfig();
  const file = opts.file ?? "";
  const now = typeof opts.now === "function" ? opts.now : () => Date.now();
  const log = typeof opts.log === "function" ? opts.log : () => undefined;
  let day = { date: "", usd: 0, counts: {}, failed: 0 };
  if (file) {
    try {
      const raw = JSON.parse(fs.readFileSync(file, "utf8"));
      if (raw && typeof raw === "object") day = { date: String(raw.date ?? ""), usd: Number(raw.usd) || 0, counts: raw.counts ?? {}, failed: Number(raw.failed) || 0 };
    } catch {
      /* jauns fails */
    }
  }
  const roll = () => {
    const today = rigaDay(now());
    if (day.date !== today) day = { date: today, usd: 0, counts: {}, failed: 0 };
  };
  const save = () => {
    if (!file) return;
    try {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(`${file}.tmp`, JSON.stringify(day));
      fs.renameSync(`${file}.tmp`, file);
    } catch {
      /* skaitītājs paliek atmiņā */
    }
  };
  return {
    /** {ok:true} vai {ok:false, reason} - pirms katra maksas risinājuma. */
    allow(source) {
      roll();
      if (!captchaSourceEnabled(cfg, source)) return { ok: false, reason: "izslēgts" };
      const meta = CAPTCHA_SOURCES[source];
      const used = Number(day.counts[source] ?? 0);
      const max = cfg.sources[source].dailyMax;
      if (used >= max) return { ok: false, reason: `dienas limits ${max} risinājumi` };
      if (day.usd + meta.estUsd > cfg.dailyUsdCap + 1e-9) {
        return { ok: false, reason: `dienas izmaksu griesti ${cfg.dailyUsdCap} $` };
      }
      return { ok: true };
    },
    /** Pieskaita risinājumu (arī neveiksmīgu - par to 2Captcha parasti neprasa, bet skaitām pret limitu). */
    record(source, { costUsd, ok, note } = {}) {
      roll();
      const meta = CAPTCHA_SOURCES[source];
      const cost = Number.isFinite(Number(costUsd)) && Number(costUsd) >= 0 ? Number(costUsd) : ok ? meta.estUsd : 0;
      day.counts[source] = Number(day.counts[source] ?? 0) + 1;
      day.usd = Math.round((day.usd + cost) * 1e5) / 1e5;
      if (!ok) day.failed += 1;
      save();
      log(
        `captcha ${source} ${ok ? "ok" : "neizdevās"} ${cost.toFixed(4)} $ | šodien ${day.counts[source]}/${cfg.sources[source].dailyMax}, kopā ${day.usd.toFixed(4)}/${cfg.dailyUsdCap} $${note ? ` (${note})` : ""}`,
      );
    },
    snapshot() {
      roll();
      const sources = {};
      for (const id of Object.keys(CAPTCHA_SOURCES)) {
        sources[id] = { enabled: captchaSourceEnabled(cfg, id), used: Number(day.counts[id] ?? 0), dailyMax: cfg.sources[id].dailyMax };
      }
      return { date: day.date, usd: day.usd, dailyUsdCap: cfg.dailyUsdCap, failed: day.failed, hasKey: cfg.hasKey, sources };
    },
  };
}

const defaultSleep = (ms) => new Promise((r) => setTimeout(r, ms));

function redactKey(text, apiKey) {
  const s = String(text ?? "");
  return apiKey && apiKey.length > 4 ? s.split(apiKey).join("***") : s;
}

/**
 * 2Captcha createTask / getTaskResult. Atgriež {ok, token, userAgent, costUsd} vai {ok:false, reason}.
 */
export async function twoCaptchaSolve(task, deps = {}) {
  const apiKey = String(deps.apiKey ?? "").trim();
  if (apiKey.length < 8) return { ok: false, reason: "nav TWOCAPTCHA_API_KEY" };
  const fetchImpl = deps.fetchImpl ?? fetch;
  const sleep = deps.sleep ?? defaultSleep;
  const now = deps.now ?? Date.now;
  const deadline = now() + (deps.timeoutMs ?? 120_000);
  const post = async (endpoint, body) => {
    const res = await fetchImpl(`${TWOCAPTCHA_BASE}/${endpoint}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    return res.json();
  };
  try {
    const created = await post("createTask", { clientKey: apiKey, task });
    if (!created || Number(created.errorId ?? 0) !== 0 || !created.taskId) {
      return { ok: false, reason: `2Captcha: ${redactKey(created?.errorCode || created?.errorDescription || "createTask neizdevās", apiKey).slice(0, 120)}` };
    }
    await sleep(deps.firstPollMs ?? 5_000);
    while (now() < deadline) {
      const r = await post("getTaskResult", { clientKey: apiKey, taskId: created.taskId });
      if (r && Number(r.errorId ?? 0) !== 0) {
        return { ok: false, reason: `2Captcha: ${redactKey(r.errorCode || r.errorDescription || "kļūda", apiKey).slice(0, 120)}` };
      }
      if (r && r.status === "ready") {
        const sol = r.solution ?? {};
        const token = String(sol.gRecaptchaResponse ?? sol.token ?? "").trim();
        if (!token) return { ok: false, reason: "2Captcha: žetons tukšs" };
        return { ok: true, token, userAgent: String(sol.userAgent ?? ""), costUsd: Number(r.cost) };
      }
      await sleep(deps.pollMs ?? 4_000);
    }
    return { ok: false, reason: "2Captcha: žetons neatnāca laikā" };
  } catch (e) {
    return { ok: false, reason: `2Captcha: tīkls (${redactKey(e instanceof Error ? e.message : String(e), apiKey).slice(0, 100)})` };
  }
}

/**
 * Init skripts: pārtver `turnstile.render` Cloudflare challenge lapā, lai iegūtu sitekey/action/cData/chlPageData
 * un callback. Lapā neko neklikšķina; ja risinātājs izslēgts, parametri vienkārši netiek izmantoti.
 */
export const TURNSTILE_HOOK_SOURCE = `(() => {
  if (window.__provinTsHook) return; window.__provinTsHook = 1;
  const t = setInterval(() => {
    const ts = window.turnstile;
    if (!ts || ts.__provinHooked) return;
    ts.__provinHooked = 1; clearInterval(t);
    const orig = ts.render;
    ts.render = function (el, o) {
      try { window.__provinTs = { sitekey: o && o.sitekey, action: o && o.action, cData: o && o.cData, chlPageData: o && o.chlPageData, ua: navigator.userAgent }; window.__provinTsCb = o && o.callback; } catch (e) {}
      return orig ? orig.apply(this, arguments) : "";
    };
  }, 5);
  setTimeout(() => clearInterval(t), 30000);
})();`;

/** Uzliek hook lapai pirms navigācijas (fake lapām testos metodes var nebūt). */
export async function installTurnstileHook(page) {
  if (typeof page?.addInitScript === "function") await page.addInitScript({ content: TURNSTILE_HOOK_SOURCE }).catch(() => undefined);
}

/**
 * Cloudflare managed challenge lapā: ja ir pārtverti Turnstile parametri, karogs ieslēgts un budžets atļauj,
 * risina ar 2Captcha un izsauc lapas callback. Atgriež {tried, ok, note}.
 */
export async function solveCloudflareChallengeInPage(page, { source, url, cfg, budget, solve = twoCaptchaSolve, sleep = defaultSleep } = {}) {
  if (!captchaSourceEnabled(cfg, source)) return { tried: false, ok: false, note: "risinātājs izslēgts" };
  const params = await page.evaluate(() => window.__provinTs || null).catch(() => null);
  if (!params || !params.sitekey) return { tried: false, ok: false, note: "Turnstile parametri nav atrasti" };
  const allowed = budget.allow(source);
  if (!allowed.ok) return { tried: false, ok: false, note: `captcha: ${allowed.reason}` };
  const task = {
    type: "TurnstileTaskProxyless",
    websiteURL: url,
    websiteKey: params.sitekey,
    ...(params.action ? { action: params.action } : {}),
    ...(params.cData ? { data: params.cData } : {}),
    ...(params.chlPageData ? { pagedata: params.chlPageData } : {}),
    ...(params.ua ? { userAgent: params.ua } : {}),
  };
  const solved = await solve(task, { apiKey: cfg.apiKey, timeoutMs: 90_000 });
  if (!solved.ok) {
    budget.record(source, { ok: false, costUsd: 0, note: solved.reason });
    return { tried: true, ok: false, note: solved.reason };
  }
  const called = await page
    .evaluate((token) => {
      if (typeof window.__provinTsCb !== "function") return false;
      window.__provinTsCb(token);
      return true;
    }, solved.token)
    .catch(() => false);
  budget.record(source, { ok: Boolean(called), costUsd: solved.costUsd, note: called ? "Turnstile" : "callback nav" });
  if (!called) return { tried: true, ok: false, note: "Turnstile callback nav lapā" };
  await sleep(1_500);
  return { tried: true, ok: true, note: "Turnstile atrisināts" };
}

/**
 * CARFAX.eu pieejamības pārbaude bez Chrome: 2Captcha reCAPTCHA v2 Enterprise -> `record-check?g-recaptcha-token=`.
 * Atgriež {status, text} (kā Chrome atbilde) vai {skipped, note}.
 */
export async function carfaxRecordCheckWithSolver(vin, { cfg, budget, solve = twoCaptchaSolve, fetchImpl = fetch, userAgent } = {}) {
  const source = "carfax_eu";
  if (!captchaSourceEnabled(cfg, source)) return { skipped: true, note: "risinātājs izslēgts" };
  const allowed = budget.allow(source);
  if (!allowed.ok) return { skipped: true, note: `captcha: ${allowed.reason}` };
  const solved = await solve(
    { type: "RecaptchaV2EnterpriseTaskProxyless", websiteURL: "https://www.carfax.eu/", websiteKey: CARFAX_RECAPTCHA_V2_SITEKEY },
    { apiKey: cfg.apiKey, timeoutMs: 120_000 },
  );
  if (!solved.ok) {
    budget.record(source, { ok: false, costUsd: 0, note: solved.reason });
    return { skipped: true, note: solved.reason };
  }
  const url = `https://web-backend.carfax.eu/api/v1/record-check/${encodeURIComponent(vin)}?lang=en&g-recaptcha-token=${encodeURIComponent(solved.token)}`;
  let status = 0;
  let text = "";
  try {
    const res = await fetchImpl(url, {
      headers: {
        accept: "application/json",
        origin: "https://www.carfax.eu",
        referer: "https://www.carfax.eu/",
        "user-agent":
          solved.userAgent ||
          userAgent ||
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      },
    });
    status = res.status;
    text = await res.text();
  } catch (e) {
    text = "";
    status = 0;
  }
  const accepted = status === 200 || status === 404 || status === 422;
  budget.record(source, { ok: accepted, costUsd: solved.costUsd, note: `reCAPTCHA v2 Enterprise, HTTP ${status}` });
  return { status, text };
}
