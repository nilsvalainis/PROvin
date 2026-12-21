import { describe, expect, it } from "vitest";
import sharp from "sharp";

import { grayThumb, isIdenticalPhoto } from "@/lib/photo-identity";

async function scene(opts: { extra?: boolean; seed?: number } = {}, w = 400, h = 220): Promise<Buffer> {
  const s = opts.seed ?? 1;
  const svg = `<svg width="${w}" height="${h}">
    <rect x="0" y="${h * 0.6}" width="${w}" height="${h * 0.4}" fill="#555"/>
    <rect x="${40 + s * 7}" y="${h * 0.35}" width="${w * 0.5}" height="${h * 0.3}" rx="12" fill="#b9b4a8"/>
    <circle cx="${90 + s * 7}" cy="${h * 0.68}" r="${h * 0.1}" fill="#111"/>
    <circle cx="${w * 0.5 + s * 7}" cy="${h * 0.68}" r="${h * 0.1}" fill="#111"/>
    ${opts.extra ? `<rect x="${w * 0.7}" y="8" width="${w * 0.25}" height="${h * 0.3}" fill="#e22"/><rect x="6" y="6" width="${w * 0.2}" height="${h * 0.25}" fill="#000"/>` : ""}
  </svg>`;
  return sharp({ create: { width: w, height: h, channels: 3, background: "#cfd6dd" } }).composite([{ input: Buffer.from(svg) }]).jpeg({ quality: 90 }).toBuffer();
}

describe("photo-identity", () => {
  it("tā pati bilde citā izmērā un kompresijā = identiska", async () => {
    const a = await scene();
    const b = await sharp(a).resize(320).jpeg({ quality: 45 }).toBuffer();
    expect(isIdenticalPhoto((await grayThumb(a))!, (await grayThumb(b))!)).toBe(true);
  });

  it("cits kadrs tajā pašā sesijā (līdzīgs, bet atšķirīgs) = NAV identisks", async () => {
    const a = await scene();
    const b = await scene({ extra: true });
    expect(isIdenticalPhoto((await grayThumb(a))!, (await grayThumb(b))!)).toBe(false);
    const c = await scene({ seed: 6 });
    expect(isIdenticalPhoto((await grayThumb(a))!, (await grayThumb(c))!)).toBe(false);
  });

  it("apgriezts sīktēls = identisks tikai ar allowCrop", async () => {
    const a = await scene({ extra: true }, 800, 440);
    const crop = await sharp(a).extract({ left: 100, top: 40, width: 500, height: 360 }).jpeg().toBuffer();
    const ta = (await grayThumb(a))!;
    const tc = (await grayThumb(crop))!;
    expect(isIdenticalPhoto(ta, tc)).toBe(false);
    expect(isIdenticalPhoto(ta, tc, { allowCrop: true })).toBe(true);
  });

  it("vienkrāsainas bildes nekad netiek uzskatītas par identiskām", async () => {
    const flat = await sharp({ create: { width: 200, height: 120, channels: 3, background: "#888" } }).jpeg().toBuffer();
    const flat2 = await sharp({ create: { width: 200, height: 120, channels: 3, background: "#889" } }).jpeg().toBuffer();
    expect(isIdenticalPhoto((await grayThumb(flat))!, (await grayThumb(flat2))!)).toBe(false);
  });
});
