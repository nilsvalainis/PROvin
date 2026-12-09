/**
 * Palaišana: node scripts/color-contrast-audit.mjs
 * vai: npx tsx scripts/color-contrast-audit-cli.ts
 */
import {
  COLOR_CONTRAST_FINDINGS,
  COLOR_CONTRAST_KNOWN_DEBT_COUNT,
  formatFindingRow,
  isContrastDebt,
  runColorContrastAudit,
} from "../lib/color-contrast-audit";

const { failing, hexDuplicates } = runColorContrastAudit();

console.log(`PROVIN krāsu kontrasta audits — ${COLOR_CONTRAST_FINDINGS.length} ieraksti, parāds: ${COLOR_CONTRAST_KNOWN_DEBT_COUNT}`);
console.log(`Zem sliekšņa (ratio): ${failing.length} pāri\n`);

for (const f of COLOR_CONTRAST_FINDINGS) {
  const tag = isContrastDebt(f) ? "PARĀDS" : f.ratio < f.minRatio ? "IZŅĒMUMS" : "OK";
  const ratioLabel = f.role === "token-dup" ? "n/a" : `${f.ratio}:1`;
  console.log(`${f.id} [${tag}] ${f.area} ${f.file}:${f.line} ${ratioLabel} (min ${f.minRatio})`);
}

console.log(`\nHardcoded hex dublē tokenus: ${hexDuplicates.length} rindas (izlase ≤8):`);
for (const h of hexDuplicates.slice(0, 8)) {
  console.log(`  ${h.file}:${h.line} ${h.hex} → ${h.token}`);
}

console.log("\nMarkdown rinda paraugam:");
console.log(formatFindingRow(COLOR_CONTRAST_FINDINGS[0]!));