/**
 * Foto sagatavošana drukai nedrīkst mainīt izkārtojumu (23.12: īstā atskaitē ar 80+ foto bildes izgāja no režģa, Chromium
 * samazināja visu lapu, 29 lpp. kļuva 20). Īstais servera ceļš ar īstu Chromium: tas pats HTML ar un bez attēlu soļa.
 * Lokāli: `PDF_DRUKA_PARLUKS=1 npx vitest run lib/report-pdf-layout.browser.test.ts`; CI skrien vienmēr.
 */
import { describe, expect, it, vi } from "vitest";
import { PDF_PRINT_PHOTO_COUNT, pdfPrintSampleHtml } from "@/lib/pdf-druka.fixtures";
import { syntheticPhotos } from "@/lib/pdf-druka.photos";
import { renderReportHtmlToPdf } from "@/lib/report-pdf-server";

/** x0/x1 - redzamā daļa pēc apgriešanas (`object-fit:cover`), w/h - zīmētais izmērs. */
type Box = { page: number; x0: number; x1: number; w: number; h: number };
type Layout = { pages: number; text: string[]; images: Box[] };
type Matrix = [number, number, number, number, number, number];

const mul = (m: Matrix, n: Matrix): Matrix => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];

async function readLayout(pdf: Uint8Array): Promise<Layout> {
  const { getDocument, OPS } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const doc = await getDocument({ data: pdf.slice(), useSystemFonts: false, verbosity: 0 }).promise;
  const out: Layout = { pages: doc.numPages, text: [], images: [] };
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    for (const it of (await page.getTextContent()).items)
      if ("str" in it && it.str.trim()) out.text.push(`${n}|${it.str}|${Math.hypot(it.transform[2], it.transform[3]).toFixed(1)}|${it.transform[4].toFixed(0)},${it.transform[5].toFixed(0)}`);
    const ops = await page.getOperatorList();
    let m: Matrix = [1, 0, 0, 1, 0, 0];
    let clip: [number, number] = [-Infinity, Infinity];
    let path: [number, number] | null = null;
    const stack: [Matrix, [number, number]][] = [];
    ops.fnArray.forEach((fn, i) => {
      const a = ops.argsArray[i] as unknown[];
      if (fn === OPS.save) stack.push([m, clip]);
      else if (fn === OPS.restore) [m, clip] = stack.pop() ?? [m, clip];
      else if (fn === OPS.transform) m = mul(m, a as unknown as Matrix);
      else if (fn === OPS.constructPath) {
        const [x0, , x1] = a[2] as number[];
        const xs = [x0! * m[0] + m[4], x1! * m[0] + m[4]];
        path = [Math.min(...xs), Math.max(...xs)];
      } else if ((fn === OPS.clip || fn === OPS.eoClip) && path) clip = [Math.max(clip[0], path[0]), Math.min(clip[1], path[1])];
      else if (fn === OPS.paintImageXObject || fn === OPS.paintInlineImageXObject) {
        const xs = [m[4], m[4] + m[0]];
        out.images.push({ page: n, x0: Math.max(clip[0], Math.min(...xs)), x1: Math.min(clip[1], Math.max(...xs)), w: Math.abs(m[0]), h: Math.abs(m[3]) });
      }
    });
    page.cleanup();
  }
  await doc.destroy();
  return out;
}

describe.skipIf(!process.env.CI && !process.env.PDF_DRUKA_PARLUKS)("servera PDF ar daudz foto", () => {
  it("attēlu solis maina tikai pikseļus: lapas, teksts un katra foto vieta sakrīt, nekas neiziet no satura malām", async () => {
    // Tas pats Chromium, ko lieto Vercel funkcija (@sparticuz/chromium).
    vi.stubEnv("VERCEL", "1");
    const photos = await syntheticPhotos(PDF_PRINT_PHOTO_COUNT);
    const html = pdfPrintSampleHtml("foto", (i) => photos[i]!);
    for (const p of photos) expect(html.includes(p)).toBe(true);
    const warn = vi.spyOn(console, "warn");
    const raw = await renderReportHtmlToPdf(html, { rawImages: true });
    const ready = await renderReportHtmlToPdf(html);
    vi.unstubAllEnvs();
    // Drošības atkāpšanās («mainīja izkārtojumu») te nozīmētu, ka solis patiesībā nedarbojas.
    expect(warn.mock.calls.filter((c) => /attēlu sagatavošana/.test(String(c[0])))).toEqual([]);
    const [a, b] = [await readLayout(raw.pdf), await readLayout(ready.pdf)];

    expect(a.images.length).toBeGreaterThanOrEqual(PDF_PRINT_PHOTO_COUNT);
    expect(b.pages).toBe(a.pages);
    expect(b.text).toEqual(a.text);
    expect(b.images.length).toBe(a.images.length);
    // Satura malas: 12 mm no A4 malas (34-561 pt).
    b.images.forEach((img, i) => {
      const ref = a.images[i]!;
      expect(img.page).toBe(ref.page);
      for (const k of ["x0", "x1", "w", "h"] as const) expect(Math.abs(img[k] - ref[k]), `foto ${i} ${k}`).toBeLessThan(1);
      expect(img.x0).toBeGreaterThan(33);
      expect(img.x1).toBeLessThan(562);
    });
    expect(ready.pdf.byteLength).toBeLessThan(raw.pdf.byteLength);
  }, 180_000);
});
