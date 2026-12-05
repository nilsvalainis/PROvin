import { describe, expect, it } from "vitest";
import { isMobileUserAgent, parseAdminOrdersQuery, queryAdminOrderRows } from "@/lib/admin-orders-page-query";

const mk = (i: number, extra: Record<string, unknown> = {}) => ({
  id: `cs_${i}`,
  created: 1_700_000_000 + i * 3600,
  auditComplete: true,
  vin: `WAUZZZF50NA0${String(i).padStart(5, "0")}`,
  makeModel: i % 2 ? "Škoda Octavia" : "Audi A6",
  customerEmail: `c${i}@ex.example.lv`,
  customerName: i === 7 ? "Jānis Bērziņš" : null,
  ...extra,
});

describe("admin orders page query", () => {
  const rows = [...Array.from({ length: 120 }, (_, i) => mk(i)), mk(500, { auditComplete: false }), mk(501, { auditComplete: false })];

  it("active always on top (newest first), then 50 done newest first", () => {
    const r = queryAdminOrderRows(rows, parseAdminOrdersQuery({}));
    expect(r.activeCount).toBe(2);
    expect(r.rows.slice(0, 2).map((x) => x.id)).toEqual(["cs_501", "cs_500"]);
    expect(r.doneShown).toBe(50);
    expect(r.rows[2]!.id).toBe("cs_119");
    expect(r.doneTotal).toBe(120);
  });
  it("load more: limit rounds to 50s", () => {
    expect(parseAdminOrdersQuery({ limit: "100" }).limit).toBe(100);
    expect(parseAdminOrdersQuery({ limit: "60" }).limit).toBe(100);
    expect(queryAdminOrderRows(rows, parseAdminOrdersQuery({ limit: "100" })).doneShown).toBe(100);
  });
  it("search VIN tail, make/model without diacritics, email, name", () => {
    expect(queryAdminOrderRows(rows, parseAdminOrdersQuery({ q: "00042" })).matched).toBe(1);
    expect(queryAdminOrderRows(rows, parseAdminOrdersQuery({ q: "skoda octavia" })).matched).toBe(61);
    expect(queryAdminOrderRows(rows, parseAdminOrdersQuery({ q: "c13@ex.example.lv" })).matched).toBe(1);
    expect(queryAdminOrderRows(rows, parseAdminOrdersQuery({ q: "janis berzins" })).rows[0]!.id).toBe("cs_7");
  });
  it("oldest sort", () => {
    const r = queryAdminOrderRows(rows, parseAdminOrdersQuery({ sort: "oldest" }));
    expect(r.rows[2]!.id).toBe("cs_0");
  });

  it("nederīgs sort un negatīvs limit -> noklusējums", () => {
    expect(parseAdminOrdersQuery({ sort: "<script>", limit: "-1" }).sort).toBe("newest");
    expect(parseAdminOrdersQuery({ limit: "-1" }).limit).toBeGreaterThan(0);
  });
});

describe("telefons: neizpildītie + pa 5 (Nils 06.11)", () => {
  it("sākumā izpildīto nav, poga pievieno 5, meklēšana rāda arhīvu", () => {
    const rows = Array.from({ length: 30 }, (_, i) => ({
      id: `cs_${i}`,
      created: 1000 + i,
      auditComplete: i >= 3,
      vin: i === 20 ? "WDC1671191A090035" : null,
    }));
    const first = queryAdminOrderRows(rows as never, parseAdminOrdersQuery({}, { mobile: true }));
    expect(first.activeCount).toBe(3);
    expect(first.doneShown).toBe(0);
    expect(queryAdminOrderRows(rows as never, parseAdminOrdersQuery({ limit: "5" }, { mobile: true })).doneShown).toBe(5);
    expect(parseAdminOrdersQuery({ limit: "7" }, { mobile: true }).limit).toBe(10);
    const found = queryAdminOrderRows(rows as never, parseAdminOrdersQuery({ q: "WDC1671191A090035" }, { mobile: true }));
    expect(found.rows.map((r) => r.id)).toEqual(["cs_20"]);
    expect(parseAdminOrdersQuery({}).limit).toBe(50);
  });

  it("User-Agent: iPhone un Android telefons ir mobilais, iPad nav", () => {
    expect(isMobileUserAgent("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile/15E148")).toBe(true);
    expect(isMobileUserAgent("Mozilla/5.0 (Linux; Android 14; Pixel 8) Mobile Safari/537.36")).toBe(true);
    expect(isMobileUserAgent("Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X)")).toBe(false);
    expect(isMobileUserAgent("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)")).toBe(false);
  });
});
