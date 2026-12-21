import sharp from "sharp";

/**
 * Stingra «tā pati bilde» pārbaude arhīva foto dublikātiem (21.12 LAW): izlaist drīkst TIKAI pilnībā identisku bildi
 * (cits izmērs / kompresija / apgriezums). Līdzīgs kadrs = unikāls. Vajag DIVUS kritērijus reizē:
 * dHash (Hamming <= 6 no 64) UN pelēktoņu korelācija pēc izmēra saskaņošanas. Šaubu gadījumā -> false (bilde paliek).
 */
export const IDENTICAL_DHASH_MAX = 6;
export const IDENTICAL_CORR_MIN = 0.97;
export const IDENTICAL_CROP_CORR_MIN = 0.94;
export const IDENTICAL_CROP_DHASH_MAX = 10;

export type GrayThumb = { w: number; h: number; data: Uint8Array };

const THUMB_MAX = 160;
const INSET = 0.08; // apmale, ko neņem vērā (noapaļoti stūri, baltas malas PDF flīzēs)

/** Nogriež tīri baltas apmales (CarVertical sīktēli ir ar baltu fonu zem bildes). */
function trimWhite(g: GrayThumb): GrayThumb {
  const rowWhite = (y: number) => {
    let n = 0;
    for (let x = 0; x < g.w; x++) if (g.data[y * g.w + x]! >= 245) n++;
    return n >= g.w * 0.98;
  };
  const colWhite = (x: number) => {
    let n = 0;
    for (let y = 0; y < g.h; y++) if (g.data[y * g.w + x]! >= 245) n++;
    return n >= g.h * 0.98;
  };
  let t = 0;
  let b = g.h;
  let l = 0;
  let r = g.w;
  while (t < b - 8 && rowWhite(t)) t++;
  while (b > t + 8 && rowWhite(b - 1)) b--;
  while (l < r - 8 && colWhite(l)) l++;
  while (r > l + 8 && colWhite(r - 1)) r--;
  if (t === 0 && b === g.h && l === 0 && r === g.w) return g;
  const w = r - l;
  const h = b - t;
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) out.set(g.data.subarray((t + y) * g.w + l, (t + y) * g.w + r), y * w);
  return { w, h, data: out };
}

export async function grayThumb(buf: Buffer): Promise<GrayThumb | null> {
  try {
    const { data, info } = await sharp(buf)
      .rotate()
      .greyscale()
      .resize(THUMB_MAX, THUMB_MAX, { fit: "inside", withoutEnlargement: false })
      .raw()
      .toBuffer({ resolveWithObject: true });
    if (info.width < 8 || info.height < 8) return null;
    return trimWhite({ w: info.width, h: info.height, data: new Uint8Array(data.buffer, data.byteOffset, info.width * info.height) });
  } catch {
    return null;
  }
}

/** Reģiona (l,t,cw,ch) paraugs nx×ny režģī (2×2 apakšparaugi uz šūnu, bilineāri nav vajadzīgi). */
function sampleRegion(g: GrayThumb, l: number, t: number, cw: number, ch: number, nx: number, ny: number, sub = 2): Float64Array {
  const out = new Float64Array(nx * ny);
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      let s = 0;
      for (let b = 0; b < sub; b++) {
        for (let a = 0; a < sub; a++) {
          const x = Math.min(g.w - 1, Math.max(0, Math.floor(l + ((i + (a + 0.5) / sub) / nx) * cw)));
          const y = Math.min(g.h - 1, Math.max(0, Math.floor(t + ((j + (b + 0.5) / sub) / ny) * ch)));
          s += g.data[y * g.w + x]!;
        }
      }
      out[j * nx + i] = s / (sub * sub);
    }
  }
  return out;
}

function corr(a: Float64Array, b: Float64Array): number {
  let ma = 0;
  let mb = 0;
  for (let i = 0; i < a.length; i++) {
    ma += a[i]!;
    mb += b[i]!;
  }
  ma /= a.length;
  mb /= b.length;
  let sab = 0;
  let saa = 0;
  let sbb = 0;
  for (let i = 0; i < a.length; i++) {
    const x = a[i]! - ma;
    const y = b[i]! - mb;
    sab += x * y;
    saa += x * x;
    sbb += y * y;
  }
  if (saa < 1e-6 || sbb < 1e-6) return 0; // vienkrāsaina bilde - nevar droši apgalvot
  return sab / Math.sqrt(saa * sbb);
}

function dhashBits(s9x8: Float64Array): number[] {
  const bits: number[] = [];
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) bits.push(s9x8[y * 9 + x]! > s9x8[y * 9 + x + 1]! ? 1 : 0);
  return bits;
}

function hamming(a: number[], b: number[]): number {
  let n = 0;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) n++;
  return n;
}

function compareRegions(
  a: GrayThumb,
  ra: [number, number, number, number],
  b: GrayThumb,
  rb: [number, number, number, number],
  minCorr: number,
  maxDhash = IDENTICAL_DHASH_MAX,
): boolean {
  const ca = corr(sampleRegion(a, ...ra, 32, 32), sampleRegion(b, ...rb, 32, 32));
  if (ca < minCorr) return false;
  const d = hamming(dhashBits(sampleRegion(a, ...ra, 9, 8)), dhashBits(sampleRegion(b, ...rb, 9, 8)));
  return d <= maxDhash;
}

function inner(g: GrayThumb): [number, number, number, number] {
  return [g.w * INSET, g.h * INSET, g.w * (1 - 2 * INSET), g.h * (1 - 2 * INSET)];
}

type Reg = [number, number, number, number];

/** Reģions x-ā ar y proporcijām: mērogs s (0..1 no maksimālā), nobīde fx/fy (0..1), ar apmali INSET. */
function regionFor(x: GrayThumb, ry: number, s: number, fx: number, fy: number): Reg | null {
  let cw: number;
  let ch: number;
  if (ry <= x.w / x.h) {
    ch = x.h * s;
    cw = ch * ry;
  } else {
    cw = x.w * s;
    ch = cw / ry;
  }
  if (cw > x.w + 0.5 || ch > x.h + 0.5 || cw < 12 || ch < 12) return null;
  const l = (x.w - cw) * fx;
  const t = (x.h - ch) * fy;
  return [l + cw * INSET, t + ch * INSET, cw * (1 - 2 * INSET), ch * (1 - 2 * INSET)];
}

/** Daļa `x` (apgriezums ar y proporcijām; mērogs/nobīde meklēti rupji, tad precizēti) pret visu `y`. */
function cropMatches(x: GrayThumb, y: GrayThumb): boolean {
  const ry = y.w / y.h;
  const yi = inner(y);
  const yCoarse = sampleRegion(y, ...yi, 14, 14, 1);
  const N = 8;
  let best: { c: number; s: number; fx: number; fy: number } | null = null;
  for (let s = 1; s >= 0.35; s -= 0.05) {
    for (let iy = 0; iy <= N; iy++) {
      for (let ix = 0; ix <= N; ix++) {
        const reg = regionFor(x, ry, s, ix / N, iy / N);
        if (!reg) continue;
        const c = corr(sampleRegion(x, ...reg, 14, 14, 1), yCoarse);
        if (!best || c > best.c) best = { c, s, fx: ix / N, fy: iy / N };
      }
    }
  }
  if (!best || best.c < 0.8) return false;
  for (let ds = -0.05; ds <= 0.051; ds += 0.025) {
    for (let dy = -0.125; dy <= 0.1251; dy += 0.0625) {
      for (let dx = -0.125; dx <= 0.1251; dx += 0.0625) {
        const reg = regionFor(x, ry, Math.min(1, best.s + ds), Math.min(1, Math.max(0, best.fx + dx)), Math.min(1, Math.max(0, best.fy + dy)));
        if (reg && compareRegions(x, reg, y, yi, IDENTICAL_CROP_CORR_MIN, IDENTICAL_CROP_DHASH_MAX)) return true;
      }
    }
  }
  return false;
}

/**
 * true tikai ja bildes ir PILNĪBĀ identiskas (tā pati bilde citā izmērā/kompresijā; ar `allowCrop` arī apgriezta PDF flīze).
 * Atšķirīgi kadri (arī ļoti līdzīgi, dHash ~12) -> false.
 */
export function isIdenticalPhoto(a: GrayThumb, b: GrayThumb, opts: { allowCrop?: boolean } = {}): boolean {
  const ra = a.w / a.h;
  const rb = b.w / b.h;
  if (Math.abs(ra - rb) / Math.max(ra, rb) <= 0.04 && compareRegions(a, inner(a), b, inner(b), IDENTICAL_CORR_MIN)) return true;
  if (!opts.allowCrop) return false;
  return cropMatches(a, b) || cropMatches(b, a);
}
