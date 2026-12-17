import { describe, expect, it } from "vitest";
import {
  checkTimingDriveText,
  findTimingDriveEntry,
  lookupTimingDrive,
  normalizeEngineCode,
  resolveTimingDriveForCheck,
  stripTimingDriveContradictions,
  TIMING_DRIVE_TABLE,
  timingDrivePromptBlock,
  type TimingDriveFact,
} from "@/lib/unit-facts/timing-drive";

describe("sadales piedziņas tabula - forma", () => {
  it("katram ierakstam ≥2 avoti ar https URL un datumu", () => {
    for (const e of TIMING_DRIVE_TABLE) {
      expect(e.sources.length, e.id).toBeGreaterThanOrEqual(2);
      for (const s of e.sources) {
        expect(s.url, e.id).toMatch(/^https:\/\/\S+$/);
        expect(s.accessed, e.id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      }
      expect(e.codes.length + (e.prefixes?.length ?? 0), e.id).toBeGreaterThan(0);
    }
  });

  it("neviens kods nav divos ierakstos (pretrunīgus neliekam)", () => {
    const seen = new Map<string, string>();
    for (const e of TIMING_DRIVE_TABLE) {
      for (const c of [...e.codes, ...(e.prefixes ?? [])]) {
        const k = normalizeEngineCode(c);
        expect(seen.get(k), `${k} ${e.id}`).toBeUndefined();
        seen.set(k, e.id);
      }
    }
  });

  it("ids ir unikāli", () => {
    const ids = TIMING_DRIVE_TABLE.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("lookupTimingDrive", () => {
  it("Golf VI CGGA = zobsiksna, divas siksnas", () => {
    const f = lookupTimingDrive("CGGA");
    expect(f).toMatchObject({ code: "CGGA", drive: "belt", count: 2, status: "verified", origin: "table" });
  });

  it("1.2 / 1.4 TSI = ķēde", () => {
    expect(lookupTimingDrive("CBZB")?.drive).toBe("chain");
    expect(lookupTimingDrive("caxa")?.drive).toBe("chain");
  });

  it("BMW prefiksi: N57D30O1, B47D20A = ķēde aizmugurē", () => {
    expect(lookupTimingDrive("N57D30O1")).toMatchObject({ drive: "chain", location: "rear" });
    expect(lookupTimingDrive("B47D20A")).toMatchObject({ drive: "chain", location: "rear" });
    expect(lookupTimingDrive("N47D20C")).toMatchObject({ drive: "chain", location: "rear" });
  });

  it("Renault M9R / R9M ar sufiksu = ķēde", () => {
    expect(lookupTimingDrive("M9R 782")?.drive).toBe("chain");
    expect(lookupTimingDrive("R9M-409")?.drive).toBe("chain");
  });

  it("EA288 / EA189 = siksna", () => {
    expect(lookupTimingDrive("CRLB")?.drive).toBe("belt");
    expect(lookupTimingDrive("CFFB")?.drive).toBe("belt");
  });

  it("nezināms vai īss kods -> null", () => {
    expect(lookupTimingDrive("ZZZZ")).toBeNull();
    expect(lookupTimingDrive("")).toBeNull();
    expect(findTimingDriveEntry("CG")).toBeNull();
  });

  it("pārbaudei: tabula uzvar pār kartē saglabāto; cits kods kartē neder", () => {
    const stored: TimingDriveFact = { code: "CGGA", drive: "chain", status: "unconfirmed", origin: "cache", sources: [] };
    expect(resolveTimingDriveForCheck("CGGA", stored)?.drive).toBe("belt");
    const other: TimingDriveFact = { code: "XYZA", drive: "chain", status: "unconfirmed", origin: "cache", sources: [] };
    expect(resolveTimingDriveForCheck("ABCD", other)).toBeNull();
    expect(resolveTimingDriveForCheck("XYZA", other)?.drive).toBe("chain");
  });
});

describe("timingDrivePromptBlock", () => {
  it("tabula: tips + skaits, pretējais vārds aizliegts", () => {
    const b = timingDrivePromptBlock(lookupTimingDrive("CGGA"));
    expect(b).toContain("zobsiksna (2 siksnas)");
    expect(b).toContain("«ķēde» šim dzinējam NELIETO");
  });
  it("nav fakta -> nenosaukt", () => {
    expect(timingDrivePromptBlock(null, "ABCD")).toContain("NAV PĀRBAUDĪTA");
  });
});

const BELT = lookupTimingDrive("CGGA");
const CHAIN = lookupTimingDrive("N57D30O1");

describe("checkTimingDriveText (sargs ķēde / siksna)", () => {
  it("tabula siksna + teksts «sadales ķēde» -> E ar bija / būs", () => {
    const issues = checkTimingDriveText("Sadales ķēde\nCGGA sadales ķēdes izstiepšanās ir šim dzinējam raksturīga.", BELT, "CGGA");
    // virsraksts un teikums - abi pretrunā
    expect(issues.map((i) => i.sentence)).toEqual(["Sadales ķēde", "CGGA sadales ķēdes izstiepšanās ir šim dzinējam raksturīga."]);
    expect(issues[0]).toMatchObject({ kind: "contradiction", level: "E" });
    expect(issues[0]!.message).toContain("bija «ķēde»");
    expect(issues[0]!.message).toContain("būs «zobsiksna (2 siksnas)»");
  });

  it("tabula ķēde + teksts «zobsiksna» -> E", () => {
    const issues = checkTimingDriveText("Zobsiksnas maiņa pie 150 000 km ir galvenais uzturēšanas punkts.", CHAIN, "N57D30O1");
    expect(issues.map((i) => i.level)).toEqual(["E"]);
  });

  it("pareizs vārds -> nekas", () => {
    expect(checkTimingDriveText("Zobsiksna un spriegotājs pie šī nobraukuma ir aktuāli.", BELT, "CGGA")).toEqual([]);
    expect(checkTimingDriveText("Sadales ķēde ir dzinēja aizmugurē.", CHAIN, "N57D30")).toEqual([]);
  });

  it("palīgagregātu siksna un starpnieku ķēde nav sadales piedziņa", () => {
    const t = "Piedziņas siksna un ģeneratora siksna ir nodiluma mezgli. Auto nāk caur starpnieku ķēdi no Vācijas.";
    expect(checkTimingDriveText(t, CHAIN, "N57D30")).toEqual([]);
    expect(checkTimingDriveText(t, BELT, "CGGA")).toEqual([]);
  });

  it("noliegums «nevis ķēde» nav pretruna", () => {
    expect(checkTimingDriveText("CGGA dzinējam ir zobsiksna, nevis ķēde.", BELT, "CGGA")).toEqual([]);
  });

  it("bez tabulas: abi vārdi vienam dzinējam -> E", () => {
    const issues = checkTimingDriveText("Dzinēja sadales ķēde var izstiepties. Zobsiksna jāmaina ik 120 000 km.", null, "ABCD");
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({ kind: "both_words", level: "E" });
  });

  it("bez tabulas: viens vārds -> W «nepārbaudīts»", () => {
    const issues = checkTimingDriveText("Zobsiksnas maiņa šim dzinējam ir paredzēta.", null, "ABCD");
    expect(issues).toHaveLength(1);
    expect(issues[0]!.level).toBe("W");
  });

  it("mismatch (modeļi nesakrīt): jebkura ķēde/siksna -> E «nenosaukt»", () => {
    const mismatch: TimingDriveFact = { code: "ABCD", drive: null, status: "mismatch", origin: "cache", sources: [] };
    const issues = checkTimingDriveText("Zobsiksnas maiņa šim dzinējam ir paredzēta.", mismatch, "ABCD");
    expect(issues[0]).toMatchObject({ level: "E", kind: "unverified_mention" });
    expect(issues[0]!.message).toContain("ETKA");
  });
});

describe("stripTimingDriveContradictions", () => {
  it("izmet pretrunīgo teikumu un tukšu virsrakstu, pārējo patur", () => {
    const text = "Sadales ķēde\nSadales ķēdes izstiepšanās ir šim dzinējam raksturīga.\n\nPārnesumkārba\nMQ200 gultņi var radīt troksni.";
    const out = stripTimingDriveContradictions(text, BELT, "CGGA");
    expect(out).not.toMatch(/ķēd/);
    expect(out).toContain("MQ200 gultņi");
    expect(out.startsWith("Pārnesumkārba")).toBe(true);
  });

  it("bez problēmām teksts nemainās", () => {
    const text = "Zobsiksna\nDivu zobsiksnu sistēma prasa abu siksnu maiņu.";
    expect(stripTimingDriveContradictions(text, BELT, "CGGA")).toBe(text);
  });
});
