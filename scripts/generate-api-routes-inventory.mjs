/**
 * Ģenerē docs/api-routes-inventory-2026-12.md no lib/api-route-coverage.ts
 * Palaid: npx tsx scripts/generate-api-routes-inventory.mjs
 */
import fs from "node:fs";
import path from "node:path";
import {
  categorizeApiRoute,
  listApiRouteFiles,
  routesWithVitestCoverage,
} from "../lib/api-route-coverage.ts";

const routes = listApiRouteFiles();
const covered = routesWithVitestCoverage(routes);

const lines = [
  "# API maršrutu inventarizācija (2026-12)",
  "",
  "| Maršruts | Kategorija | Vitest |",
  "| --- | --- | --- |",
];

for (const rel of routes) {
  const url = `/api/${rel.replace(/^app\/api\//, "").replace(/\/route\.ts$/, "")}`;
  const cat = categorizeApiRoute(rel);
  const vitest = covered.has(rel) ? "jā" : "nē";
  lines.push(`| \`${url}\` | ${cat} | ${vitest} |`);
}

lines.push("");

const out = path.join(process.cwd(), "docs/api-routes-inventory-2026-12.md");
fs.writeFileSync(out, lines.join("\n"), "utf8");
console.log(`Wrote ${routes.length} routes (${covered.size} with tests) -> ${out}`);