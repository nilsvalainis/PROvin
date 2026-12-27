import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (file: string) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");

describe("Telefona pogas", () => {
  it("uses primary button D and a clearly grey disabled state", () => {
    const chrome = read("components/admin/mobile/AdminMobileChrome.tsx");
    expect(chrome).toContain("bg-[var(--am-btn-primary-bg,var(--am-ink))]");
    expect(chrome).toContain("disabled:bg-[var(--fill-secondary)] disabled:text-[var(--label-secondary)]");
  });
});

describe("PRO Ātrie vērtējumi on phones", () => {
  const page = read("app/admin/(dashboard)/atras-vertesanas/page.tsx");

  it("says 'vēl nav datu' instead of 'Konversija - · 0 no 0'", () => {
    expect(page).toContain('"Konversija: vēl nav datu"');
  });

  it("keeps filters, list and empty state 16 px from the edge", () => {
    expect(read("components/admin/AdminListingPeekMobileFilters.tsx")).toContain('className={`px-4 md:hidden');
    expect(page).toContain("max-md:mx-4 max-md:space-y-2.5");
    expect(page).toContain("max-md:mx-4 max-md:border-[var(--am-hair)]");
  });
});
