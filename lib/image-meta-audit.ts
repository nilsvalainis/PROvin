/**
 * Audita palīgfunkcijas attēlu metadatu un formātu izpētei (bez produkta ceļu maiņas).
 */

/**
 * Zināmo metadatu / privātuma parādu skaits ar it.todo P1 vai P2 failā
 * `lib/image-meta-audit.test.ts`. Ja pievieno jaunu it.todo, atjauno šo skaitli.
 */
export const IMAGE_META_KNOWN_DEBT_COUNT = 5;

/** Vai JPEG satur Exif APP1 segmentu (GPS, Orientation, ierīce u.c.). */
export function jpegHasExifApp1Segment(jpeg: Buffer): boolean {
  if (jpeg.length < 16 || jpeg[0] !== 0xff || jpeg[1] !== 0xd8) return false;
  let off = 2;
  while (off + 4 < jpeg.length) {
    if (jpeg[off] !== 0xff) return false;
    const marker = jpeg[off + 1];
    if (marker === 0xd9) break;
    const segLen = jpeg.readUInt16BE(off + 2);
    if (segLen < 2 || off + 2 + segLen > jpeg.length) return false;
    if (marker === 0xe1 && segLen >= 8) {
      const sig = jpeg.subarray(off + 4, off + 10).toString("ascii");
      if (sig === "Exif\0\0") return true;
    }
    off += 2 + segLen;
  }
  return false;
}

/** Vai GIF ir animēts (vairāk par vienu attēla kadru / Graphic Control Extension). */
export function gifHasMultipleGraphicControlFrames(gif: Buffer): boolean {
  if (gif.length < 6) return false;
  const head = gif.subarray(0, 6).toString("ascii");
  if (head !== "GIF87a" && head !== "GIF89a") return false;
  let controls = 0;
  for (let i = 0; i < gif.length - 1; i++) {
    if (gif[i] === 0x21 && gif[i + 1] === 0xf9) controls += 1;
  }
  return controls > 1;
}