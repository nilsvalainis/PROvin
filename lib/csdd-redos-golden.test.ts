import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { normalizeEcsddPdfText } from "@/lib/csdd-ecsdd-pdf-normalize";
import {
  hasGluedAxleDefectInDescription,
  hasGluedAxleDefectInNormalizedRaw,
} from "@/lib/csdd-paste-parse";
import {
  CSDD_DOTTED_CODE_PREFIX_SRC,
  CSDD_GLUED_AXLE_DEFECT_IN_DESC_SRC,
  CSDD_GLUED_AXLE_DEFECT_RAW_SRC,
} from "@/lib/csdd-defect-code-regex";
import {
  CSDD_NORMALIZE_GOLDEN_INPUTS,
  GLUED_AXLE_DEFECT_IN_DESC_SAMPLES,
  GLUED_AXLE_DEFECT_RAW_INPUTS,
} from "@/lib/csdd-redos-golden-inputs";
import {
  evilInputForPattern,
  REGEX_EVIL_INPUT_LEN,
  REGEX_PERF_BUDGET_MS,
  measureRegexSync,
} from "@/lib/regex-redos-audit-perf";

type GoldenFile = {
  normalizeEcsddPdfText: Record<string, string>;
  gluedAxleDefectInDesc: Record<string, boolean>;
  gluedAxleDefectRaw: Record<string, boolean>;
};

const goldens = JSON.parse(
  readFileSync(path.join(__dirname, "__fixtures__", "csdd-redos-golden.json"), "utf8"),
) as GoldenFile;

describe("CSDD ReDoS labojums: zelta salīdzināšana", () => {
  it.each(CSDD_NORMALIZE_GOLDEN_INPUTS.map((e) => [e.id, e.raw] as const))(
    "normalizeEcsddPdfText(%s) nemainās",
    (id, raw) => {
      expect(normalizeEcsddPdfText(raw)).toBe(goldens.normalizeEcsddPdfText[id]);
    },
  );

  it.each(GLUED_AXLE_DEFECT_IN_DESC_SAMPLES.map((s, i) => [String(i), s] as const))(
    "hasGluedAxleDefectInDescription(%s)",
    (idx, sample) => {
      expect(hasGluedAxleDefectInDescription(sample)).toBe(goldens.gluedAxleDefectInDesc[idx]);
    },
  );

  it.each(GLUED_AXLE_DEFECT_RAW_INPUTS.map((e) => [e.id, e.raw] as const))(
    "hasGluedAxleDefectInNormalizedRaw(%s)",
    (id, raw) => {
      expect(hasGluedAxleDefectInNormalizedRaw(raw)).toBe(goldens.gluedAxleDefectRaw[id]);
    },
  );
});

describe("CSDD ReDoS labojums: veiktspēja", () => {
  const evil = evilInputForPattern(String.raw`\d+(?:\.\d+)+\.`);

  it("normalizeEcsddPdfText uz 50k ļaunprātīga ievada < 200 ms", () => {
    const t0 = performance.now();
    normalizeEcsddPdfText(evil);
    expect(performance.now() - t0).toBeLessThan(REGEX_PERF_BUDGET_MS);
  });

  it("ierobežots punktota koda regex < 200 ms", () => {
    const ms = measureRegexSync(
      `(${CSDD_DOTTED_CODE_PREFIX_SRC})([123])(?=[A-Za-z]|\\.[A-Za-z])`,
      "g",
      evil,
    );
    expect(ms).toBeLessThan(REGEX_PERF_BUDGET_MS);
  });

  it("GLUED_AXLE_DEFECT_IN_DESC regex < 200 ms", () => {
    const ms = measureRegexSync(CSDD_GLUED_AXLE_DEFECT_IN_DESC_SRC, "", evil);
    expect(ms).toBeLessThan(REGEX_PERF_BUDGET_MS);
  });

  it("GLUED_AXLE_DEFECT_RAW regex < 200 ms", () => {
    const ms = measureRegexSync(CSDD_GLUED_AXLE_DEFECT_RAW_SRC, "", evil);
    expect(ms).toBeLessThan(REGEX_PERF_BUDGET_MS);
  });

  it("ļaunprātīgais ievads ir apmēram 50k", () => {
    expect(evil.length).toBeGreaterThan(REGEX_EVIL_INPUT_LEN - 500);
  });
});