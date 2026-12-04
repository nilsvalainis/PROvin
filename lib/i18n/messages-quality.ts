import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { APP_LOCALES, type AppLocale } from "@/i18n/locales";

export const MESSAGE_ROOT = path.join(process.cwd(), "messages");
export const SOURCE_LOCALE: AppLocale = "lv";
export const TARGET_LOCALES = APP_LOCALES.filter((l) => l !== SOURCE_LOCALE);

const LV_LETTERS = /[āčēģīķļņšūžĀČĒĢĪĶĻŅŠŪŽ]/;

export type MessageIssuePriority = "P1" | "P2";

export type MessageQualityIssue = {
  id: string;
  priority: MessageIssuePriority;
  locale: AppLocale | "code";
  file: string;
  key: string;
  kind:
    | "missing_key"
    | "extra_key"
    | "empty_value"
    | "placeholder_mismatch"
    | "lv_residue"
    | "missing_translation_key";
  detail?: string;
};

export function listMessageFiles(): string[] {
  return readdirSync(path.join(MESSAGE_ROOT, SOURCE_LOCALE))
    .filter((name) => name.endsWith(".json"))
    .sort();
}

export function readLocaleFile(locale: AppLocale, file: string): unknown {
  return JSON.parse(readFileSync(path.join(MESSAGE_ROOT, locale, file), "utf8")) as unknown;
}

/** Visi ceļi līdz skalārai vērtībai (masīvu indeksi iekļauti). */
export function leafPaths(value: unknown, prefix = ""): string[] {
  if (Array.isArray(value)) {
    return value.flatMap((item, index) => leafPaths(item, `${prefix}[${index}]`));
  }
  if (value && typeof value === "object") {
    return Object.entries(value as Record<string, unknown>).flatMap(([key, child]) =>
      leafPaths(child, prefix ? `${prefix}.${key}` : key),
    );
  }
  return [prefix];
}

export function leafEntries(value: unknown, prefix = ""): Array<[string, unknown]> {
  if (Array.isArray(value)) {
    return value.flatMap((item, index) => leafEntries(item, `${prefix}[${index}]`));
  }
  if (value && typeof value === "object") {
    return Object.entries(value as Record<string, unknown>).flatMap(([key, child]) =>
      leafEntries(child, prefix ? `${prefix}.${key}` : key),
    );
  }
  return [[prefix, value]];
}

/** Vienkāršie `{name}` un ICU `{count, plural, ...}` mainīgie. */
export function messageVariables(text: string): string[] {
  const names = new Set<string>();
  for (const match of text.matchAll(/\{([a-zA-Z0-9_]+)(?:\}|[,\s])/g)) {
    names.add(match[1]!);
  }
  return [...names].sort();
}

function issueId(parts: {
  kind: MessageQualityIssue["kind"];
  locale: string;
  file: string;
  key: string;
}): string {
  return `${parts.kind}|${parts.locale}|${parts.file}|${parts.key}`;
}

export function scanKeyParity(files = listMessageFiles()): MessageQualityIssue[] {
  const issues: MessageQualityIssue[] = [];
  for (const file of files) {
    const lvPaths = leafPaths(readLocaleFile(SOURCE_LOCALE, file)).sort();
    for (const locale of TARGET_LOCALES) {
      const localePaths = leafPaths(readLocaleFile(locale, file)).sort();
      for (const key of lvPaths.filter((k) => !localePaths.includes(k))) {
        issues.push({
          id: issueId({ kind: "missing_key", locale, file, key }),
          priority: "P1",
          locale,
          file,
          key,
          kind: "missing_key",
        });
      }
      for (const key of localePaths.filter((k) => !lvPaths.includes(k))) {
        issues.push({
          id: issueId({ kind: "extra_key", locale, file, key }),
          priority: "P2",
          locale,
          file,
          key,
          kind: "extra_key",
        });
      }
    }
  }
  return issues;
}

export function scanLeafQuality(files = listMessageFiles()): MessageQualityIssue[] {
  const issues: MessageQualityIssue[] = [];
  for (const file of files) {
    const lvMap = new Map(leafEntries(readLocaleFile(SOURCE_LOCALE, file)));
    for (const locale of TARGET_LOCALES) {
      const localeMap = new Map(leafEntries(readLocaleFile(locale, file)));
      for (const [key, raw] of localeMap) {
        const lvRaw = lvMap.get(key);
        if (typeof raw !== "string" || typeof lvRaw !== "string") continue;

        if (raw.trim() === "" && lvRaw.trim() !== "") {
          issues.push({
            id: issueId({ kind: "empty_value", locale, file, key }),
            priority: "P1",
            locale,
            file,
            key,
            kind: "empty_value",
            detail: `lv: ${lvRaw.slice(0, 80)}`,
          });
        }

        const lvVars = messageVariables(lvRaw);
        const localeVars = messageVariables(raw);
        if (lvVars.join(",") !== localeVars.join(",")) {
          issues.push({
            id: issueId({ kind: "placeholder_mismatch", locale, file, key }),
            priority: "P1",
            locale,
            file,
            key,
            kind: "placeholder_mismatch",
            detail: `lv=[${lvVars.join(", ")}] ${locale}=[${localeVars.join(", ")}]`,
          });
        }

        if (raw === lvRaw && LV_LETTERS.test(lvRaw)) {
          issues.push({
            id: issueId({ kind: "lv_residue", locale, file, key }),
            priority: "P2",
            locale,
            file,
            key,
            kind: "lv_residue",
          });
        }
      }
    }
  }
  return issues;
}

function walkSourceFiles(root: string, out: string[] = []): string[] {
  for (const name of readdirSync(root)) {
    if (name === "node_modules" || name.startsWith(".")) continue;
    const full = path.join(root, name);
    if (statSync(full).isDirectory()) {
      if (name === "admin") continue;
      walkSourceFiles(full, out);
    } else if (/\.(tsx|ts)$/.test(name) && !/\.test\.(tsx|ts)$/.test(name)) {
      out.push(full);
    }
  }
  return out;
}

function resolveNamespaceKeys(tree: unknown, namespace: string): Set<string> | null {
  const parts = namespace.split(".");
  let node: unknown = tree;
  for (const part of parts) {
    if (!node || typeof node !== "object" || Array.isArray(node)) return null;
    node = (node as Record<string, unknown>)[part];
  }
  if (node === undefined || node === null) return null;
  return new Set(leafPaths(node));
}

function buildLvMessageTree(files = listMessageFiles()): Record<string, unknown> {
  const tree: Record<string, unknown> = {};
  for (const file of files) {
    const json = readLocaleFile(SOURCE_LOCALE, file) as Record<string, unknown>;
    for (const [ns, value] of Object.entries(json)) {
      tree[ns] = value;
    }
  }
  return tree;
}

const BIND_USE_TRANSLATIONS =
  /const\s+(\w+)\s*=\s*(?:await\s+)?useTranslations\(\s*["'`]([^"'`]+)["'`]\s*\)/g;
const BIND_GET_TRANSLATIONS =
  /const\s+(\w+)\s*=\s*await\s+getTranslations\(\s*(?:\{[^}]*namespace:\s*["'`]([^"'`]+)["'`][^}]*\}|["'`]([^"'`]+)["'`])\s*\)/g;

type TranslatorBinding = { varName: string; namespace: string; start: number; end: number };

function collectTranslatorBindings(src: string): TranslatorBinding[] {
  const hits: Array<{ varName: string; namespace: string; start: number }> = [];
  for (const match of src.matchAll(BIND_USE_TRANSLATIONS)) {
    hits.push({ varName: match[1]!, namespace: match[2]!, start: match.index ?? 0 });
  }
  for (const match of src.matchAll(BIND_GET_TRANSLATIONS)) {
    const ns = match[2] ?? match[3];
    if (ns) hits.push({ varName: match[1]!, namespace: ns, start: match.index ?? 0 });
  }
  hits.sort((a, b) => a.start - b.start);
  return hits.map((hit, index) => ({
    ...hit,
    end: hits[index + 1]?.start ?? src.length,
  }));
}

function keysUsedByTranslator(src: string, varName: string, start: number, end: number): string[] {
  const slice = src.slice(start, end);
  const re = new RegExp(`\\b${varName}\\(\\s*["'\`]([^"'\`$]+)["'\`]`, "g");
  return [...slice.matchAll(re)].map((m) => m[1]!);
}

const SKIP_CODE_SCAN = /admin-ai-prompts|client-report|csdd-ta-defects-i18n|dealer-vehicle-value-i18n/;

export function scanCodeTranslationKeys(repoRoot = process.cwd()): MessageQualityIssue[] {
  const tree = buildLvMessageTree();
  const issues: MessageQualityIssue[] = [];
  const dirs = ["app", "components"].map((d) => path.join(repoRoot, d));

  for (const dir of dirs) {
    for (const file of walkSourceFiles(dir)) {
      const rel = path.relative(repoRoot, file);
      if (rel.includes(`${path.sep}admin${path.sep}`)) continue;
      if (SKIP_CODE_SCAN.test(rel)) continue;
      const src = readFileSync(file, "utf8");
      const bindings = collectTranslatorBindings(src);
      if (!bindings.length) continue;

      for (const { varName, namespace: ns, start, end } of bindings) {
        const allowed = resolveNamespaceKeys(tree, ns);
        if (!allowed) {
          issues.push({
            id: issueId({ kind: "missing_translation_key", locale: "code", file: rel, key: `namespace:${ns}` }),
            priority: "P1",
            locale: "code",
            file: rel,
            key: `namespace:${ns}`,
            kind: "missing_translation_key",
            detail: "nav messages/lv",
          });
          continue;
        }
        for (const key of keysUsedByTranslator(src, varName, start, end)) {
          if (!allowed.has(key)) {
            issues.push({
              id: issueId({
                kind: "missing_translation_key",
                locale: "code",
                file: rel,
                key: `${ns}.${key}`,
              }),
              priority: "P1",
              locale: "code",
              file: rel,
              key: `${ns}.${key}`,
              kind: "missing_translation_key",
            });
          }
        }
      }
    }
  }
  return issues;
}

export function scanUnusedMessageKeys(
  repoRoot = process.cwd(),
  files = listMessageFiles(),
): Array<{ namespace: string; key: string }> {
  const tree = buildLvMessageTree(files);
  const used = new Set<string>();
  const dirs = ["app", "components"].map((d) => path.join(repoRoot, d));

  for (const dir of dirs) {
    for (const file of walkSourceFiles(dir)) {
      const rel = path.relative(repoRoot, file);
      if (rel.includes(`${path.sep}admin${path.sep}`)) continue;
      const src = readFileSync(file, "utf8");
      for (const { varName, namespace: ns, start, end } of collectTranslatorBindings(src)) {
        for (const key of keysUsedByTranslator(src, varName, start, end)) {
          used.add(`${ns}.${key}`);
        }
      }
    }
  }

  const unused: Array<{ namespace: string; key: string }> = [];
  for (const [ns, value] of Object.entries(tree)) {
    for (const key of leafPaths(value)) {
      const full = `${ns}.${key}`;
      if (!used.has(full)) unused.push({ namespace: ns, key });
    }
  }
  unused.sort((a, b) => a.namespace.localeCompare(b.namespace) || a.key.localeCompare(b.key));
  return unused;
}

export function scanAllMessageQuality(): MessageQualityIssue[] {
  const files = listMessageFiles();
  const parity = scanKeyParity(files);
  const leaf = scanLeafQuality(files);
  const code = scanCodeTranslationKeys();
  const byId = new Map<string, MessageQualityIssue>();
  for (const issue of [...parity, ...leaf, ...code]) {
    byId.set(issue.id, issue);
  }
  return [...byId.values()].sort((a, b) => a.id.localeCompare(b.id));
}

export function groupIssuesByLocale(issues: MessageQualityIssue[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const issue of issues) {
    counts[issue.locale] = (counts[issue.locale] ?? 0) + 1;
  }
  return counts;
}