import { describe, expect, it } from "vitest";

import { AdminStatusCell, AdminStatusDot, AdminStatusPill } from "@/components/admin/AdminStatus";
import { renderHtml } from "@/lib/test-render";

describe("AdminStatus", () => {
  it("OK - tikai punkts, bez fona un krāsaina teksta", () => {
    const html = renderHtml(<AdminStatusDot tone="ok">OK</AdminStatusDot>);
    expect(html).toContain('data-admin-status="ok"');
    expect(html).toContain("rounded-full bg-emerald-500");
    expect(html).not.toMatch(/text-(green|emerald)-/);
  });

  it("neitrāls - tikai teksts", () => {
    expect(renderHtml(<AdminStatusDot tone="neutral">-</AdminStatusDot>)).toBe("-");
  });

  it("uzmanība un nopietni - maigs fons, teksts neitrāls", () => {
    const warn = renderHtml(<AdminStatusPill tone="warn">250 µm</AdminStatusPill>);
    const alert = renderHtml(<AdminStatusPill tone="alert">nav datu</AdminStatusPill>);
    expect(warn).toContain("bg-amber-500/15");
    expect(alert).toContain("bg-red-500/10");
    for (const html of [warn, alert]) {
      expect(html).toContain("text-[var(--color-apple-text)]");
      expect(html).not.toMatch(/text-(red|amber)-\d00/);
    }
  });

  it("šūna: OK bez fona, uzmanība ar maigu fonu", () => {
    const ok = renderHtml(<table><tbody><tr><AdminStatusCell tone="ok">Kā jauna</AdminStatusCell></tr></tbody></table>);
    const warn = renderHtml(<table><tbody><tr><AdminStatusCell tone="warn">Nolietota</AdminStatusCell></tr></tbody></table>);
    expect(ok).not.toMatch(/<td class="[^"]*bg-/);
    expect(warn).toMatch(/<td class="[^"]*bg-amber-500\/15/);
  });
});
