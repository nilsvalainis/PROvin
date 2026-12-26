/**
 * Nils 25.12: «kaite, tunelis … ir saknē jāizskauž». Zināšanu bāzes teksts, ko saņem modelis (fakti, KB faili,
 * īpašnieka zināšanas, vecās atskaites), ir bez vārdnīcas «sliktajiem» vārdiem.
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { sanitizeOtherAuditSnippet } from "@/lib/admin-ai-other-audit-style";
import { formatKnowledgeItemsForAi } from "@/lib/admin-audit-knowledge-items-logic";
import { OWNER_VERIFIED_KNOWLEDGE_ITEMS } from "@/lib/admin-audit-knowledge-owner-seed";
import { isPraisingTechRisksIntro } from "@/lib/ai-praising-intro";
import { findClientWordingHits } from "@/lib/provin-client-wording";
import { formatMatchingProvinKbForPrompt, loadProvinKbCatalog } from "@/lib/provin-kb";
import { riskParagraphUnfinished } from "@/lib/summary-postprocess";
import { prefixes } from "@/lib/tech-risk-text-postprocess";
import { UNIT_FACTS } from "@/lib/unit-facts";

const bad = (text: string) =>
  text.split("\n").flatMap((l) => findClientWordingHits(l).map((h) => `${h.match} | ${l.slice(0, 140)}`));

describe("zināšanu bāzē nav vārdnīcas slikto vārdu", () => {
  it("agregātu fakti (teksts promptam un kļūdu ziņojumi)", () => {
    const text = UNIT_FACTS.flatMap((f) => [f.statementLv, ...(f.contradictions ?? []).map((c) => c.message)]).join("\n");
    expect(bad(text)).toEqual([]);
  });

  it("KB faili tādā formā, kā tos saņem modelis", () => {
    const catalog = loadProvinKbCatalog();
    expect(catalog.length).toBeGreaterThan(5);
    for (const e of catalog) expect(bad(formatMatchingProvinKbForPrompt([e.code], catalog))).toEqual([]);
  });

  it("īpašnieka zināšanas un vecie Blob ieraksti ar «kaite»", () => {
    const old = { ...OWNER_VERIFIED_KNOWLEDGE_ITEMS[0]!, claim: "N57: klaņu šāles nodilums ir sistēmiska kaite šim dzinējam." };
    expect(bad(formatKnowledgeItemsForAi([...OWNER_VERIFIED_KNOWLEDGE_ITEMS, old], [old]))).toEqual([]);
  });

  it("citu auditu fragmenti: vārds aizvietots pirms prompta", () => {
    expect(sanitizeOtherAuditSnippet("Šim dzinējam raksturīga kaite ir ķēde.")).toBe("Šim dzinējam raksturīga problēma ir ķēde.");
  });
});

describe("pēcapstrāde saprot «problēma» tāpat kā agrāk «kaite»", () => {
  it("vispārīgs vārds virsrakstā neko neidentificē", () => {
    expect(prefixes("turbokompresora problēma")).toEqual(prefixes("turbokompresora kaite"));
  });

  it("riska fakts ievadā un pabeigta riska rindkopa", () => {
    const intro = "Automašīna ir aprīkota ar automātisko kārbu. Šai kārbai raksturīga problēma ir raustīšanās.";
    expect(isPraisingTechRisksIntro(intro)).toBe(false);
    expect(riskParagraphUnfinished("Secinājums.\n\nŠim dzinējam raksturīga problēma ir sadales ķēde.")).toBe(false);
  });
});
