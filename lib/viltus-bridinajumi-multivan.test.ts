import { describe, expect, it } from "vitest";

import { createDefaultSourceBlocks } from "@/lib/admin-source-blocks";
import { buildCanonicalFacts } from "@/lib/canonical-facts-sheet";
import { checkCommentContradictions } from "@/lib/comment-contradiction-check";
import { findDamageSeverityMismatches } from "@/lib/damage-severity";
import { findEurAmountSentences } from "@/lib/law-text-guards";
import { checkAiCommentLint } from "@/lib/pre-pdf-ai-lint";

const row = { sourceLabel: "LTAB", country: "Latvija", date: "01.02.2023" };
const facts = {
  ...buildCanonicalFacts({ sourceBlocks: createDefaultSourceBlocks() }),
  incidents: [row],
  reportIncidentCount: 1,
  damageEvidence: { total: 1, rows: [row] },
  dealerComponentCounts: [{ label: "Dzinēja eļļas maiņas", dates: ["03.08.2017", "11.09.2018", "29.11.2019", "11.12.2020"] }],
} as never;
const ids = (field: string, text: string) => checkCommentContradictions({ field, text, facts }).map((f) => f.kind);

describe("Multivan 27.12.2026: 7 aplami brīdinājumi pirms sūtīšanas", () => {
  it("avota paša «nav atrasti» nav pretruna cita avota ierakstam; kopsavilkumā joprojām ir", () => {
    const t = "Pārbaudīts. Negadījumu un nobraukuma ieraksti nav atrasti.";
    expect(ids("carfax", t)).toEqual([]);
    expect(ids("summary", t)).toContain("no_accidents_claim");
    expect(ids("ltab", "Negadījumu ieraksti nav fiksēti.")).toContain("no_accidents_claim");
    expect(ids("ltab", "Citi negadījumu vai zaudējumu ieraksti LTAB reģistrā nav fiksēti.")).toEqual([]);
  });

  it("eļļas maiņas trūkums starp diviem rādījumiem nav kopējs noliegums", () => {
    expect(ids("auto_records", "Šajā posmā datos ir iztrūkums: starp 25 736 km un 74 606 km eļļas maiņa nav fiksēta.")).toEqual([]);
    expect(ids("auto_records", "Dzinēja eļļas maiņa nav fiksēta.")).toContain("negated_fact");
  });

  it("«nerada aizdomas par strukturāliem bojājumiem» nav smags bojājums", () => {
    const sev = { byYear: [{ year: "2023", severity: "cosmetic" }] } as never;
    expect(findDamageSeverityMismatches("Reģistrētais notikums nerada aizdomas par strukturāliem bojājumiem.", sev)).toEqual([]);
    expect(findDamageSeverityMismatches("Fiksēti strukturāli bojājumi.", sev)).toHaveLength(1);
  });

  it("pārdošanas cena nav remonta summa; garš paša rakstīts kopsavilkums nav kļūda", () => {
    const price = "Visā pārdošanas periodā cena samazināta no 21 200 € līdz 16 400 €, tas ir, par 4 800 € jeb gandrīz ceturtdaļu.";
    expect(findEurAmountSentences(price)).toEqual([]);
    expect(findEurAmountSentences("Remonta cena ir ap 900 €.")).toHaveLength(1);
    const text = `${price} ${"Auto vēsture ir skaidra un saprotama. ".repeat(48)}`.trim();
    expect(text.length).toBeGreaterThan(1800);
    expect(checkAiCommentLint([{ label: "Kopsavilkums", text }] as never, { totalLossFound: false } as never)).toEqual([]);
  });
});
