import { test, expect } from "@playwright/test";
import { filterNonVisualViolations } from "./axe-non-visual";
import { collectConsoleIssues } from "./audit-helpers";
import { auditPageVisit } from "./audit-page";
import { ADMIN_AUDIT_PAGES } from "./pages";

const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3040";

for (const entry of ADMIN_AUDIT_PAGES) {
  test(`admin ${entry.path} (${entry.label})`, async ({ page }, testInfo) => {
    const consoleIssues = await collectConsoleIssues(page);
    if (entry.skipLogin) {
      await page.context().clearCookies();
    }
    if (!entry.skipLogin) {
      await page.goto(entry.path, { waitUntil: "domcontentloaded", timeout: 60_000 });
      if (page.url().includes("/admin/login")) {
        test.skip(true, "Admin sesija nav pieejama (login rate limit vai vide).");
      }
    }
    const result = await auditPageVisit({
      page,
      path: entry.path,
      label: entry.label,
      projectName: testInfo.project.name,
      baseURL,
      consoleIssues,
    });

    if (entry.path.startsWith("/admin") && entry.path !== "/admin/login") {
      await test.step("admin bez sticky galvenes telefonā", async () => {
        if (!testInfo.project.name.includes("iphone")) return;
        const sticky = result.uiFindings.filter((f) => f.kind === "admin-sticky-header");
        expect.soft(sticky, sticky.map((s) => s.detail).join("; ")).toHaveLength(0);
      });
    }

    await test.step("axe bez nevizuāliem pārkāpumiem", async () => {
      const bad = filterNonVisualViolations(result.axe.violations);
      expect(
        bad,
        bad.map((v) => `${v.id} (${v.impact ?? "n/a"}): ${v.nodes} mezgli`).join("; "),
      ).toHaveLength(0);
    });
  });
}