import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

/** Zināmais parāds (it.todo testos + docs); atjaunini kopā ar jauniem P1/P2 atklājumiem. */
export const CI_SUPPLY_CHAIN_KNOWN_DEBT_COUNT = 7;

export type SupplyChainSeverity = "P1" | "P2";

export type WorkflowAuditIssue = {
  severity: SupplyChainSeverity;
  code: string;
  file: string;
  detail: string;
};

export type ActionUseRef = {
  line: number;
  action: string;
  ref: string;
  pinnedToSha: boolean;
};

export type RepoHygieneHit = {
  path: string;
  kind:
    | "env_file"
    | "pem_key"
    | "private_key_block"
    | "stripe_live_key_pattern"
    | "committed_secret_like";
};

const WORKFLOWS_DIR = ".github/workflows";

const GITIGNORE_REQUIRED_SNIPPETS = [".env", "*.pem", ".env*", "tmp/", ".data/"];

/** Vienkāršs rindu skenējums bez YAML parsera (bez jaunām atkarībām). */
export function extractWorkflowActionUses(content: string): ActionUseRef[] {
  const out: ActionUseRef[] = [];
  const lines = content.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^\s*-\s*uses:\s*([^\s#]+)/);
    if (!m) continue;
    const full = m[1].trim();
    const at = full.lastIndexOf("@");
    if (at <= 0) continue;
    const action = full.slice(0, at);
    const ref = full.slice(at + 1);
    const pinnedToSha = /^[0-9a-f]{40}$/i.test(ref);
    out.push({ line: i + 1, action, ref, pinnedToSha });
  }
  return out;
}

export function workflowUsesRiskyTriggers(content: string): string[] {
  const risks: string[] = [];
  if (/^\s*pull_request_target\s*:/m.test(content)) risks.push("pull_request_target");
  if (/^\s*workflow_run\s*:/m.test(content)) risks.push("workflow_run");
  return risks;
}

/** `run:` blokos tiešs `${{ github.event.` var ievadīt komandas (script injection). */
export function workflowRunBlocksReferenceGithubEvent(content: string): number[] {
  const lines = content.split(/\r?\n/);
  const bad: number[] = [];
  let inRun = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^\s*-\s*run:\s*/.test(line)) {
      inRun = true;
      if (/\$\{\{\s*github\.event\./.test(line)) bad.push(i + 1);
      continue;
    }
    if (inRun) {
      if (/^\s*-\s+\S/.test(line) && !/^\s*-\s*run:/.test(line)) inRun = false;
      else if (/^\S/.test(line) && !/^\s/.test(line)) inRun = false;
      else if (/\$\{\{\s*github\.event\./.test(line)) bad.push(i + 1);
    }
  }
  return bad;
}

export function parseWorkflowPermissionsBlock(content: string): Record<string, string> | null {
  const lines = content.split(/\r?\n/);
  let i = lines.findIndex((l) => /^\s*permissions\s*:/.test(l));
  if (i < 0) return null;
  const perms: Record<string, string> = {};
  for (i += 1; i < lines.length; i++) {
    const line = lines[i];
    if (/^\S/.test(line)) break;
    if (!/^\s+\S/.test(line)) break;
    const kv = line.match(/^\s+([a-zA-Z_-]+):\s*(\S+)/);
    if (kv) perms[kv[1]] = kv[2];
  }
  return Object.keys(perms).length ? perms : {};
}

export function workflowReferencesSecrets(content: string): boolean {
  return /\$\{\{\s*secrets\./.test(content);
}

export function auditWorkflowFile(relPath: string, content: string): WorkflowAuditIssue[] {
  const issues: WorkflowAuditIssue[] = [];
  const file = relPath.replace(/\\/g, "/");

  for (const trigger of workflowUsesRiskyTriggers(content)) {
    issues.push({
      severity: "P1",
      code: "risky_trigger",
      file,
      detail: `Workflow izmanto \`${trigger}\` (fork PR / neticams kods).`,
    });
  }

  if (workflowReferencesSecrets(content)) {
    issues.push({
      severity: "P1",
      code: "secrets_in_workflow",
      file,
      detail: "Workflow atsaucas uz `secrets.*` (pārbaudi fork PR pieejamību).",
    });
  }

  const eventLines = workflowRunBlocksReferenceGithubEvent(content);
  if (eventLines.length) {
    issues.push({
      severity: "P1",
      code: "github_event_in_run",
      file,
      detail: `run blokā \${{ github.event.* }} (rindas: ${eventLines.join(", ")}).`,
    });
  }

  const perms = parseWorkflowPermissionsBlock(content);
  if (!perms) {
    issues.push({
      severity: "P2",
      code: "permissions_implicit",
      file,
      detail: "Nav eksplicīta `permissions` bloka (ieteicams `contents: read`).",
    });
  } else {
    for (const [key, val] of Object.entries(perms)) {
      const v = val.toLowerCase();
      if (v === "write" || v === "all") {
        issues.push({
          severity: "P1",
          code: "permissions_write",
          file,
          detail: `permissions.${key}: ${val}`,
        });
      }
    }
  }

  for (const use of extractWorkflowActionUses(content)) {
    if (!use.pinnedToSha) {
      issues.push({
        severity: "P2",
        code: "action_not_sha_pinned",
        file,
        detail: `${use.action}@${use.ref} (rinda ${use.line})`,
      });
    }
  }

  return issues;
}

export function listWorkflowFiles(repoRoot: string): string[] {
  const dir = join(repoRoot, WORKFLOWS_DIR);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith(".yml") || f.endsWith(".yaml"))
    .map((f) => join(WORKFLOWS_DIR, f));
}

export function auditGitignoreContent(content: string): string[] {
  const missing: string[] = [];
  for (const snippet of GITIGNORE_REQUIRED_SNIPPETS) {
    if (!content.split(/\r?\n/).some((line) => line.trim() === snippet || line.includes(snippet))) {
      missing.push(snippet);
    }
  }
  return missing;
}

const HYGIENE_SKIP_DIRS = new Set([
  "node_modules",
  ".next",
  ".git",
  "coverage",
  "out",
  "build",
  ".vercel",
]);

const HYGIENE_SCAN_EXTENSIONS = new Set([
  ".ts",
  ".tsx",
  ".js",
  ".mjs",
  ".json",
  ".env",
  ".pem",
  ".key",
  ".crt",
]);

function shouldScanHygieneFile(rel: string): boolean {
  const base = rel.split("/").pop() ?? rel;
  if (base === ".env.example") return false;
  if (base.startsWith(".env") && base !== ".env.example") return true;
  if (base.endsWith(".pem")) return true;
  const ext = base.includes(".") ? base.slice(base.lastIndexOf(".")) : "";
  return HYGIENE_SCAN_EXTENSIONS.has(ext);
}

function walkRepoFiles(repoRoot: string, dir: string, out: string[]): void {
  for (const name of readdirSync(dir)) {
    if (HYGIENE_SKIP_DIRS.has(name)) continue;
    const abs = join(dir, name);
    const st = statSync(abs);
    const rel = relative(repoRoot, abs).replace(/\\/g, "/");
    if (st.isDirectory()) {
      walkRepoFiles(repoRoot, abs, out);
      continue;
    }
    if (shouldScanHygieneFile(rel)) out.push(rel);
  }
}

/** Atgriež tikai ceļu un tipu, ne sensitīvās vērtības. */
export function scanRepoHygiene(repoRoot: string): RepoHygieneHit[] {
  const hits: RepoHygieneHit[] = [];
  const files: string[] = [];
  walkRepoFiles(repoRoot, repoRoot, files);

  for (const rel of files) {
    const base = rel.split("/").pop() ?? rel;
    if (/^\.env(?!\.example)/.test(base) || (base.startsWith(".env.") && !base.endsWith(".example"))) {
      hits.push({ path: rel, kind: "env_file" });
      continue;
    }
    if (base.endsWith(".pem")) {
      hits.push({ path: rel, kind: "pem_key" });
      continue;
    }
    let buf: Buffer;
    try {
      if (statSync(join(repoRoot, rel)).size > 512_000) continue;
      buf = readFileSync(join(repoRoot, rel));
    } catch {
      continue;
    }
    const text = buf.toString("utf8");
    if (/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/.test(text)) {
      hits.push({ path: rel, kind: "private_key_block" });
    }
    if (/\bsk_live_[0-9a-zA-Z]{16,}\b/.test(text)) {
      hits.push({ path: rel, kind: "stripe_live_key_pattern" });
    }
  }
  return hits;
}

export function packageJsonHasLifecycleInstallHook(scripts: Record<string, string> | undefined): boolean {
  if (!scripts) return false;
  return ["postinstall", "preinstall", "install", "prepare"].some((k) => typeof scripts[k] === "string" && scripts[k].trim().length > 0);
}

export function dependabotOrRenovateConfigured(repoRoot: string): boolean {
  const paths = [
    ".github/dependabot.yml",
    ".github/dependabot.yaml",
    "renovate.json",
    "renovate.json5",
    ".renovaterc",
    ".renovaterc.json",
  ];
  return paths.some((p) => existsSync(join(repoRoot, p)));
}

export const KNOWN_SUPPLY_CHAIN_DEBT: { severity: SupplyChainSeverity; id: string; summary: string }[] = [
  {
    severity: "P2",
    id: "gha-actions-tag-pins",
    summary: "GitHub Actions `checkout`/`setup-node` piesprausti pie `@v4`, ne commit SHA.",
  },
  {
    severity: "P2",
    id: "gha-implicit-permissions",
    summary: "`.github/workflows/ci.yml` nav eksplicīta `permissions: contents: read`.",
  },
  {
    severity: "P2",
    id: "gha-npm-install",
    summary: "CI izmanto `npm install`, ne `npm ci` (lockfile integritāte).",
  },
  {
    severity: "P2",
    id: "no-dependabot-renovate",
    summary: "Nav Dependabot vai Renovate konfigurācijas repozitorijā.",
  },
  {
    severity: "P1",
    id: "vercel-preview-env",
    summary:
      "Preview deploy var saņemt produkcijas env, ja Vercel iestatījumos Production secrets ir kopēti uz Preview.",
  },
  {
    severity: "P1",
    id: "cron-no-vercel-env-gate",
    summary:
      "Daudzi `/api/cron/*` maršruti nepārbauda `VERCEL_ENV === production`; ar zināmu CRON_SECRET un preview URL var izsaukt manuāli.",
  },
  {
    severity: "P1",
    id: "vercel-preview-protection",
    summary: "Preview aizsardzība (Deployment Protection, atsevišķi Preview env) nav kodā, tikai Vercel Dashboard politikā.",
  },
];

export function readTextFile(repoRoot: string, rel: string): string {
  return readFileSync(join(repoRoot, rel), "utf8");
}