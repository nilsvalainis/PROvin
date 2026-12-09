#!/usr/bin/env node
/**
 * WCAG kontrasta audits — izvada kopsavilkumu terminālī.
 *   node scripts/color-contrast-audit.mjs
 * Loģika: lib/color-contrast-audit.ts (bez jaunām atkarībām; izmanto esošo tsx eval skriptos).
 */
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const cli = join(root, "scripts/color-contrast-audit-cli.ts");
const r = spawnSync("npx", ["--yes", "tsx", cli], { cwd: root, stdio: "inherit" });
process.exit(r.status ?? 1);