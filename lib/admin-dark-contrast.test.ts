import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const css = read("app/admin/mobile/dark-contrast.css");

function hex(c: string): [number, number, number] {
  const h = c.replace("#", "");
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
}
function lum([r, g, b]: number[]) {
  const f = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
function ratio(a: number[], b: number[]) {
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}
const over = (rgba: [number, number, number, number], bg: number[]) => rgba.slice(0, 3).map((v, i) => v * rgba[3] + bg[i] * (1 - rgba[3]));

describe("PRO telefons tumšajā režīmā (dark-contrast.css)", () => {
  it("piespiestā teksta krāsa ir mainīgais ar melnu noklusējumu (gaišais un dators nemainās)", () => {
    const theme = read("app/admin/admin-ios-theme.css");
    expect(theme.match(/color: var\(--admin-ios-force-ink, #000000\)/g)?.length).toBe(3);
    expect(theme).not.toMatch(/:is\(p, span[^{]*\{\s*color: #000000;/);
  });

  it("visas kārtulas tikai PRO: telefonā tumšajā vai datorā .admin-order-page.dark", () => {
    const blocks = css.replace(/\/\*[\s\S]*?\*\//g, "").trim();
    const medias = [...blocks.matchAll(/@media ([^{]+)\{/g)].map((m) => m[1].trim());
    expect(new Set(medias)).toEqual(new Set(["(max-width: 767px) and (prefers-color-scheme: dark)", "(min-width: 768px)"]));
    const rules = [...blocks.matchAll(/^\s*([^@{}\n/][^{}]*)\{/gm)].map((m) => m[1].trim()).filter((s) => s && !s.startsWith("[class") && !s.startsWith("@"));
    for (const sel of rules) expect(/^(:is\()?body:has\(\.admin-m\[data-section="pro"\]\)/.test(sel), sel).toBe(true);
    const desk = blocks.slice(blocks.indexOf("@media (min-width: 768px)"));
    const deskRules = [...desk.matchAll(/^\s*(:is\(body:has[^{}]*)\{/gm)].map((m) => m[1]);
    expect(deskRules.length).toBeGreaterThan(10);
    for (const sel of deskRules) expect(sel).toMatch(/^:is\(body:has\(\.admin-m\[data-section="pro"\]\) \.admin-order-page\.dark, /);
    expect(css).not.toContain("iriss");
  });

  it("ir importēts admin izkārtojumā pēc pārējām telefona tēmām", () => {
    const layout = read("app/admin/layout.tsx");
    expect(layout.indexOf('"./mobile/dark-contrast.css"')).toBeGreaterThan(layout.indexOf('"./mobile/pages-glass.css"'));
  });

  it("gaišais teksts un toņi uz tumšajām virsmām ≥4.5:1", () => {
    const s1 = hex("#1c1c1e");
    const s2 = hex("#2c2c2e");
    for (const bg of [s1, s2, hex("#3a3a3c")]) expect(ratio(hex("#f2f2f7"), bg)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(hex("#a1a1a6"), s2)).toBeGreaterThanOrEqual(4.5);
    const tones: [string, [number, number, number, number]][] = [
      ["#ff9b93", [255, 107, 97, 0.16]],
      ["#f5c26b", [240, 164, 58, 0.16]],
      ["#7ee2b0", [76, 195, 138, 0.16]],
      ["#a8c4ff", [96, 145, 255, 0.18]],
      ["#c9b8ff", [167, 139, 250, 0.18]],
    ];
    for (const [tx, tint] of tones) {
      expect(css).toContain(`color: ${tx} !important`);
      expect(ratio(hex(tx), over(tint, s1)), tx).toBeGreaterThanOrEqual(4.5);
      expect(ratio(hex("#f2f2f7"), over(tint, s1))).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("Tailwind !text-[…] pārrakstījumi ir @layer base (citādi zaudē utilities !important)", () => {
    const layer = css.slice(css.indexOf("@layer base {"));
    expect(layer).toContain('[class~="!text-[#dc2626]"]');
    expect(css.slice(0, css.indexOf("@layer base {"))).not.toContain('[class~="!text-[');
  });
});
