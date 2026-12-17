import { describe, expect, it } from "vitest";
import {
  missingConfirmedKnownIssues,
  parseTimingVerifyAnswer,
  timingDriveOperatorFlag,
  timingFactFromVerification,
  usableKnownIssues,
  verifyCodeKnownIssues,
  verifyTimingDriveWithTwoModels,
  type VerifyGenerate,
} from "@/lib/tech-risk-verify";
import type { TechnicalRiskCodeKnownIssue } from "@/lib/admin-ai-technical-risk-map-types";
import { checkTimingDriveText } from "@/lib/unit-facts/timing-drive";

const answer = (drive: string, url = "https://example.com/kit", count: number | null = null) =>
  JSON.stringify({ drive, count, location: null, sources: [{ title: "kit", url }] });
const fake = (raw: string): VerifyGenerate => async () => raw;
const NOW = "2026-12-17T10:00:00.000Z";

describe("sadales piedziņas verifikācija ar diviem modeļiem (viltoti ģeneratori)", () => {
  it("abi saka belt ar avotiem -> unconfirmed belt, skaits tikai ja abi vienādi", async () => {
    const v = await verifyTimingDriveWithTwoModels({
      code: "abcd",
      first: { model: "g", generate: fake(answer("belt", "https://a.example/1", 2)) },
      second: { model: "c", generate: fake(`Te ir JSON: ${answer("belt", "https://b.example/2", 2)}`) },
      nowIso: NOW,
    });
    expect(v).toMatchObject({ code: "ABCD", status: "unconfirmed", drive: "belt", count: 2 });
    const fact = timingFactFromVerification(v);
    expect(fact).toMatchObject({ drive: "belt", status: "unconfirmed", origin: "cache" });
    expect(fact.sources.map((s) => s.url)).toEqual(["https://a.example/1", "https://b.example/2"]);
    expect(timingDriveOperatorFlag(fact)).toContain("neapstiprināts");
  });

  it("nesakrīt (belt pret chain) -> mismatch, tekstā ķēdi/siksnu nesauc", async () => {
    const v = await verifyTimingDriveWithTwoModels({
      code: "ABCD",
      first: { model: "g", generate: fake(answer("belt")) },
      second: { model: "c", generate: fake(answer("chain")) },
      nowIso: NOW,
    });
    expect(v.status).toBe("mismatch");
    expect(v.drive).toBeNull();
    const fact = timingFactFromVerification(v);
    expect(timingDriveOperatorFlag(fact)).toContain("Pārbaudīt ETKA");
    expect(checkTimingDriveText("Zobsiksna šim dzinējam jāmaina.", fact, "ABCD")[0]?.level).toBe("E");
  });

  it("sakrīt, bet vienam nav avota -> mismatch", async () => {
    const v = await verifyTimingDriveWithTwoModels({
      code: "ABCD",
      first: { model: "g", generate: fake(answer("chain")) },
      second: { model: "c", generate: fake(JSON.stringify({ drive: "chain", sources: [] })) },
      nowIso: NOW,
    });
    expect(v.status).toBe("mismatch");
  });

  it("viena modeļa kļūda vai «unknown» -> mismatch (neviens neuzmin)", async () => {
    const boom: VerifyGenerate = async () => {
      throw new Error("timeout");
    };
    const v1 = await verifyTimingDriveWithTwoModels({
      code: "ABCD",
      first: { model: "g", generate: boom },
      second: { model: "c", generate: fake(answer("chain")) },
      nowIso: NOW,
    });
    expect(v1.status).toBe("mismatch");
    expect(v1.answers[0]!.error).toBe("timeout");
    const v2 = await verifyTimingDriveWithTwoModels({
      code: "ABCD",
      first: { model: "g", generate: fake(answer("unknown")) },
      second: { model: "c", generate: fake(answer("unknown")) },
      nowIso: NOW,
    });
    expect(v2.status).toBe("mismatch");
  });

  it("parsētājs atmet ne-URL avotus", () => {
    const a = parseTimingVerifyAnswer(JSON.stringify({ drive: "belt", sources: [{ url: "VAG servisa vadlīnijas" }] }), "g", "2026-12-17");
    expect(a.sources).toEqual([]);
  });
});

const ISSUES: TechnicalRiskCodeKnownIssue[] = [
  { code: "N57D30", component_lv: "klaņu gultņi", issue: "klaņu gultņu nodilums", typical_km_range: null, confidence: "high", sources: [] },
  { code: "N57D30", component_lv: "kloķvārpstas skriemelis", issue: "vibrāciju slāpētāja atdalīšanās", typical_km_range: null, confidence: "medium", sources: [] },
  { code: "N57D30", component_lv: "turbokompresors", issue: "citas paaudzes kaite", typical_km_range: null, confidence: "low", sources: [] },
];

describe("code_known_issues verifikācija ar otru modeli", () => {
  it("apstiprina / noraida pēc indeksa; noraidītās teksts nelieto", async () => {
    const out = await verifyCodeKnownIssues({
      code: "N57D30",
      issues: ISSUES,
      verifier: {
        model: "claude-sonnet",
        generate: fake(
          JSON.stringify({
            items: [
              { index: 0, confirmed: true, source: "https://a.example" },
              { index: 1, confirmed: true, source: "https://b.example" },
              { index: 2, confirmed: false, source: "" },
            ],
          }),
        ),
      },
    });
    expect(out.map((i) => i.verification)).toEqual(["confirmed", "confirmed", "rejected"]);
    expect(out[0]!.verified_by).toBe("claude-sonnet");
    expect(usableKnownIssues(out).map((i) => i.component_lv)).toEqual(["klaņu gultņi", "kloķvārpstas skriemelis"]);
  });

  it("kļūda -> visas unchecked (paliek, operators redz karogu)", async () => {
    const out = await verifyCodeKnownIssues({
      code: "N57D30",
      issues: ISSUES,
      verifier: { model: "x", generate: async () => "nav json" },
    });
    expect(out.every((i) => i.verification === "unchecked")).toBe(true);
  });

  it("trūkstošās apstiprinātās kaites tekstā tiek atrastas", () => {
    const issues = ISSUES.map((i, n) => ({ ...i, verification: n < 2 ? ("confirmed" as const) : ("rejected" as const) }));
    const text = "Klaņu gultņi\nPie šī nobraukuma klaņu gultņu nodilums ir galvenais risks.";
    expect(missingConfirmedKnownIssues(text, issues).map((i) => i.component_lv)).toEqual(["kloķvārpstas skriemelis"]);
    expect(missingConfirmedKnownIssues(`${text}\nKloķvārpstas skriemeļa slāpētājs var atdalīties.`, issues)).toEqual([]);
  });
});
