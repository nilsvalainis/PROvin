import { describe, expect, it } from "vitest";

import { auctionLotInspectionBlocksHtml } from "@/lib/auction-lot-cards-html";
import { auto1TestDriveRows, findAuto1TestDriveRaw, parseAuto1TestDrive } from "@/lib/auto1-test-drive";
import { buildThecarapiPdfModel } from "@/lib/thecarapi-pdf-model";
import { emptyThecarapiAdminRecord, isThecarapiVideoUrl, normalizeThecarapiAdminRecords } from "@/lib/vin-scan/thecarapi-fields";

/** AUTO1 TestDrive no WBAUY11090A908811 (TheCarApi 01.12.2026). */
const TEST_DRIVE = [
  { id: 1010, parentId: null, translationKey: "STD.is.td.being.performed.yes" },
  { id: 10, parentId: 1010, translationKey: "STD.where.test.drive.done" },
  { id: 20, parentId: 10, translationKey: "STD.public.street.higher.speed" },
  { id: 100, parentId: 1010, translationKey: "STD.speedometer.ok" },
  { id: 110, parentId: 100, translationKey: "STD.speedometer.ok.yes" },
  { id: 150, parentId: 1010, translationKey: "STD.engine.ok" },
  { id: 160, parentId: 150, translationKey: "STD.engine.ok.yes" },
  { id: 280, parentId: 1010, translationKey: "STD.gears.ok" },
  { id: 290, parentId: 280, translationKey: "STD.gears.ok.yes" },
  { id: 640, parentId: 1010, translationKey: "STD.brakes.ok" },
  { id: 650, parentId: 640, translationKey: "STD.brakes.ok.no" },
  { id: 660, parentId: 650, translationKey: "STD.brakes.ok.no.noise" },
  { id: 710, parentId: 1010, translationKey: "STD.other.noise.level.ok" },
  { id: 720, parentId: 710, translationKey: "STD.other.noise.level.ok.yes" },
];

const VIDEO = "https://img-pa.auto1.com/video/119d2a0b-65ab-4685-b562-e6ab30344e61/overview_engine_video.mp4";
const PHOTO = "https://img-pa.auto1.com/imga5/02/a5/pa/FU17575_73f793c38aa316647cf7ae502cddb77f.jpg";

function auto1Record() {
  const highlight = (url: string) => ({
    description: "damage-type-quick-highlight-description",
    descriptionKey: "global.damages.damage-type-quick-highlight-description",
    partName: "damage-type-quick",
    partNameKey: "global.damages.damage-type-quick",
    photos: [{ absoluteUrl: url }],
  });
  return {
    ...emptyThecarapiAdminRecord(),
    site: "auto1",
    id: "1323227879",
    venue: "AUTO1",
    rawDetail: {
      site_name: "auto1",
      auction_id: "1323227879",
      car_identification: {
        TestDrive: TEST_DRIVE,
        VideoUrls: [VIDEO],
        Highlights: [highlight(PHOTO), highlight(PHOTO.replace("73f7", "084a")), highlight(PHOTO.replace("73f7", "5654")), highlight(PHOTO)],
        OtherNotes: "Wenn man um Kurven fährt, geht die Leuchte vom DTC/ASC an.",
      },
    },
  };
}

describe("AUTO1 testa brauciens", () => {
  it("koks -> veikts, kur, pārbaudes ar atbildēm un problēmas detaļām", () => {
    const td = parseAuto1TestDrive(TEST_DRIVE)!;
    expect(td.performed).toBe(true);
    expect(td.where).toEqual(["public.street.higher.speed"]);
    expect(td.checks.find((c) => c.item === "engine")).toEqual({ item: "engine", ok: true, details: [] });
    expect(td.checks.find((c) => c.item === "brakes")).toEqual({ item: "brakes", ok: false, details: ["brakes.ok.no.noise"] });
    expect(parseAuto1TestDrive([])).toBeNull();
    expect(parseAuto1TestDrive([{ id: 1, translationKey: "something" }])).toBeNull();
  });

  it("rindas LV/DE bez atslēgām, problēma sarkanā", () => {
    const rows = auto1TestDriveRows(parseAuto1TestDrive(TEST_DRIVE)!, "lv");
    expect(rows[0]).toEqual({ k: "Testa brauciens", v: "veikts · koplietošanas ceļš ar lielāku ātrumu" });
    expect(rows[1]).toEqual({ k: "Bez piezīmēm", v: "spidometrs, dzinējs, pārnesumkārba, citi trokšņi" });
    expect(rows.find((r) => r.k === "Bremzes")?.alert).toBe(true);
    const text = JSON.stringify(rows);
    expect(text).not.toMatch(/STD\.|\.ok\b/);
    const de = auto1TestDriveRows(parseAuto1TestDrive(TEST_DRIVE)!, "de");
    expect(de[1]!.v).toBe("Tachometer, Motor, Getriebe, Sonstige Geräusche");
  });

  it("atrod TestDrive ligzdotā ierakstā", () => {
    expect(findAuto1TestDriveRaw({ a: { car_identification: { TestDrive: TEST_DRIVE } } })).toBe(TEST_DRIVE);
    expect(findAuto1TestDriveRaw({ TestDrive: [] })).toBeNull();
  });

  it("modelis: testa brauciens, video, quick highlight skaits; TestDrive nav «Citi dati»", () => {
    const model = buildThecarapiPdfModel(auto1Record());
    expect(model.testDrive?.checks.length).toBe(5);
    expect(model.videos).toEqual([VIDEO]);
    expect(model.other.some((r) => /translation key|parent id/i.test(r.label))).toBe(false);
    const quick = model.damages.filter((d) => d.type === "Bojājums atzīmēts bildē");
    expect(quick).toHaveLength(1);
    expect(quick[0]!.quantity).toBe("3");
    expect(JSON.stringify(model.damages)).not.toMatch(/quick|highlight/i);
    const html = auctionLotInspectionBlocksHtml(model, "lv");
    expect(html).toContain("Testa brauciens (izsoles pārbaude)");
    expect(html).toContain("aa-red");
  });
});

describe("TheCarApi video nav bilde", () => {
  it("atpazīst AUTO1 video", () => {
    expect(isThecarapiVideoUrl(VIDEO)).toBe(true);
    expect(isThecarapiVideoUrl(`${VIDEO}?x=1`)).toBe(true);
    expect(isThecarapiVideoUrl(PHOTO)).toBe(false);
  });

  it("saglabātajos ierakstos video izmests no photoUrls (nav «Nav saglabātas: 1 bildes»)", () => {
    const [r] = normalizeThecarapiAdminRecords([{ ...auto1Record(), photoUrls: [PHOTO, VIDEO] }]);
    expect(r!.photoUrls).toEqual([PHOTO]);
  });
});
