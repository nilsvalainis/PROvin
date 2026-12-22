/** «Nokavētie»: rīta kopsavilkumā katru dienu, kamēr nav pabeigts, un skaidrs «Nokavēts N h/d» sarakstā. */
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push() {}, refresh() {} }) }));

import { AdminAuditDeadlineCell } from "@/components/admin/AdminAuditDeadlineCell";
import { AdminMorningSummaryView } from "@/components/admin/AdminMorningSummaryView";
import { formatAuditDeadlineRemaining } from "@/lib/admin-audit-deadline";
import { formatAdminMobileDeadlineTag } from "@/lib/admin-mobile-ds";
import { buildMorningSummary, type MorningSummaryOrderInput } from "@/lib/admin-morning-summary";
import { buildMorningSummaryEmail, MORNING_SUMMARY_EMAIL_LIST_CAP } from "@/lib/admin-morning-summary-email";
import { matchesAdminOrdersDeadlineFilter } from "@/lib/admin-orders-deadline-filter";
import { formatListingPeekDeadlineRemaining } from "@/lib/listing-peek-deadline";
import { renderText } from "@/lib/test-render";

const H = 3600_000;
const NOW = Date.parse("2026-10-13T08:00:00.000+03:00");
const unix = (hoursAgo: number) => Math.floor((NOW - hoursAgo * H) / 1000);
const order = (id: string, hoursAgo: number, x: Partial<MorningSummaryOrderInput> = {}): MorningSummaryOrderInput => ({ id, created: unix(hoursAgo), makeModel: id, ...x });
const mail = (s: ReturnType<typeof buildMorningSummary>, nowMs = NOW) => buildMorningSummaryEmail(s, { pageUrl: "https://example.lv/admin/kopsavilkums", nowMs });
const section = (text: string) => text.split("\n\n").find((p) => p.startsWith("Nokavētie")) ?? "";

describe("rīta kopsavilkuma sadaļa «Nokavētie»", () => {
  it("nepabeigts pasūtījums ir katru rītu ar augošu kavējumu; pabeigts, atmaksāts un paka - nav", () => {
    const orders = [
      order("Audi A4", 50),
      order("Pabeigts", 90, { auditComplete: true }),
      order("Atmaksāts", 90, { fullyReversed: true }),
      order("Paka", 90, { isB2bPack: true }),
    ];
    expect(section(mail(buildMorningSummary(orders, [], NOW)).text)).toBe("Nokavētie (1)\nAudi A4: Nokavēts 2 h");
    for (const [day, label] of [[1, "Nokavēts 26 h"], [2, "Nokavēts 2 d"], [9, "Nokavēts 9 d"]] as const) {
      const now = NOW + day * 24 * H;
      expect(section(mail(buildMorningSummary(orders, [], now), now).text)).toBe(`Nokavētie (1)\nAudi A4: ${label}`);
    }
  });

  it("visi nokavētie ir sarakstā (bez «un vēl N»), ilgāk kavētais pirmais, ieskaitot ātros vērtējumus", () => {
    const n = MORNING_SUMMARY_EMAIL_LIST_CAP + 4;
    const orders = Array.from({ length: n }, (_, i) => order(`Auto ${i}`, 60 + i * 24));
    const peeks = [{ id: "p1", createdAt: new Date(NOW - 2000 * H).toISOString(), status: "new", listingUrl: "https://ss.com/msg/1" }];
    const m = mail(buildMorningSummary(orders, peeks, NOW));
    const lines = section(m.text).split("\n");
    expect(lines).toHaveLength(1 + n + 1);
    expect(lines[0]).toBe(`Nokavētie (${n + 1})`);
    expect(lines[1]).toMatch(/^ss\.com: Nokavēts \d+ d$/);
    expect(lines[2]).toContain(`Auto ${n - 1}`);
    expect(m.html).toContain("Auto 0");
    expect(m.html).toContain(`Nokavētie (${n + 1})`);
  });

  it("«Steidzami» pasūtījums ir nokavēts pēc solītā termiņa, ne pēc 48 h", () => {
    const s = buildMorningSummary([order("Steidzamais", 20, { urgentDeadlineIso: new Date(NOW - 5 * H).toISOString() })], [], NOW);
    expect(section(mail(s).text)).toBe("Nokavētie (1)\nSteidzamais: Nokavēts 5 h");
    expect(s.counts.overdue).toBe(1);
  });

  it("kad nokavēto nav, sadaļas nav", () => {
    expect(mail(buildMorningSummary([order("Svaigs", 3)], [], NOW)).text).not.toContain("Nokavētie");
  });

  it("admina kopsavilkuma lapā tā pati sadaļa; ātrais vērtējums tur nav divreiz", () => {
    const peeks = [{ id: "p1", createdAt: new Date(NOW - 60 * H).toISOString(), status: "new", listingUrl: "https://ss.com/msg/1" }];
    const text = renderText(<AdminMorningSummaryView summary={buildMorningSummary([order("Audi A4", 50)], peeks, NOW)} stripeError={null} />);
    expect(text).toContain("Nokavētie");
    expect(text).toContain("Nokavēts 2 h");
    expect(text.match(/ss\.com/g)).toHaveLength(1);
  });
});

describe("«Nokavēts N h/d» sarakstā", () => {
  it("viens formulējums datorā, telefonā un ātrajiem vērtējumiem", () => {
    const cases = [[0.5, "Nokavēts 1 h"], [5, "Nokavēts 5 h"], [47, "Nokavēts 47 h"], [48, "Nokavēts 2 d"], [151 * 24, "Nokavēts 151 d"]] as const;
    for (const [late, label] of cases) {
      expect(formatAuditDeadlineRemaining(unix(48 + late), NOW)).toEqual({ label, status: "overdue" });
      expect(formatAdminMobileDeadlineTag(unix(48 + late), { nowMs: NOW }).label).toBe(label);
    }
    expect(formatListingPeekDeadlineRemaining(new Date(NOW - 5000 * H).toISOString(), NOW)?.label).toMatch(/^Nokavēts \d+ d$/);
  });

  it("saraksta šūna rāda nokavējumu, bet pabeigtam - «Izpildīts»", () => {
    const created = Math.floor(Date.now() / 1000) - 53 * 3600 + 60;
    expect(renderText(<AdminAuditDeadlineCell sessionId="a" createdUnixSec={created} calm />)).toBe("Nokavēts 5 h");
    expect(renderText(<AdminAuditDeadlineCell sessionId="a" createdUnixSec={created} calm initialComplete />)).toBe("✓ Izpildīts");
  });

  it("filtrs «nokavētie» atrod arī nokavētu «Steidzami» pasūtījumu", () => {
    const o = { created: unix(20), urgentDeadlineIso: new Date(NOW - H).toISOString() };
    expect(matchesAdminOrdersDeadlineFilter(o, "overdue", NOW)).toBe(true);
    expect(matchesAdminOrdersDeadlineFilter({ created: unix(20) }, "overdue", NOW)).toBe(false);
  });
});
