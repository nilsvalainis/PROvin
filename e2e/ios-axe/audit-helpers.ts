import type { Page } from "@playwright/test";

export const ARTIFACT_ROOT =
  process.env.IOS_AXE_ARTIFACT_DIR ?? "/opt/cursor/artifacts/ios-axe-audit";

export type UiFinding = {
  kind: "horizontal-overflow" | "clipped-text" | "small-tap-target" | "admin-sticky-header" | "console-error";
  priority: "kritiska" | "augsta" | "videja" | "zema";
  detail: string;
  selector?: string;
};

export type PageAuditResult = {
  path: string;
  label: string;
  project: string;
  screenshot?: string;
  uiFindings: UiFinding[];
  axe: {
    violations: Array<{
      id: string;
      impact?: string;
      description: string;
      nodes: number;
    }>;
  };
};

export async function dismissCookieBannerIfPresent(page: Page): Promise<void> {
  const dialog = page.getByRole("dialog", { name: /sīkdatn/i });
  if (!(await dialog.isVisible({ timeout: 2000 }).catch(() => false))) return;
  const necessary = page.getByRole("button", { name: /tikai nepieciešamās/i });
  if (await necessary.isVisible().catch(() => false)) {
    await necessary.click({ timeout: 5000 });
  } else {
    const accept = page.getByRole("button", { name: /analītik|accept|piekrītu/i }).first();
    await accept.click({ timeout: 5000 }).catch(() => undefined);
  }
  await dialog.waitFor({ state: "hidden", timeout: 8000 }).catch(() => undefined);
  await page.evaluate(() => {
    document.querySelectorAll(".cookie-consent-panel").forEach((el) => el.remove());
  });
  await page.waitForTimeout(200);
}

export async function collectConsoleIssues(page: Page): Promise<string[]> {
  const issues: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") {
      const text = msg.text();
      if (/favicon|404.*\.(png|ico|svg)/i.test(text)) return;
      issues.push(text.slice(0, 500));
    }
  });
  page.on("pageerror", (err) => {
    issues.push(err.message.slice(0, 500));
  });
  return issues;
}

export async function checkHorizontalOverflow(page: Page): Promise<UiFinding | null> {
  const overflowPx = await page.evaluate(() => {
    const doc = document.documentElement;
    return Math.max(0, doc.scrollWidth - doc.clientWidth);
  });
  if (overflowPx > 2) {
    return {
      kind: "horizontal-overflow",
      priority: overflowPx > 8 ? "augsta" : "videja",
      detail: `Horizontālā pārpilde ${overflowPx}px (scrollWidth > clientWidth).`,
    };
  }
  return null;
}

const TAP_MIN = 44;

export async function checkSmallTapTargets(page: Page): Promise<UiFinding[]> {
  return page.evaluate((minPx) => {
    const findings: Array<{ kind: string; priority: string; detail: string; selector: string }> = [];
    const interactive = document.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), input:not([type="hidden"]), select, textarea, [role="button"], [tabindex]:not([tabindex="-1"])',
    );
    let count = 0;
    for (const el of Array.from(interactive)) {
      const style = getComputedStyle(el);
      if (style.display === "none" || style.visibility === "hidden" || style.pointerEvents === "none") continue;
      const rect = el.getBoundingClientRect();
      if (rect.width < 1 || rect.height < 1) continue;
      if (rect.bottom < 0 || rect.top > window.innerHeight) continue;
      const w = Math.round(rect.width);
      const h = Math.round(rect.height);
      if (w >= minPx && h >= minPx) continue;
      const tag = el.tagName.toLowerCase();
      const id = el.id ? `#${el.id}` : "";
      const cls =
        typeof el.className === "string" && el.className.trim()
          ? `.${el.className.trim().split(/\s+/).slice(0, 2).join(".")}`
          : "";
      findings.push({
        kind: "small-tap-target",
        priority: w < 32 || h < 32 ? "augsta" : "videja",
        detail: `Interaktīvs elements ${w}x${h}px (minimums ${minPx}px).`,
        selector: `${tag}${id}${cls}`.slice(0, 120),
      });
      count += 1;
      if (count >= 12) break;
    }
    return findings as UiFinding[];
  }, TAP_MIN);
}

export async function checkClippedPrimaryText(page: Page): Promise<UiFinding[]> {
  return page.evaluate(() => {
    const out: Array<{ kind: string; priority: string; detail: string; selector: string }> = [];
    const candidates = document.querySelectorAll<HTMLElement>("h1, h2, h3, p, a, button, label, li");
    let n = 0;
    for (const el of Array.from(candidates)) {
      const style = getComputedStyle(el);
      if (style.display === "none" || style.visibility === "hidden") continue;
      const rect = el.getBoundingClientRect();
      if (rect.width < 40 || rect.height < 8) continue;
      const vw = window.innerWidth;
      const hVisible = rect.bottom > 0 && rect.top < window.innerHeight;
      const cutLeft = rect.left < -2 && rect.right > 24;
      const cutRight = rect.left < vw - 24 && rect.right > vw + 2;
      if (hVisible && (cutLeft || cutRight)) {
        out.push({
          kind: "clipped-text",
          priority: "augsta",
          detail: "Teksts vai kontrole daļēji ārpus skatares (left/right ārpus viewport).",
          selector: el.tagName.toLowerCase() + (el.id ? `#${el.id}` : ""),
        });
        n += 1;
      } else if (
        (style.overflow === "hidden" || style.textOverflow === "ellipsis") &&
        el.scrollWidth > el.clientWidth + 4 &&
        el.textContent &&
        el.textContent.trim().length > 20
      ) {
        out.push({
          kind: "clipped-text",
          priority: "videja",
          detail: "Iespējams nogriezts teksts (overflow hidden, scrollWidth > clientWidth).",
          selector: el.tagName.toLowerCase() + (el.id ? `#${el.id}` : ""),
        });
        n += 1;
      }
      if (n >= 8) break;
    }
    return out as UiFinding[];
  });
}

export async function checkAdminStickyTopHeaders(page: Page, path: string): Promise<UiFinding[]> {
  if (!path.startsWith("/admin")) return [];
  return page.evaluate(() => {
    const findings: Array<{ kind: string; priority: string; detail: string; selector: string }> = [];
    const all = document.querySelectorAll<HTMLElement>("*");
    for (const el of Array.from(all)) {
      const style = getComputedStyle(el);
      if (style.position !== "sticky") continue;
      const top = parseFloat(style.top || "0");
      if (top > 4) continue;
      const rect = el.getBoundingClientRect();
      if (rect.height < 8 || rect.width < 40) continue;
      const isBottomDock = style.bottom !== "auto" && parseFloat(style.bottom || "0") >= 0;
      if (isBottomDock) continue;
      const tag = el.tagName.toLowerCase();
      const cls =
        typeof el.className === "string" && el.className.trim()
          ? el.className.trim().split(/\s+/).slice(0, 3).join(".")
          : "";
      findings.push({
        kind: "admin-sticky-header",
        priority: "augsta",
        detail: `Admin sticky bloks pie augšas (top: ${style.top}, augstums ~${Math.round(rect.height)}px). Produkta noteikums: galvene nav sticky.`,
        selector: `${tag}.${cls}`.slice(0, 140),
      });
      if (findings.length >= 6) break;
    }
    return findings as UiFinding[];
  });
}

export function axeImpactPriority(impact?: string): UiFinding["priority"] {
  switch (impact) {
    case "critical":
      return "kritiska";
    case "serious":
      return "augsta";
    case "moderate":
      return "videja";
    case "minor":
      return "zema";
    default:
      return "videja";
  }
}