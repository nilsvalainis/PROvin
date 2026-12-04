import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";

import {
  captchaSolverConfig,
  carfaxRecordCheckWithSolver,
  createCaptchaBudget,
  solveCloudflareChallengeInPage,
  twoCaptchaSolve,
} from "./captcha-solver.mjs";
import { readVinSource } from "./vinsource-page.mjs";

const KEY = "k".repeat(32);
const ON = { TWOCAPTCHA_API_KEY: KEY, CARFAX_CAPTCHA_SOLVER: "1", ADIFY_CAPTCHA_SOLVER: "1", BIDCARS_CAPTCHA_SOLVER: "1" };

function budgetFor(env, extra = {}) {
  const logs = [];
  const cfg = captchaSolverConfig(env);
  const budget = createCaptchaBudget({ cfg, log: (m) => logs.push(m), ...extra });
  return { cfg, budget, logs };
}

test("konfigurācija: noklusējumā visi karogi OFF, 20/dienā, 1 $", () => {
  const cfg = captchaSolverConfig({ TWOCAPTCHA_API_KEY: KEY });
  assert.equal(cfg.sources.carfax_eu.enabled, false);
  assert.equal(cfg.sources.adify.enabled, false);
  assert.equal(cfg.sources.bid_cars.enabled, false);
  assert.equal(cfg.sources.carfax_eu.dailyMax, 20);
  assert.equal(cfg.dailyUsdCap, 1);
  const { budget } = budgetFor({ TWOCAPTCHA_API_KEY: KEY });
  assert.deepEqual(budget.allow("carfax_eu"), { ok: false, reason: "izslēgts" });
});

test("bez atslēgas risinātājs izslēgts arī ar karogu", () => {
  const { budget } = budgetFor({ CARFAX_CAPTCHA_SOLVER: "1" });
  assert.equal(budget.allow("carfax_eu").ok, false);
});

test("dienas skaita limits pa avotiem un žurnāls bez atslēgas", () => {
  const { budget, logs } = budgetFor({ ...ON, CARFAX_CAPTCHA_DAILY_MAX: "2" });
  assert.equal(budget.allow("carfax_eu").ok, true);
  budget.record("carfax_eu", { ok: true, costUsd: 0.0028 });
  budget.record("carfax_eu", { ok: false, costUsd: 0 });
  assert.deepEqual(budget.allow("carfax_eu"), { ok: false, reason: "dienas limits 2 risinājumi" });
  assert.equal(budget.allow("adify").ok, true);
  assert.match(logs[0], /captcha carfax_eu ok 0\.0028 \$ \| šodien 1\/2, kopā 0\.0028\/1 \$/);
  assert.ok(logs.every((l) => !l.includes(KEY)));
});

test("kopējie USD griesti visiem avotiem", () => {
  const { budget } = budgetFor({ ...ON, CAPTCHA_DAILY_USD_CAP: "0.004" });
  budget.record("adify", { ok: true, costUsd: 0.0014 });
  budget.record("bid_cars", { ok: true, costUsd: 0.0014 });
  assert.deepEqual(budget.allow("carfax_eu"), { ok: false, reason: "dienas izmaksu griesti 0.004 $" });
  assert.equal(budget.allow("adify").ok, false);
});

test("skaitītājs saglabājas failā un jaunā Rīgas dienā atiestatās", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "captcha-budget-"));
  const file = path.join(dir, "b.json");
  let t = Date.parse("2026-12-03T10:00:00Z");
  const a = budgetFor({ ...ON, ADIFY_CAPTCHA_DAILY_MAX: "1" }, { file, now: () => t });
  a.budget.record("adify", { ok: true, costUsd: 0.0014 });
  const b = budgetFor({ ...ON, ADIFY_CAPTCHA_DAILY_MAX: "1" }, { file, now: () => t });
  assert.equal(b.budget.allow("adify").ok, false);
  assert.equal(b.budget.snapshot().sources.adify.used, 1);
  t = Date.parse("2026-12-03T22:30:00Z"); // Rīgā jau 04.12
  assert.equal(b.budget.allow("adify").ok, true);
  fs.rmSync(dir, { recursive: true, force: true });
});

function fakeFetch(script) {
  const calls = [];
  const impl = async (url, init) => {
    const body = JSON.parse(init.body);
    calls.push({ url, body });
    const next = script.shift();
    return { json: async () => next };
  };
  return { impl, calls };
}

test("twoCaptchaSolve: createTask -> processing -> ready ar cost", async () => {
  const f = fakeFetch([{ errorId: 0, taskId: 77 }, { errorId: 0, status: "processing" }, { errorId: 0, status: "ready", cost: "0.0028", solution: { gRecaptchaResponse: "TOK", userAgent: "UA" } }]);
  const out = await twoCaptchaSolve({ type: "RecaptchaV2EnterpriseTaskProxyless" }, { apiKey: KEY, fetchImpl: f.impl, sleep: async () => undefined });
  assert.deepEqual(out, { ok: true, token: "TOK", userAgent: "UA", costUsd: 0.0028 });
  assert.equal(f.calls[0].url, "https://api.2captcha.com/createTask");
  assert.equal(f.calls[1].body.taskId, 77);
});

test("twoCaptchaSolve: kļūdā atslēga netiek atklāta", async () => {
  const f = fakeFetch([{ errorId: 1, errorCode: `ERROR_KEY ${KEY}` }]);
  const out = await twoCaptchaSolve({}, { apiKey: KEY, fetchImpl: f.impl, sleep: async () => undefined });
  assert.equal(out.ok, false);
  assert.ok(!out.reason.includes(KEY));
});

test("CARFAX ar risinātāju: v2 Enterprise žetons -> record-check ar g-recaptcha-token", async () => {
  const { cfg, budget, logs } = budgetFor(ON);
  const solveCalls = [];
  let fetched = "";
  const got = await carfaxRecordCheckWithSolver("WBA5R1C09LFZ00102", {
    cfg,
    budget,
    solve: async (task) => {
      solveCalls.push(task);
      return { ok: true, token: "T0K", userAgent: "UA", costUsd: 0.0028 };
    },
    fetchImpl: async (url) => {
      fetched = url;
      return { status: 200, text: async () => JSON.stringify({ recordCheck: { displayRecords: 3 } }) };
    },
  });
  assert.equal(solveCalls[0].type, "RecaptchaV2EnterpriseTaskProxyless");
  assert.equal(solveCalls[0].websiteKey, "6LftkLwpAAAAAKa110Q0b713J19LK4xOGiKwdf8g");
  assert.match(fetched, /record-check\/WBA5R1C09LFZ00102\?lang=en&g-recaptcha-token=T0K$/);
  assert.equal(got.status, 200);
  assert.equal(budget.snapshot().sources.carfax_eu.used, 1);
  assert.match(logs[0], /carfax_eu ok/);
});

test("CARFAX ar risinātāju: karogs OFF -> nekas netiek maksāts", async () => {
  const { cfg, budget } = budgetFor({ TWOCAPTCHA_API_KEY: KEY });
  let called = false;
  const got = await carfaxRecordCheckWithSolver("X", { cfg, budget, solve: async () => ((called = true), { ok: false }) });
  assert.equal(got.skipped, true);
  assert.equal(called, false);
});

test("readVinSource CARFAX: Chrome 403 -> viens risinājums -> found", async () => {
  const { cfg, budget } = budgetFor(ON);
  let pending = null;
  const page = {
    goto: async () => ({ status: () => 200 }),
    title: async () => "CARFAX",
    waitForTimeout: async () => undefined,
    $: async () => null,
    waitForSelector: async () => ({ click: async () => undefined, fill: async () => undefined, type: async () => undefined }),
    waitForResponse: (pred) => new Promise((resolve) => (pending = { pred, resolve })),
    keyboard: {
      press: async () => {
        const url = "https://web-backend.carfax.eu/api/v1/record-check/TMBJH9NP4H7590004?recaptchaToken=x";
        pending.resolve({ url: () => url, status: () => 403, text: async () => '"INVALID_CAPTCHA"' });
      },
    },
  };
  let checks = 0;
  const out = await readVinSource(page, "carfax_eu", "TMBJH9NP4H7590004", {
    timeoutMs: 40_000,
    captcha: {
      cfg,
      budget,
      carfaxCheck: async () => {
        checks += 1;
        return { status: 200, text: JSON.stringify({ recordCheck: { displayRecords: 5 } }) };
      },
    },
  });
  assert.equal(checks, 1);
  assert.equal(out.kind, "found");
  assert.equal(out.solver, true);
});

test("Cloudflare challenge: Turnstile parametri -> 2Captcha uzdevums -> callback", async () => {
  const { cfg, budget } = budgetFor(ON);
  const params = { sitekey: "0x4AAAAAAADnPIDROrmt1Wwj", action: "managed", cData: "cd", chlPageData: "pd", ua: "UA" };
  let callbackToken = "";
  const page = {
    evaluate: async (fn, arg) => (arg === undefined ? params : ((callbackToken = arg), true)),
  };
  const tasks = [];
  const out = await solveCloudflareChallengeInPage(page, {
    source: "bid_cars",
    url: "https://bid.cars/en/",
    cfg,
    budget,
    solve: async (task) => (tasks.push(task), { ok: true, token: "CF", costUsd: 0.0014 }),
    sleep: async () => undefined,
  });
  assert.equal(out.ok, true);
  assert.deepEqual(tasks[0], {
    type: "TurnstileTaskProxyless",
    websiteURL: "https://bid.cars/en/",
    websiteKey: "0x4AAAAAAADnPIDROrmt1Wwj",
    action: "managed",
    data: "cd",
    pagedata: "pd",
    userAgent: "UA",
  });
  assert.equal(callbackToken, "CF");
  assert.equal(budget.snapshot().usd, 0.0014);
});

test("Cloudflare challenge: karogs OFF vai limits -> netiek risināts", async () => {
  const off = budgetFor({ TWOCAPTCHA_API_KEY: KEY });
  let solved = 0;
  const page = { evaluate: async () => ({ sitekey: "x" }) };
  const a = await solveCloudflareChallengeInPage(page, { source: "adify", url: "u", cfg: off.cfg, budget: off.budget, solve: async () => (solved++, { ok: true }) });
  assert.equal(a.tried, false);
  const lim = budgetFor({ ...ON, ADIFY_CAPTCHA_DAILY_MAX: "1" });
  lim.budget.record("adify", { ok: true, costUsd: 0.0014 });
  const b = await solveCloudflareChallengeInPage(page, { source: "adify", url: "u", cfg: lim.cfg, budget: lim.budget, solve: async () => (solved++, { ok: true }) });
  assert.match(b.note, /dienas limits 1/);
  assert.equal(solved, 0);
});

test("bid.cars: izaicinājums nenokrīt -> risinātājs; bez captcha opts paliek blocked", async () => {
  let title = "Just a moment...";
  const page = {
    goto: async () => ({ status: () => 403 }),
    title: async () => title,
    waitForTimeout: async () => undefined,
  };
  const plain = await readVinSource(page, "bid_cars", "TMBJH9NP4H7590004", { timeoutMs: 1_500 });
  assert.equal(plain.kind, "blocked");
  const { cfg, budget } = budgetFor(ON);
  let calls = 0;
  const out = await readVinSource(page, "bid_cars", "TMBJH9NP4H7590004", {
    timeoutMs: 1_500,
    captcha: { cfg, budget, solveChallenge: async () => (calls++, { ok: false, note: "captcha: dienas limits 20 risinājumi" }) },
  });
  assert.equal(calls, 1);
  assert.equal(out.kind, "blocked");
  assert.match(out.note, /dienas limits/);
});
