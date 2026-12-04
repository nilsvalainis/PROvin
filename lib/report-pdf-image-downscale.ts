import "server-only";

import sharp from "sharp";

/** Garākā mala PDF foto: ~200-300 dpi pie atskaites foto izmēra; lielāki attēli drukā tikai bremzē printeri. */
export const REPORT_PDF_IMAGE_MAX_EDGE = 1600;
export const REPORT_PDF_IMAGE_JPEG_QUALITY = 80;
/** Mazāki data URI netiek pat atvērti (logotipi, karodziņi, ikonas). */
const MIN_DATA_URI_CHARS = 200_000;

const DATA_URI_RE = /data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)/g;

/**
 * Servera PDF: iegultos foto, kas garākajā malā > 1600 px, samazina (JPEG 80%, caurspīdīgiem - PNG).
 * Mazākus attēlus un visu pārējo HTML atstāj neskartu. Kļūdas gadījumā attēls paliek oriģināls.
 */
export async function downscaleReportPdfDataUriImages(html: string): Promise<{ html: string; resized: number }> {
  const matches = [...html.matchAll(DATA_URI_RE)].filter((m) => m[0].length >= MIN_DATA_URI_CHARS);
  if (!matches.length) return { html, resized: 0 };
  const replacements = new Map<string, string>();
  for (const m of matches) {
    if (replacements.has(m[0])) continue;
    try {
      const input = Buffer.from(m[2], "base64");
      const meta = await sharp(input).metadata();
      const w = meta.width ?? 0;
      const h = meta.height ?? 0;
      if (Math.max(w, h) <= REPORT_PDF_IMAGE_MAX_EDGE) continue;
      const img = sharp(input).rotate().resize(REPORT_PDF_IMAGE_MAX_EDGE, REPORT_PDF_IMAGE_MAX_EDGE, { fit: "inside", withoutEnlargement: true });
      const out = meta.hasAlpha
        ? { mime: "png", buf: await img.png({ compressionLevel: 9 }).toBuffer() }
        : { mime: "jpeg", buf: await img.jpeg({ quality: REPORT_PDF_IMAGE_JPEG_QUALITY, mozjpeg: true }).toBuffer() };
      const uri = `data:image/${out.mime};base64,${out.buf.toString("base64")}`;
      if (uri.length < m[0].length) replacements.set(m[0], uri);
    } catch {
      // bojāts vai neatbalstīts attēls - atstāj kā ir
    }
  }
  if (!replacements.size) return { html, resized: 0 };
  let resized = 0;
  const next = html.replace(DATA_URI_RE, (whole) => {
    const r = replacements.get(whole);
    if (!r) return whole;
    resized++;
    return r;
  });
  return { html: next, resized };
}
