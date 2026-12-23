import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { beforeAll, describe, expect, it } from "vitest";
import { PdPaintMap } from "@/components/iriss-piedavajumi/PdPaintMap";
import { buildAuctionHistoryHtml } from "@/lib/auction-history-pdf-html";
import { damageCarTopDataUri } from "@/lib/damage-car-top-uri";
import { buildDamageZoneSilhouetteSvg } from "@/lib/damage-zones";
import {
  PAINT_MAP_CAR_SRC,
  PAINT_MAP_IMG_TOP,
  PAINT_MAP_LAYOUT_CAR,
  PAINT_MAP_LAYOUT_VAN,
  PAINT_MAP_SIDE,
  PAINT_MAP_TOP_DOT_Y,
  PAINT_MAP_W,
  type PaintMapLayout,
} from "@/lib/paint-map-geometry";
import { buildPaintMapSvg, type PaintMapReading } from "@/lib/paint-map-svg";
import { renderHtml } from "@/lib/test-render";
import { DAMAGE_VAN_TOP_DATA_URI, DAMAGE_VAN_TOP_SVG, withVehicleSilhouette } from "@/lib/van-top-svg";
import type { ThecarapiAdminRecord } from "@/lib/vin-scan/thecarapi-fields";

/** Izdomāts izsoles ieraksts ar bojājumiem, kuru vietas shēma pazīst. */
const RECORDS = [
  {
    site: "openlane", id: "1", date: "2026-10-02", venue: "Openlane", photoDate: "2026-10-02",
    fields: [{ key: "mileage", value: "150000" }], photoUrls: [], raw: null, rawHistory: null, rawImages: null, photos: [],
    rawDetail: { Damages: [{ zone: "front", part: "hood", type: "scratch" }, { zone: "left", part: "front left door", type: "dent" }] },
  },
] as unknown as ThecarapiAdminRecord[];

const hrefs = (svg: string): string[] => [...new Set([...svg.matchAll(/<image[^>]*? href="([^"]+)"/g)].map((m) => m[1]!))];
const READINGS: PaintMapReading[] = [{ slot: { zone: "front", slot: 0 }, text: "110 µm", tone: "ok" }];

describe("auto zīmējums visur viens (Nils 23.12)", () => {
  const drawings = (isVan: boolean): Record<string, string> =>
    withVehicleSilhouette(isVan, () => ({
      bojajumi: buildDamageZoneSilhouetteSvg(["front"], "a"),
      laka: buildPaintMapSvg(READINGS),
    }));

  it.each([
    ["sedans", false],
    ["furgons", true],
  ])("bojājumu kartīte un lakas karte: viena bilde, bez baltas plāksnes (%s)", (_n, isVan) => {
    const want = isVan ? DAMAGE_VAN_TOP_DATA_URI : damageCarTopDataUri();
    for (const [name, svg] of Object.entries(drawings(isVan))) {
      expect(hrefs(svg), name).toEqual([want]);
      // Etiķešu fons drīkst būt balts; plāksne visa zīmējuma lielumā - nē.
      expect(svg, name).not.toMatch(/<rect x="0" y="0"[^>]*fill="#f/i);
    }
  });

  it("izsoļu vēsture lieto to pašu bildi", () => {
    const svg = /<svg class="ah-dmg__svg"[\s\S]*?<\/svg>/.exec(buildAuctionHistoryHtml({ records: RECORDS }))?.[0] ?? "";
    expect(hrefs(svg)).toEqual([damageCarTopDataUri()]);
    expect(svg).not.toMatch(/<rect x="0" y="0"[^>]*fill="#f/i);
  });

  it("IRISS piedāvājuma karte: tie paši pikseļi, pagriezti horizontāli", async () => {
    const paint = { zones: [{ id: "front" as const, readings: [110], warning: false, notMeasurable: false }], unassigned: [] };
    expect(renderHtml(<PdPaintMap paint={paint} />)).toContain(`src="${PAINT_MAP_CAR_SRC}"`);
    const file = join(process.cwd(), "public", PAINT_MAP_CAR_SRC);
    expect(existsSync(file)).toBe(true);
    const web = await sharp(readFileSync(file)).ensureAlpha().raw().toBuffer();
    const pdf = await sharp(Buffer.from(damageCarTopDataUri().split(",")[1]!, "base64")).rotate(270).ensureAlpha().raw().toBuffer();
    expect(web.equals(pdf)).toBe(true);
  });
});

describe("lakas mērījumu vietas ir uz virsbūves", () => {
  /** Zīmējums lakas kartes koordinātēs (780x520, priekšpuse pa kreisi). */
  const px: Record<"car" | "van", Buffer> = {} as never;
  beforeAll(async () => {
    const load = (b: Buffer) => sharp(b).resize(520, 780, { fit: "fill" }).rotate(270).ensureAlpha().raw().toBuffer();
    px.car = await load(Buffer.from(damageCarTopDataUri().split(",")[1]!, "base64"));
    px.van = await load(Buffer.from(DAMAGE_VAN_TOP_SVG));
  });
  const rgba = (k: "car" | "van", x: number, y: number) => [...px[k].subarray((Math.round(y - PAINT_MAP_IMG_TOP) * PAINT_MAP_W + x) * 4).subarray(0, 4)];
  const LAYOUTS: ["car" | "van", PaintMapLayout][] = [
    ["car", PAINT_MAP_LAYOUT_CAR],
    ["van", PAINT_MAP_LAYOUT_VAN],
  ];

  it.each(LAYOUTS)("%s: katrs punkts ir uz auto, pārsegs / jumts / bagāžnieks - uz gaišā metāla, ne uz stikla", (k, layout) => {
    for (const x of layout.sideX) {
      for (const side of ["left", "right"] as const) expect(rgba(k, x, PAINT_MAP_SIDE[side].dot)[3], `${side} ${x}`).toBe(255);
    }
    for (const x of Object.values(layout.bumperX)) expect(rgba(k, x, 320)[3], `buferis ${x}`).toBe(255);
    for (const z of ["front", "roof", "rear"] as const) {
      const [r, g, b, a] = rgba(k, layout.zones[z].label[0], PAINT_MAP_TOP_DOT_Y);
      expect(a, z).toBe(255);
      if (k === "van" && z === "rear") continue; // furgona aizmugure no augšas ir jumta mala
      expect((r! + g! + b!) / 3, z).toBeGreaterThan(120);
    }
  });

  it.each(LAYOUTS)("%s: zonas seko viena otrai no priekšas uz aizmuguri un nepārklājas", (_k, { zones, sideX, bumperX }) => {
    expect(zones.front.area[2]).toBeLessThan(zones.roof.area[0]);
    expect(zones.roof.area[2]).toBeLessThan(zones.rear.area[0]);
    expect([...sideX]).toEqual([...sideX].sort((a, b) => a - b));
    for (const [id, x] of Object.entries(bumperX) as ["front" | "rear", number][]) {
      expect(x).toBeGreaterThan(zones[id].area[0]);
      expect(x).toBeLessThan(zones[id].area[2]);
    }
  });

  it("furgona priekšpuse beidzas pirms vējstikla, aizmugure ir aiz jumta", () => {
    const svg = withVehicleSilhouette(true, () => buildPaintMapSvg(READINGS));
    const x2 = (id: string) => {
      const m = new RegExp(`data-zone="${id}"[^>]* x="(\\d+)"[^>]* width="(\\d+)"`).exec(svg)!;
      return [Number(m[1]), Number(m[1]) + Number(m[2])];
    };
    const windscreenX = (57 / 270) * PAINT_MAP_W;
    expect(x2("front")[1]).toBeLessThanOrEqual(windscreenX);
    expect(x2("rear")[0]).toBeGreaterThan((240 / 270) * PAINT_MAP_W);
  });
});
