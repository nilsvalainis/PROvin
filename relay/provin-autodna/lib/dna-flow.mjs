/**
 * AutoDNA pārlūka soļi (Playwright, viens Chrome profils). Tīrā loģika: ./dna-page.mjs.
 *
 * Ko relejs dara:
 *   - pieteikšanās ar e-pastu + paroli (sākumlapas forma #form-login; Google / Facebook pogas NElieto);
 *   - konts: kredītu atlikums (/ajax/get_client_credits) un "vai šim VIN jau nopirkts" (/ajax/client_is_login) -
 *     tie paši pieprasījumi, ko sūta AutoDNA lapa pati;
 *   - "Manas atskaites" (/profile/history, meklēšana ?search=VIN) un nopirktās atskaites PDF (atskaites lapa ->
 *     "Lejupielādēt" -> "Atskaite PDF", tieši kā Nils to dara ar roku);
 *   - priekšpārbaude /vin/<VIN> lapā (Nila likums 25.11): pērk TIKAI, ja «Auto arhīva fotogrāfijas» vai
 *     «Transportlīdzekļa vēsture» rāda >0 ierakstu (./dna-precheck.mjs); pārbauda arī tieši pirms klikšķa;
 *   - pirkums ar KREDĪTU /vin/<VIN> lapā: tikai, ja redzama "maksāt ar kredītiem" izvēle, kopsumma 0 € un viena skaidra
 *     apmaksas poga. Pakotnes kontā: «Izmantojiet atskaiti no pakotnes» -> «Pirkumu pārskats» (Kopā 0,00 €, šis VIN,
 *     atteikuma ķeksis) -> «Pērciet un maksājiet kā daļu no paketes». Kamēr AUTODNA_PURCHASE_LIVE nav "1", pirkuma solis ir sauss (viss pārbaudīts, poga netiek spiesta).
 * Ko relejs NEKAD nedara: neiet uz pakām / biznesa pakām / bankas vārtejām (navigācija bloķēta), neievada karti,
 * nerisina Turnstile / captcha (-> needs_human), nesūta e-pastus, nelieto partnera API.
 */
import fs from "node:fs/promises";
import path from "node:path";

import {
  DNA_HOME_URL,
  DNA_ORIGIN,
  analyzePackageConfirmStep,
  analyzePurchasePage,
  classifyLoginForm,
  classifyLoginResponse,
  dnaHistoryUrl,
  dnaVinUrl,
  isReportPdfUrl,
  isPdfBase64,
  normalizeVin,
  parseClientCredits,
  parseCreditsFromText,
  parseHistoryItems,
  parseIsLogin,
  pickReportPageHref,
  redact,
  totalLooksLikeCredit,
} from "./dna-page.mjs";
import { DNA_PRECHECK_MESSAGE_LV, decidePrecheck, parsePrecheckHtml } from "./dna-precheck.mjs";
import { collectDomPhotoEntries, domPhotoShapesSummary, downloadArchivePhotos, pickArchiveSectionHeadIndex } from "./archive-photos.mjs";

/** Pēc nepareizas paroles nemēģina atkal 6 h (konta bloķēšanas risks); citādi ne biežāk kā reizi 10 min. */
const BAD_CREDENTIALS_COOLDOWN_MS = 6 * 3600_000;
const LOGIN_COOLDOWN_MS = 10 * 60_000;
const PDF_MAX_BYTES = 15 * 1024 * 1024;
/** Sīkdatņu logs dzīvi parādās ~5 s pēc ielādes (24.11.2026). */
const CONSENT_WAIT_MS = 9_000;
const LOGIN_FORM_WAIT_MS = 10_000;

/**
 * Gaida, līdz /vin/<VIN> lapa beidz «Meklē pieejamo informāciju». 19.12 (Tiguan, X3): lapa palika «pending» 2x pēc
 * kārtas, bet pēc pārlādes strādāja - tāpēc pēc ~20 s vienreiz pārlādē. Turnstile lapu nepārlādē (to nerisina).
 */
export async function settlePrecheckPage({ read, wait, reload, polls = 8, pollsAfterReload = 6, stepMs = 2500 }) {
  let snap = await read();
  for (let i = 0; i < polls && snap.pending; i++) {
    await wait(stepMs);
    snap = await read();
  }
  if (!snap.pending || snap.turnstile) return snap;
  await reload();
  snap = await read();
  for (let i = 0; i < pollsAfterReload && snap.pending; i++) {
    await wait(stepMs);
    snap = await read();
  }
  return snap;
}

export function createAutodnaBrowser({ getContext, email, password, log, debugDir, secrets = [], purchaseLive = false }) {
  let page = null;
  let lastLoginAttempt = 0;
  let badCredentialsAt = 0;
  /** Apmaksas ceļš (/payment/*) atļauts tikai šajā logā - pēc kredītu apmaksas izvēles un pārbaudes. */
  let paymentArmed = false;
  const allSecrets = [email, password, ...secrets];
  const say = (m) => log(redact(m, allSecrets));

  async function getPage() {
    const ctx = await getContext();
    if (page && !page.isClosed() && page.context() === ctx) return page;
    page = ctx.pages()[0] ?? (await ctx.newPage());
    return page;
  }

  /** Vai profilā jau ir sīkdatņu izvēle (consentmanager `__cmpconsentx*`, derīga ~14 dienas). */
  async function hasConsentCookie(p) {
    const cookies = await p
      .context()
      .cookies(DNA_ORIGIN)
      .catch(() => []);
    const nowSec = Date.now() / 1000;
    return cookies.some((c) => c.name.startsWith("__cmpconsentx") && (c.expires <= 0 || c.expires > nowSec + 60));
  }

  /**
   * Sīkdatņu logs -> "Noraidīt visu". Logs parādās ~5 s PĒC lapas ielādes un pārklāj galveni (24.11 dzīvi), tāpēc,
   * ja profilā nav derīgas izvēles, gaida to līdz CONSENT_WAIT_MS. Atgriež true, ja logs tika aizvērts.
   */
  async function dismissConsent(p, { wait = true } = {}) {
    const no = p.locator("a.cmpboxbtnno").first();
    let visible = await no.isVisible().catch(() => false);
    if (!visible && wait && !(await hasConsentCookie(p))) {
      visible = await no
        .waitFor({ state: "visible", timeout: CONSENT_WAIT_MS })
        .then(() => true)
        .catch(() => false);
    }
    if (!visible) return false;
    await no.click({ timeout: 5_000 }).catch(() => undefined);
    await no.waitFor({ state: "hidden", timeout: 5_000 }).catch(() => undefined);
    await p.waitForTimeout(400);
    return true;
  }

  /** Cloudflare Turnstile / captcha lapā (NEKAD neapiet -> needs_human). */
  async function captchaVisible(p) {
    return p
      .evaluate(() => {
        const vis = (el) => !!el && el.getClientRects().length > 0;
        const frames = [...document.querySelectorAll("iframe")].filter((f) => /challenges\.cloudflare\.com|turnstile|captcha/i.test(f.src || ""));
        if (frames.some(vis)) return true;
        if ([...document.querySelectorAll(".cf-turnstile, .g-recaptcha, .h-captcha, #challenge-form")].some(vis)) return true;
        return /just a moment|verify you are human|verificējiet, ka esat cilvēks/i.test(`${document.title} ${(document.body?.innerText ?? "").slice(0, 3000)}`);
      })
      .catch(() => false);
  }

  async function onSite(p) {
    if (!p.url().startsWith(DNA_ORIGIN)) {
      await p.goto(DNA_HOME_URL, { waitUntil: "domcontentloaded", timeout: 45_000 });
      await p.waitForTimeout(1500);
      await dismissConsent(p);
    }
  }

  /** Tie paši /ajax pieprasījumi, ko sūta AutoDNA lapa (sīkdatnes no profila). */
  async function ajax(p, pathname, { method = "GET", form = null } = {}) {
    return p
      .evaluate(
        async ({ pathname: u, method: m, form: f }) => {
          const headers = { "X-Requested-With": "XMLHttpRequest" };
          let body;
          if (f) {
            headers["Content-Type"] = "application/x-www-form-urlencoded;charset=UTF-8";
            body = Object.entries(f)
              .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v ?? ""))}`)
              .join("&");
          }
          const r = await fetch(u, { method: m, headers, body, credentials: "same-origin" });
          if (!r.ok) return { __status: r.status };
          return r.json().catch(() => ({ __status: -1 }));
        },
        { pathname, method, form },
      )
      .catch(() => null);
  }

  async function isLogin(p, vin = "") {
    const json = await ajax(p, "/ajax/client_is_login", { method: "POST", form: { vin, registration_number: "", registration_number_country_code: "" } });
    return parseIsLogin(json);
  }

  /** Neatpazīts solis: lapas etiķetes un teksts bez e-pastiem, cipari -> # (tikai servisa lietotājam). */
  async function debugDump(p, tag, extra = {}) {
    if (!debugDir) return;
    try {
      const s = await p
        .evaluate(() => ({
          url: location.href,
          text: (document.body?.innerText ?? "").slice(0, 6000),
          labels: [...document.querySelectorAll("button,a,[role=button],input,label")]
            .filter((el) => el.getClientRects().length > 0)
            .map((el) => `${el.tagName.toLowerCase()}#${el.id || ""}.${String(el.className || "").slice(0, 40)} ${(el.innerText || el.value || el.getAttribute("aria-label") || el.getAttribute("name") || "").replace(/\s+/g, " ").trim().slice(0, 80)}`)
            .slice(0, 160),
        }))
        .catch(() => ({ url: p.url(), text: "", labels: [] }));
      await fs.mkdir(debugDir, { recursive: true, mode: 0o700 });
      const body = redact(JSON.stringify({ ...s, extra }, null, 1), allSecrets).replace(/\d/g, "#");
      const stamp = Date.now();
      await fs.writeFile(path.join(debugDir, `${tag}-${stamp}.json`), body, { mode: 0o600 });
      // Ekrānuzņēmums tikai lapām, kur gaidām cilvēka pārbaudi (lai redzētu, ko tieši lapa rāda).
      if (/pending|probe|captcha/.test(tag)) {
        const png = await p.screenshot({ type: "png" }).catch(() => null);
        if (png) await fs.writeFile(path.join(debugDir, `${tag}-${stamp}.png`), png, { mode: 0o600 });
      }
    } catch {
      /* debug nav kritisks */
    }
  }

  /** Bez jaunas pieteikšanās: vai sesija aktīva. */
  async function peekSession() {
    const p = await getPage();
    await onSite(p);
    const st = await isLogin(p);
    if (!st.known) return { state: "logged_out", code: "is_login_unknown" };
    return st.loggedIn ? { state: "active" } : { state: "logged_out" };
  }

  async function login() {
    const p = await getPage();
    lastLoginAttempt = Date.now();
    await p.goto(DNA_HOME_URL, { waitUntil: "domcontentloaded", timeout: 45_000 });
    await p.waitForTimeout(1500);
    // Sīkdatņu logs nāk ar ~5 s aizturi un pārklāj galveni - vispirms to sagaida un aizver, tikai tad "Login".
    await dismissConsent(p);
    if (await captchaVisible(p)) {
      await debugDump(p, "login-captcha");
      return { state: "needs_human", code: "captcha" };
    }
    const opener = p.locator("button.header-login").first();
    const emailEl = p.locator("#form-login-email");
    const passEl = p.locator("#form-login-pass");
    const buttonFound = await opener.isVisible().catch(() => false);
    let formVisible = false;
    const tries = [];
    if (buttonFound) {
      // 1) parasts klikšķis; 2) vēlreiz pēc sīkdatņu loga (ja tas parādījās vēlāk); 3) DOM klikšķis uz tās pašas pogas.
      for (const how of ["click", "click", "dom"]) {
        if (await passEl.isVisible().catch(() => false)) {
          formVisible = true;
          break;
        }
        await dismissConsent(p, { wait: false });
        let err = "";
        if (how === "dom") {
          await p
            .evaluate(() => document.querySelector("button.header-login")?.click())
            .catch((e) => {
              err = String(e?.message ?? e).split("\n")[0].slice(0, 120);
            });
        } else {
          await opener.click({ timeout: 5_000 }).catch((e) => {
            err = String(e?.message ?? e).split("\n")[0].slice(0, 120);
          });
        }
        formVisible = await passEl
          .waitFor({ state: "visible", timeout: tries.length ? 5_000 : LOGIN_FORM_WAIT_MS })
          .then(() => true)
          .catch(() => false);
        tries.push(`${how}${err ? `: ${err}` : ""}`);
        if (formVisible) break;
        if (await captchaVisible(p)) break;
      }
    }
    const formState = classifyLoginForm({
      captcha: await captchaVisible(p),
      buttonFound,
      formInDom: (await passEl.count().catch(() => 0)) > 0 && (await emailEl.count().catch(() => 0)) > 0,
      formVisible,
    });
    if (formState !== "open") {
      await debugDump(p, `login-${formState.replaceAll("_", "-")}`, { tries });
      say(`pieteikšanās forma: ${formState} (${tries.join(" | ") || "poga nav redzama"})`);
      if (formState === "captcha") return { state: "needs_human", code: "captcha" };
      return { state: "needs_human", code: formState === "page_changed" ? "login_page_changed" : "login_form_not_opened" };
    }
    if (tries.length > 1) say(`pieteikšanās forma atvērta ${tries.length}. mēģinājumā`);
    await emailEl.fill(email);
    await passEl.fill(password);
    if (!(await p.locator("#sidebar-login-checkbox").isChecked().catch(() => false))) {
      await p.locator("label.terms-login-widget-text .terms-checkbox-checkmark").first().click({ timeout: 5_000 }).catch(() => undefined);
    }
    await p.waitForTimeout(400);
    const respP = p.waitForResponse((r) => r.url().includes("/ajax/client_login"), { timeout: 30_000 }).catch(() => null);
    await p.locator("#form-login-submit").click({ force: true }).catch(() => undefined);
    const resp = await respP;
    const json = resp ? await resp.json().catch(() => null) : null;
    const kind = classifyLoginResponse(json);
    say(`pieteikšanās: ${kind}`);
    if (kind === "bad_credentials") {
      badCredentialsAt = Date.now();
      return { state: "needs_human", code: "bad_credentials" };
    }
    if (kind === "captcha") return { state: "needs_human", code: "captcha" };
    if (kind === "code") {
      await debugDump(p, "login-code");
      return { state: "needs_human", code: "login_code" };
    }
    await p.waitForTimeout(2500);
    const st = await isLogin(p);
    if (st.loggedIn) return { state: "active" };
    if (await captchaVisible(p)) {
      await debugDump(p, "login-captcha-after-submit", { kind });
      return { state: "needs_human", code: "captcha" };
    }
    await debugDump(p, "login-after-submit", { kind });
    return { state: "needs_human", code: "login_unknown" };
  }

  async function ensureSession() {
    const s = await peekSession();
    if (s.state === "active") return s;
    if (badCredentialsAt && Date.now() - badCredentialsAt < BAD_CREDENTIALS_COOLDOWN_MS) return { state: "needs_human", code: "bad_credentials" };
    if (Date.now() - lastLoginAttempt < LOGIN_COOLDOWN_MS) return { state: "logged_out", code: "login_cooldown" };
    return login();
  }

  /** Konts: kredītu atlikums + vai šim VIN atskaite jau nopirkta. */
  async function account(vin = "") {
    const p = await getPage();
    await onSite(p);
    const st = await isLogin(p, vin ? normalizeVin(vin) : "");
    if (!st.loggedIn) {
      const err = new Error("not_logged_in");
      err.code = "not_logged_in";
      throw err;
    }
    let credits = parseClientCredits(await ajax(p, "/ajax/get_client_credits"));
    if (credits == null) {
      const text = await p.evaluate(() => document.body?.innerText ?? "").catch(() => "");
      credits = parseCreditsFromText(text);
      if (credits == null) await debugDump(p, "credits-unknown");
    }
    say(`konts: kredīti ${credits ?? "?"}${vin ? `, VIN nopirkts: ${st.reportBought ? "jā" : "nē"}` : ""}`);
    return { credits, bought: st.reportBought, reportDate: st.reportDate ?? "", reportReady: st.isReport || !st.isTimeout };
  }

  /** Konta vēsture (5 jaunākās vai meklēšana pēc VIN): rindas ar saiti uz atskaites lapu. */
  async function historyItems(p, vin = "") {
    await p.goto(dnaHistoryUrl(vin), { waitUntil: "domcontentloaded", timeout: 45_000 }).catch(() => undefined);
    await p.waitForTimeout(2500);
    await dismissConsent(p);
    if (!p.url().includes("/profile")) return [];
    return p
      .evaluate(() =>
        [...document.querySelectorAll("a[href*='autodna_vhr']")].slice(0, 100).map((a) => {
          const item = a.closest(".report-item") ?? a.parentElement;
          return { href: a.href, text: (item?.innerText || "").replace(/\s+/g, " ").slice(0, 400) };
        }),
      )
      .catch(() => []);
  }

  /**
   * Tikai lasīšana, BEZ /vin lapas: vai VIN ir konta atskaišu sarakstā (`/profile/history?search=VIN`).
   * «Pirkums telefonā» gaidīšana lieto tikai šo.
   */
  async function boughtInHistory(vin) {
    const v = normalizeVin(vin);
    const p = await getPage();
    return Boolean(pickReportPageHref(await historyItems(p, v), v));
  }

  /** "Manas atskaites" (tikai lasīšana): VIN + pirkuma datums + derīguma termiņš. */
  async function listReports() {
    const p = await getPage();
    const rows = parseHistoryItems(await historyItems(p));
    if (!rows.length) await debugDump(p, "history-empty");
    return rows;
  }

  /**
   * Nopirktās atskaites PDF: vēsture ?search=VIN -> atskaites lapa -> "Lejupielādēt" -> #report-link -> lejupielāde
   * (/rcontent/...pdf). Tikai lasīšana, kredīti netiek tērēti.
   */
  async function downloadPdf(vin) {
    const v = normalizeVin(vin);
    const p = await getPage();
    const href = pickReportPageHref(await historyItems(p, v), v);
    if (!href) {
      await debugDump(p, "pdf-not-in-history");
      return { ok: false, code: "not_in_history" };
    }
    await p.goto(href, { waitUntil: "domcontentloaded", timeout: 60_000 });
    await p.waitForTimeout(3500);
    await dismissConsent(p);
    const menu = p.locator("button.dropdown-btn").filter({ hasText: /Lejupiel/i }).first();
    const link = p.locator("#report-link").first();
    if (!(await menu.isVisible().catch(() => false))) {
      await debugDump(p, "pdf-no-menu");
      return { ok: false, code: "pdf_link_missing" };
    }
    await menu.click().catch(() => undefined);
    await p.waitForTimeout(700);
    const dlP = p.waitForEvent("download", { timeout: 90_000 }).catch(() => null);
    await link.click({ timeout: 10_000 }).catch(() => undefined);
    const dl = await dlP;
    if (!dl) {
      await debugDump(p, "pdf-no-download");
      return { ok: false, code: "pdf_no_download" };
    }
    try {
      if (!isReportPdfUrl(dl.url())) return { ok: false, code: "pdf_foreign_url" };
      const file = await dl.path();
      const buf = file ? await fs.readFile(file) : null;
      if (!buf) return { ok: false, code: "pdf_read_failed" };
      if (buf.length > PDF_MAX_BYTES) return { ok: false, code: "pdf_too_large" };
      const base64 = buf.toString("base64");
      if (!isPdfBase64(base64)) return { ok: false, code: "not_pdf" };
      say(`PDF ${v}: ${buf.length} B`);
      return { ok: true, base64, size: buf.length };
    } finally {
      await dl.delete().catch(() => undefined);
    }
  }

  /** /vin/<VIN> lapas kopsavilkums pirkuma lēmumam (bez klikšķiem). */
  async function purchaseSnapshot(p, vin) {
    return p
      .evaluate((v) => {
        const vis = (el) => Boolean(el) && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== "hidden";
        const text = document.body?.innerText ?? "";
        const pending = /Meklē pieejamo informāciju/i.test(text) || vis(document.querySelector("#precheck_loading"));
        const captcha = [...document.querySelectorAll(".captcha[data-type], .cf-turnstile, iframe[src*='challenges.cloudflare.com']")].some(vis);
        const credit = document.getElementById("payment-select-credit");
        const creditInput = credit ? (credit.matches("input") ? credit : credit.querySelector("input")) : null;
        const scope = credit?.closest("form") ?? credit?.closest("[class*=payment], [class*=cart], [class*=summary]")?.parentElement ?? null;
        const payButtons = scope
          ? [...scope.querySelectorAll("button, input[type=submit], a.btn, [role=button]")].filter(vis).map((b) => (b.innerText || b.value || "").replace(/\s+/g, " ").trim())
          : [];
        const totalEl = scope?.querySelector("[class*=total], [class*=summary-price], [class*=price-sum]");
        // Pakotnes režīms (kredītu radio paslēpts): paskaidrojums, kopsumma no lapas teksta un pogas ar «pakotn/package».
        const packageNote = /izmantojot\s+ziņojumu\s+no\s+pieejam[aā]s\s+pakotnes|ziņojumu\s+skaits\s+tiks\s+samazin[aā]ts\s+par\s+vienu|using\s+a\s+report\s+from\s+(?:the|your)\s+(?:available\s+)?package/i.test(text);
        const packageTotalText = (/(?:Kopējā cena|Total price)\s*:?\s*([0-9][0-9.,]*\s*(?:€|EUR))/i.exec(text)?.[1] ?? "").trim();
        const packageButtons = [...document.querySelectorAll("button, input[type=submit], a.btn, [role=button]")]
          .filter(vis)
          .map((b) => (b.innerText || b.value || "").replace(/\s+/g, " ").trim())
          .filter((t) => t && t.length <= 80 && /pakotn|package/i.test(t));
        return {
          packageNote,
          packageTotalText,
          packageButtons,
          pending,
          turnstile: pending && captcha,
          invalidVin: /nepareizs vin|invalid vin|vin nav derīgs/i.test(text) && !text.includes(v),
          vinOnPage: text.toUpperCase().includes(v) ? v : "",
          creditOption: { present: vis(credit), checked: Boolean(creditInput?.checked), disabled: Boolean(creditInput?.disabled) },
          payButtons,
          totalText: (totalEl?.innerText || "").replace(/\s+/g, " ").trim().slice(0, 80),
        };
      }, normalizeVin(vin))
      .catch(() => ({ pending: false, turnstile: false, creditOption: { present: false }, payButtons: [] }));
  }

  /** Vai cilne jau ir šī VIN /vin/<VIN> lapā (pēc cilvēka soļa lapu NEpārlādē). */
  function onVinPage(p, vin) {
    try {
      const want = new URL(dnaVinUrl(vin));
      const have = new URL(p.url());
      return have.origin === want.origin && have.pathname.replace(/\/+$/, "").toUpperCase() === want.pathname.replace(/\/+$/, "").toUpperCase();
    } catch {
      return false;
    }
  }

  /**
   * Atver /vin/<VIN> un gaida priekšpārbaudi (Turnstile netiek risināts). `reuse: true` (pēc cilvēka soļa): ja cilne jau
   * ir šajā lapā - bez navigācijas / pārlādes, citādi Nila ieliktais ķeksis pazustu.
   */
  async function openVinPage(vin, { reuse = false } = {}) {
    const p = await getPage();
    if (!(reuse && onVinPage(p, vin))) {
      await p.goto(dnaVinUrl(vin), { waitUntil: "domcontentloaded", timeout: 60_000 });
      await p.waitForTimeout(2500);
      await dismissConsent(p);
    }
    const snap = await settlePrecheckPage({
      read: () => purchaseSnapshot(p, vin),
      wait: (ms) => p.waitForTimeout(ms),
      reload: async () => {
        say(`priekšpārbaude ${normalizeVin(vin)}: lapa neielādējas - pārlādēju`);
        await p.reload({ waitUntil: "domcontentloaded", timeout: 60_000 });
        await p.waitForTimeout(2500);
        await dismissConsent(p);
      },
    });
    return { p, snap };
  }

  /** Priekšpārbaude no jau atvērtās /vin/<VIN> lapas HTML (tā pati parsēšana kā PROVIN VIN SCAN). */
  async function readPrecheck(p) {
    const html = await p.content().catch(() => "");
    const page = parsePrecheckHtml(html);
    return { ...decidePrecheck(page), pageState: page.state };
  }

  /** Tikai lasīšana: AutoDNA bezmaksas priekšpārbaude šim VIN (arhīva foto / vēstures ierakstu skaits). */
  async function precheck(vin, { reuse = false } = {}) {
    const v = normalizeVin(vin);
    const { p, snap } = await openVinPage(v, { reuse });
    const out = await readPrecheck(p);
    say(`priekšpārbaude ${v}: ${out.allowed ? "drīkst" : out.code} (lapa ${out.pageState}, foto ${out.photos ?? "?"}, vēsture ${out.history ?? "?"})`);
    if (out.pageState !== "ready") await debugDump(p, `precheck-${out.pageState}`, { out, pending: snap.pending, turnstile: snap.turnstile });
    return { ...out, turnstile: Boolean(snap.turnstile) };
  }

  /** Tikai lasīšana: ko pirkuma lapa rāda šim VIN (galvenajam pirms AUTODNA_PURCHASE_LIVE=1). */
  async function probe(vin) {
    const { p, snap } = await openVinPage(vin);
    const decision = analyzePurchasePage(snap, vin);
    await debugDump(p, "probe", { decision, snap });
    // Diagnostika (tikai lasīšana): maksājuma izvēles, cenas un pirkuma forma - bez teksta lauku vērtībām.
    const dom = await p
      .evaluate(() => {
        const vis = (el) => Boolean(el) && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== "hidden";
        const one = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
        const choices = [...document.querySelectorAll("input[type=radio], input[type=checkbox]")].slice(0, 40).map((el) => ({
          id: el.id,
          name: el.name,
          value: one(el.value).slice(0, 40),
          checked: el.checked,
          disabled: el.disabled,
          visible: vis(el),
          label: one(el.closest("label")?.innerText || (el.id ? document.querySelector(`label[for="${CSS.escape(el.id)}"]`)?.innerText : "")).slice(0, 90),
        }));
        const prices = [...document.querySelectorAll("[class*=price], [class*=total], [class*=sum], [class*=basket], [class*=cart]")]
          .filter((el) => vis(el) && el.children.length <= 3)
          .map((el) => `${String(el.className).slice(0, 50)} | ${one(el.innerText).slice(0, 70)}`)
          .filter((s) => /\d/.test(s))
          .slice(0, 40);
        const btn = document.querySelector("button.pay-btn");
        const scrub = (h) => String(h ?? "").replace(/value="[^"]*"/g, 'value=""').replace(/\s+/g, " ");
        const box = btn?.closest("form") ?? btn?.parentElement?.parentElement ?? null;
        return { choices, prices, payBtn: scrub(btn?.outerHTML).slice(0, 500), box: scrub(box?.outerHTML).slice(0, 5000) };
      })
      .catch(() => null);
    return { decision, snap, dom };
  }

  /**
   * Cloudflare rūtiņas stāvoklis (tikai lasīšana): "failed" = «Verifikācija neizdevās» / kļūdas stāvoklis vai atvērts
   * «Problēmu novēršana» logs; "waiting" = rūtiņa gaida ķeksi; "none" = rūtiņas nav. Frame tekstu nolasa Playwright
   * (cross-origin), klikšķu nav.
   */
  async function cloudflareState(p) {
    let frameText = "";
    for (const f of p.frames()) {
      if (f === p.mainFrame() || !/challenges\.cloudflare\.com/i.test(f.url())) continue;
      frameText += ` ${await f.evaluate(() => document.body?.innerText ?? "").catch(() => "")}`;
    }
    const mainText = await p.evaluate(() => (document.body?.innerText ?? "").slice(0, 4000)).catch(() => "");
    const hasBox = await p
      .evaluate(() => [...document.querySelectorAll(".cf-turnstile, .captcha[data-type], iframe[src*='challenges.cloudflare.com']")].some((el) => el.getClientRects().length > 0))
      .catch(() => false);
    const failed =
      /verifik\S*\s+neizdev|verification\s+failed|troubleshoot|problēmu\s+novēršan|error\s+occurred|radās\s+kļūda/i.test(frameText) ||
      /problēmu\s+novēršana|troubleshooting/i.test(mainText);
    if (failed) return "failed";
    return hasBox ? "waiting" : "none";
  }

  /** Pārlūka satura laukums ekrānā (lai skata apgabals neaizķertu Chrome joslu). */
  function viewportBounds(p) {
    return p
      .evaluate(() => {
        const chromeTop = Math.max(0, window.outerHeight - window.innerHeight);
        const chromeLeft = Math.max(0, Math.round((window.outerWidth - window.innerWidth) / 2));
        return { x: window.screenX + chromeLeft, y: window.screenY + chromeTop, width: window.innerWidth, height: window.innerHeight };
      })
      .catch(() => null);
  }

  /**
   * Cilvēka solis: sagatavo skatu Nilam. Ja rūtiņas vietā ir Cloudflare kļūdas stāvoklis / «Problēmu novēršana» -
   * lapu pārlādē (atļauts) un gaida, kamēr rūtiņa parādās; liekos logus aizver. Tad ritina rūtiņu lapas augšā un
   * nolasa tās vietu ekrānā. Rūtiņu NESPIEŽ, peli / tastatūru nelieto.
   */
  async function humanFocus(vin) {
    const p = await getPage();
    if (!onVinPage(p, vin)) return { ok: false, code: "not_on_vin_page" };
    let cf = await cloudflareState(p);
    if (cf === "failed") {
      say("cilvēka solis: Cloudflare noraidīja - pārlādēju lapu");
      for (const other of p.context().pages()) {
        if (other !== p && /cloudflare|challenge/i.test(other.url())) await other.close().catch(() => undefined);
      }
      await p.reload({ waitUntil: "domcontentloaded", timeout: 45_000 }).catch(() => undefined);
      for (let i = 0; i < 8; i += 1) {
        await p.waitForTimeout(2000);
        const now = await cloudflareState(p);
        if (now === "waiting") break;
      }
      // Pārlāde izdarīta; ja rūtiņa atkal nav gaidīšanas stāvoklī, atstāj "failed" (admina lapā redzams).
      const after = await cloudflareState(p);
      cf = after === "waiting" ? "waiting" : "failed";
    }
    const box = await p
      .evaluate(() => {
        const vis = (el) => Boolean(el) && el.getClientRects().length > 0;
        const el = [...document.querySelectorAll(".cf-turnstile, .captcha[data-type], iframe[src*='challenges.cloudflare.com']")].find(vis);
        if (!el) {
          window.scrollTo(0, 0);
          return null;
        }
        el.scrollIntoView({ block: "start", inline: "nearest" });
        window.scrollBy(0, -80);
        const r = el.getBoundingClientRect();
        const chromeTop = Math.max(0, window.outerHeight - window.innerHeight);
        const chromeLeft = Math.max(0, Math.round((window.outerWidth - window.innerWidth) / 2));
        return { x: window.screenX + chromeLeft + r.left, y: window.screenY + chromeTop + r.top, width: r.width, height: r.height };
      })
      .catch(() => null);
    return { ok: true, box, bounds: await viewportBounds(p), cf };
  }

  /** Cilvēka solis: viens lapas nolasījums (bez pārlādes, bez klikšķiem). ready = priekšpārbaude vairs negaida. */
  async function humanCheckState(vin) {
    const p = await getPage();
    if (!onVinPage(p, vin)) return { ready: false, gone: true };
    const snap = await purchaseSnapshot(p, vin);
    // Nolasījums neizdevās (lapa ielādējas) - nav «gatava» (citādi turpinātu pa priekšu).
    if (!("vinOnPage" in snap)) return { ready: false, pending: true, turnstile: false };
    const ready = !snap.pending && !snap.turnstile;
    return { ready, pending: Boolean(snap.pending), turnstile: Boolean(snap.turnstile), ...(ready ? {} : { cf: await cloudflareState(p) }) };
  }

  /** Diagnostika (tikai lasīšana): atver autodna.lv lapu un atgriež tekstu, saites un formas. Neko nespiež. */
  async function explore(pathname) {
    const u = new URL(String(pathname || "/"), DNA_ORIGIN);
    if (u.origin !== DNA_ORIGIN) return { ok: false, code: "foreign_url" };
    const p = await getPage();
    await p.goto(u.toString(), { waitUntil: "domcontentloaded", timeout: 45_000 }).catch(() => undefined);
    await p.waitForTimeout(3000);
    await dismissConsent(p);
    return p
      .evaluate(() => {
        const vis = (el) => el.getClientRects().length > 0;
        const one = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
        const seen = new Set();
        const links = [...document.querySelectorAll("a[href], button")]
          .filter(vis)
          .map((a) => `${one(a.innerText || a.getAttribute("aria-label")).slice(0, 60)} -> ${a.tagName === "A" ? a.getAttribute("href") : `button.${String(a.className).slice(0, 40)}`}`)
          .filter((s) => !seen.has(s) && seen.add(s))
          .slice(0, 150);
        const forms = [...document.querySelectorAll("form")].slice(0, 15).map((f) => ({
          action: f.getAttribute("action"),
          method: f.getAttribute("method"),
          id: f.id,
          cls: String(f.className).slice(0, 50),
          visible: vis(f),
          inputs: [...f.querySelectorAll("input, select, textarea, button")].slice(0, 20).map((i) => `${i.tagName.toLowerCase()}:${i.getAttribute("type") || ""}:${i.getAttribute("name") || i.id || ""}:${one(i.getAttribute("placeholder") || i.innerText).slice(0, 40)}`),
        }));
        return { ok: true, url: location.href, title: document.title, text: one(document.body?.innerText).slice(0, 4000), links, forms };
      })
      .catch(() => ({ ok: false, code: "eval_failed" }));
  }

  /** Pakotnes 2. soļa («Pirkumu pārskats») kopsavilkums (bez klikšķiem). */
  async function packageConfirmSnapshot(p) {
    return p
      .evaluate(() => {
        const vis = (el) => Boolean(el) && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== "hidden";
        const buttons = [...document.querySelectorAll("button, input[type=submit], a.btn, [role=button]")]
          .filter(vis)
          .map((b) => (b.innerText || b.value || "").replace(/\s+/g, " ").trim())
          .filter((t) => t && t.length <= 80);
        const box = document.getElementById("purchase-checkbox");
        return { text: document.body?.innerText ?? "", buttons, termsBox: { present: Boolean(box), checked: Boolean(box?.checked) } };
      })
      .catch(() => ({ text: "", buttons: [], termsBox: { present: false } }));
  }

  /** Vai pirkums jau noticis (atskaite kontā vai kredītu mazāk). `null` = nezināms. */
  async function purchaseDone(p, v, creditsBefore) {
    const st = await isLogin(p, v).catch(() => ({}));
    if (st.reportBought) return { done: true, credits: null };
    const credits = parseClientCredits(await ajax(p, "/ajax/get_client_credits").catch(() => null));
    if (typeof creditsBefore === "number" && typeof credits === "number" && credits < creditsBefore) return { done: true, credits };
    return { done: false, credits: typeof credits === "number" ? credits : null };
  }

  /**
   * Pēc «Izmantojiet atskaiti no pakotnes»: gaida «Pirkumu pārskats», atzīmē atteikuma tiesību ķeksi un atrod
   * «Pērciet un maksājiet kā daļu no paketes» - TIKAI, ja visas kopsummas 0,00 € un pārskatā tieši šis VIN.
   * Atgriež {btn} (spiest drīkst) vai {result} (beigt; clicked=false tikai, ja kredīti skaidri nemainījās).
   */
  async function confirmPackageStep(p, v, creditsBefore) {
    let conf = { step: "not_open" };
    for (let i = 0; i < 10; i++) {
      await p.waitForTimeout(1500);
      conf = analyzePackageConfirmStep(await packageConfirmSnapshot(p), v);
      if (conf.step !== "not_open") break;
    }
    if (conf.step === "terms_unchecked") {
      const box = p.locator("#purchase-checkbox").first();
      if (await box.isVisible().catch(() => false)) await box.check({ timeout: 5_000 }).catch(() => undefined);
      if (!(await box.isChecked().catch(() => false))) {
        await p.locator("label.accept-conditions-partner").first().click({ timeout: 5_000 }).catch(() => undefined);
      }
      await p.waitForTimeout(600);
      conf = analyzePackageConfirmStep(await packageConfirmSnapshot(p), v);
    }
    if (conf.step === "ready") {
      const cands = p
        .locator("button:visible, input[type=submit]:visible, a.btn:visible, [role=button]:visible")
        .filter({ hasText: conf.payLabel });
      if ((await cands.count()) === 1) {
        say(`pakotnes apstiprinājums: ${v} ("${conf.payLabel}", kopā 0,00 €)`);
        return { btn: cands.first() };
      }
      conf = { step: "button_unclear" };
    }
    const state = await purchaseDone(p, v, creditsBefore);
    if (state.done) return { result: { ok: true, clicked: true } };
    await debugDump(p, `purchase-package-confirm-${conf.step}`, { conf });
    const untouched = typeof creditsBefore === "number" && state.credits === creditsBefore;
    say(`pakotnes 2. solis ${v}: ${conf.step} - nespiežu (kredīti ${untouched ? "nemainījās" : "nav zināmi"})`);
    return {
      result: {
        ok: false,
        clicked: !untouched,
        code: `package_${conf.step}`,
        message: untouched
          ? "AutoDNA pakotnes apstiprinājuma solis izskatās citādi - nepērku (kredīti nav tērēti)"
          : "AutoDNA pakotnes apstiprinājuma solis neskaidrs - pārbaudi AutoDNA kontā (otrreiz nepērku)",
      },
    };
  }

  /**
   * Pirkums ar kredītu. Atgriež {ok, clicked, code?}. `clicked` = vai apmaksas poga tika nospiesta
   * (pēc tās VIN reģistrs paliek, lai otrreiz nepirktu).
   */
  async function purchase(vin, { creditsBefore = null, reuse = false } = {}) {
    const v = normalizeVin(vin);
    const { p, snap } = await openVinPage(v, { reuse });
    // Otrā priekšpārbaude tajā pašā lapā tieši pirms pirkuma soļa (ja AutoDNA lapa starp soļiem mainījusies).
    const pre = await readPrecheck(p);
    if (!pre.allowed) {
      await debugDump(p, `purchase-${pre.code}`, { pre });
      return { ok: false, clicked: false, code: pre.code, message: DNA_PRECHECK_MESSAGE_LV[pre.code], photos: pre.photos, history: pre.history };
    }
    const first = analyzePurchasePage(snap, v);
    if (first.step !== "ready") {
      await debugDump(p, `purchase-${first.step}`, { first, snap });
      const msg = {
        turnstile: "AutoDNA prasa apstiprināt, ka esi cilvēks (Turnstile) - atver saiti savā pārlūkā, tad spied vēlreiz",
        pending: "AutoDNA priekšpārbaude vēl nav gatava - mēģini pēc brīža",
        no_credit_option: "AutoDNA nepiedāvā apmaksu ar kredītiem - pērc ar roku",
        credit_disabled: "AutoDNA kredītu apmaksa nav pieejama šim produktam - pērc ar roku",
        pay_button_unclear: "AutoDNA pirkuma lapa izskatās citādi - pērc ar roku",
        vin_mismatch: "AutoDNA lapā cits VIN - nepērku",
        invalid_vin: "AutoDNA neatzīst šo VIN",
      }[first.step];
      return { ok: false, clicked: false, code: first.step, message: msg ?? "AutoDNA pirkuma lapa nav atpazīta" };
    }
    const packageMode = first.mode === "package";
    // Apmaksa ar kredītiem: izvēle + pārbaude, ka kopsumma nav nauda (pakotnes režīmā radio jau izvēlēts un paslēpts).
    if (!packageMode && !snap.creditOption.checked) {
      await p.locator("#payment-select-credit").first().click().catch(() => undefined);
      await p.waitForTimeout(1200);
    }
    const armedSnap = await purchaseSnapshot(p, v);
    const armed = packageMode
      ? analyzePurchasePage(armedSnap, v).mode === "package"
      : armedSnap.creditOption.checked && totalLooksLikeCredit(armedSnap.totalText);
    if (!armed) {
      await debugDump(p, "purchase-credit-not-selected", { armedSnap });
      return { ok: false, clicked: false, code: "credit_not_selected", message: "Neizdevās izvēlēties apmaksu ar kredītiem - nepērku" };
    }
    // Noteikumu / atteikuma tiesību ķekši pirkuma formā (nekad jaunumu / mārketinga).
    const boxes = await p
      .evaluate(() => {
        const credit = document.getElementById("payment-select-credit");
        const scope = credit?.closest("form") ?? document;
        let n = 0;
        for (const box of scope.querySelectorAll("input[type=checkbox]")) {
          const label = (box.closest("label")?.innerText || box.parentElement?.innerText || "").toLowerCase();
          if (box.checked || box.disabled) continue;
          if (/jaunum|newsletter|mārketing|marketing|reklām/.test(label)) continue;
          if (!/noteikum|terms|piekrīt|piekrit|atkāp|withdraw|regulamin/.test(label)) continue;
          (box.closest("label") ?? box).click();
          n++;
        }
        return n;
      })
      .catch(() => 0);
    if (boxes) await p.waitForTimeout(600);
    if (!purchaseLive) {
      await debugDump(p, "purchase-dry-run", { payLabel: first.payLabel, boxes, armedSnap });
      say(`pirkums ${v}: sausais režīms (AUTODNA_PURCHASE_LIVE nav 1) - poga "${first.payLabel}" netika spiesta`);
      return { ok: false, clicked: false, code: "dry_run", message: "Pirkuma solis pārbaudīts, bet tiešais pirkums vēl nav ieslēgts (AUTODNA_PURCHASE_LIVE)" };
    }
    say(`pirkums ar ${packageMode ? "pakotnes atskaiti" : "kredītu"}: ${v} ("${first.payLabel}")`);
    paymentArmed = true;
    let clicked = false;
    try {
      let btn;
      if (packageMode) {
        // Tieši viena redzama poga ar precīzo frāzi, citādi nespiež.
        const cands = p.locator("button:visible, input[type=submit]:visible, a.btn:visible, [role=button]:visible").filter({ hasText: first.payLabel });
        if ((await cands.count()) !== 1) {
          await debugDump(p, "purchase-package-button-unclear", { payLabel: first.payLabel });
          return { ok: false, clicked: false, code: "pay_button_unclear", message: "AutoDNA pirkuma lapa izskatās citādi - pērc ar roku" };
        }
        btn = cands.first();
      } else {
        const credit = p.locator("#payment-select-credit").first();
        const scope = p.locator("form").filter({ has: credit }).first();
        btn = (await scope.count()) ? scope.getByText(first.payLabel, { exact: true }).first() : p.getByText(first.payLabel, { exact: true }).first();
      }
      await btn.click({ timeout: 10_000 });
      clicked = true;
      if (packageMode) {
        // 1. klikšķis tikai atver «Pirkumu pārskats» (dzīvi 02.12: pēc tā kredīti nemainījās). Tagad 2. solis.
        clicked = false;
        const second = await confirmPackageStep(p, v, creditsBefore);
        if (second.result) return second.result;
        clicked = true; // pirms klikšķa - pēc kļūdas šo VIN otrreiz nepērk
        await second.btn.click({ timeout: 10_000 });
      }
      for (let i = 0; i < 40; i++) {
        await p.waitForTimeout(3000);
        if (!p.url().startsWith(DNA_ORIGIN)) continue;
        const st = await isLogin(p, v);
        if (st.reportBought) return { ok: true, clicked: true };
        const credits = parseClientCredits(await ajax(p, "/ajax/get_client_credits"));
        if (typeof creditsBefore === "number" && typeof credits === "number" && credits < creditsBefore) return { ok: true, clicked: true };
      }
      await debugDump(p, "purchase-unconfirmed");
      return { ok: false, clicked: true, code: "purchase_unconfirmed", message: "Poga nospiesta, bet pirkums nav apstiprināts - pārbaudi AutoDNA kontā" };
    } catch (e) {
      await debugDump(p, "purchase-click-failed", { error: String(e?.message ?? "").slice(0, 120) });
      return { ok: false, clicked, code: clicked ? "purchase_unconfirmed" : "pay_click_failed", message: "AutoDNA pirkuma poga neizdevās" };
    } finally {
      paymentArmed = false;
    }
  }

  /**
   * Arhīva foto JAU NOPIRKTAI atskaitei (tikai lasīšana, tas pats ceļš kā PDF): vēsture ?search=VIN -> atskaites lapa ->
   * sadaļa «Transportlīdzekļa arhīva fotogrāfijas» -> bilžu saites + datumi -> lejupielāde lapas kontekstā.
   * Neko nespiež (izņemot sīkdatņu logu "Noraidīt"), uz /vin/<VIN> pirkuma lapu neiet.
   */
  async function reportPhotos(vin) {
    const v = normalizeVin(vin);
    const p = await getPage();
    const href = pickReportPageHref(await historyItems(p, v), v);
    if (!href) return { ok: false, code: "not_in_history" };
    await p.goto(href, { waitUntil: "domcontentloaded", timeout: 60_000 });
    await p.waitForTimeout(3500);
    await dismissConsent(p);
    // Atskaites v2: augšā navigācijas kartīte «Arhīva fotogrāfijas» (saite), īstā sadaļa zemāk - izvēlas īsto virsrakstu.
    const headInfo = await p
      .evaluate(() => {
        const re = /arh[iī]va\s+fotogr|archive\s+photo|archiwaln/i;
        return [...document.querySelectorAll("h1,h2,h3,h4,h5,.title,.section-title,[class*='title']")]
          .filter((el) => re.test(el.textContent || ""))
          .map((el) => ({
            text: (el.textContent || "").replace(/\s+/g, " ").trim().slice(0, 120),
            inNav: Boolean(el.closest("a[href], nav, [class*='navigation'], [class*='nav-card']")),
          }));
      })
      .catch(() => []);
    const headIndex = pickArchiveSectionHeadIndex(headInfo);
    // Slinkā ielāde: aizritina līdz sadaļai un tai cauri.
    await p
      .evaluate(async (idx) => {
        const re = /arh[iī]va\s+fotogr|archive\s+photo|archiwaln/i;
        const head = [...document.querySelectorAll("h1,h2,h3,h4,h5,.title,.section-title,[class*='title']")].filter((el) => re.test(el.textContent || ""))[idx];
        if (!head) return;
        head.scrollIntoView();
        for (let i = 0; i < 12; i++) {
          window.scrollBy(0, 700);
          await new Promise((r) => setTimeout(r, 250));
        }
      }, headIndex)
      .catch(() => undefined);
    await p.waitForTimeout(1500);
    const items = await p
      .evaluate((idx) => {
        const re = /arh[iī]va\s+fotogr|archive\s+photo|archiwaln/i;
        const heads = [...document.querySelectorAll("h1,h2,h3,h4,h5,.title,.section-title,[class*='title']")].filter((el) => re.test(el.textContent || ""));
        const head = heads[idx];
        if (!head) return null;
        // Ikonas (.svg) un data: vietturi nav bildes - sadaļa nebeidzas pēc tām.
        const photoLike = (x) =>
          x.type === "img" &&
          [x.href, x.dataRemote, x.dataFull, x.dataSrc, x.src].some((u) => typeof u === "string" && u && !u.startsWith("data:") && !/\.svg(\?|#|$)/i.test(u));
        const level = /^H[1-6]$/.test(head.tagName) ? Number(head.tagName[1]) : 3;
        const out = [];
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
        walker.currentNode = head;
        let n = 0;
        let node = walker.nextNode();
        while (node && n < 3000) {
          n++;
          if (node.nodeType === 1) {
            const el = node;
            if (/^H[1-6]$/.test(el.tagName) && Number(el.tagName[1]) <= level && !re.test(el.textContent || "") && out.some(photoLike)) break;
            const pick = (els, names) => {
              for (const e of els) {
                if (!e) continue;
                for (const n of names) {
                  const v = e.getAttribute(n);
                  if (v && !v.startsWith("data:") && !v.startsWith("#")) {
                    try {
                      return new URL(v, location.href).href;
                    } catch {
                      /* nav */
                    }
                  }
                }
              }
              return "";
            };
            const BIG_ATTRS = ["data-full", "data-large", "data-original", "data-big", "data-zoom", "data-zoom-image", "data-image", "data-img", "data-href", "data-url", "data-highres", "data-hires", "data-orig"];
            const attrNames = (els) => [...new Set(els.filter(Boolean).flatMap((e) => [...e.attributes].map((x) => `${e.tagName.toLowerCase()}@${x.name}`)))].slice(0, 30).join(",");
            const bgUrl = (e) => {
              const m = /url\(["']?([^"')]+)["']?\)/.exec(e?.style?.backgroundImage || getComputedStyle(e).backgroundImage || "");
              return m ? new URL(m[1], location.href).href : "";
            };
            if (el.tagName === "IMG") {
              const a = el.closest("a[href]");
              const box = el.closest("[data-remote],[data-toggle='lightbox'],[data-fancybox],[data-lightbox],[data-gallery]");
              out.push({
                type: "img",
                href: a ? a.href : "",
                dataRemote: pick([box, a, el], ["data-remote", "data-src-full"]),
                dataFull: pick([el, a, box, el.parentElement], BIG_ATTRS),
                dataSrc: el.getAttribute("data-src") || el.getAttribute("data-lazy") || "",
                srcset: el.getAttribute("srcset") || el.getAttribute("data-srcset") || "",
                src: el.currentSrc || el.src || "",
                attrs: attrNames([el, a, box]),
              });
            } else if ((el.matches("[data-remote],[data-toggle='lightbox'],[data-fancybox],[data-lightbox]") || (el.tagName === "A" && /\.(jpe?g|png|webp)(\?|$)/i.test(el.getAttribute("href") || ""))) && !el.querySelector("img")) {
              // Galerijas elements bez <img> (fona bilde + saite uz lielo).
              out.push({
                type: "img",
                href: el.tagName === "A" ? el.href : "",
                dataRemote: pick([el], ["data-remote", "data-src-full"]),
                dataFull: pick([el], BIG_ATTRS),
                dataSrc: el.getAttribute("data-src") || "",
                srcset: "",
                src: bgUrl(el),
                attrs: attrNames([el]),
              });
            }
          } else {
            const t = (node.textContent || "").trim();
            if (t && /\d{2}\.\d{2}\.\d{4}/.test(t) && t.length <= 60) out.push({ type: "date", text: t });
          }
          node = walker.nextNode();
        }
        return out;
      }, headIndex)
      .catch(() => null);
    if (!items) {
      await debugDump(p, "photos-no-section", { heads: headInfo, headIndex });
      return { ok: true, groups: [] };
    }
    const entries = collectDomPhotoEntries(items, { dateStyle: "day" });
    const shapes = domPhotoShapesSummary(items);
    if (!entries.length) {
      await debugDump(p, "photos-none", { shapes, heads: headInfo, headIndex });
      return { ok: true, groups: [] };
    }
    const groups = await downloadArchivePhotos(p, entries, { log: say });
    const got = groups.reduce((n, g) => n + g.photos.length, 0);
    const small = groups.reduce((n, g) => n + g.photos.filter((ph) => entries.some((e) => e.url !== ph.url && e.fallbacks?.includes(ph.url))).length, 0);
    // Debug (bez vērtībām): kā izskatās bilžu saites - lai redzētu, vai lielais variants atrasts.
    if (!got || small) await debugDump(p, got ? "photos-small-variant" : "photos-download-failed", { shapes, found: entries.length, got, small });
    return { ok: true, groups };
  }

  return {
    reportPhotos,
    peekSession,
    ensureSession,
    login,
    account,
    listReports,
    boughtInHistory,
    downloadPdf,
    purchase,
    precheck,
    probe,
    explore,
    humanFocus,
    humanCheckState,
    paymentArmed: () => paymentArmed,
  };
}
