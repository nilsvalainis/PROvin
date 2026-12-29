/**
 * 29.12.2026: «Izsoļu portālu arhīvs» kļūdu labojumi (Nila ekrānuzņēmumi): bojājumu rindu pārklāšanās, netulkotas lakas
 * detaļas, atkritumi «Izsoles aprakstā», aizdomīgas vērtības, vienota bojājumu apraksta forma. Paraugs - anonimizēts
 * AUTO1 fixtūras ieraksts (bez īsta VIN) ar pārveidotiem laukiem.
 */
import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { auctionArchiveLotFacts } from "@/lib/auction-archive-facts";
import { AUCTION_HISTORY_CSS, auctionDamagePlaceRows, buildAuctionHistoryHtml, cleanAuctionDamages } from "@/lib/auction-history-pdf-html";
import { auctionArchiveDescriptions } from "@/lib/auction-lot-cards-html";
import { buildThecarapiPdfModel } from "@/lib/thecarapi-pdf-model";
import { splitDamageType, translatePart } from "@/lib/thecarapi-i18n-lv";
import { buildThecarapiAdminRecords } from "@/lib/vin-scan/parse-thecarapi";
import type { ThecarapiAdminRecord } from "@/lib/vin-scan/thecarapi-fields";

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

function sample(mutate: (d: Json) => void, endAt = "2026-10-09T13:00:00Z"): ThecarapiAdminRecord {
  const file = path.join(process.cwd(), "lib/vin-scan/__fixtures__/thecarapi/detail-auto1-full-anon.json");
  const d = JSON.parse(readFileSync(file, "utf8")) as Json;
  d.auction.auction_end_at = endAt;
  mutate(d);
  const [row] = buildThecarapiAdminRecords({
    historyJson: { auctions: [{ site_name: "auto1", auction_id: "1326383403", detail_path: "/api/auction/auto1/1326383403", mileage: 91366, first_seen: "2026-12-20", auction_end_at: endAt }] },
    detailJson: d,
  });
  return row!;
}

const dv3 = (area: string, part: string, type: string, description: string | null, size: string | null, qty: number) => ({
  area: `global.damages-v3.area.${area}`,
  part: `global.damages-v3.part.${part}`,
  type: `global.damages-v3.type.${type}`,
  description: description ? `global.damages-v3.description.${description}` : null,
  size: size ? `global.damages-v3.size.length.${size}` : null,
  quantity: `global.damages-v3.quantity.${qty}`,
  repair_method: null,
});

function text(html: string): string {
  return html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
}

describe("izsoļu arhīvs 29.12: A1 bojājumu rindas nepārklājas", () => {
  it("CSS: vieta un apraksts - atsevišķas kolonnas ar min-width 0, nevis `auto` kolonna, kas sakļauj vietu", () => {
    expect(AUCTION_HISTORY_CSS).toMatch(/\.ah-dmg li\{[^}]*grid-template-columns:30px minmax\(0,2fr\) minmax\(0,3fr\)/);
    expect(AUCTION_HISTORY_CSS).not.toMatch(/\.ah-dmg li\{[^}]*minmax\(0,1fr\) auto/);
    expect(AUCTION_HISTORY_CSS).toMatch(/\.ah-dmg__place\{[^}]*overflow-wrap:anywhere/);
    expect(AUCTION_HISTORY_CSS).toMatch(/\.ah-dmg__kind\{[^}]*overflow-wrap:anywhere/);
  });
});

describe("izsoļu arhīvs 29.12: A2 lakas mērījumi un bojājumu vietas latviski", () => {
  it("«Paint door driver / passenger», «Paint hood», «Left mirror housing» - latviski", () => {
    expect(translatePart("Paint door driver")).toBe("Priekšējās kreisās durvis");
    expect(translatePart("paint_door_passenger")).toBe("Priekšējās labās durvis");
    expect(translatePart("Paint hood")).toBe("Motora pārsegs");
    expect(translatePart("Left mirror housing")).toBe("Kreisais spoguļa korpuss");
  });

  it("dublikāti («Paint hood» + «Motora pārsegs») apvienoti vienā rindā", () => {
    const r = sample((d) => {
      d.auction.car_identification.VehicleExterior.paintThicknesses.push({ area: "paint-hood", value: 120 }, { area: "paint-door-driver", value: 111 });
    });
    const labels = buildThecarapiPdfModel(r).paint.map((p) => `${p.label} ${p.value}`);
    expect(labels.filter((l) => l === "Motora pārsegs 120")).toHaveLength(1);
    expect(labels.filter((l) => l === "Priekšējās kreisās durvis 111")).toHaveLength(1);
    expect(labels.join(" ")).not.toMatch(/Paint|driver|passenger/i);
  });

  it("izmērs «lte-3mm» -> «līdz 3 mm», nevis «Lte 3mm»", () => {
    const r = sample((d) => {
      d.auction.car_identification.DamagesV3 = [dv3("front", "hood", "chip", "depth.paint-not-damaged", "lte-3mm", 3)];
    });
    const html = buildAuctionHistoryHtml({ records: [r] });
    expect(text(html)).toContain("līdz 3 mm");
    expect(text(html)).not.toMatch(/Lte|lte-/);
  });
});

describe("izsoļu arhīvs 29.12: A3 «Izsoles apraksts» bez bojājumu vārdnīcas", () => {
  it("dziļuma / krāsas vārdnīcas ieraksti nav apraksts", () => {
    const r = sample((d) => {
      d.auction.car_identification.DamagesV3 = [
        dv3("front", "front-bumper", "scratch", "depth.deep-to-primer", "gte-20mm-lt-50mm", 1),
        dv3("front", "hood", "chip", "depth.paint-not-damaged", "lte-3mm", 3),
      ];
    });
    expect(auctionArchiveDescriptions(r)).toEqual([]);
    const html = buildAuctionHistoryHtml({ records: [r] });
    expect(html).not.toContain("Izsoles apraksts");
    expect(text(html)).not.toMatch(/\bNull\b/);
  });
});

describe("izsoļu arhīvs 29.12: A4 aizdomīgas vērtības", () => {
  it("«Pēdējais serviss 84 km» (piegādes atzīme) netiek rādīts; liels km bez datuma - ar «pie»", () => {
    const low = sample((d) => {
      const ch = d.auction.car_identification;
      ch.ServiceHistory = { serviceRecords: "some", lastServiceMileage: 84 };
      d.auction.vehicle_details.service_history_summary = { serviceRecords: "some", lastServiceMileage: 84 };
    });
    expect(auctionArchiveLotFacts(low).condition.find((x) => x.k === "Pēdējais serviss")).toBeUndefined();
    const high = sample((d) => {
      d.auction.car_identification.ServiceHistory = { serviceRecords: "some", lastServiceMileage: 83250 };
      d.auction.vehicle_details.service_history_summary = { serviceRecords: "some", lastServiceMileage: 83250 };
    });
    expect(auctionArchiveLotFacts(high).condition.find((x) => x.k === "Pēdējais serviss")?.v).toBe("pie 83 250 km");
  });

  it("«Virsbūve: Normāls» neparādās blakus bojājumu sarakstam", () => {
    const r = sample((d) => {
      d.auction.car_identification.DamagesV3 = [dv3("front", "front-bumper", "scratch", "depth.deep-to-primer", "gte-20mm-lt-50mm", 1)];
      d.auction.public_damage_state = "normal";
    });
    const html = buildAuctionHistoryHtml({ records: [r] });
    expect(html).toContain("ah-dmg");
    expect(text(html)).not.toMatch(/Virsbūves? (stāvoklis )?Normāls/);
  });

  it("AUTO1 «bojājums atzīmēts bildē» bez vietas netiek rādīts kā tukša rinda", () => {
    const bare = { zone: "", part: "", type: "Bojājums atzīmēts bildē", size: "", quantity: "", repair: "", notes: "" };
    const real = { zone: "Priekša", part: "Priekšējais buferis", type: "Skrāpējums", size: "", quantity: "", repair: "", notes: "" };
    expect(cleanAuctionDamages([real, bare])).toEqual([real]);
  });

  it("flīzes «Bojājumi» skaits = numurēto bojājumu vietu skaits", () => {
    const r = sample((d) => {
      d.auction.car_identification.DamagesV3 = [
        dv3("front", "front-bumper", "scratch", "depth.deep-to-primer", "lte-20mm", 5),
        dv3("front", "front-bumper", "scratch", "depth.superficial", "lte-20mm", 2),
        dv3("front", "front-bumper", "dent", null, null, 1),
        dv3("rear", "rear-bumper", "scratch", "depth.superficial", "gte-20mm-lt-50mm", 3),
      ];
    });
    const html = buildAuctionHistoryHtml({ records: [r] });
    const tile = /ah-tile__label"[^>]*>(?:<svg.*?<\/svg>)Bojājumi<\/p><p class="ah-tile__value">(\d+)</.exec(html);
    const rows = (html.match(/class="ah-dmg__num"/g) ?? []).length;
    expect(rows).toBe(2);
    expect(tile?.[1]).toBe(String(rows));
  });

  it("nākotnes izsoles datums netiek rādīts kā nobraukuma nolasīšanas datums", () => {
    const r = sample(() => undefined, "2099-01-01T10:00:00Z");
    const html = buildAuctionHistoryHtml({ records: [r] });
    const mileage = /Nobraukums<\/p><p class="ah-tile__value">[^<]*<\/p>(?:<p class="ah-tile__note">([^<]*)<\/p>)?/.exec(html);
    expect(mileage).not.toBeNull();
    expect(mileage?.[1] ?? "").not.toContain("2099");
    expect(text(html)).toContain("izsole vēl turpinās");
  });

  it("pagātnes datums nobraukuma flīzē paliek", () => {
    const html = buildAuctionHistoryHtml({ records: [sample(() => undefined)] });
    expect(html).toMatch(/Nobraukums<\/p><p class="ah-tile__value">[^<]*<\/p><p class="ah-tile__note">09\.10\.2026</);
  });
});

describe("izsoļu arhīvs 29.12: A5 vienota bojājuma apraksta forma", () => {
  it("«veids, dziļums · izmērs · skaits», katrs ieraksts ar lielo burtu, bez «Lte»", () => {
    const r = sample((d) => {
      d.auction.car_identification.DamagesV3 = [
        dv3("front", "hood", "chip", "depth.paint-not-damaged", "lte-3mm", 3),
        dv3("front", "front-bumper", "scratch", "depth.deep-to-primer", "lte-20mm", 5),
        dv3("front", "front-bumper", "dent", null, null, 1),
      ];
    });
    const rows = auctionDamagePlaceRows(cleanAuctionDamages(buildThecarapiPdfModel(r).damages));
    const hood = rows.find((x) => /pārsegs/i.test(x.label));
    expect(hood?.kinds).toEqual(["Akmens šķemba, krāsa nav bojāta · līdz 3 mm · 3×"]);
    const bumper = rows.find((x) => /buferis/i.test(x.label));
    expect(bumper?.kinds).toEqual(["Skrāpējums, līdz gruntij · līdz 20 mm · 5×", "Iespiedums"]);
  });

  it("dziļuma piebildes neatkārtojas («dziļš, dziļš»)", () => {
    const r = sample((d) => {
      d.auction.car_identification.DamagesV3 = [
        { ...dv3("rear", "rear-left-rim", "scratch", "depth.deep", "lte-25mm", 11), description: ["global.damages-v3.description.depth.deep", "global.damages-v3.description.depth.deep", "global.damages-v3.description.depth.superficial"] },
      ];
    });
    const kinds = auctionDamagePlaceRows(buildThecarapiPdfModel(r).damages).flatMap((x) => x.kinds).join(" | ");
    expect(kinds).not.toMatch(/dziļš, dziļš/i);
    expect(kinds).not.toMatch(/virspusējs, virspusējs/i);
  });

  it("splitDamageType atdala veidu no piebildes", () => {
    expect(splitDamageType("Skrāpējums līdz gruntij")).toEqual({ head: "Skrāpējums", rest: "līdz gruntij" });
    expect(splitDamageType("Akmens šķemba krāsa nav bojāta")).toEqual({ head: "Akmens šķemba", rest: "krāsa nav bojāta" });
    expect(splitDamageType("Iespiedums")).toEqual({ head: "Iespiedums", rest: "" });
    expect(splitDamageType("Nezināms veids")).toEqual({ head: "Nezināms veids", rest: "" });
  });
});
