import { describe, expect, it } from "vitest";

import { findUnfinishedSentences, isBackReference } from "@/lib/broken-sentences";
import { checkLawLint } from "@/lib/pre-pdf-ai-lint";
import { dropBrokenSentences, enforceCanonicalRateSentence, postprocessSummaryText } from "@/lib/summary-postprocess";

const RATE = "Līdz 2019. gadam ap 41 000 km gadā, pēc tam ap 27 000 km gadā vidēji.";
/** Multivan 27.12.2026: AI teksts (rekonstruēts), no kura kods izgrieza vidu. */
const AI = `Datos ir punkts, kas jāpārbauda: vairāki bojājumu ieraksti.

Automašīna kopš 2016. gada ekspluatēta Latvijā. Kopumā fiksēti 6 īpašnieki. Līdz 2019. gada sākumam gada nobraukums bija ap 41 000 km gadā. Vēlāk tas samazinājās līdz vidēji 27 000 km gadā. Odometra kritumu datos nav. No 2020. gada decembra līdz 2022. gada februārim nobraukts ap 5 500 km gadā, pēc tam ap 39 000 km gadā. Tas krasi atšķiras no pārējiem periodiem un var norādīt gan uz dīkstāvi, gan uz iespējamu odometra korekciju.

2023. gadā fiksēts viens neliels negadījums.`;

describe("kopsavilkumā nav sabojātu teikumu (Multivan 27.12.2026)", () => {
  it("tempa frāzi neizgriež no teikuma vidus un «Tas …» bez iepriekšējā neatstāj", () => {
    const out = postprocessSummaryText(AI, { variant: "PRIVĀTS", rateSentence: RATE });
    expect(out).not.toMatch(/samazinājās līdz\s*\./);
    expect(out).not.toContain("Tas krasi atšķiras");
    expect(findUnfinishedSentences(out)).toEqual([]);
    for (const keep of ["6 īpašnieki", "Odometra kritumu datos nav.", RATE, "viens neliels negadījums"]) expect(out).toContain(keep);
    expect(postprocessSummaryText(out, { variant: "PRIVĀTS", rateSentence: RATE })).toBe(out);
  });

  it("ja teikumā ir arī cits skaitlis, teikums paliek vesels", () => {
    const s = "Auto nobrauca 91 316 km, un temps pieauga līdz vidēji 27 000 km gadā.";
    expect(enforceCanonicalRateSentence(`A.\n\n${s}`, RATE)).toContain("91 316 km");
    expect(findUnfinishedSentences(enforceCanonicalRateSentence(`A.\n\n${s}`, RATE))).toEqual([]);
  });

  it("«Tas …» paliek, ja iepriekšējais teikums ir; operatora teikumu neaiztiek", () => {
    const t = "A.\n\nAuto ilgi stāvēja. Tas var norādīt uz dīkstāvi.";
    expect(dropBrokenSentences(t, t)).toBe(t);
    expect(dropBrokenSentences(t, "A.\n\nTas var norādīt uz dīkstāvi.")).toBe("A.");
    expect(dropBrokenSentences(t, "A.\n\nTas var norādīt uz dīkstāvi.", t)).toContain("Tas var norādīt");
    expect(isBackReference("Tas nenozīmē, ka maiņa nav veikta.")).toBe(false);
  });

  it("pirms PDF brīdina par teikumu bez beigām jebkurā laukā; parastus teikumus neaiztiek", () => {
    const ids = (text: string) => checkLawLint([{ label: "Nobraukums", text }] as never).map((f) => f.id).join();
    expect(ids("Vēlāk tas samazinājās līdz. Kritumu nav.")).toContain("law_unfinished_sentence");
    expect(ids("Defekts novērsts gadu pēc. Vidēji ap 27 000 km gadā. Termiņš 24 mēn.")).not.toContain("law_unfinished_sentence");
  });
});
