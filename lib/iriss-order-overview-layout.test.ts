import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("iriss order overview layout", () => {
  it("keeps IRISS spec styles and overview labels", () => {
    const copy = readFileSync("lib/iriss-order-overview-view.ts", "utf8");
    // Pašas lapas uzvedība: lib/iriss-order-room-render.test.ts, components/admin/iriss-order/*.test.tsx.
    const css = readFileSync("app/admin/iriss/iriss-admin.css", "utf8");
    expect(css).toContain(".iriss-parskats-view .iriss-order-tabs");
    expect(css).toContain(".iriss-order-tabs [role=\"tab\"]");
    expect(css).toContain("minmax(0, 1fr) minmax(0, 1.4fr) minmax(0, 1fr)");
    expect(css).toContain(".iriss-spec-calc-note");
    expect(css).toContain(".iriss-internal-badge");
    expect(css).toContain("var(--warn-bg");
    expect(css).toContain("var(--surface-2");
    expect(css).not.toMatch(/\.iriss-internal-badge\s*\{[^}]*#(?:fdba74|fff7ed|c2410c)/);
    expect(css).not.toMatch(/\.iriss-spec-calc-note\s*\{[^}]*(?:#eff6ff|--acc|#2563eb|#3d5bd9|#1d4ed8)/);
    expect(copy).toContain("Meklējam");
    expect(copy).toContain("Avanss saņemts");
    expect(copy).toContain("pievienot");
    expect(copy).toContain("Saglabāts");
    expect(copy).toContain("Labo...");
  });
});
