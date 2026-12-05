import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = path.join(process.cwd(), "messages");
const LOCALES = ["lv", "en", "de", "ru"] as const;
const UNICODE_DASH_RE = /[\u2013\u2014]/;

/** Apzināti tukši laukumi (viena formā visās valodās). */
const ALLOWED_EMPTY_ALL_LOCALES = new Set([
  "hero.json::Hero.heroConsultCta",
  "hero.json::Hero.heroConsultLink",
  "hero.json::Hero.pillars[0].body",
  "hero.json::Hero.pillars[1].body",
  "hero.json::Hero.pillars[2].body",
  "hero.json::Hero.pillars[3].body",
  "hero.json::Hero.trustBody",
  "meta.json::Meta.homeIntroTitle",
  "order.json::Order.footnote",
  "order.json::Order.summaryNoteConsultation",
  "thanks.json::Thanks.steps[2].note",
]);

/** Valodai specifiski tukši (pārējās valodās nav tukšas). */
const ALLOWED_EMPTY_BY_LOCALE = new Set(["ru/hero.json::Hero.h1Sludinajuma"]);

function keyPaths(value: unknown, prefix = ""): string[] {
  if (Array.isArray(value)) {
    return value.flatMap((item, index) => keyPaths(item, `${prefix}[${index}]`));
  }
  if (value && typeof value === "object") {
    return Object.entries(value as Record<string, unknown>).flatMap(([key, child]) =>
      keyPaths(child, prefix ? `${prefix}.${key}` : key),
    );
  }
  return [prefix];
}

function getAt(obj: unknown, dotPath: string): unknown {
  const parts = dotPath.replace(/\[(\d+)\]/g, ".$1").split(".").filter(Boolean);
  let cur: unknown = obj;
  for (const p of parts) {
    if (cur == null || typeof cur !== "object") return undefined;
    cur = (cur as Record<string, unknown>)[p];
  }
  return cur;
}

function icuPlaceholders(value: string): string[] {
  const found = new Set<string>();
  for (const m of value.matchAll(/\{([a-zA-Z0-9_]+)(?:,\s*[^}]+)?\}/g)) found.add(m[1]!);
  return [...found].sort();
}

function loadAllMessageKeys(): Set<string> {
  const files = readdirSync(path.join(ROOT, "lv")).filter((name) => name.endsWith(".json"));
  const keys = new Set<string>();
  for (const file of files) {
    const json = JSON.parse(readFileSync(path.join(ROOT, "lv", file), "utf8")) as Record<string, unknown>;
    for (const [top, val] of Object.entries(json)) {
      for (const p of keyPaths(val)) keys.add(`${top}.${p}`);
    }
  }
  return keys;
}

function collectRefsInScope(scopeSrc: string): Array<{ namespace: string; key: string }> {
  const refs: Array<{ namespace: string; key: string }> = [];
  const bindings = new Map<string, string>();
  for (const m of scopeSrc.matchAll(
    /const\s+(\w+)\s*=\s*await\s+getTranslations\(\s*(?:\{[^}]*namespace:\s*["'`](\w+)["'`][^}]*\}|["'`](\w+)["'`])\s*\)/g,
  )) {
    bindings.set(m[1]!, m[2] ?? m[3]!);
  }
  for (const [varName, ns] of bindings) {
    const re = new RegExp(`\\b${varName}\\(\\s*["'\`]([^"'\`]+)["'\`]`, "g");
    for (const mm of scopeSrc.matchAll(re)) {
      refs.push({ namespace: ns, key: mm[1]! });
    }
  }
  return refs;
}

function splitTsxFunctionScopes(src: string): string[] {
  const scopes: string[] = [];
  const re = /(?:^|\n)(?:export\s+(?:default\s+)?)?(?:async\s+)?function\s+\w+[^{]*\{/g;
  const starts: number[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(src)) !== null) starts.push(m.index + (m[0].startsWith("\n") ? 1 : 0));
  if (starts.length === 0) return [src];
  starts.push(src.length);
  for (let i = 0; i < starts.length - 1; i++) scopes.push(src.slice(starts[i], starts[i + 1]!));
  return scopes;
}

function collectAppTranslationRefs(appDir: string): Array<{ file: string; namespace: string; key: string }> {
  const refs: Array<{ file: string; namespace: string; key: string }> = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const full = path.join(dir, name);
      if (statSync(full).isDirectory()) walk(full);
      else if (/\.tsx$/.test(name) && !/\.test\.tsx?$/.test(name)) {
        const rel = path.relative(process.cwd(), full);
        const src = readFileSync(full, "utf8");
        for (const scope of splitTsxFunctionScopes(src)) {
          for (const { namespace, key } of collectRefsInScope(scope)) {
            refs.push({ file: rel, namespace, key });
          }
        }
      }
    }
  };
  walk(appDir);
  return refs;
}

describe("public message parity", () => {
  const files = readdirSync(path.join(ROOT, "lv")).filter((name) => name.endsWith(".json"));

  it("has the same files in lv, en, de and ru", () => {
    for (const locale of LOCALES) {
      const names = readdirSync(path.join(ROOT, locale)).filter((name) => name.endsWith(".json")).sort();
      expect(names).toEqual([...files].sort());
    }
  });

  it("keeps the same key paths in every locale", () => {
    const mismatches: string[] = [];
    for (const file of files) {
      const byLocale = Object.fromEntries(
        LOCALES.map((locale) => {
          const json = JSON.parse(readFileSync(path.join(ROOT, locale, file), "utf8")) as unknown;
          return [locale, keyPaths(json).sort()];
        }),
      ) as Record<(typeof LOCALES)[number], string[]>;
      for (const locale of LOCALES) {
        if (byLocale[locale].join("\n") !== byLocale.lv.join("\n")) {
          const missing = byLocale.lv.filter((key) => !byLocale[locale].includes(key));
          const extra = byLocale[locale].filter((key) => !byLocale.lv.includes(key));
          mismatches.push(`${locale}/${file} missing=${missing.join(",") || "-"} extra=${extra.join(",") || "-"}`);
        }
      }
    }
    expect(mismatches).toEqual([]);
  });

  it("keeps ICU {placeholder} names aligned with Latvian in en, de and ru", () => {
    const mismatches: string[] = [];
    for (const file of files) {
      const byLocale = Object.fromEntries(
        LOCALES.map((locale) => [
          locale,
          JSON.parse(readFileSync(path.join(ROOT, locale, file), "utf8")) as unknown,
        ]),
      ) as Record<(typeof LOCALES)[number], unknown>;
      for (const dotPath of keyPaths(byLocale.lv)) {
        const lvVal = getAt(byLocale.lv, dotPath);
        if (typeof lvVal !== "string") continue;
        const lvIcu = icuPlaceholders(lvVal).join(",");
        for (const locale of ["en", "de", "ru"] as const) {
          const val = getAt(byLocale[locale], dotPath);
          if (typeof val !== "string") continue;
          const icu = icuPlaceholders(val).join(",");
          if (icu !== lvIcu) mismatches.push(`${file}::${dotPath} lv=${lvIcu || "-"} ${locale}=${icu || "-"}`);
        }
      }
    }
    expect(mismatches).toEqual([]);
  });

  it("allows only known intentional empty strings", () => {
    const unexpected: string[] = [];
    for (const file of files) {
      const byLocale = Object.fromEntries(
        LOCALES.map((locale) => [
          locale,
          JSON.parse(readFileSync(path.join(ROOT, locale, file), "utf8")) as unknown,
        ]),
      ) as Record<(typeof LOCALES)[number], unknown>;
      for (const dotPath of keyPaths(byLocale.lv)) {
        for (const locale of LOCALES) {
          const val = getAt(byLocale[locale], dotPath);
          if (typeof val !== "string" || val !== "") continue;
          const generic = `${file}::${dotPath}`;
          const scoped = `${locale}/${file}::${dotPath}`;
          if (ALLOWED_EMPTY_ALL_LOCALES.has(generic) || ALLOWED_EMPTY_BY_LOCALE.has(scoped)) continue;
          unexpected.push(scoped);
        }
      }
    }
    expect(unexpected).toEqual([]);
  });

  it("does not use unicode dashes in public copy (all locales)", () => {
    const bad: string[] = [];
    for (const locale of LOCALES) {
      for (const file of files) {
        const raw = readFileSync(path.join(ROOT, locale, file), "utf8");
        if (UNICODE_DASH_RE.test(raw)) bad.push(`${locale}/${file}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it("app/[locale] getTranslations() keys exist in messages", () => {
    const allKeys = loadAllMessageKeys();
    const appDir = path.join(process.cwd(), "app", "[locale]");
    const missing: string[] = [];
    for (const { file, namespace, key } of collectAppTranslationRefs(appDir)) {
      const full = `${namespace}.${key}`;
      if (!allKeys.has(full)) missing.push(`${file}: ${full}`);
    }
    expect(missing).toEqual([]);
  });
});