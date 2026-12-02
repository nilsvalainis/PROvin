import { describe, expect, it } from "vitest";

import { emptyCarfaxBlock, mergeSourceBlocksWithDefaults, toPdfCarfaxBlock } from "@/lib/admin-source-blocks";
import { applyCarfaxReportToBlock, normalizeCarfaxReport } from "@/lib/carfax-report";
import { looksLikeCarfaxReport, parseCarfaxReportText, splitCarfaxComponents } from "@/lib/carfax-report-parse";
import { CARFAX_US_SUBARU_TEXT } from "@/lib/carfax-us-report-parse.fixtures";
import {
  carfaxUsServiceWorks,
  looksLikeCarfaxUsReport,
  mergeCarfaxUsServiceWorks,
  milesToKmDigits,
  parseCarfaxUsReportText,
} from "@/lib/carfax-us-report-parse";
import { checkSourceConsistency } from "@/lib/source-consistency";
import { hasMileageMismatchSignal } from "@/lib/dealer-signals-detect";
import { iso3779CheckDigit } from "@/lib/vin-scan/vin-check";
import { mergeVinDecodeWithVpic, decodeVinLocal, vinCodedModelYear } from "@/lib/vin-scan/vin-decode";

/**
 * 02.12.2026 pasūtījumu asistenta atradumi (Subaru Forester, ASV -> UK -> LV):
 * 1) CARFAX ASV PDF -> 422; 2) VIN modeļa gads NHTSA; 3) «Body partsChassis»; 5) CSDD TA km < agrāks ASV km.
 */
const NOW = Date.UTC(2026, 11, 2);

describe("CARFAX ASV parsētājs", () => {
  const parsed = parseCarfaxUsReportText(CARFAX_US_SUBARU_TEXT, { now: new Date(NOW) })!;

  it("atpazīst ASV formātu un neatpazīst to kā CARFAX Europe", () => {
    expect(looksLikeCarfaxUsReport(CARFAX_US_SUBARU_TEXT)).toBe(true);
    expect(looksLikeCarfaxReport(CARFAX_US_SUBARU_TEXT)).toBe(false);
    expect(parseCarfaxReportText(CARFAX_US_SUBARU_TEXT)).toBeNull();
  });

  it("galvene, pārbaudes, īpašnieki", () => {
    const r = parsed.report;
    expect(r.market).toBe("us");
    expect(r.vin).toBe("JF2SJGDC0FH000001");
    expect(r.vehicleTitle).toBe("2015 Subaru Forester 2.0XT Premium");
    expect(r.modelYear).toBe("2015");
    expect(r.reportCreatedAt).toBe("02.12.2026 04:19");
    expect(r.quickChecks.map((q) => [q.title, q.status])).toEqual([
      ["Total Loss", "ok"],
      ["Structural Damage", "ok"],
      ["Airbag Deployment", "ok"],
      ["Odometer Check", "ok"],
      ["Accident / Damage", "ok"],
      ["Manufacturer Recall", "ok"],
      ["Damage Brands", "ok"],
      ["Odometer Brands", "ok"],
    ]);
    expect(r.noDamageReported).toBe(true);
    expect(r.owners).toEqual([
      { index: 1, country: "ASV (Florida)", purchaseYear: "2014", lengthOfUse: "3 g. 3 mēn.", ownerType: "privātpersona" },
      { index: 2, country: "ASV (Oregon)", purchaseYear: "2017", lengthOfUse: "9 g. 3 mēn.", ownerType: "privātpersona" },
    ]);
    expect(r.mileageCheck.lastReadingKm).toBe("100021");
    expect(r.mileageCheck.lastReadingDate).toBe("15.02.2022");
  });

  it("Detailed History: 21 ieraksts, jūdzes -> km, avoti bez reitingiem / tālruņiem / kopsavilkuma tabulas", () => {
    const rec = parsed.records;
    expect(rec).toHaveLength(21);
    expect(rec[0]).toMatchObject({ date: "09.05.2014", miles: "4", km: "6", source: "Subaru Dealer Example", location: "Miami, FL", owner: 1, service: true });
    expect(rec[2]).toMatchObject({ date: "13.05.2014", miles: "", source: "Florida Motor Vehicle Dept.", state: "Florida", kind: "registered" });
    expect(rec[8]!.commentsLv).toEqual([
      "Apkope",
      "veikta ieteiktā apkope",
      "izplūdes sistēmas pārbaude",
      "degvielas sistēmas pārbaude",
      "eļļas un filtra maiņa",
      "apdares pārbaude",
    ]);
    expect(rec.find((x) => x.date === "12.10.2017")).toMatchObject({ kind: "owner", owner: 2, source: "Oregon Motor Vehicle Dept." });
    const last = rec[rec.length - 1]!;
    expect(last).toMatchObject({ date: "15.02.2022", miles: "62150", km: "100021", source: "Valvoline Instant Oil Change", service: true });
    // Neviens komentārs nav tālrunis, reitings vai kopsavilkuma tabulas rinda.
    const all = rec.flatMap((x) => x.comments).join("\n");
    expect(all).not.toMatch(/555-|Verified Reviews|Customer Favorites|Year purchased|^-$/m);
    expect(rec.filter((x) => x.service)).toHaveLength(11);
    expect(milesToKmDigits("62,150")).toBe("100021");
  });

  it("servisa ieraksti -> dīlera servisa vēsture (km, vieta ar ASV, darbi LV, jūdzes iekavās)", () => {
    const works = carfaxUsServiceWorks(parsed.records);
    expect(works).toHaveLength(11);
    expect(works[works.length - 1]).toEqual({
      date: "15.02.2022",
      odometer: "100021",
      location: "Valvoline Instant Oil Change, Portland, OR, ASV",
      works: "Apkope: eļļas un filtra maiņa (62 150 mi)",
    });
    const merged = mergeCarfaxUsServiceWorks([], parsed.records);
    expect(merged.added).toBe(11);
    // Atkārtota ielase nedublē.
    expect(mergeCarfaxUsServiceWorks(merged.rows, parsed.records).added).toBe(0);
  });

  it("bloks: ASV atskaite `usReport`, EU `report` paliek; rindas ar valsti ASV", () => {
    const eu = normalizeCarfaxReport({ vin: "JF2SJGDC0FH000001", history: [{ date: "08.2026", event: "Damage", eventLv: "Bojājums", country: "Latvija", kind: "damage" }] })!;
    const prev = { ...emptyCarfaxBlock(), report: eu };
    const applied = applyCarfaxReportToBlock(prev, CARFAX_US_SUBARU_TEXT, { now: new Date(NOW) })!;
    expect(applied.report.market).toBe("us");
    expect(applied.usRecords).toHaveLength(21);
    expect(applied.block.report).toBe(eu);
    expect(applied.block.usReport?.vin).toBe("JF2SJGDC0FH000001");
    expect(applied.summary).toMatch(/^CARFAX ASV JF2SJGDC0FH000001/);
    expect(applied.block.serviceHistory.find((r) => r.date === "15.02.2022")).toMatchObject({ odometer: "100021", country: "ASV", unit: "km" });
    // Saglabāšana / ielāde: `usReport` paliek.
    const re = mergeSourceBlocksWithDefaults({ carfax: applied.block } as unknown).carfax;
    expect(re.usReport?.market).toBe("us");
    expect(re.usReport?.history).toHaveLength(21);
    // Tikai ASV atskaite -> PDF CARFAX sadaļa to rāda.
    const only = applyCarfaxReportToBlock(emptyCarfaxBlock(), CARFAX_US_SUBARU_TEXT)!;
    expect(toPdfCarfaxBlock(only.block)?.report?.market).toBe("us");
  });
});

describe("CARFAX EU: salipušas komponentes (3)", () => {
  it("«Body partsChassis» -> divas komponentes", () => {
    expect(splitCarfaxComponents("Body partsChassis")).toEqual(["Body parts", "Chassis"]);
    expect(splitCarfaxComponents("External lighting")).toEqual(["External lighting"]);
    const r = normalizeCarfaxReport({ damages: [{ date: "08.2026", components: ["Body partsChassis", "Chassis"] }] })!;
    expect(r.damages[0]!.components).toEqual(["Body parts", "Chassis"]);
  });
});

describe("VIN modeļa gads ASV tirgus VIN ar ne-ASV WMI (2)", () => {
  const body = "JF2SJGDC?FH123456";
  const vin = body.replace("?", iso3779CheckDigit(body.replace("?", "0"))!);

  it("JF2...F... ar derīgu kontrolciparu = 2015, arī ja reģistrs saka 2014", () => {
    expect(vinCodedModelYear(vin)).toBe("2015");
    expect(vinCodedModelYear(vin, { registryYear: "2014" })).toBe("2015");
    // Nejauša sakritība: gads tālu no reģistra - neņem.
    expect(vinCodedModelYear(vin, { registryYear: "2008" })).toBe("");
    // Nederīgs kontrolcipars - neņem.
    const bad = vin.slice(0, 8) + (vin[8] === "1" ? "2" : "1") + vin.slice(9);
    expect(vinCodedModelYear(bad)).toBe("");
    // ES WMI - nekad.
    expect(vinCodedModelYear("WBA5R1C0XLFH42873")).toBe("");
  });

  it("VIN SCAN atšifrējums rāda VIN modeļa gadu, ne reģistra izlaiduma gadu", () => {
    const merged = mergeVinDecodeWithVpic(decodeVinLocal(vin), null, { registryYear: "2014" });
    expect(merged.vehicle?.year).toBe("2015");
  });
});

describe("CSDD TA km < agrāks ārvalstu km (5)", () => {
  const carfax = applyCarfaxReportToBlock(emptyCarfaxBlock(), CARFAX_US_SUBARU_TEXT)!.block;
  const blocks = mergeSourceBlocksWithDefaults({
    csdd: { makeModel: "SUBARU FORESTER", mileageHistory: [{ date: "17.11.2026", odometer: "84176", country: "Latvija" }] },
    carfax,
  } as unknown);

  it("CARFAX ASV 100 021 km (2022) pret CSDD 84 176 km (2026) -> kritisks, ar jūdžu piezīmi", () => {
    const issues = checkSourceConsistency({ sourceBlocks: blocks, nowMs: NOW });
    const hit = issues.filter((i) => i.kind === "registry_foreign_mileage");
    expect(hit).toHaveLength(1);
    expect(hit[0]!.severity).toBe("critical");
    expect(hit[0]!.title).toContain("CSDD 84 176 km (17.11.2026)");
    expect(hit[0]!.title).toContain("100 021 km (15.02.2022, CARFAX)");
    expect(hit[0]!.title).toContain("jūdzes");
    expect(hasMileageMismatchSignal(issues)).toBe(true);
    // Nav maldinošās pelēkās «iespējamas jūdzes kā km» piezīmes tai pašai CSDD rindai.
    expect(issues.some((i) => i.kind === "mileage_drop" && /jūdzes kā km/.test(i.title))).toBe(false);
  });

  it("CSDD km lielāks par agrāko ārvalstu km - pretrunas nav", () => {
    const ok = mergeSourceBlocksWithDefaults({
      csdd: { makeModel: "SUBARU FORESTER", mileageHistory: [{ date: "17.11.2026", odometer: "140000", country: "Latvija" }] },
      carfax,
    } as unknown);
    expect(checkSourceConsistency({ sourceBlocks: ok, nowMs: NOW }).some((i) => i.kind === "registry_foreign_mileage")).toBe(false);
  });
});
