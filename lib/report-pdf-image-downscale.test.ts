import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { REPORT_PDF_IMAGE_MAX_EDGE, downscaleReportPdfDataUriImages } from "@/lib/report-pdf-image-downscale";

async function noiseJpeg(w: number, h: number): Promise<string> {
  const raw = Buffer.alloc(w * h * 3);
  for (let i = 0; i < raw.length; i++) raw[i] = (i * 2654435761) >>> 24;
  const buf = await sharp(raw, { raw: { width: w, height: h, channels: 3 } }).jpeg({ quality: 95 }).toBuffer();
  return `data:image/jpeg;base64,${buf.toString("base64")}`;
}

describe("servera PDF: lieli foto", () => {
  it("foto > 1600 px samazina līdz 1600 px garākajā malā, mazos atstāj", async () => {
    const big = await noiseJpeg(2400, 1600);
    const small = await noiseJpeg(1440, 1080);
    const html = `<img src="${big}"/><img src="${small}"/><img src="${big}"/>`;
    const r = await downscaleReportPdfDataUriImages(html);
    expect(r.resized).toBe(2);
    expect(r.html.length).toBeLessThan(html.length);
    expect(r.html).toContain(small);
    const uris = [...r.html.matchAll(/src="data:image\/jpeg;base64,([^"]+)"/g)].map((m) => m[1]);
    const meta = await sharp(Buffer.from(uris[0], "base64")).metadata();
    expect([meta.width, meta.height]).toEqual([REPORT_PDF_IMAGE_MAX_EDGE, 1067]);
    expect(uris[2]).toBe(uris[0]);
  }, 30_000);

  it("HTML bez lieliem attēliem paliek tieši tāds pats", async () => {
    const html = `<p>x</p><img src="data:image/png;base64,iVBORw0KGgo="/>`;
    expect(await downscaleReportPdfDataUriImages(html)).toEqual({ html, resized: 0 });
  });
});
