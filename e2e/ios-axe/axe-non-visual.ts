import type { PageAuditResult } from "./audit-helpers";

/** Vizuāli labojumi (kontrasts, tap izmērs) - ārpus šī PR. */
export const VISUAL_AXE_RULE_IDS = new Set(["color-contrast", "target-size"]);

export type AxeViolationSummary = { id: string; impact?: string; nodes: number };

export function filterNonVisualViolations(
  violations: AxeViolationSummary[],
): AxeViolationSummary[] {
  return violations.filter((v) => !VISUAL_AXE_RULE_IDS.has(v.id));
}

export function aggregateNonVisualAxeByRule(pages: PageAuditResult[]): Record<string, number> {
  const agg: Record<string, number> = {};
  for (const page of pages) {
    for (const v of filterNonVisualViolations(page.axe.violations)) {
      agg[v.id] = (agg[v.id] ?? 0) + v.nodes;
    }
  }
  return agg;
}

export function formatNonVisualAxeFailures(pages: PageAuditResult[]): string {
  const lines: string[] = [];
  for (const page of pages) {
    const bad = filterNonVisualViolations(page.axe.violations);
    if (bad.length === 0) continue;
    const detail = bad.map((v) => `${v.id} [${v.nodes}]`).join(", ");
    lines.push(`${page.path} (${page.project}): ${detail}`);
  }
  return lines.join("\n");
}