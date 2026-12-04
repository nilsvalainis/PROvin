import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";

export type SecretLeakPriority = "P1" | "P2";

export type SecretLeakRule =
  | "client-boundary"
  | "next-public-name"
  | "missing-server-only"
  | "next-config-env"
  | "api-or-page-env-in-output";

export type SecretLeakFinding = {
  /** Stabils atslēga known-debt salīdzināšanai. */
  id: string;
  rule: SecretLeakRule;
  priority: SecretLeakPriority;
  file: string;
  detail: string;
};

/** Apzināti publiski NEXT_PUBLIC nosaukumi ar *_KEY (captcha, Maps u.c.). */
export const NEXT_PUBLIC_NAME_ALLOWLIST: Readonly<Record<string, string>> = {
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: "Cloudflare Turnstile site key ir public pēc dizaina",
  NEXT_PUBLIC_GOOGLE_MAPS_API_KEY: "Google Maps JS API atslēga paredzēta pārlūkam (HTTP referrer ierobežojumi)",
};

const SCAN_DIRS = ["app", "components", "lib"] as const;
const SOURCE_EXT = /\.(ts|tsx|mjs)$/;

const SAFE_ENV_NAMES = new Set([
  "NODE_ENV",
  "VERCEL",
  "VERCEL_ENV",
  "VERCEL_URL",
  "VERCEL_REGION",
  "CI",
  "TZ",
  "PORT",
  "HOSTNAME",
]);

const SECRET_ENV_RE =
  /^(?:STRIPE_(?:SECRET|WEBHOOK)_|.+_(?:SECRET|API_KEY|TOKEN|PASSWORD)|DROPBOX_|CRON_SECRET|BLOB_READ_WRITE_TOKEN|DATABASE_URL|UPSTASH_|REDIS_.*TOKEN|ADMIN_(?:SECRET|PASSWORD)|ANTHROPIC_|GEMINI_API_KEY|GROQ_API_KEY|APIFY_TOKEN|TELEGRAM_BOT_TOKEN|LISTING_HISTORY_RELAY_TOKEN|IRISS_.*TOKEN|.*_RELAY_TOKEN|.*_CRON_SECRET)/;

export function isSecretEnvName(name: string): boolean {
  if (SAFE_ENV_NAMES.has(name)) return false;
  if (name.startsWith("NEXT_PUBLIC_")) return false;
  if (/^(npm_|VITEST_|TEST_)/.test(name)) return false;
  return SECRET_ENV_RE.test(name);
}

function relPosix(root: string, abs: string): string {
  return relative(root, abs).split("\\").join("/");
}

function walkSourceFiles(root: string, dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === ".next" || name === "__fixtures__" || name.startsWith(".")) continue;
    const abs = join(dir, name);
    if (!statSync(abs).isDirectory()) {
      if (SOURCE_EXT.test(name) && !/\.test\.(ts|tsx)$/.test(name) && !/\.integration\.test\.(ts|tsx)$/.test(name)) {
        out.push(abs);
      }
      continue;
    }
    walkSourceFiles(root, abs, out);
  }
  return out;
}

function readSource(abs: string): string {
  return readFileSync(abs, "utf8");
}

function hasUseClientDirective(src: string): boolean {
  const head = src.slice(0, 2048);
  return /^\s*["']use client["']\s*;?/m.test(head);
}

function stripCommentsAndStringsLite(src: string): string {
  let out = "";
  let i = 0;
  const n = src.length;
  let state: "code" | "s" | "d" | "t" | "line" | "block" = "code";
  while (i < n) {
    const ch = src[i];
    const next = src[i + 1];
    if (state === "line") {
      if (ch === "\n") state = "code";
      i += 1;
      continue;
    }
    if (state === "block") {
      if (ch === "*" && next === "/") {
        state = "code";
        i += 2;
        continue;
      }
      i += 1;
      continue;
    }
    if (state === "s") {
      if (ch === "\\") {
        i += 2;
        continue;
      }
      if (ch === "'") {
        state = "code";
        i += 1;
        continue;
      }
      i += 1;
      continue;
    }
    if (state === "d") {
      if (ch === "\\") {
        i += 2;
        continue;
      }
      if (ch === '"') {
        state = "code";
        i += 1;
        continue;
      }
      i += 1;
      continue;
    }
    if (state === "t") {
      if (ch === "`" && src[i - 1] !== "\\") {
        if (tmplDepth(src, i) === 0) state = "code";
        i += 1;
        continue;
      }
      i += 1;
      continue;
    }
    if (ch === "/" && next === "/") {
      state = "line";
      i += 2;
      continue;
    }
    if (ch === "/" && next === "*") {
      state = "block";
      i += 2;
      continue;
    }
    if (ch === "'") {
      state = "s";
      i += 1;
      continue;
    }
    if (ch === '"') {
      state = "d";
      i += 1;
      continue;
    }
    if (ch === "`") {
      state = "t";
      i += 1;
      continue;
    }
    out += ch;
    i += 1;
  }
  return out;
}

function tmplDepth(src: string, i: number): number {
  let depth = 0;
  for (let j = 0; j < i; j += 1) {
    if (src[j] === "`") depth += 1;
  }
  return depth;
}

const DYNAMIC_IMPORT_RE = /import\s*\(\s*["']([^"']+)["']\s*\)/g;

/** Tikai vērtību importi (ne `import type` un ne `export type … from`). */
function valueImportSpecifiers(src: string): string[] {
  const specs: string[] = [];
  const add = (spec: string) => {
    if (spec) specs.push(spec);
  };

  for (const rawLine of src.split("\n")) {
    const line = rawLine.trim();
    if (!line.startsWith("import") && !line.startsWith("export")) continue;
    if (/^import\s+type\s+/.test(line)) continue;
    if (/^export\s+type\s+/.test(line)) continue;

    const from = /from\s+["']([^"']+)["']/.exec(line);
    if (from && !/^export\s+type\s+/.test(line)) {
      const clause = line.replace(/from\s+["'][^"']+["'].*/, "");
      if (/^import\s+type\s+/.test(clause)) continue;
      if (/^export\s+type\s+/.test(clause)) continue;
      const brace = /\{([^}]*)\}/.exec(clause);
      if (brace) {
        const inner = brace[1];
        const parts = inner.split(",");
        const hasValue = parts.some((p) => !/^\s*type\s+/.test(p.trim()));
        if (!hasValue) continue;
      }
      add(from[1]);
      continue;
    }

    const side = /^import\s+["']([^"']+)["']/.exec(line);
    if (side) add(side[1]);
  }

  DYNAMIC_IMPORT_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = DYNAMIC_IMPORT_RE.exec(src))) add(m[1]);

  return specs;
}

function resolveLocalModule(repoRoot: string, fromFile: string, spec: string): string | null {
  if (spec.startsWith("node:")) return null;
  if (!spec.startsWith(".") && !spec.startsWith("@/")) return null;
  const base = spec.startsWith("@/")
    ? join(repoRoot, spec.slice(2))
    : resolve(dirname(fromFile), spec);
  const candidates = [
    base,
    `${base}.ts`,
    `${base}.tsx`,
    `${base}.mjs`,
    join(base, "index.ts"),
    join(base, "index.tsx"),
  ];
  for (const c of candidates) {
    if (existsSync(c) && statSync(c).isFile()) return c;
  }
  return null;
}

function moduleRisks(repoRoot: string, absFile: string, src: string): string[] {
  const risks: string[] = [];
  const rel = relPosix(repoRoot, absFile);
  const code = stripCommentsAndStringsLite(src);

  if (/import\s+["']server-only["']/.test(src)) {
    risks.push("server-only");
  }
  if (/from\s+["']node:fs|from\s+["']fs["']|require\s*\(\s*["']node:fs|require\s*\(\s*["']fs["']/.test(code)) {
    risks.push("node:fs");
  }
  if (/from\s+["']node:crypto|from\s+["']crypto["']/.test(code)) {
    risks.push("node:crypto");
  }

  const envRe = /process\.env\.([A-Z0-9_]+)/g;
  let m: RegExpExecArray | null;
  while ((m = envRe.exec(code))) {
    const name = m[1];
    if (isSecretEnvName(name)) risks.push(`env:${name}`);
  }
  return [...new Set(risks)].map((r) => `${rel} → ${r}`);
}

function findingId(rule: SecretLeakRule, file: string, detail: string): string {
  return `${rule}|${file}|${detail}`;
}

function pushFinding(
  out: SecretLeakFinding[],
  rule: SecretLeakRule,
  priority: SecretLeakPriority,
  file: string,
  detail: string,
): void {
  const id = findingId(rule, file, detail);
  if (out.some((f) => f.id === id)) return;
  out.push({ id, rule, priority, file, detail });
}

function scanClientBoundary(repoRoot: string, allFiles: string[]): SecretLeakFinding[] {
  const findings: SecretLeakFinding[] = [];
  const moduleRiskCache = new Map<string, string[]>();

  function risksFor(abs: string): string[] {
    const cached = moduleRiskCache.get(abs);
    if (cached) return cached;
    const src = readSource(abs);
    const risks = moduleRisks(repoRoot, abs, src);
    moduleRiskCache.set(abs, risks);
    return risks;
  }

  const clientRoots = allFiles.filter((f) => hasUseClientDirective(readSource(f)));

  for (const root of clientRoots) {
    const clientRel = relPosix(repoRoot, root);
    const queue: { abs: string; chain: string[] }[] = [{ abs: root, chain: [clientRel] }];
    const visited = new Set<string>();

    while (queue.length) {
      const { abs, chain } = queue.shift()!;
      if (visited.has(abs)) continue;
      visited.add(abs);

      const rel = relPosix(repoRoot, abs);
      const risks = risksFor(abs);
      if (risks.length && abs === root) {
        for (const risk of risks) {
          if (risk.includes("env:") && risk.includes("NEXT_PUBLIC_")) continue;
          pushFinding(findings, "client-boundary", "P1", clientRel, `klienta fails pats: ${risk}`);
        }
      }
      if (risks.length && abs !== root) {
        for (const risk of risks) {
          const priority: SecretLeakPriority =
            risk.includes("env:") || risk.includes("server-only") ? "P1" : "P1";
          pushFinding(
            findings,
            "client-boundary",
            priority,
            clientRel,
            `imports ${rel}: ${risk} (ķēde: ${chain.join(" → ")})`,
          );
        }
      }

      const specs = valueImportSpecifiers(readSource(abs));
      for (const spec of specs) {
        const target = resolveLocalModule(repoRoot, abs, spec);
        if (!target || visited.has(target)) continue;
        queue.push({ abs: target, chain: [...chain, relPosix(repoRoot, target)] });
      }
    }
  }
  return findings;
}

function scanNextPublicNames(repoRoot: string, allFiles: string[]): SecretLeakFinding[] {
  const findings: SecretLeakFinding[] = [];
  const envExample = join(repoRoot, ".env.example");
  const sources = [...allFiles];
  if (existsSync(envExample)) sources.push(envExample);

  const nameRe = /NEXT_PUBLIC_[A-Z0-9_]+/g;
  for (const abs of sources) {
    const rel = relPosix(repoRoot, abs);
    const src = readSource(abs);
    const code = stripCommentsAndStringsLite(src);
    const names = new Set<string>();
    let m: RegExpExecArray | null;
    nameRe.lastIndex = 0;
    while ((m = nameRe.exec(code))) names.add(m[0]);

    for (const name of names) {
      if (NEXT_PUBLIC_NAME_ALLOWLIST[name]) continue;
      const upper = name.toUpperCase();
      if (/(SECRET|TOKEN|_KEY)/.test(upper)) {
        pushFinding(
          findings,
          "next-public-name",
          "P1",
          rel,
          `${name} nosaukumā ir SECRET, TOKEN vai KEY (nav allowlist)`,
        );
      }
    }
  }
  return findings;
}

function scanMissingServerOnly(repoRoot: string, allFiles: string[]): SecretLeakFinding[] {
  const findings: SecretLeakFinding[] = [];
  for (const abs of allFiles) {
    const rel = relPosix(repoRoot, abs);
    if (!rel.startsWith("lib/")) continue;
    if (/\/test-[^/]+\.ts$/.test(rel) || rel === "lib/test-setup-no-prod-blob.ts") continue;
    const src = readSource(abs);
    if (hasUseClientDirective(src)) continue;
    if (/import\s+["']server-only["']/.test(src)) continue;
    const code = stripCommentsAndStringsLite(src);
    const envRe = /process\.env\.([A-Z0-9_]+)/g;
    const secrets: string[] = [];
    let m: RegExpExecArray | null;
    while ((m = envRe.exec(code))) {
      if (isSecretEnvName(m[1])) secrets.push(m[1]);
    }
    if (!secrets.length) continue;
    pushFinding(
      findings,
      "missing-server-only",
      "P2",
      rel,
      `lieto noslēpumus (${[...new Set(secrets)].slice(0, 5).join(", ")}${secrets.length > 5 ? ", …" : ""}) bez import "server-only"`,
    );
  }
  return findings;
}

function scanNextConfigEnv(repoRoot: string): SecretLeakFinding[] {
  const findings: SecretLeakFinding[] = [];
  for (const name of ["next.config.ts", "next.config.mjs", "next.config.js"]) {
    const abs = join(repoRoot, name);
    if (!existsSync(abs)) continue;
    const rel = name;
    const src = readSource(abs);
  const blockRe = /(?:env|publicRuntimeConfig)\s*:\s*\{([^}]*)\}/g;
    let m: RegExpExecArray | null;
    while ((m = blockRe.exec(src))) {
      const block = m[1];
      const keyRe = /["']?([A-Z0-9_]+)["']?\s*:/g;
      let k: RegExpExecArray | null;
      while ((k = keyRe.exec(block))) {
        const key = k[1];
        if (isSecretEnvName(key) || (key.startsWith("NEXT_PUBLIC_") && /(SECRET|TOKEN|_KEY)/.test(key))) {
          pushFinding(findings, "next-config-env", "P1", rel, `eksportē vai mapē ${key} caur next.config`);
        }
      }
    }
  }
  return findings;
}

function scanApiOrPageEnvInOutput(repoRoot: string, allFiles: string[]): SecretLeakFinding[] {
  const findings: SecretLeakFinding[] = [];
  const apiFiles = allFiles.filter((f) => relPosix(repoRoot, f).startsWith("app/api/"));
  const pageFiles = allFiles.filter((f) => {
    const rel = relPosix(repoRoot, f);
    return rel.startsWith("app/") && rel.endsWith("/page.tsx");
  });

  const jsonInlineRe = /\.json\s*\(\s*\{[^}]*process\.env\.([A-Z0-9_]+)/;
  const jsonDirectRe = /\.json\s*\(\s*process\.env\.([A-Z0-9_]+)/;
  const pagePropRe = /=\{\s*[^}]*process\.env\.([A-Z0-9_]+)/;

  for (const abs of apiFiles) {
    const rel = relPosix(repoRoot, abs);
    const code = stripCommentsAndStringsLite(readSource(abs));
    for (const re of [jsonInlineRe, jsonDirectRe]) {
      re.lastIndex = 0;
      let m: RegExpExecArray | null;
      while ((m = re.exec(code))) {
        const envName = m[1];
        pushFinding(
          findings,
          "api-or-page-env-in-output",
          isSecretEnvName(envName) ? "P1" : "P2",
          rel,
          `JSON atbilde iekļauj process.env.${envName}`,
        );
      }
    }
  }

  for (const abs of pageFiles) {
    const rel = relPosix(repoRoot, abs);
    const code = stripCommentsAndStringsLite(readSource(abs));
    pagePropRe.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = pagePropRe.exec(code))) {
      const envName = m[1];
      if (envName === "NODE_ENV") continue;
      pushFinding(
        findings,
        "api-or-page-env-in-output",
        isSecretEnvName(envName) ? "P1" : "P2",
        rel,
        `lapas props ar process.env.${envName}`,
      );
    }
  }

  return findings;
}

export type CollectSecretLeakOptions = {
  /** Tikai šīs mapes (repo relatīvi), piem. testa fixtures. */
  scanRoots?: readonly string[];
};

export function collectSecretLeakFindings(
  repoRoot: string,
  options?: CollectSecretLeakOptions,
): SecretLeakFinding[] {
  const roots = options?.scanRoots?.length ? options.scanRoots : SCAN_DIRS;
  const allFiles = roots.flatMap((d) => {
    const dir = join(repoRoot, d);
    return existsSync(dir) ? walkSourceFiles(repoRoot, dir) : [];
  });

  return [
    ...scanClientBoundary(repoRoot, allFiles),
    ...scanNextPublicNames(repoRoot, allFiles),
    ...scanMissingServerOnly(repoRoot, allFiles),
    ...scanNextConfigEnv(repoRoot),
    ...scanApiOrPageEnvInOutput(repoRoot, allFiles),
  ].sort((a, b) => a.id.localeCompare(b.id));
}

export function partitionFindings(
  findings: SecretLeakFinding[],
  knownDebt: readonly SecretLeakFinding[],
): { known: SecretLeakFinding[]; novel: SecretLeakFinding[]; stale: SecretLeakFinding[] } {
  const knownIds = new Set(knownDebt.map((f) => f.id));
  const findingIds = new Set(findings.map((f) => f.id));
  return {
    known: findings.filter((f) => knownIds.has(f.id)),
    novel: findings.filter((f) => !knownIds.has(f.id)),
    stale: knownDebt.filter((f) => !findingIds.has(f.id)),
  };
}