import { test, expect } from "@playwright/test";
import { filterNonVisualViolations } from "./axe-non-visual";
import { collectConsoleIssues } from "./audit-helpers";
import { auditPageVisit } from "./audit-page";
import { PUBLIC_AUDIT_PAGES } from "./pages";
const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3040";

for (const entry of PUBLIC_AUDIT_PAGES) {
  test(`publiska lapa ${entry.path} (${entry.label})`, async ({ page }, testInfo) => {
    const consoleIssues = await collectConsoleIssues(page);
    const result = await auditPageVisit({
      page,
      path: entry.path,
      label: entry.label,
      projectName: testInfo.project.name,
      baseURL,
      consoleIssues,
    });

    await test.step("bez horizontālās pārpildes", async () => {
      const overflow = result.uiFindings.find((f) => f.kind === "horizontal-overflow");
      expect.soft(overflow ?? null, overflow?.detail).toBeNull();
    });

    await test.step("axe bez nevizuāliem pārkāpumiem", async () => {
      const bad = filterNonVisualViolations(result.axe.violations);
      expect(
        bad,
        bad.map((v) => `${v.id} (${v.impact ?? "n/a"}): ${v.nodes} mezgli`).join("; "),
      ).toHaveLength(0);
    });
  });
}