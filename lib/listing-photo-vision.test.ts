import sharp from "sharp";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const m = vi.hoisted(() => ({ read: vi.fn(), gen: vi.fn() }));
vi.mock("@/lib/dealer-photos-server", () => ({ readDealerPhotoJpeg: m.read }));
vi.mock("@/lib/admin-gemini", () => ({
  geminiGenerateJsonFromParts: m.gen,
  getGeminiApiKeyFromEnv: () => "test",
  resolveGeminiAdminModel: () => "gemini-3.8-flash",
}));

import { createDefaultSourceBlocks } from "@/lib/admin-source-blocks";
import {
  buildPhotoVisionResult,
  collectVisionPhotos,
  isPhotoApproveCommand,
  parsePhotoVisionCommand,
  spreadOrder,
  visionQuota,
  type VisionPhoto,
} from "@/lib/listing-photo-vision";
import { runListingPhotoVision } from "@/lib/listing-photo-vision-server";

const id = (prefix: string, n: number) => `${prefix}_${n.toString(16).padStart(24, "0")}`;
const la = (n: number) => ({ id: id("la_ph", n) });
const ih = (n: number) => ({ id: id("ih_ph", n) });

function blocks() {
  const b = createDefaultSourceBlocks();
  b.listing_analysis.photoGroups = [
    { id: "g1", title: "", photos: [la(1), la(2)] },
    { id: "g2", title: "Vecais sludinājums 05.2023", photos: [la(3)] },
  ];
  b.cc_vin.photoGroups = [{ id: "g3", title: "Izsole 12.10.2024", photos: [ih(1)] }];
  return b;
}

const PHOTOS: VisionPhoto[] = [
  { id: "a", set: "current", adminLabel: "Sludinājums, 1. bilde", date: "" },
  { id: "b", set: "current", adminLabel: "Sludinājums, 2. bilde", date: "" },
  { id: "c", set: "archive", adminLabel: "Izsole 12.10.2024, 1. bilde", date: "12.10.2024" },
];
const answer = (o: unknown) => JSON.stringify(o);

describe("komandas ✨ piezīmēs", () => {
  it("«skati bildes» ar skaitu; parastas piezīmes neko nepalaiž", () => {
    expect(parsePhotoVisionCommand("skati bildes")).toBe(20);
    expect(parsePhotoVisionCommand(" Apskati foto 10. ")).toBe(10);
    expect(parsePhotoVisionCommand("skati bildes 500")).toBe(40);
    for (const t of ["", null, "bildēs redzama rūsa", "skati bildes un raksti par riskiem"]) expect(parsePhotoVisionCommand(t)).toBeNull();
    expect(isPhotoApproveCommand("Apstiprinu")).toBe(true);
    expect(isPhotoApproveCommand("apstiprinu, bet labo bamperi")).toBe(false);
  });
});

describe("bilžu izvēle", () => {
  it("pašreizējās un vecās atdalītas; datēta sludinājuma grupa nav pašreizējā; vieta adminā", () => {
    const p = collectVisionPhotos(blocks());
    expect(p.map((x) => [x.set, x.adminLabel, x.date])).toEqual([
      ["current", "Sludinājums, 1. bilde", ""],
      ["current", "Sludinājums, 2. bilde", ""],
      ["archive", "Sludinājums «Vecais sludinājums 05.2023», 1. bilde", "05.2023"],
      ["archive", "Izsole 12.10.2024, 1. bilde", "12.10.2024"],
    ]);
  });

  it("titulbilde, kas kopēta no citas galerijas, nav pašreizējā", () => {
    const b = createDefaultSourceBlocks();
    b.listing_analysis.coverPhoto = la(9);
    expect(collectVisionPhotos(b).map((x) => x.adminLabel)).toEqual(["Titulbilde"]);
    b.listing_analysis.coverPhoto = { ...la(9), from: ih(1).id };
    expect(collectVisionPhotos(b)).toEqual([]);
  });

  it("vienmērīga izlase un kvotas", () => {
    expect(spreadOrder([0, 1, 2, 3, 4, 5, 6, 7, 8, 9], 4).slice(0, 4)).toEqual([0, 3, 6, 9]);
    expect(visionQuota(50, 50, 20)).toEqual({ current: 14, archive: 6 });
    expect(visionQuota(3, 50, 20)).toEqual({ current: 3, archive: 17 });
    expect(visionQuota(0, 5, 20)).toEqual({ current: 0, archive: 5 });
    expect(visionQuota(50, 0, 20)).toEqual({ current: 20, archive: 0 });
  });
});

describe("atbildes pārbaude", () => {
  it("bojājums ar pamatojumu paliek; numurs ir tikai piezīmēs", () => {
    const r = buildPhotoVisionResult(
      answer({
        observations: [{ photo: 2, text: "Priekšējā bampera kreisajā stūrī redzams skrāpējums.", certainty: "clear" }],
        current_lv: "Priekšējā bampera kreisajā stūrī redzams skrāpējums (2. bilde). Vadītāja sēdeklis ir ar lietošanas pēdām.",
        archive_lv: "",
      }),
      PHOTOS,
    )!;
    expect(r.text).toBe("Priekšējā bampera kreisajā stūrī redzams skrāpējums. Vadītāja sēdeklis ir ar lietošanas pēdām.");
    expect(r.notes).toEqual(["Sludinājums, 2. bilde - Priekšējā bampera kreisajā stūrī redzams skrāpējums."]);
  });

  it("bojājums bez novērojuma, ar neesošu bildi vai no citas kopas tiek izmests", () => {
    const base = "Salona sēdekļi ir tīri.";
    for (const observations of [
      [],
      [{ photo: 99, text: "Uz kreisā sliekšņa redzama rūsa.", certainty: "clear" }],
      [{ photo: 3, text: "Uz kreisā sliekšņa redzama rūsa.", certainty: "clear" }],
      [{ photo: 1, text: "Uz labā sliekšņa redzama rūsa.", certainty: "clear" }],
    ]) {
      expect(buildPhotoVisionResult(answer({ observations, current_lv: `Uz kreisā sliekšņa redzama rūsa. ${base}`, archive_lv: "" }), PHOTOS)?.text).toBe(base);
    }
  });

  it("arī citi bojājuma vārdi bez novērojuma netiek ierakstīti", () => {
    for (const s of ["Uz durvīm redzama skramba.", "Durvis ir iespiestas.", "Bampers ir saskrāpēts.", "Bampera stūris ir atvirzījies."]) {
      expect(buildPhotoVisionResult(answer({ observations: [], current_lv: s, archive_lv: "" }), PHOTOS), s).toBeNull();
    }
  });

  it("secinājumi par slēpto un vispārinājumi netiek ierakstīti", () => {
    const only = (s: string) => buildPhotoVisionResult(answer({ observations: [], current_lv: s, archive_lv: "" }), PHOTOS);
    for (const s of ["Durvis ir pārkrāsotas.", "Auto nav bijis avārijā.", "Virsbūve ir bez bojājumiem.", "Nolietojums atbilst vecumam."]) expect(only(s), s).toBeNull();
    expect(only("Redzamajās vietās būtiski bojājumi nav pamanāmi.")?.text).toBe("Redzamajās vietās būtiski bojājumi nav pamanāmi.");
    expect(only("Motora pārsegs redzams tikai no sāniem.")).not.toBeNull();
  });

  it("neskaidrs novērojums - «Iespējams»", () => {
    const r = buildPhotoVisionResult(
      answer({ observations: [{ photo: 1, text: "Uz labā sliekšņa redzama rūsa.", certainty: "possible" }], current_lv: "Uz labā sliekšņa redzama rūsa.", archive_lv: "" }),
      PHOTOS,
    )!;
    expect(r.text).toBe("Iespējams, uz labā sliekšņa redzama rūsa.");
    expect(r.notes[0]).toContain("(neskaidri)");
  });

  it("arhīva bojājums - atsevišķs teikums ar datumu, kopā divi; bez bojājuma arhīvu blakus nemin", () => {
    const obs = [{ photo: 3, text: "Kreisās durvis ir iespiestas.", certainty: "clear" }];
    const cur = "Redzamajās vietās būtiski bojājumi nav pamanāmi. Salona sēdekļi ir tīri.";
    expect(buildPhotoVisionResult(answer({ observations: obs, current_lv: cur, archive_lv: "Kreisās durvis ir iespiestas." }), PHOTOS)?.text).toBe(
      "Redzamajās vietās būtiski bojājumi nav pamanāmi. Arhīva attēlos (12.10.2024): kreisās durvis ir iespiestas.",
    );
    expect(buildPhotoVisionResult(answer({ observations: [], current_lv: cur, archive_lv: "Salons izskatās tīrs." }), PHOTOS)?.text).toBe(cur);
    expect(buildPhotoVisionResult(answer({ observations: [], current_lv: "", archive_lv: "Salons izskatās tīrs." }), PHOTOS.slice(2))?.text).toBe("Arhīva attēlos (12.10.2024): salons izskatās tīrs.");
  });

  it("nederīga atbilde -> nekas", () => {
    expect(buildPhotoVisionResult("nav json", PHOTOS)).toBeNull();
    expect(buildPhotoVisionResult("{}", PHOTOS)).toBeNull();
  });
});

async function noise(seed: number, size = 1600): Promise<Buffer> {
  const w = 16;
  const data = Buffer.alloc(w * w * 3);
  let x = seed * 7919 + 1;
  for (let i = 0; i < data.length; i++) {
    x = (x * 1103515245 + 12345) % 2147483648;
    data[i] = x % 256;
  }
  return sharp(data, { raw: { width: w, height: w, channels: 3 } }).resize(size, size, { kernel: "cubic" }).jpeg().toBuffer();
}

describe("palaišana (modelis aizstāts)", () => {
  beforeEach(() => {
    m.read.mockReset();
    m.gen.mockReset().mockResolvedValue(answer({ observations: [], current_lv: "Redzamajās vietās būtiski bojājumi nav pamanāmi.", archive_lv: "" }));
  });

  it("samazina, izmet identiskas, paraksta laiku; viens izsaukums; sludinājuma tekstu nepadod", async () => {
    const [one, two, three] = await Promise.all([noise(1), noise(2), noise(3)]);
    m.read.mockImplementation(async (_s: string, pid: string) => (pid === la(1).id || pid === ih(1).id ? one : pid === la(2).id ? two : three));
    const b = blocks();
    b.listing_analysis.listingPasteRaw = "SLEPENS SLUDINĀJUMS bez rūsas";
    const r = await runListingPhotoVision("cs_x", b, 20);
    expect(m.gen).toHaveBeenCalledTimes(1);
    const { parts } = m.gen.mock.calls[0]![0] as { parts: Array<{ text?: string; inlineData?: { data: string } }> };
    const images = parts.filter((p) => p.inlineData);
    expect(images).toHaveLength(3);
    const meta = await sharp(Buffer.from(images[0]!.inlineData!.data, "base64")).metadata();
    expect(Math.max(meta.width!, meta.height!)).toBe(1280);
    const texts = parts.map((p) => p.text ?? "").join("\n");
    expect(texts).toContain("Bilde 1: PAŠREIZĒJAIS SLUDINĀJUMS");
    expect(texts).toContain("ARHĪVS, 05.2023");
    expect(texts).not.toContain("SLEPENS");
    expect(r.detail).toContain("NEAPSTIPRINĀTS. Apskatītas 3 no 4 bildēm");
    expect(r.detail).toContain("Sludinājumā ir veca bilde: Sludinājums, 1. bilde = Izsole 12.10.2024, 1. bilde");
  });

  it("bez bildēm vai ja tās nevar nolasīt - modeli nesauc", async () => {
    await expect(runListingPhotoVision("cs_x", createDefaultSourceBlocks(), 20)).rejects.toThrow("nav pievienotu bilžu");
    m.read.mockResolvedValue(null);
    await expect(runListingPhotoVision("cs_x", blocks(), 20)).rejects.toThrow("neizdevās nolasīt");
    expect(m.gen).not.toHaveBeenCalled();
  });
});
