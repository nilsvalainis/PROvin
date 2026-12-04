import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { formatIrissEurCents, formatIrissEurWhole } from "@/lib/iriss-price-format";
import { Z_INDEX, Z_INDEX_TW } from "@/lib/z-index";

const read = (file: string) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");

describe("IRISS euro formatting", () => {
  it("always groups thousands, also for 4-digit sums", () => {
    expect(formatIrissEurWhole(5500)).toBe("5 500 €");
    expect(formatIrissEurWhole(8806.6)).toBe("8 807 €");
    expect(formatIrissEurWhole(-4001)).toBe("-4 001 €");
    expect(formatIrissEurWhole(950)).toBe("950 €");
    expect(formatIrissEurWhole(1234567)).toBe("1 234 567 €");
    expect(formatIrissEurWhole(null)).toBe("-");
    expect(formatIrissEurCents(5500)).toBe("5 500,00 €");
  });
});

describe("IRISS listing side panel", () => {
  const drawer = read("components/admin/IrissListDrawer.tsx");
  const list = read("components/admin/IrissSludinajumiListClient.tsx");

  it("is opaque, sits above the list toolbar with a dimmed backdrop on desktop", () => {
    expect(drawer).toContain('style={{ backgroundColor: "var(--iriss-bg)" }}');
    expect(drawer).toContain("Z_INDEX_TW.drawer");
    expect(Z_INDEX.drawer).toBe(60);
    expect(Z_INDEX_TW.drawer).toBe("z-[60]");
    expect(list).toContain("Z_INDEX_TW.drawerBackdrop");
    expect(Z_INDEX.drawerBackdrop).toBe(55);
    expect(list).toContain("fixed inset-0");
    expect(list).toContain("hidden bg-slate-900/30");
  });

  it("shows the platform label, one close X, favourite / hide and the actions bar", () => {
    expect(drawer).toContain("IRISS_LISTING_PLATFORM_LABEL[v.platform]");
    expect(drawer.match(/<X className/g)?.length).toBe(1);
    expect(drawer).toContain("<EyeOff");
    expect(drawer).toContain("Izveidot piedāvājumu");
    expect(drawer).not.toContain("Sagatavot piedāvājumu");
    expect(drawer).not.toContain("saglabājas tikai šajā ierīcē");
  });

  it("phone sheets (Filtri, Vairāk) do not close on a tap inside them - tap must not fall through to a card", () => {
    expect(list).toContain('t.closest("[data-admin-list-sheet], .admin-sheet-root, [role=dialog]")');
  });

  it("closes with the browser Back button and steps through the list", () => {
    expect(list).toContain('url.searchParams.set("listing", id)');
    expect(list).toContain("window.history.back()");
    expect(list).toContain('addEventListener("popstate"');
    expect(list).toContain('drawerStepRef.current(e.key === "ArrowLeft" ? -1 : 1)');
  });
});
