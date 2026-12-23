import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import postcss from "postcss";
import tailwind from "@tailwindcss/postcss";

import { importChain, reachableModules } from "@/lib/testing/import-graph";

const LOCALE_DIR = path.join(process.cwd(), "app/[locale]");

function routeFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return routeFiles(p);
    return /^(page|layout|not-found|error|loading|template)\.tsx$/.test(e.name) ? [path.relative(process.cwd(), p)] : [];
  });
}

async function build(file: string): Promise<string> {
  const from = path.join(process.cwd(), "app", file);
  return (await postcss([tailwind({ optimize: false })]).process(fs.readFileSync(from, "utf8"), { from })).css;
}

describe("publiskais CSS bez admina klasēm", () => {
  it("neviena [locale] lapa neimportē mapes, ko globals-public.css neskenē", () => {
    const routes = routeFiles(LOCALE_DIR);
    expect(routes.length).toBeGreaterThan(10);
    const bad = routes.flatMap((r) => {
      const g = reachableModules(r.split(path.sep).join("/"), { dynamic: true });
      return [...g.keys()].filter((m) => /^(components\/admin|app\/(admin|dev|api))\//.test(m)).map((m) => importChain(g, m));
    });
    expect(bad).toEqual([]);
  }, 60_000);

  it("saglabā publisko lapu klases un pašu globals.css, izmet admina klases", async () => {
    const [full, pub] = await Promise.all([build("globals.css"), build("globals-public.css")]);
    expect(pub.length).toBeLessThan(full.length * 0.65);
    // Piespraustais fons un drošās zonas ir globals.css pašā, `sm:inline` / `overflow-x-clip` - publiskajās komponentēs.
    for (const cls of [".overflow-x-clip", ".min-h-dvh", ".font-sans"]) expect(pub).toContain(cls);
    // Tikai pasūtījumu tabulā (components/admin) lietota klase.
    expect(full).toContain("--admin-tabbar-h");
    expect(pub).not.toContain("pb-\\[var\\(--admin-tabbar-h");
  }, 60_000);
});
