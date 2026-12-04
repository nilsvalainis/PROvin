#!/usr/bin/env node
/**
 * Ģenerē docs/ios-pieejamibas-audits-2026-12.md no e2e/ios-axe/.artifacts/audit-results.json
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const JSON_PATH = join(ROOT, "e2e/ios-axe/.artifacts/audit-results.json");
const OUT_PATH = join(ROOT, "docs/ios-pieejamibas-audits-2026-12.md");

if (!existsSync(JSON_PATH)) {
  console.error("Nav audit-results.json. Vispirms: npm run test:ios-axe");
  process.exit(1);
}

const data = JSON.parse(readFileSync(JSON_PATH, "utf8"));

/** @type {{ priority: string; page: string; project: string; kind: string; detail: string; screenshot?: string; fix: string }[]} */
const flat = [];

for (const p of data.pages) {
  for (const f of p.uiFindings) {
    flat.push({
      priority: f.priority,
      page: `${p.label} (${p.path})`,
      project: p.project,
      kind: f.kind,
      detail: f.detail,
      screenshot: p.screenshot,
      fix: suggestFix(f.kind, f.detail),
    });
  }
  for (const v of p.axe.violations) {
    flat.push({
      priority: impactToPriority(v.impact),
      page: `${p.label} (${p.path})`,
      project: p.project,
      kind: `axe:${v.id}`,
      detail: `${v.description} [${v.nodes} mezgli, ${v.impact ?? "n/a"}]`,
      screenshot: p.screenshot,
      fix: suggestAxeFix(v.id),
    });
  }
}

const order = { kritiska: 0, augsta: 1, videja: 2, zema: 3 };
flat.sort((a, b) => (order[a.priority] ?? 9) - (order[b.priority] ?? 9));

const top = flat.slice(0, 40);

let md = `# iOS un pieejamības audits (2026-12)

Ģenerēts: ${data.generatedAt}
Bāzes URL: ${data.baseURL}
Pārlūki: WebKit (iPhone 15), Desktop Chrome.

## Kopsavilkums

- Apmeklētas ${data.pages.length} lapu × projekta kombinācijas (publiskās, admin, checkout).
- E2E: \`npm run test:ios-axe\` (Playwright + axe-core).
- Ekrānuzņēmumi: \`/opt/cursor/artifacts/ios-axe-audit/\` (nav komitēti).

## Prioritātes

| Prioritāte | Apraksts |
|------------|----------|
| kritiska | Bloķē pirkumu vai reālu pieskārienu |
| augsta | Ievērojams UX / WCAG risks |
| videja | Labojams bez steigas |
| zema | Kozmetika vai informatīvi |

## Galvenie secinājumi (top)

`;

for (const [i, row] of top.entries()) {
  md += `### ${i + 1}. [${row.priority}] ${row.page} (${row.project})

- **Veids:** ${row.kind}
- **Apraksts:** ${row.detail}
- **Ieteicamais labojums:** ${row.fix}
${row.screenshot ? `- **Ekrānuzņēmums:** \`${row.screenshot}\`` : ""}

`;
}

md += `## Visi ieraksti

Kopā: ${flat.length}. Pilns JSON: \`e2e/ios-axe/.artifacts/audit-results.json\` (gitignore).

## Kā atkārtot

\`\`\`bash
npm run dev
npm run test:ios-axe
node scripts/generate-ios-axe-report.mjs
\`\`\`

Modelis: Composer 2.5.
`;

writeFileSync(OUT_PATH, md, "utf8");
console.log("Rakstīts:", OUT_PATH);

function impactToPriority(impact) {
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

function suggestFix(kind, detail) {
  if (kind === "horizontal-overflow") return "Pārbaudīt 100vw/sticky bloku platumu; ierobežot overflow-x lapā.";
  if (kind === "small-tap-target") return "Vismaz 44×44px tap mērķis vai paplašināts hit slānis (padding, ::after).";
  if (kind === "clipped-text") return "Samazināt fontu, pārlauzt rindas vai noņemt fiksētu augstumu overflow:hidden blokos.";
  if (kind === "admin-sticky-header") return "Noņemt sticky/fixed galveni admin mobilajā skatā (produkta noteikums).";
  if (kind === "console-error" && detail.startsWith("axe:")) {
    const id = detail.match(/axe:\s*([a-z0-9-]+)/i)?.[1];
    return suggestAxeFix(id);
  }
  if (kind === "console-error") return "Novērst JS kļūdu dev konsolē.";
  return "Pārskatīt komponenti un CSS konkrētajā skatā.";
}

function suggestAxeFix(id) {
  const map = {
    "meta-viewport": "Viewport meta: atļaut pinch-zoom (no user-scalable=no).",
    "color-contrast": "Palielināt kontrastu virs 4.5:1 tekstam.",
    "link-in-text-block": "Pievienot linkam apakšsvītru, underline vai citu vizuālu atšķirību.",
    "heading-order": "Labot virsrakstu hierarhiju (h1-h2-h3 bez lēcieniem).",
    "label": "Piesaistīt label inputam vai aria-label.",
    "button-name": "Piešķirt pogai pieejamu nosaukumu (aria-label).",
  };
  return map[id] ?? `Skatīt axe noteikumu ${id} un labot DOM.`;
}