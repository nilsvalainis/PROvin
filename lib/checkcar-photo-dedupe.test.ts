import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";

const stored = new Map<string, Buffer>();
vi.mock("@/lib/admin-cc-vin-photo-store", () => ({
  readCcVinPhotoJpeg: async (_s: string, id: string) => stored.get(id) ?? null,
}));

import { emptyCcVinBlock } from "@/lib/cc-vin-report";
import { attachCheckcarPhotos, parseCheckcarImport, type CheckcarAttachPhoto } from "@/lib/checkcar-full-report";
import { applyCheckcarPhotoReplacements, planCheckcarPhotoDedupe } from "@/lib/checkcar-photo-dedupe";

/** Izdomāta «bilde»: toņu laukumi no sēklas. Nobīde = cits kadrs tajā pašā vietā. */
async function scene(seed: number, width: number, shift = 0): Promise<Buffer> {
  const w = 320;
  const h = 240;
  const px = Buffer.alloc(w * h * 3);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const cx = Math.floor((x + shift) / 40);
      const v = Math.abs(Math.floor(Math.sin(cx * 12.9 + Math.floor(y / 40) * 78.2 + seed) * 43758)) % 256;
      px.fill(v, (y * w + x) * 3, (y * w + x) * 3 + 3);
    }
  }
  return sharp(px, { raw: { width: w, height: h, channels: 3 } }).resize(width).jpeg({ quality: 85 }).toBuffer();
}

let n = 0;
async function photo(title: string, jpeg: Buffer): Promise<CheckcarAttachPhoto> {
  n += 1;
  const id = `ih_ph_${String(n).padStart(24, "0")}`;
  stored.set(id, jpeg);
  return { id, title, sourceUrl: `https://img.example/${n}.jpg` };
}
const T1 = "CheckCar.vin · Autobid · 14.03.2025";
const T2 = "CheckCar.vin";

describe("CheckCar foto dublikāti", () => {
  it("izmet tikai identisku bildi (cits URL un izmērs), līdzīgs un cits kadrs paliek; paliek lielākā", async () => {
    const small = await photo(T1, await scene(1, 160));
    const big = await photo(T2, await scene(1, 640));
    const similar = await photo(T1, await scene(1, 640, 14));
    const other = await photo(T1, await scene(7, 640));
    const plan = await planCheckcarPhotoDedupe("s1", emptyCcVinBlock(), [small, big, similar, other]);
    expect(plan.dropped).toBe(1);
    expect(plan.keep).toEqual([{ ...big, title: T1 }, similar, other]);
  });

  it("galerijā esošo mazāko kopiju aizstāj ar lielāko tajā pašā vietā; mazāku otrreiz neliek", async () => {
    const small = await photo(T1, await scene(3, 160));
    const other = await photo(T1, await scene(9, 320));
    const { block } = attachCheckcarPhotos(emptyCcVinBlock(), [small, other]);
    const big = await photo(T2, await scene(3, 640));
    const tiny = await photo(T2, await scene(9, 120));
    const plan = await planCheckcarPhotoDedupe("s2", block, [big, tiny]);
    expect(plan.keep).toEqual([]);
    expect(plan.dropped).toBe(2);
    const next = applyCheckcarPhotoReplacements(block, plan.replace);
    expect(next.photoGroups.map((g) => [g.title, g.photos.map((p) => p.id)])).toEqual([[T1, [big.id, other.id]]]);
  });

  it("nenolasāmu bildi nekad neizmet", async () => {
    const broken = await photo(T1, Buffer.from("nav bilde"));
    const again = await photo(T1, Buffer.from("nav bilde"));
    expect((await planCheckcarPhotoDedupe("s3", emptyCcVinBlock(), [broken, again])).keep).toHaveLength(2);
  });
});

describe("CheckCar ilustratīvās bildes", () => {
  const VIN = "VF1AAAAA012345678";
  const groupsOf = (groups: unknown[]) => parseCheckcarImport({ vin: VIN, text: `VIN: ${VIN}`, groups: groups as never });

  it("lapas atzīmētās izlaiž un pasaka operatoram, cik", () => {
    const r = groupsOf([
      { label: "", urls: ["https://img.example/s.jpg"], illustrative: true },
      { label: "Photos of a similar vehicle, for reference only", urls: ["https://img.example/s2.jpg"] },
      { label: "Autobid 14.03.2025", urls: ["https://img.example/1.jpg"] },
    ]);
    expect(r.groups).toEqual([{ title: T1, urls: ["https://img.example/1.jpg"] }]);
    expect(r.parsed.notes.join(" ")).toContain("ilustratīvas (līdzīga auto) bildes: 2");
  });

  it("garš bloks, kurā frāze ir tikai kaut kur tekstā, bildes nezaudē", () => {
    const r = groupsOf([{ label: `Autobid 14.03.2025 ${"apraksts ".repeat(20)} illustrative`, urls: ["https://img.example/1.jpg"] }]);
    expect(r.groups).toHaveLength(1);
    expect(r.parsed.notes.join(" ")).not.toContain("ilustratīvas");
  });
});
