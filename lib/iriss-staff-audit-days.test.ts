import { describe, expect, it } from "vitest";
import { auditTime, groupAuditByDay } from "@/lib/iriss-staff-audit-days";

/** Rīgas dienas robežas (Europe/Riga), ne servera lokālā laika. */
const now = new Date("2026-10-27T10:00:00.000Z");

describe("darbību žurnāls pa dienām", () => {
  it("šodienas un vakardienas ieraksti ir atsevišķās grupās (Europe/Riga)", () => {
    const rows = [
      { id: "a", createdAt: "2026-10-27T08:00:00.000Z" },
      { id: "b", createdAt: "2026-10-26T22:30:00.000Z" },
      { id: "c", createdAt: "2026-10-26T20:45:00.000Z" },
      { id: "d", createdAt: "2026-10-24T10:00:00.000Z" },
    ];
    const g = groupAuditByDay(rows, now);
    expect(g.map((x) => [x.label, x.rows.map((r) => r.id).join("")])).toEqual([
      ["Šodien", "ab"],
      ["Vakar", "c"],
      ["24.10.2026", "d"],
    ]);
  });

  it("nederīgs datums nesalauž sarakstu", () => {
    const g = groupAuditByDay([{ id: "x", createdAt: null }, { id: "y", createdAt: "x" }], now);
    expect(g).toHaveLength(1);
    expect(g[0].label).toBe("Bez datuma");
    expect(auditTime("2026-10-26T07:05:00.000Z")).toBe("09:05");
  });
});
