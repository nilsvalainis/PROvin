import { describe, expect, it } from "vitest";
import {
  LISTING_PEEK_REMINDER_AFTER_MS,
  LISTING_PEEK_REMINDER_DEFAULT_TEXT,
  listingPeekReminderDue,
  listingPeekReminderIssues,
} from "@/lib/listing-peek-reminder";

const NOW = Date.parse("2026-12-30T12:00:00Z");
const sentAgo = (ms: number) => new Date(NOW - ms).toISOString();
const D = 24 * 3600_000;

describe("listingPeekReminderDue", () => {
  const base = { status: "completed", commentSentAt: sentAgo(3 * D) };
  it("parādās pēc 3 dienām no nosūtītās atbildes", () => {
    expect(listingPeekReminderDue(base, { bought: false }, NOW)).toBe(true);
    expect(listingPeekReminderDue({ ...base, commentSentAt: sentAgo(3 * D - 60_000) }, { bought: false }, NOW)).toBe(false);
    expect(LISTING_PEEK_REMINDER_AFTER_MS).toBe(3 * D);
  });
  it("ne, ja nopirka, jau atgādināts vai atbilde nav nosūtīta", () => {
    expect(listingPeekReminderDue(base, { bought: true }, NOW)).toBe(false);
    expect(listingPeekReminderDue({ ...base, reminderSentAt: sentAgo(D) }, { bought: false }, NOW)).toBe(false);
    expect(listingPeekReminderDue({ status: "completed" }, { bought: false }, NOW)).toBe(false);
    expect(listingPeekReminderDue({ ...base, status: "rejected" }, { bought: false }, NOW)).toBe(false);
  });
});

describe("listingPeekReminderIssues", () => {
  it("noklusējuma teksts ir tīrs", () => {
    expect(listingPeekReminderIssues(LISTING_PEEK_REMINDER_DEFAULT_TEXT)).toEqual([]);
  });
  it("bloķē termiņus, summas, avotus un tukšu tekstu", () => {
    expect(listingPeekReminderIssues("")).toEqual(["empty"]);
    expect(listingPeekReminderIssues("Atbildēsim 24 h laikā.")).toContain("deadline");
    expect(listingPeekReminderIssues("AUDITS maksā 99,99 €.")).toContain("amount");
    expect(listingPeekReminderIssues("Dati no AutoDNA.")).toContain("source");
  });
});
