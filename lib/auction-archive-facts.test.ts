import { describe, expect, it } from "vitest";

import {
  archiveCountry,
  archiveDateTime,
  archiveDay,
  archiveFieldGetter,
  archiveVersionLabel,
  fmtInt,
} from "@/lib/auction-archive-facts";
import type { ThecarapiAdminRecord } from "@/lib/vin-scan/thecarapi-fields";

function record(fields: { key: string; value: string; label?: string }[]): ThecarapiAdminRecord {
  return {
    site: "fixture",
    id: "lot-1",
    date: "",
    venue: "openlane",
    photoDate: "",
    photoUrls: [],
    fields: fields.map((f) => ({ label: f.label ?? f.key, key: f.key, value: f.value })),
    raw: null,
    rawHistory: null,
    rawDetail: null,
    rawImages: null,
    photos: [],
  };
}

describe("auction-archive-facts", () => {
  it("archiveDay normalizē ISO, YYYYMMDD un MM/YYYY", () => {
    expect(archiveDay("2022-10-25T00:00:00")).toBe("25.10.2022");
    expect(archiveDay("20260710")).toBe("10.07.2026");
    expect(archiveDay("10/2022")).toBe("10.2022");
    expect(archiveDay("")).toBe("");
    expect(archiveDay("null")).toBe("");
  });

  it("archiveDateTime tukšu pusnakti rāda tikai datumu", () => {
    expect(archiveDateTime("2022-10-25T00:00:00")).toBe("25.10.2022");
  });

  it("archiveDateTime ar Z konvertē uz Rīgas laiku", () => {
    const s = archiveDateTime("2022-10-25T10:30:00Z");
    expect(s).toMatch(/^25\.10\.2022 \d{2}:\d{2}$/);
  });

  it("fmtInt grupē tūkstošus ar atstarpi", () => {
    expect(fmtInt(62150)).toBe("62 150");
    expect(fmtInt(1000)).toBe("1 000");
  });

  it("archiveFieldGetter exact un tail", () => {
    const g = archiveFieldGetter(
      record([
        { key: "car_identification.Make", value: "Audi" },
        { key: "nested.kw", value: "110" },
      ]),
    );
    expect(g.exact("car_identification.Make")).toBe("Audi");
    expect(g.exact("missing")).toBe("");
    expect(g.tail("kw")).toBe("110");
  });

  it("archiveVersionLabel paplašina izsoles saīsinājumus", () => {
    expect(archiveVersionLabel("2.0 BUSIN. S TRONIC")).toContain("Business");
    expect(archiveVersionLabel("")).toBe("");
  });

  it("archiveCountry atgriež LV nosaukumu bez koda iekavās", () => {
    expect(archiveCountry("DE")).toBe("Vācija");
    expect(archiveCountry("germany")).toBe("Vācija");
    expect(archiveCountry("")).toBe("");
  });
});