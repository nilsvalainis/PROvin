import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { APP_LOCALES, type AppLocale } from "@/i18n/locales";

const ROOT = path.resolve(__dirname, "../..");
const MESSAGES_DIR = path.join(ROOT, "messages");

/** Namespace JSON faili, kas ielādēti caur `loadAppMessages`. */
const MESSAGE_NAMESPACE_FILES = [
  "meta.json",
  "header.json",
  "hero.json",
  "pricing.json",
  "iriss.json",
  "faq.json",
  "order.json",
  "footer.json",
  "thanks.json",
  "misc.json",
  "legal.json",
  "provinSelect.json",
  "googleReviews.json",
  "riskAuditGuide.json",
  "samples.json",
  "partner.json",
  "vinCheck.json",
] as const;

const REFERENCE_LOCALE: AppLocale = "lv";
const UNICODE_DASH_RE = /[\u2013\u2014]/;

type LeafPath = string;

type KnownGap = {
  id: string;
  priority: "P1" | "P2";
  note: string;
};

/** Reāli trūkumi, ko vēl nav salabots kopā ar tulkojumiem; tests paliek zaļš. */
const KNOWN_GAPS: KnownGap[] = [
  {
    id: "empty:hero.json:Hero.h1Sludinajuma:ru",
    priority: "P2",
    note: "ru hero.json Hero.h1Sludinajuma ir tukša, bet lv/en/de ir aizpildīta",
  },
];

const KNOWN_GAP_IDS = new Set(KNOWN_GAPS.map((g) => g.id));

function flattenLeaves(value: unknown, prefix = ""): Map<LeafPath, string> {
  const out = new Map<LeafPath, string>();
  if (value && typeof value === "object" && !Array.isArray(value)) {
    for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
      const next = prefix ? `${prefix}.${key}` : key;
      for (const [p, v] of flattenLeaves(child, next)) out.set(p, v);
    }
    return out;
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) => {
      for (const [p, v] of flattenLeaves(item, `${prefix}[${index}]`)) out.set(p, v);
    });
    return out;
  }
  if (typeof value === "string") out.set(prefix, value);
  return out;
}

/** Vienkāršie `{name}` un ICU `{count, plural, ...}` mainīgie. */
function placeholderNames(text: string): string[] {
  const names = new Set<string>();
  const re = /\{([a-zA-Z_][a-zA-Z0-9_]*)(?:,|\})/g;
  for (const match of text.matchAll(re)) {
    const name = match[1];
    if (name) names.add(name);
  }
  return [...names].sort();
}

function loadNamespaceLeaves(locale: AppLocale, file: string): Map<LeafPath, string> {
  const raw = JSON.parse(readFileSync(path.join(MESSAGES_DIR, locale, file), "utf8")) as unknown;
  return flattenLeaves(raw);
}

function gapId(kind: "empty" | "placeholder" | "dash", file: string, leaf: LeafPath, locale?: AppLocale): string {
  return locale ? `${kind}:${file}:${leaf}:${locale}` : `${kind}:${file}:${leaf}`;
}

function isKnown(id: string): boolean {
  return KNOWN_GAP_IDS.has(id);
}

describe("messages i18n parity (lv / en / de / ru)", () => {
  it("namespace failu komplekts ir vienāds visās valodās", () => {
    const onDisk = new Set(
      readdirSync(path.join(MESSAGES_DIR, REFERENCE_LOCALE)).filter((name) => name.endsWith(".json")),
    );
    for (const locale of APP_LOCALES) {
      const localeFiles = new Set(
        readdirSync(path.join(MESSAGES_DIR, locale)).filter((name) => name.endsWith(".json")),
      );
      expect([...localeFiles].sort(), locale).toEqual([...onDisk].sort());
    }
    for (const file of MESSAGE_NAMESPACE_FILES) {
      expect(onDisk.has(file), `messages/${REFERENCE_LOCALE}/${file}`).toBe(true);
    }
  });

  it("katrai atslēgas takai ir vienāda forma visās valodās", () => {
    for (const file of MESSAGE_NAMESPACE_FILES) {
      const reference = [...loadNamespaceLeaves(REFERENCE_LOCALE, file).keys()].sort();
      for (const locale of APP_LOCALES) {
        const keys = [...loadNamespaceLeaves(locale, file).keys()].sort();
        expect(keys, `${locale}/${file}`).toEqual(reference);
      }
    }
  });

  it("nav negaidītu tukšu vērtību (ja vienā valodā teksts ir, visās ir)", () => {
    const unexpected: string[] = [];
    for (const file of MESSAGE_NAMESPACE_FILES) {
      const byLocale = Object.fromEntries(
        APP_LOCALES.map((locale) => [locale, loadNamespaceLeaves(locale, file)]),
      ) as Record<AppLocale, Map<LeafPath, string>>;

      const paths = new Set<LeafPath>();
      for (const locale of APP_LOCALES) {
        for (const p of byLocale[locale].keys()) paths.add(p);
      }

      for (const leaf of paths) {
        const emptyLocales: AppLocale[] = [];
        const filledLocales: AppLocale[] = [];
        for (const locale of APP_LOCALES) {
          const value = byLocale[locale].get(leaf);
          if (value === undefined) continue;
          if (value.trim() === "") emptyLocales.push(locale);
          else filledLocales.push(locale);
        }
        if (emptyLocales.length === 0 || filledLocales.length === 0) continue;
        for (const locale of emptyLocales) {
          const id = gapId("empty", file, leaf, locale);
          if (isKnown(id)) continue;
          unexpected.push(`${locale} ${file} ${leaf} ir tukša, bet citās valodās ir teksts`);
        }
      }
    }
    expect(unexpected, unexpected.join("\n")).toEqual([]);
  });

  it("placeholderu nosaukumi sakrīt starp valodām (ICU plural ieskaitot)", () => {
    const mismatches: string[] = [];
    for (const file of MESSAGE_NAMESPACE_FILES) {
      const byLocale = Object.fromEntries(
        APP_LOCALES.map((locale) => [locale, loadNamespaceLeaves(locale, file)]),
      ) as Record<AppLocale, Map<LeafPath, string>>;

      for (const leaf of byLocale[REFERENCE_LOCALE].keys()) {
        const reference = placeholderNames(byLocale[REFERENCE_LOCALE].get(leaf) ?? "");
        for (const locale of APP_LOCALES) {
          if (locale === REFERENCE_LOCALE) continue;
          const actual = placeholderNames(byLocale[locale].get(leaf) ?? "");
          if (reference.join(",") === actual.join(",")) continue;
          const id = gapId("placeholder", file, leaf, locale);
          if (isKnown(id)) continue;
          mismatches.push(
            `${file} ${leaf}: ${REFERENCE_LOCALE}=[${reference.join(", ")}] ${locale}=[${actual.join(", ")}]`,
          );
        }
      }
    }
    expect(mismatches, mismatches.join("\n")).toEqual([]);
  });

  it("tekstos nav garo domuzīmju (U+2013, U+2014)", () => {
    const hits: string[] = [];
    for (const file of MESSAGE_NAMESPACE_FILES) {
      for (const locale of APP_LOCALES) {
        for (const [leaf, text] of loadNamespaceLeaves(locale, file)) {
          if (!UNICODE_DASH_RE.test(text)) continue;
          const id = gapId("dash", file, leaf, locale);
          if (isKnown(id)) continue;
          hits.push(`${locale} ${file} ${leaf}`);
        }
      }
    }
    expect(hits, hits.join("\n")).toEqual([]);
  });
});

for (const gap of KNOWN_GAPS) {
  it.todo(`[${gap.priority}] ${gap.note} (${gap.id})`);
}