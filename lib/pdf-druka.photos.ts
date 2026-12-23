/** Izdomāti foto drukas testiem: dažādas proporcijas un izšķirtspējas, katrs ar citu saturu (lai PDF tos neapvieno). */
import sharp from "sharp";

const SIZES: [number, number][] = [[1500, 1000], [800, 450], [400, 300], [600, 800], [1024, 768], [800, 582], [1000, 1000], [1600, 700], [457, 811]];

export async function syntheticPhotos(count: number, sizes: [number, number][] = SIZES): Promise<string[]> {
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    const [w, h] = sizes[i % sizes.length]!;
    const hue = (i * 47) % 360;
    // Rāmis pie malas: ja attēls ir apgriezts vai nobīdīts, to redz ar aci.
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="hsl(${hue},45%,72%)"/><stop offset="1" stop-color="hsl(${hue + 60},40%,38%)"/></linearGradient></defs><rect width="${w}" height="${h}" fill="url(#g)"/><rect x="8" y="8" width="${w - 16}" height="${h - 16}" fill="none" stroke="#fff" stroke-width="8"/><ellipse cx="${w / 2}" cy="${h / 2}" rx="${w / 3}" ry="${h / 4}" fill="none" stroke="#222" stroke-width="6"/><text x="${w / 2}" y="${h / 2 + 30}" font-size="90" font-weight="700" text-anchor="middle" fill="#fff">${i + 1}</text></svg>`;
    out.push(`data:image/jpeg;base64,${(await sharp(Buffer.from(svg)).jpeg({ quality: 88 }).toBuffer()).toString("base64")}`);
  }
  return out;
}
