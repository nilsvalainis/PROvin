/**
 * VIN SCAN avoti, kuru saturu veido JS (Tampermonkey saņem tukšu lapu, «page_not_ready»):
 *  - bid.cars: lapas iekšienē meklēšanas API `/app/search/en/vin-lot/{VIN}/true` -> lota lapa
 *    (pārdošanas vēsture, bojājumi, nobraukums, bildes ir lota HTML).
 *  - CARFAX.eu: sākumlapas forma -> `web-backend.carfax.eu/api/v1/record-check/{VIN}` JSON
 *    (bezmaksas pieejamības pārbaude, nekas netiek pirkts).
 *  - kfzgutachten.at: sākumlapas forma (VIN + 1. reģ. datums -> «Suchen») -> `POST /Home/Search` JSON
 *    (bezmaksas saraksts; atzinumus NEKAD nepērk - «Bestellen» neklikšķina).
 * Captcha/Turnstile/reCAPTCHA te neklikšķina. Maksas risinātājs (2Captcha, `captcha-solver.mjs`) tiek saukts
 * tikai, ja `opts.captcha` ir padots un avota karogs ieslēgts (CARFAX_CAPTCHA_SOLVER / BIDCARS_CAPTCHA_SOLVER),
 * ar dienas limitu; citādi atgriež `blocked`/`captcha` kā līdz šim.
 */
import {
  bidCarsSearchApiUrl,
  carfaxRecordCheckMatches,
  clipHtml,
  isCarfaxCaptchaReject,
  kfzSearchResponseMatches,
  readBidCarsSearch,
  readCarfaxRecordCheck,
  readKfzSearch,
  VINSOURCE_TIMEOUT_MS,
} from "./vinsource-logic.mjs";
import { carfaxRecordCheckWithSolver, installTurnstileHook, solveCloudflareChallengeInPage } from "./captcha-solver.mjs";

const CHALLENGE_TITLE_RE = /just a moment|attention required|security verification/i;

function left(deadline) {
  return Math.max(0, deadline - Date.now());
}

function stepTimeout(deadline, cap) {
  return Math.max(1_000, Math.min(cap, left(deadline) - 500));
}

async function goto(page, url, deadline, cap = 15_000) {
  try {
    return await page.goto(url, { waitUntil: "domcontentloaded", timeout: stepTimeout(deadline, cap) });
  } catch {
    return null;
  }
}

/** Gaida, kamēr Cloudflare JS izaicinājums nokrīt pats (bez klikšķiem). */
async function waitPastChallenge(page, deadline, capMs) {
  const end = Math.min(deadline, Date.now() + capMs);
  while (Date.now() < end) {
    const title = await page.title().catch(() => "");
    if (!CHALLENGE_TITLE_RE.test(title)) return true;
    await page.waitForTimeout(750);
  }
  const title = await page.title().catch(() => "");
  return !CHALLENGE_TITLE_RE.test(title);
}

/**
 * Gaida izaicinājumu; ja nenokrīt un risinātājs atļauts - viens 2Captcha Turnstile risinājums un vēlreiz gaida.
 * @returns {Promise<{passed: boolean, note?: string}>}
 */
async function passChallenge(page, url, deadline, capMs, captcha, source) {
  if (await waitPastChallenge(page, deadline, capMs)) return { passed: true };
  if (!captcha) return { passed: false };
  const solveFn = captcha.solveChallenge ?? solveCloudflareChallengeInPage;
  const solved = await solveFn(page, { source, url, cfg: captcha.cfg, budget: captcha.budget });
  if (!solved.ok) return { passed: false, note: solved.note };
  if (await waitPastChallenge(page, deadline, 15_000)) return { passed: true, note: solved.note };
  return { passed: false, note: "pēc Turnstile risinājuma izaicinājums palika" };
}

async function readBidCars(page, vin, deadline, captcha) {
  if (captcha) await installTurnstileHook(page);
  await goto(page, "https://bid.cars/en/", deadline);
  const home = await passChallenge(page, "https://bid.cars/en/", deadline, 12_000, captcha, "bid_cars");
  if (!home.passed) {
    return { kind: "blocked", note: `bid.cars: Cloudflare izaicinājums nenokrita${home.note ? ` (${home.note})` : ""}` };
  }
  const api = await page
    .evaluate(
      async ({ url, ms }) => {
        const ctrl = new AbortController();
        const t = setTimeout(() => ctrl.abort(), ms);
        try {
          const r = await fetch(url, {
            headers: { accept: "application/json, text/javascript, */*", "x-requested-with": "XMLHttpRequest" },
            credentials: "include",
            signal: ctrl.signal,
          });
          return { status: r.status, text: await r.text() };
        } catch (e) {
          return { status: 0, text: "", error: String(e && e.message ? e.message : e) };
        } finally {
          clearTimeout(t);
        }
      },
      { url: bidCarsSearchApiUrl(vin), ms: stepTimeout(deadline, 12_000) },
    )
    .catch((e) => ({ status: 0, text: "", error: e instanceof Error ? e.message : String(e) }));
  if (api.status !== 200) return { kind: "error", note: `bid.cars meklēšana HTTP ${api.status || 0}` };
  const search = readBidCarsSearch(api.text, vin);
  if (search.kind === "none") return { kind: "none", search: { results: 0 } };
  if (search.kind !== "lot") return { kind: "error", note: search.note };
  const resp = await goto(page, search.lotUrl, deadline);
  const lot = await passChallenge(page, search.lotUrl, deadline, 8_000, captcha, "bid_cars");
  if (!lot.passed) {
    return { kind: "blocked", note: `bid.cars lota lapa: Cloudflare izaicinājums nenokrita${lot.note ? ` (${lot.note})` : ""}` };
  }
  await page.waitForSelector(".sales-history-table, #secondary-info", { timeout: stepTimeout(deadline, 8_000) }).catch(() => undefined);
  const html = await page.content().catch(() => "");
  const finalUrl = typeof page.url === "function" ? page.url() : search.lotUrl;
  if (!html.toUpperCase().includes(vin)) {
    return { kind: "error", note: `bid.cars lota lapa bez VIN (HTTP ${resp ? resp.status() : 0})` };
  }
  return { kind: "found", search: { results: search.results, lotUrl: search.lotUrl }, html: clipHtml(html), finalUrl };
}

/** Viens meklējums sākumlapā: forma -> `record-check` atbilde (vai null, ja nepienāca). */
async function submitCarfaxOnce(page, vin, deadline, { dwellMs }) {
  await goto(page, "https://www.carfax.eu/", deadline);
  if (!(await waitPastChallenge(page, deadline, 8_000))) return { blocked: true };
  // Neredzamā reCAPTCHA v3 vērtē lapas lietojumu: ar pārāk ātru ievadi backend atbild 403 INVALID_CAPTCHA.
  await page.waitForTimeout(Math.min(dwellMs, Math.max(0, left(deadline) - 12_000)));
  // Sīkdatņu logs aizsedz formu. «Disagree» - tikai nepieciešamās sīkdatnes (ja profils jau atcerējās, loga nav).
  const consent = await page.$("#onetrust-reject-all-handler").catch(() => null);
  if (consent && (await consent.isVisible().catch(() => false))) {
    await consent.click({ timeout: stepTimeout(deadline, 3_000) }).catch(() => undefined);
    await page.waitForTimeout(800);
  }
  const input = await page.waitForSelector("#vin-search", { timeout: stepTimeout(deadline, 8_000) }).catch(() => null);
  if (!input) return { noInput: true };
  const waitCheck = page
    .waitForResponse((r) => carfaxRecordCheckMatches(r.url(), vin), { timeout: stepTimeout(deadline, 20_000) })
    .catch(() => null);
  await input.click({ timeout: stepTimeout(deadline, 3_000) }).catch(() => undefined);
  await input.fill("").catch(() => undefined);
  await input.type(vin, { delay: 40 }).catch(() => undefined);
  await page.waitForTimeout(500);
  await page.keyboard.press("Enter").catch(() => undefined);
  const res = await waitCheck;
  if (!res) return { timeout: true };
  return { status: res.status(), text: await res.text().catch(() => "") };
}

/**
 * CARFAX.eu bezmaksas pieejamības pārbaude, viens mēģinājums. Captcha netiek risināta, klikšķināta vai apieta.
 * Pēc 403 INVALID_CAPTCHA uzreiz NEatkārto (tas tikai pazemina vērtējumu) - atdzišanu vada server.mjs.
 */
async function readCarfax(page, vin, deadline, captcha) {
  const got = await submitCarfaxOnce(page, vin, deadline, { dwellMs: 4_000 });
  if (got.blocked) return { kind: "blocked", note: "CARFAX.eu: Cloudflare izaicinājums nenokrita" };
  if (got.noInput) return { kind: "error", note: "CARFAX.eu: VIN lauks nav atrasts" };
  if (got.timeout) return { kind: "error", note: "CARFAX.eu: pārbaudes atbilde nepienāca laikā" };
  const read = readCarfaxRecordCheck(got.status, got.text);
  if (read.kind === "error") {
    if (isCarfaxCaptchaReject(got.status, got.text)) {
      // Bezmaksas Chrome mēģinājums neizdevās - viens maksas risinājums (ja karogs + limits atļauj).
      if (captcha) {
        const solved = await readCarfaxWithSolver(vin, captcha);
        if (solved) return solved;
      }
      return { ...read, note: "CARFAX.eu: reCAPTCHA noraidīja (403)", captcha: true };
    }
    return read;
  }
  return { kind: read.kind, json: read.json };
}

/**
 * CARFAX.eu tikai ar risinātāju (bez Chrome): reCAPTCHA v2 Enterprise žetons `record-check` pieprasījumā.
 * Atgriež rezultātu vai null, ja risinātājs izslēgts / limits / neizdevās.
 */
export async function readCarfaxWithSolver(vin, captcha) {
  const check = captcha.carfaxCheck ?? carfaxRecordCheckWithSolver;
  const got = await check(vin, { cfg: captcha.cfg, budget: captcha.budget });
  if (!got || got.skipped) return null;
  const read = readCarfaxRecordCheck(got.status, got.text);
  if (read.kind === "error") {
    if (isCarfaxCaptchaReject(got.status, got.text)) return { ...read, note: "CARFAX.eu: reCAPTCHA noraidīja arī risinātāja žetonu (403)", captcha: true };
    return read;
  }
  return { kind: read.kind, json: read.json, solver: true };
}

/**
 * kfzgutachten.at bezmaksas saraksts, viens mēģinājums. Saite ar `?vin=&date=` lapā pāradresē uz login,
 * tāpēc atveram tīru sākumlapu un aizpildām formu kā cilvēks. Neredzamā reCAPTCHA Enterprise vērtē pati;
 * ja tā atsaka - neatkārtojam (atdzišanu vada server.mjs). Pēc atbildes lapu aizver (nekas netiek pasūtīts).
 */
async function readKfz(page, vin, date, deadline) {
  await goto(page, "https://kfzgutachten.at/", deadline);
  if (!(await waitPastChallenge(page, deadline, 8_000))) return { kind: "blocked", note: "kfzgutachten.at: izaicinājums nenokrita" };
  const vinInput = await page.waitForSelector("#vehicleIdInput", { timeout: stepTimeout(deadline, 8_000) }).catch(() => null);
  if (!vinInput) return { kind: "error", note: "kfzgutachten.at: FIN lauks nav atrasts" };
  // reCAPTCHA vērtē lapas lietojumu - neskrienam uzreiz.
  await page.waitForTimeout(Math.min(4_000, Math.max(0, left(deadline) - 20_000)));
  await vinInput.click({ timeout: stepTimeout(deadline, 3_000) }).catch(() => undefined);
  await vinInput.fill("").catch(() => undefined);
  await vinInput.type(vin, { delay: 45 }).catch(() => undefined);
  const dateInput = await page.$("#regDtInput").catch(() => null);
  if (!dateInput) return { kind: "error", note: "kfzgutachten.at: datuma lauks nav atrasts" };
  await dateInput.click({ timeout: stepTimeout(deadline, 3_000) }).catch(() => undefined);
  await dateInput.fill("").catch(() => undefined);
  await dateInput.type(date, { delay: 45 }).catch(() => undefined);
  // Datuma izvēlnes logs (datepicker) aizveras ar Escape; tad «Suchen».
  await page.keyboard.press("Escape").catch(() => undefined);
  await page.waitForTimeout(600);
  const button = await page.$("#searchButton").catch(() => null);
  if (!button) return { kind: "error", note: "kfzgutachten.at: «Suchen» poga nav atrasta" };
  const waitSearch = page
    .waitForResponse((r) => kfzSearchResponseMatches(r.url(), typeof r.request === "function" ? r.request().method() : "POST"), {
      timeout: stepTimeout(deadline, 20_000),
    })
    .catch(() => null);
  await button.click({ timeout: stepTimeout(deadline, 3_000) }).catch(() => undefined);
  const res = await waitSearch;
  if (!res) {
    const err = await page
      .$eval("#searchError", (el) => (el && getComputedStyle(el).display !== "none" ? el.textContent || "" : ""))
      .catch(() => "");
    return { kind: "error", note: err.trim() ? `kfzgutachten.at: ${err.trim().slice(0, 120)}` : "kfzgutachten.at: meklēšanas atbilde nepienāca laikā" };
  }
  const text = await res.text().catch(() => "");
  const read = readKfzSearch(res.status(), text, vin);
  return read;
}

/**
 * @param {import("playwright").Page} page
 * @returns {Promise<{kind: "found"|"none"|"blocked"|"error", note?: string, html?: string, finalUrl?: string, json?: any, search?: any, rows?: any[], captcha?: boolean}>}
 */
export async function readVinSource(page, source, vin, opts = {}) {
  const deadline = Date.now() + (opts.timeoutMs ?? VINSOURCE_TIMEOUT_MS);
  if (source === "bid_cars") return readBidCars(page, vin, deadline, opts.captcha);
  if (source === "carfax_eu") return readCarfax(page, vin, deadline, opts.captcha);
  if (source === "kfz_at") return readKfz(page, vin, String(opts.date ?? ""), deadline);
  return { kind: "error", note: "nezināms avots" };
}
