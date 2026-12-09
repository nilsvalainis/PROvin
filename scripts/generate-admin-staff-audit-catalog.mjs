#!/usr/bin/env node
/**
 * Atjauno lib/admin-staff-audit-catalog.data.json no app/api maršrutiem.
 * Palaid no repo saknes: node scripts/generate-admin-staff-audit-catalog.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const mod = await import(pathToFileURL(path.join(root, "lib/admin-staff-audit-route-scan.ts")).href);
const catalog = mod.buildStaffAuditCatalogFromDiscovery(root);
const out = path.join(root, "lib/admin-staff-audit-catalog.data.json");
fs.writeFileSync(out, `${JSON.stringify(catalog, null, 2)}\n`);
console.log(`Wrote ${out} (${Object.keys(catalog.entries).length} handlers, knownDebt=${catalog.knownDebtCount})`);