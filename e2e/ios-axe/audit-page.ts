import { mkdirSync } from "node:fs";
import { join } from "node:path";
import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import {
  ARTIFACT_ROOT,
  axeImpactPriority,
  checkAdminStickyTopHeaders,
  checkClippedPrimaryText,
  checkHorizontalOverflow,
  checkSmallTapTargets,
  dismissCookieBannerIfPresent,
  type PageAuditResult,
  type UiFinding,
} from "./audit-helpers";
import { appendPageResult } from "./results-store";

function safeSlug(s: string): string {
  return s.replace(/[^\w.-]+/g, "_").slice(0, 80);
}

export async function auditPageVisit(options: {
  page: Page;
  path: string;
  label: string;
  projectName: string;
  baseURL: string;
  consoleIssues: string[];
}): Promise<PageAuditResult> {
  const { page, path, label, projectName, baseURL, consoleIssues } = options;
  mkdirSync(ARTIFACT_ROOT, { recursive: true });
  mkdirSync(join(ARTIFACT_ROOT, projectName), { recursive: true });

  await page.goto(path, { waitUntil: "domcontentloaded", timeout: 90_000 });
  await dismissCookieBannerIfPresent(page);
  await page
    .waitForFunction(() => document.title.trim().length > 0, { timeout: 15_000 })
    .catch(() => undefined);
  await page
    .waitForFunction(() => Boolean(document.documentElement.getAttribute("lang")), { timeout: 10_000 })
    .catch(() => undefined);
  await page.waitForTimeout(600);

  const uiFindings: UiFinding[] = [];

  const overflow = await checkHorizontalOverflow(page);
  if (overflow) uiFindings.push(overflow);

  uiFindings.push(...(await checkClippedPrimaryText(page)));
  uiFindings.push(...(await checkSmallTapTargets(page)));
  uiFindings.push(...(await checkAdminStickyTopHeaders(page, path)));

  for (const msg of [...new Set(consoleIssues)].slice(0, 5)) {
    uiFindings.push({
      kind: "console-error",
      priority: /hydration|failed to fetch|500/i.test(msg) ? "augsta" : "videja",
      detail: msg,
    });
  }

  const screenshotPath = join(
    ARTIFACT_ROOT,
    projectName,
    `${safeSlug(path.replace(/\//g, "_") || "root")}.png`,
  );
  const longLegal = path.includes("lietosanas-noteikumi") || path.includes("privatuma-politika");
  await page.screenshot({
    path: screenshotPath,
    fullPage: !longLegal,
    timeout: longLegal ? 30_000 : 45_000,
  });

  const axeResults = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();

  const violations = axeResults.violations.map((v) => ({
    id: v.id,
    impact: v.impact ?? undefined,
    description: v.description,
    nodes: v.nodes.length,
  }));

  for (const v of axeResults.violations) {
    uiFindings.push({
      kind: "console-error",
      priority: axeImpactPriority(v.impact ?? undefined),
      detail: `axe: ${v.id} (${v.impact ?? "n/a"}) - ${v.description} [${v.nodes.length} mezgli]`,
    });
  }

  const result: PageAuditResult = {
    path,
    label,
    project: projectName,
    screenshot: screenshotPath,
    uiFindings,
    axe: { violations },
  };

  appendPageResult(baseURL, result);
  return result;
}