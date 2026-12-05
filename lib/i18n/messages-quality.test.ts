import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  KNOWN_MESSAGE_QUALITY_DEBT_COUNT,
  KNOWN_MESSAGE_QUALITY_DEBT_IDS,
} from "./messages-known-debt";
import {
  groupIssuesByLocale,
  listMessageFiles,
  messageVariables,
  scanAllMessageQuality,
  scanCodeTranslationKeys,
  scanKeyParity,
  scanLeafQuality,
  scanUnusedMessageKeys,
  type MessageQualityIssue,
} from "./messages-quality";

const KNOWN_DEBT = new Set<string>(KNOWN_MESSAGE_QUALITY_DEBT_IDS);

function formatIssues(issues: MessageQualityIssue[]): string {
  return issues.map((i) => `${i.priority} ${i.id}${i.detail ? ` (${i.detail})` : ""}`).join("\n");
}

describe("messages quality helpers", () => {
  it("atrauj vienkāršos un ICU placeholder mainīgos", () => {
    expect(messageVariables("Sveiki, {name}!")).toEqual(["name"]);
    expect(messageVariables("{count, plural, one {#} other {#}}")).toEqual(["count"]);
    expect(messageVariables("No {from} uz {to}")).toEqual(["from", "to"]);
  });
});

describe("public messages quality", () => {
  const allIssues = scanAllMessageQuality();
  const unknownIssues = allIssues.filter((issue) => !KNOWN_DEBT.has(issue.id));
  const missingKnown = KNOWN_MESSAGE_QUALITY_DEBT_IDS.filter(
    (id) => !allIssues.some((issue) => issue.id === id),
  );

  it("ir visi reģistrētie namespace JSON faili visās publiskajās valodās", () => {
    const fromLoader = [
      "meta",
      "header",
      "hero",
      "pricing",
      "iriss",
      "faq",
      "order",
      "footer",
      "thanks",
      "misc",
      "legal",
      "provinSelect",
      "googleReviews",
      "riskAuditGuide",
      "samples",
      "partner",
      "vinCheck",
    ].map((base) => `${base}.json`);
    expect(listMessageFiles()).toEqual(fromLoader.sort());
  });

  it("nav atslēgu struktūras atšķirību pret lv (trūkstošas / liekas)", () => {
    expect(scanKeyParity()).toEqual([]);
  });

  it("nav jaunu kvalitātes trūkumu ārpus zināmā parāda", () => {
    expect(unknownIssues, formatIssues(unknownIssues)).toEqual([]);
  });

  it("zināmā parāda kopa un skaits atbilst faktiskajam skenējumam", () => {
    expect(allIssues.length).toBe(KNOWN_MESSAGE_QUALITY_DEBT_COUNT);
    expect(missingKnown, missingKnown.join(", ")).toEqual([]);
    expect(new Set(allIssues.map((i) => i.id))).toEqual(KNOWN_DEBT);
  });

  it("koda useTranslations/getTranslations atslēgas eksistē lv vārdnīcā", () => {
    expect(scanCodeTranslationKeys()).toEqual([]);
  });

  it("ziņo parādu sadalījumu pa valodām (baseline)", () => {
    expect(groupIssuesByLocale(allIssues)).toEqual({
      ru: 1,
      de: 1,
    });
  });

  it("neizmantoto atslēgu skaits ir informatīvs (neskat Fail CI)", () => {
    const unused = scanUnusedMessageKeys();
    expect(unused.length).toBeGreaterThan(100);
  });
});

describe("zināmais tulkojumu parāds (it.todo)", () => {
  it.todo(
    "P1 ru/hero.json Hero.h1Sludinajuma - tukša vērtība, lv=SLUDINĀJUMA (Hero virsraksta daļa)",
  );
  it.todo("P2 de/iriss.json Iriss.videoTitle - palicis identisks lv teksts ar latviešu burtiem");

  it("apstiprina zināmo ru Hero.h1Sludinajuma stāvokli", () => {
    const raw = JSON.parse(
      readFileSync(path.join(process.cwd(), "messages/ru/hero.json"), "utf8"),
    ) as { Hero: { h1Sludinajuma: string; h1Vina: string } };
    expect(raw.Hero.h1Sludinajuma).toBe("");
    expect(raw.Hero.h1Vina).not.toBe("");
  });

  it("ļauj tikai zināmos parāda ierakstus scanLeafQuality izvadē", () => {
    const leaf = scanLeafQuality();
    expect(leaf.map((i) => i.id).sort()).toEqual([...KNOWN_MESSAGE_QUALITY_DEBT_IDS].sort());
  });
});