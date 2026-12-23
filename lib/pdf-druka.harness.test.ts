/**
 * PIRMS/PĒC mērījumu ģenerators: `PDF_DRUKA_OUT=/ceļš npx vitest run lib/pdf-druka.harness.test.ts` uzraksta
 * katra parauga HTML un PDF (tas pats servera Chromium ceļš); tad `node scripts/pdf-druka-merijums.mjs /ceļš/*.pdf`.
 * Bez mainīgā tests tiek izlaists (CI pārlūka nav).
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
import { PDF_PRINT_PHOTO_COUNT, PDF_PRINT_SAMPLES, pdfPrintSampleHtml, type PdfPrintSample } from "@/lib/pdf-druka.fixtures";
import { syntheticPhotos } from "@/lib/pdf-druka.photos";
import { PDF_REGRESSION_NOW } from "@/lib/pdf-regresija.fixtures";
import { renderReportHtmlToPdf } from "@/lib/report-pdf-server";

const OUT = process.env.PDF_DRUKA_OUT;
const only = (process.env.PDF_DRUKA_TIKAI ?? "").split(",").filter(Boolean);

async function photo(): Promise<string> {
  const w = 1400;
  const h = 1050;
  const px = Buffer.alloc(w * h * 3);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 3;
      const n = ((x * 7919 + y * 104729) % 31) - 15;
      px[i] = 110 + (x * 90) / w + n;
      px[i + 1] = 120 + (y * 80) / h + n;
      px[i + 2] = 130 + ((x + y) * 50) / (w + h) + n;
    }
  return `data:image/jpeg;base64,${(await sharp(px, { raw: { width: w, height: h, channels: 3 } }).jpeg({ quality: 82 }).toBuffer()).toString("base64")}`;
}

describe.skipIf(!OUT)("drukas paraugi", () => {
  it.each(PDF_PRINT_SAMPLES.filter((s) => !only.length || only.includes(s)).map((s) => [s]))("%s", async (s: PdfPrintSample) => {
    mkdirSync(OUT!, { recursive: true });
    vi.useFakeTimers({ toFake: ["Date"], now: PDF_REGRESSION_NOW });
    const many = s === "foto" ? await syntheticPhotos(PDF_PRINT_PHOTO_COUNT) : [await photo()];
    let html = pdfPrintSampleHtml(s, (i) => many[i % many.length]!);
    // A/B: cik gradienti maksā drukā (viens gaišs tonis gradienta vietā).
    if (process.env.PDF_DRUKA_PLAKANS) html = html.replace(/linear-gradient\((?:\d+deg|to \w+),\s*(#[0-9a-f]{3,6})[^;{}]*?\)(?=[;!}\s])/gi, (m, c: string) => (/^#[ef]/i.test(c) ? (m.match(/#[0-9a-f]{3,6}/gi)![1] ?? c) : c));
    vi.useRealTimers();
    writeFileSync(path.join(OUT!, `${s}.html`), html);
    const r = await renderReportHtmlToPdf(html);
    writeFileSync(path.join(OUT!, `${s}.pdf`), r.pdf);
    expect(r.fontsReady).toBe(true);
  }, 120_000);
});
