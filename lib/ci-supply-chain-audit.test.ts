import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  CI_SUPPLY_CHAIN_KNOWN_DEBT_COUNT,
  KNOWN_SUPPLY_CHAIN_DEBT,
  auditGitignoreContent,
  auditWorkflowFile,
  dependabotOrRenovateConfigured,
  extractWorkflowActionUses,
  listWorkflowFiles,
  packageJsonHasLifecycleInstallHook,
  scanRepoHygiene,
  workflowRunBlocksReferenceGithubEvent,
  workflowUsesRiskyTriggers,
} from "@/lib/ci-supply-chain-audit";

const REPO_ROOT = join(import.meta.dirname, "..");

function readRepo(rel: string): string {
  return readFileSync(join(REPO_ROOT, rel), "utf8");
}

describe("CI piegādes ķēdes audits (GitHub Actions)", () => {
  const workflowFiles = listWorkflowFiles(REPO_ROOT);

  it("repo satur vismaz vienu workflow failu", () => {
    expect(workflowFiles.length).toBeGreaterThan(0);
  });

  it("nav pull_request_target vai workflow_run", () => {
    for (const rel of workflowFiles) {
      const content = readRepo(rel);
      expect(workflowUsesRiskyTriggers(content), rel).toEqual([]);
    }
  });

  it("run blokos nav github.event interpolācijas", () => {
    for (const rel of workflowFiles) {
      const content = readRepo(rel);
      expect(workflowRunBlocksReferenceGithubEvent(content), rel).toEqual([]);
    }
  });

  it("workflow neizmanto secrets kontekstu", () => {
    for (const rel of workflowFiles) {
      const content = readRepo(rel);
      expect(content).not.toMatch(/\$\{\{\s*secrets\./);
    }
  });

  it("trešo pušu actions šobrīd izmanto versiju tagus (ne SHA)", () => {
    const uses = extractWorkflowActionUses(readRepo(".github/workflows/ci.yml"));
    expect(uses.map((u) => u.action)).toEqual(
      expect.arrayContaining(["actions/checkout", "actions/setup-node"]),
    );
    expect(uses.every((u) => !u.pinnedToSha)).toBe(true);
  });

  it("auditWorkflowFile atgriež paredzētus P2 par action tag pin", () => {
    const content = readRepo(".github/workflows/ci.yml");
    const issues = auditWorkflowFile(".github/workflows/ci.yml", content);
    expect(issues.some((i) => i.code === "action_not_sha_pinned")).toBe(true);
    expect(issues.some((i) => i.code === "permissions_implicit")).toBe(true);
    expect(issues.filter((i) => i.severity === "P1")).toEqual([]);
  });
});

describe("repo higiēna un npm", () => {
  it(".gitignore sedz env, pem un lokālos datu katalogus", () => {
    const missing = auditGitignoreContent(readRepo(".gitignore"));
    expect(missing).toEqual([]);
  });

  it("nav komitētu .env vai privātu atslēgu failu", () => {
    const hits = scanRepoHygiene(REPO_ROOT);
    expect(hits).toEqual([]);
  });

  it("package.json nav postinstall/preinstall/prepare hooku", () => {
    const pkg = JSON.parse(readRepo("package.json")) as { scripts?: Record<string, string> };
    expect(packageJsonHasLifecycleInstallHook(pkg.scripts)).toBe(false);
  });
});

describe("Dependabot / Renovate", () => {
  it("konfigurācijas fails nav repozitorijā", () => {
    expect(dependabotOrRenovateConfigured(REPO_ROOT)).toBe(false);
  });
});

describe("zināmais parāds (CI_SUPPLY_CHAIN)", () => {
  it("CI_SUPPLY_CHAIN_KNOWN_DEBT_COUNT sakrīt ar sarakstu", () => {
    expect(KNOWN_SUPPLY_CHAIN_DEBT).toHaveLength(CI_SUPPLY_CHAIN_KNOWN_DEBT_COUNT);
  });

  it.todo("P2: GitHub Actions piespraust pie pilna commit SHA (ne tikai @v4 tag)", () => {
    expect(CI_SUPPLY_CHAIN_KNOWN_DEBT_COUNT).toBeGreaterThan(0);
  });

  it.todo("P2: ci.yml - eksplicīts permissions: contents: read", () => {});

  it.todo("P2: CI - npm ci ar package-lock.json, ne npm install", () => {});

  it.todo("P2: pievienot Dependabot vai Renovate atkarību atjauninājumiem", () => {});

  it.todo("P1: Vercel Preview env atdalīt no Production (Stripe live, DB, Dropbox, CSDD)", () => {});

  it.todo("P1: cron maršrutos vai Vercel politikā bloķēt manuālu izsaukumu no preview", () => {});

  it.todo("P1: ieslēgt Vercel Deployment Protection preview URL (ja vēl nav)", () => {});
});