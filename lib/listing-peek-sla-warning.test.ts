import { describe, expect, it } from "vitest";
import { LISTING_PEEK_SLA_WARN_BEFORE_MS, listingPeekSlaCandidates, listingPeekSlaKey } from "@/lib/listing-peek-sla-warning";

const H = 3600_000;
const NOW = Date.parse("2026-12-30T12:00:00Z");
const at = (hoursAgo: number) => new Date(NOW - hoursAgo * H).toISOString();

describe("listingPeekSlaCandidates", () => {
  it("brīdina PIRMS termiņa: 18-24 h vecs, neatbildēts, atvērts", () => {
    const ids = listingPeekSlaCandidates(
      [
        { id: "a", status: "new", createdAt: at(10) },
        { id: "x", status: "new", createdAt: at(17.5) },
        { id: "b", status: "in_progress", createdAt: at(18.5) },
        { id: "c", status: "new", createdAt: at(23.9) },
      ],
      NOW,
    ).map((c) => c.id);
    expect(ids).toEqual(["b", "c"]);
  });
  it("nebrīdina par nokavētiem, atbildētiem un slēgtiem", () => {
    const rows = [
      { id: "late", status: "new", createdAt: at(25) },
      { id: "sent", status: "in_progress", createdAt: at(22), commentSentAt: at(1) },
      { id: "done", status: "completed", createdAt: at(22) },
      { id: "rej", status: "rejected", createdAt: at(22) },
    ];
    expect(listingPeekSlaCandidates(rows, NOW)).toEqual([]);
  });
  it("logs ir tieši 6 h, atslēga der krātuvei", () => {
    expect(LISTING_PEEK_SLA_WARN_BEFORE_MS).toBe(6 * H);
    expect(listingPeekSlaKey("0a1b-2c3d")).toMatch(/^[a-zA-Z0-9_]+$/);
  });
});
