import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

/** Īsā defise — vienīgā atļautā svītra lietotāja tekstos. */
export const UNICODE_DASH_RE = /[\u2012\u2013\u2014\u2015\u2212]/u;

/** Attālums jūdzēs/milēs, nevis „mini” vai „minūtes”. */
export const DISTANCE_MILES_RE =
  /\b(?:jūdz(?:e|es|ēm|ēs)?|miles?)\b|\d[\d\s.,]*\s*mi\b/iu;

export const PROVIN_FORBIDDEN_BRAND_RE = /SIA\s+Ī?RISS|Dzintarzeme/i;

export const IRISS_FORBIDDEN_PROVIN_RE = /\bPROVIN(?:\.LV)?\b/i;

export const IRISS_PROVIN_EXCEPTION_RE =
  /VIN\s*SCAN|PROVIN\s+integr|integrācij\w*\s+ar\s+PROVIN|provin\.lv\//i;

export type TextHygieneViolationType =
  | "unicode_dash"
  | "distance_miles"
  | "provin_cross_brand"
  | "iriss_cross_brand"
  | "b2b_report_ready_provin_lv";

export type TextHygieneViolation = {
  relPath: string;
  line: number;
  type: TextHygieneViolationType;
  excerpt: string;
};

export type TextHygieneAllowEntry = {
  relPath: string;
  line: number;
  type: TextHygieneViolationType;
  comment: string;
};

/**
 * Zināmi esošie pārkāpumi — jauni krīt, produkcijas teksti netiek laboti šajā uzdevumā.
 * Garās svītras testa avotā raksta kā \u2013 / \u2014, nevis burtiski.
 */
export const TEXT_HYGIENE_ALLOWLIST: TextHygieneAllowEntry[] = [
  {
    relPath: "lib/messages/registry-data.ts",
    line: 716,
    type: "provin_cross_brand",
    comment: "IRISS kanāla sludinājuma šablons — paraksts «Dzintarzeme Auto» (nav PROVIN teksts).",
  },
];

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

function listFiles(dir: string, exts: string[]): string[] {
  let entries: { name: string; isDirectory(): boolean }[];
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }
  return entries.flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return listFiles(path, exts);
    return exts.some((e) => entry.name.endsWith(e)) ? [path] : [];
  });
}

function isPdfRelatedPath(relPath: string): boolean {
  const p = relPath.replaceAll("\\", "/");
  if (/\/docs\//.test(p)) return true;
  if (/\/node_modules\//.test(p)) return true;
  if (/\.test\.(ts|tsx)$/.test(p)) return true;
  if (/\/pdf\//i.test(p)) return true;
  if (/\/pdf-/i.test(p)) return true;
  if (/-pdf\./i.test(p)) return true;
  if (p.includes("client-report-html")) return true;
  if (p.includes("client-report-i18n")) return true;
  if (p.startsWith("lib/csdd-") || p.startsWith("lib/carfax-")) return true;
  if (p.startsWith("scripts/")) return true;
  return false;
}

function brandZone(relPath: string): "provin" | "iriss" | "neutral" {
  const p = relPath.replaceAll("\\", "/");
  if (
    /^(components\/iriss-offer-public|components\/iriss-car-share-public|lib\/azvin-|lib\/dzintarzeme-)/.test(
      p,
    )
  ) {
    return "iriss";
  }
  if (p.startsWith("messages/") && /\/iriss\.json$/.test(p)) return "provin";
  return "provin";
}

/** Teksta fragmenti no virknēm / JSX (komentāri izlaisti). */
export function extractUserFacingStringChunks(src: string): { line: number; text: string }[] {
  const chunks: { line: number; text: string }[] = [];
  let i = 0;
  const n = src.length;
  let state: "code" | "s" | "d" | "t" = "code";
  let tmplExprDepth = 0;
  let line = 1;
  let chunkStartLine = 1;
  let buf = "";

  const bump = () => {
    if (src[i] === "\n") line += 1;
    i += 1;
  };

  const flush = () => {
    const t = buf;
    buf = "";
    if (t.length > 0) chunks.push({ line: chunkStartLine, text: t });
  };

  while (i < n) {
    const c = src[i];
    const nxt = i + 1 < n ? src[i + 1] : "";

    if (state === "code") {
      if (c === "/" && nxt === "/") {
        while (i < n && src[i] !== "\n") bump();
        continue;
      }
      if (c === "/" && nxt === "*") {
        i += 2;
        line += 0;
        while (i < n && !(src[i] === "*" && (i + 1 < n ? src[i + 1] : "") === "/")) bump();
        if (i < n) {
          bump();
          bump();
        }
        continue;
      }
      if (c === "'") {
        flush();
        state = "s";
        chunkStartLine = line;
        bump();
        continue;
      }
      if (c === '"') {
        flush();
        state = "d";
        chunkStartLine = line;
        bump();
        continue;
      }
      if (c === "`") {
        flush();
        state = "t";
        chunkStartLine = line;
        bump();
        continue;
      }
      if (tmplExprDepth) {
        if (c === "{") tmplExprDepth += 1;
        else if (c === "}") {
          tmplExprDepth -= 1;
          if (tmplExprDepth === 0) state = "t";
        }
        bump();
        continue;
      }
      bump();
      continue;
    }

    if (c === "\\" && i + 1 < n) {
      buf += src[i + 1];
      bump();
      bump();
      continue;
    }
    if (state === "t" && c === "$" && nxt === "{") {
      flush();
      bump();
      bump();
      state = "code";
      tmplExprDepth = 1;
      continue;
    }
    if ((state === "s" && c === "'") || (state === "d" && c === '"') || (state === "t" && c === "`")) {
      flush();
      state = "code";
      bump();
      continue;
    }
    buf += c;
    bump();
  }
  flush();
  return chunks;
}

function excerptAround(text: string, re: RegExp): string {
  const m = re.exec(text);
  if (!m || m.index == null) return text.slice(0, 80);
  const start = Math.max(0, m.index - 20);
  const end = Math.min(text.length, m.index + m[0].length + 20);
  return text.slice(start, end).replace(/\s+/g, " ").trim();
}

export function scanTextChunk(
  relPath: string,
  line: number,
  text: string,
  zone: "provin" | "iriss" | "neutral",
): TextHygieneViolation[] {
  const hits: TextHygieneViolation[] = [];
  if (UNICODE_DASH_RE.test(text)) {
    hits.push({
      relPath,
      line,
      type: "unicode_dash",
      excerpt: excerptAround(text, UNICODE_DASH_RE),
    });
  }
  if (DISTANCE_MILES_RE.test(text)) {
    hits.push({
      relPath,
      line,
      type: "distance_miles",
      excerpt: excerptAround(text, DISTANCE_MILES_RE),
    });
  }
  if (zone === "provin" && PROVIN_FORBIDDEN_BRAND_RE.test(text)) {
    hits.push({
      relPath,
      line,
      type: "provin_cross_brand",
      excerpt: excerptAround(text, PROVIN_FORBIDDEN_BRAND_RE),
    });
  }
  if (zone === "iriss" && IRISS_FORBIDDEN_PROVIN_RE.test(text)) {
    if (!IRISS_PROVIN_EXCEPTION_RE.test(text)) {
      hits.push({
        relPath,
        line,
        type: "iriss_cross_brand",
        excerpt: excerptAround(text, IRISS_FORBIDDEN_PROVIN_RE),
      });
    }
  }
  return hits;
}

function scanJsonFile(absPath: string, relPath: string): TextHygieneViolation[] {
  const raw = readFileSync(absPath, "utf8");
  const zone = brandZone(relPath);
  const hits: TextHygieneViolation[] = [];
  raw.split("\n").forEach((lineText, idx) => {
    hits.push(...scanTextChunk(relPath, idx + 1, lineText, zone));
  });
  return hits;
}

function scanSourceFile(absPath: string, relPath: string): TextHygieneViolation[] {
  const src = readFileSync(absPath, "utf8");
  const zone = brandZone(relPath);
  const hits: TextHygieneViolation[] = [];
  for (const chunk of extractUserFacingStringChunks(src)) {
    hits.push(...scanTextChunk(relPath, chunk.line, chunk.text, zone));
  }
  return hits;
}

export function collectTextHygieneScanPaths(): string[] {
  const absPaths = new Set<string>();

  const add = (path: string) => {
    if (!statSync(path, { throwIfNoEntry: false })?.isFile()) return;
    const rel = relative(REPO_ROOT, path);
    if (isPdfRelatedPath(rel)) return;
    absPaths.add(path);
  };

  const addDir = (dir: string, exts: string[]) => {
    for (const p of listFiles(join(REPO_ROOT, dir), exts)) add(p);
  };

  addDir("messages", [".json"]);
  addDir("lib/email", [".ts"]);
  addDir("lib/messages", [".ts"]);
  addDir("components/home", [".ts", ".tsx"]);
  addDir("components/b2b", [".ts", ".tsx"]);
  addDir("components/iriss-offer-public", [".ts", ".tsx"]);
  addDir("components/iriss-car-share-public", [".ts", ".tsx"]);
  addDir("app/[locale]", [".tsx"]);

  for (const rel of [
    "lib/home-feature-breakdown.ts",
    "lib/b2b-partner-copy.ts",
    "lib/azvin-hero-copy.ts",
    "lib/azvin-mobile-services.ts",
    "lib/azvin-about-copy.ts",
    "lib/azvin-ui-copy.ts",
    "lib/dzintarzeme-pasutijums-terms-content.ts",
    "lib/notify.ts",
    "lib/client-link.ts",
    "lib/manual-order-payment.ts",
    "lib/generate-invoice-html.ts",
    "lib/blog/posts/mobile-de-scam-48000.ts",
  ]) {
    add(join(REPO_ROOT, rel));
  }

  return [...absPaths].map((p) => relative(REPO_ROOT, p)).sort();
}

export function scanTextHygieneFiles(paths?: string[]): TextHygieneViolation[] {
  const relPaths = paths ?? collectTextHygieneScanPaths();
  const all: TextHygieneViolation[] = [];
  for (const relPath of relPaths) {
    if (isPdfRelatedPath(relPath)) continue;
    const abs = join(REPO_ROOT, relPath);
    const fileHits = relPath.endsWith(".json")
      ? scanJsonFile(abs, relPath)
      : scanSourceFile(abs, relPath);
    all.push(...fileHits);
  }
  return all;
}

export function isAllowlistedViolation(
  v: TextHygieneViolation,
  allowlist: readonly TextHygieneAllowEntry[] = TEXT_HYGIENE_ALLOWLIST,
): boolean {
  return allowlist.some(
    (a) => a.relPath === v.relPath && a.line === v.line && a.type === v.type,
  );
}

export function filterUnallowlistedViolations(
  violations: TextHygieneViolation[],
  allowlist: readonly TextHygieneAllowEntry[] = TEXT_HYGIENE_ALLOWLIST,
): TextHygieneViolation[] {
  return violations.filter((v) => !isAllowlistedViolation(v, allowlist));
}