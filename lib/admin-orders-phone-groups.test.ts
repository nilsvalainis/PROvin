import { describe, expect, it } from "vitest";
import { groupOrdersForPhone, ordersPhoneGroupOf } from "@/lib/admin-orders-phone-groups";

const H = 3_600_000;
const now = Date.UTC(2026, 11, 23, 10, 0); // 12:00 Rīgā
const row = (id: string, hoursLeft: number, extra: object = {}) => ({ id, created: (now + (hoursLeft - 48) * H) / 1000, amountTotal: 1000, ...extra });
const of = (r: { created: number }) => ({ startUnix: r.created, windowMs: 48 * H });

describe("pasūtījumu grupas telefonā", () => {
  it("Kavē, Šodien (līdz pusnaktij Rīgā), Vēlāk; grupā steidzamākais pirmais", () => {
    const g = groupOrdersForPhone([row("v", 30), row("k1", -2), row("s", 11), row("k2", -20), row("nakts", 13)], now, of);
    expect(g.groups.map((x) => [x.id, x.rows.map((r) => r.id)])).toEqual([
      ["late", ["k2", "k1"]],
      ["today", ["s"]],
      ["later", ["nakts", "v"]],
    ]);
  });

  it("paraugi, izpildītie un atmaksātie nav aktīvo skaitā un summā", () => {
    const g = groupOrdersForPhone(
      [row("a", 5), row("p", -500, { isDemo: true }), row("i", 5, { auditComplete: true }), row("r", 5, { fullyReversed: true })],
      now,
      of,
    );
    expect(g.activeCount).toBe(1);
    expect(g.activeSumCents).toBe(1000);
    expect(g.demo.map((r) => r.id)).toEqual(["p"]);
    expect(g.done.map((r) => r.id)).toEqual(["i", "r"]);
  });

  it("termiņš tieši tagad jau ir kavējums", () => {
    expect(ordersPhoneGroupOf(now, now)).toBe("late");
  });
});
