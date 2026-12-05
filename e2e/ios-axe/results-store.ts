import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { PageAuditResult } from "./audit-helpers";

const HERE = dirname(fileURLToPath(import.meta.url));
const RESULTS_DIR = join(HERE, ".artifacts");
const RESULTS_FILE = join(RESULTS_DIR, "audit-results.json");

export type AuditResultsFile = {
  generatedAt: string;
  baseURL: string;
  pages: PageAuditResult[];
};

export function ensureResultsDir(): void {
  mkdirSync(RESULTS_DIR, { recursive: true });
}

export function loadResults(): AuditResultsFile {
  if (!existsSync(RESULTS_FILE)) {
    return { generatedAt: new Date().toISOString(), baseURL: "", pages: [] };
  }
  try {
    return JSON.parse(readFileSync(RESULTS_FILE, "utf8")) as AuditResultsFile;
  } catch {
    return { generatedAt: new Date().toISOString(), baseURL: "", pages: [] };
  }
}

export function appendPageResult(baseURL: string, entry: PageAuditResult): void {
  ensureResultsDir();
  const data = loadResults();
  if (!data.baseURL) data.baseURL = baseURL;
  data.generatedAt = new Date().toISOString();
  const idx = data.pages.findIndex((p) => p.path === entry.path && p.project === entry.project);
  if (idx >= 0) data.pages[idx] = entry;
  else data.pages.push(entry);
  writeFileSync(RESULTS_FILE, JSON.stringify(data, null, 2), "utf8");
}

export function resetResults(baseURL: string): void {
  ensureResultsDir();
  const empty: AuditResultsFile = {
    generatedAt: new Date().toISOString(),
    baseURL,
    pages: [],
  };
  writeFileSync(RESULTS_FILE, JSON.stringify(empty, null, 2), "utf8");
}

export { RESULTS_DIR, RESULTS_FILE };