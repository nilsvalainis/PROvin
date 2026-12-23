import "server-only";

import fs from "node:fs/promises";
import path from "node:path";
import type { Browser } from "playwright-core";
import { normalizeReportPdfGlyphs } from "@/lib/report-pdf-glyphs";
import { REPORT_INTER_STATIC_FACES, embedReportInterFonts, reportInterFontFaceCss } from "@/lib/report-pdf-fonts";
import { downscaleReportPdfDataUriImages } from "@/lib/report-pdf-image-downscale";
import { applyPdfPrintPalette } from "@/lib/report-pdf-print-palette";
import { REPORT_PDF_FLATTEN_IMAGES_SCRIPT, REPORT_PDF_FLATTEN_SHADOWS_SCRIPT } from "@/lib/report-pdf-print-flatten";
import { createBoundedSerialGate, runWithFreshBrowserRetry } from "@/lib/report-pdf-render-retry";

/**
 * Atskaites HTML -> PDF serverī ar Chromium (1. posms "Sūtīt atskaiti", izmēģinājums 17.11).
 * Tas pats HTML, ko tagad atver pārlūka drukas logā (`buildClientReportDocumentHtml`); dizains nemainās,
 * jo drukas CSS (`@page`, galvenes, kājenes) apstrādā tas pats Chromium dzinējs.
 * Vercel: `@sparticuz/chromium` (AL2023). Lokāli: Playwright instalētais Chromium.
 */

export const REPORT_PDF_RENDER_TIMEOUT_MS = 50_000;
/** Otrs mēģinājums tikai, ja pirmais avarēja agri - abiem jāpaspēj zem maršruta maxDuration (120 s). */
export const REPORT_PDF_RETRY_BUDGET_MS = 45_000;
/** Cik ilgi gaida, kamēr tajā pašā instancē beidzas cits renderis, pirms sāk tik un tā. */
export const REPORT_PDF_GATE_MAX_WAIT_MS = 40_000;

let sparticuzExecutablePath: Promise<string> | null = null;

/**
 * `executablePath()` atgriež /tmp/chromium, tiklīdz fails eksistē, arī ja izpakošana vēl notiek -
 * vienlaicīgi pieprasījumi vienā instancē izpako vienreiz un gaida to pašu solījumu.
 */
function vercelChromiumExecutablePath(chromium: { executablePath(): Promise<string> }): Promise<string> {
  sparticuzExecutablePath ??= chromium.executablePath().catch((e) => {
    sparticuzExecutablePath = null;
    throw e;
  });
  return sparticuzExecutablePath;
}

async function launchBrowser(): Promise<Browser> {
  const { chromium: playwright } = await import("playwright-core");
  if (process.env.VERCEL) {
    const chromium = (await import("@sparticuz/chromium")).default;
    return playwright.launch({ args: chromium.args, executablePath: await vercelChromiumExecutablePath(chromium), headless: true });
  }
  return playwright.launch({ headless: true });
}

const runRenderExclusive = createBoundedSerialGate();

let interCss: Promise<string> | null = null;

/**
 * Inter no `public/fonts/report-inter/static` (iekļauts funkcijā ar outputFileTracingIncludes).
 * Statiskie svari, nevis mainīgais fonts: citādi PDF iznāk ar 100+ Type3 fontiem, kas printerī ir ļoti lēni (02.12).
 */
function loadInterFontFaceCss(): Promise<string> {
  interCss ??= Promise.all(
    REPORT_INTER_STATIC_FACES.map(async (s) => ({
      base64: (await fs.readFile(path.join(process.cwd(), "public", "fonts", "report-inter", s.file))).toString("base64"),
      unicodeRange: s.unicodeRange,
      weight: s.weight,
    })),
  )
    .then(reportInterFontFaceCss)
    .catch((e) => {
      interCss = null;
      throw e;
    });
  return interCss;
}

export type ReportPdfRenderResult = { pdf: Uint8Array; ms: number; fontsReady: boolean };

/**
 * Renderēšanas laikā lapa drīkst ielādēt tikai iegultus resursus (data:/blob:/about:).
 * Atskaites HTML viss vajadzīgais (fonti, attēli, stili) jau ir iekšā - tīkls nav nepieciešams.
 */
export function isAllowedReportPdfRequestUrl(url: string): boolean {
  return /^(?:data|blob|about):/i.test(url.trim());
}

/** Satura politika servera renderim: bez ārējiem resursiem, ietvariem un formām. */
export const REPORT_PDF_RENDER_CSP =
  "default-src 'none'; img-src data: blob:; font-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; " +
  "connect-src 'none'; frame-src 'none'; child-src 'none'; object-src 'none'; media-src 'none'; form-action 'none'; base-uri 'none'";

export function withReportPdfRenderCsp(html: string): string {
  const meta = `<meta http-equiv="Content-Security-Policy" content="${REPORT_PDF_RENDER_CSP}"/>`;
  return /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, (m) => `${m}${meta}`) : `${meta}${html}`;
}

export async function renderReportHtmlToPdf(
  html: string,
  /** `rawImages` tikai testam: atstāj sākotnējos attēlus, lai salīdzinātu izkārtojumu. */
  opts: { rawImages?: boolean } = {},
): Promise<ReportPdfRenderResult> {
  const started = Date.now();
  // Foto > 1600 px garākajā malā samazina (drukai pietiek; lieli rastri bremzē printeri).
  const { html: lighterHtml } = await downscaleReportPdfDataUriImages(html);
  // 01.12: simboli, kuru nav Inter apakškopā un Open Sans rezervē (m⁻¹, ↗, ✓ …), citādi PDF ir «▯».
  const doc = withReportPdfRenderCsp(
    embedReportInterFonts(applyPdfPrintPalette(normalizeReportPdfGlyphs(lighterHtml)), await loadInterFontFaceCss()),
  );
  return runRenderExclusive(
    () =>
      runWithFreshBrowserRetry((browser) => renderInBrowser(browser, doc, started, opts.rawImages === true), {
        launch: launchBrowser,
        maxAttempts: 2,
        retryBudgetMs: REPORT_PDF_RETRY_BUDGET_MS,
        retryDelayMs: 1_000,
        onRetry: (attempt, e) =>
          console.warn(`[report-pdf] Chromium aizvērās ${attempt}. mēģinājumā, atkārto ar jaunu pārlūku:`, e instanceof Error ? e.message : e),
      }),
    REPORT_PDF_GATE_MAX_WAIT_MS,
  );
}

async function renderInBrowser(browser: Browser, html: string, started: number, rawImages: boolean): Promise<ReportPdfRenderResult> {
  const context = await browser.newContext({ offline: true, serviceWorkers: "block" });
  try {
    await context.route("**/*", (route) =>
      isAllowedReportPdfRequestUrl(route.request().url()) ? route.continue() : route.abort("blockedbyclient"),
    );
    const page = await context.newPage();
    await page.setContent(html, { waitUntil: "load", timeout: REPORT_PDF_RENDER_TIMEOUT_MS });
    // Atskaites HTML pats gaida Inter fontus un tad uzliek `data-provin-fonts="ready"` (sk. reportFontGuardScript).
    const fontsReady = await page
      .waitForSelector('html[data-provin-fonts="ready"]', { state: "attached", timeout: 15_000 })
      .then(() => true)
      .catch(() => false);
    // Fonts patiešām Inter (ne rezerves Open Sans): `document.fonts.load` izdodas arī bez fonta.
    const interLoaded = await page.evaluate(() => document.fonts.check("400 12px Inter") && document.fonts.check("700 12px Inter"));
    await page.emulateMedia({ media: "print" });
    // Izpludinātās ēnas -> nekas (citādi lapas izmēra rastra maskas katrā lapā; sk. report-pdf-print-flatten.ts).
    await page.evaluate(REPORT_PDF_FLATTEN_SHADOWS_SCRIPT);
    // Foto drukas izmērā, attēli bez alfa (citādi mīkstās maskas). Kļūda šeit nedrīkst apturēt atskaiti.
    if (!rawImages) {
      await page
        .evaluate(REPORT_PDF_FLATTEN_IMAGES_SCRIPT)
        .then((n) => {
          if (Number(n) < 0) console.warn("[report-pdf] attēlu sagatavošana mainīja izkārtojumu - atstāti sākotnējie attēli");
        })
        .catch((e) => console.warn("[report-pdf] attēlu sagatavošana drukai:", e instanceof Error ? e.message : e));
    }
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true });
    return { pdf: new Uint8Array(pdf), ms: Date.now() - started, fontsReady: fontsReady && interLoaded };
  } finally {
    await context.close().catch(() => undefined);
  }
}
