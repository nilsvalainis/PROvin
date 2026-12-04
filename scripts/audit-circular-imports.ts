/**
 * Palaišana: npx tsx scripts/audit-circular-imports.ts
 */
import { runCircularImportsAudit } from "@/lib/circular-imports-audit";

const report = runCircularImportsAudit();
console.log(`Skenēti faili: ${report.scannedFiles}`);
console.log(`Atradumi: ${report.findings.length}`);
for (const f of report.findings) {
  console.log(`\n${f.id} [${f.kind}] ${f.title}`);
  console.log(`  Ceļš: ${f.path}`);
  console.log(`  ${f.detail}`);
}