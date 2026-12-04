/**
 * Statisks importu grafa audits: cikli un moduļu robežas (app/, components/, lib/).
 * Bez ārējām atkarībām - tikai fs/path.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SCAN_ROOTS = ["app", "components", "lib"] as const;
const SOURCE_EXT = [".ts", ".tsx"];

export type AuditFindingKind =
  | "cycle"
  | "server_in_client"
  | "client_in_route"
  | "barrel_heavy"
  | "brand_mix"
  | "b2b_provin_leak";

export type AuditFinding = {
  id: string;
  kind: AuditFindingKind;
  title: string;
  path: string;
  detail: string;
  risk: string;
  recommendation: string;
  decision?: string;
};

export type AuditReport = {
  scannedFiles: number;
  findings: AuditFinding[];
};

/** Zināmā tehniskā parāda vienību skaits (sinhronizēt ar docs/audits/circular-imports.md). */
export const CIRCULAR_IMPORTS_KNOWN_DEBT_COUNT = 37;

/** Regresijas griesti (2. solis): jauni server-only / secret env tieši no use client. */
export const CIRCULAR_IMPORTS_MAX_SERVER_IN_CLIENT = 0;

/** Atlikušo importu ciklu SCC skaits (lielie kopumi skat. docs plānu). */
export const CIRCULAR_IMPORTS_MAX_CYCLE_FINDINGS = 6;

function posixRel(abs: string): string {
  return path.relative(REPO_ROOT, abs).split(path.sep).join("/");
}

function isSourceFile(name: string): boolean {
  return SOURCE_EXT.some((ext) => name.endsWith(ext));
}

function walkDir(dir: string, out: string[]): void {
  if (!fs.existsSync(dir)) return;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ent.name === "node_modules" || ent.name === ".next") continue;
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) walkDir(full, out);
    else if (isSourceFile(ent.name)) out.push(full);
  }
}

function collectSourceFiles(): string[] {
  const files: string[] = [];
  for (const root of SCAN_ROOTS) {
    walkDir(path.join(REPO_ROOT, root), files);
  }
  return files.sort();
}

const IMPORT_FROM_RE =
  /(?:import|export)\s+(?:type\s+)?(?:[\w*{}\s,]+\s+from\s+)?['"]([^'"]+)['"]/g;
const SIDE_IMPORT_RE = /import\s+['"]([^'"]+)['"]/g;

export function parseImportSpecifiers(source: string): string[] {
  const specs = new Set<string>();
  let m: RegExpExecArray | null;
  IMPORT_FROM_RE.lastIndex = 0;
  while ((m = IMPORT_FROM_RE.exec(source))) specs.add(m[1]);
  SIDE_IMPORT_RE.lastIndex = 0;
  while ((m = SIDE_IMPORT_RE.exec(source))) {
    if (!m[1].startsWith(".")) specs.add(m[1]);
  }
  return [...specs];
}

function resolveAlias(spec: string): string | null {
  if (!spec.startsWith("@/")) return null;
  const rel = spec.slice(2);
  return path.join(REPO_ROOT, rel);
}

function resolveToFile(base: string): string | null {
  if (!fs.existsSync(base)) return null;
  const st = fs.statSync(base);
  if (st.isFile()) return base;
  if (st.isDirectory()) {
    for (const ext of SOURCE_EXT) {
      const idx = path.join(base, `index${ext}`);
      if (fs.existsSync(idx)) return idx;
    }
  }
  return null;
}

export function resolveImport(fromFile: string, spec: string): string | null {
  if (spec.startsWith("@/")) {
    const base = resolveAlias(spec);
    if (!base) return null;
    for (const ext of ["", ...SOURCE_EXT]) {
      const candidate = ext ? `${base}${ext}` : base;
      const resolved = resolveToFile(candidate);
      if (resolved) return resolved;
    }
    return null;
  }
  if (!spec.startsWith(".")) return null;
  const dir = path.dirname(fromFile);
  const base = path.resolve(dir, spec);
  for (const ext of ["", ...SOURCE_EXT]) {
    const candidate = ext ? `${base}${ext}` : base;
    const resolved = resolveToFile(candidate);
    if (resolved) return resolved;
  }
  return null;
}

function fileUsesUseClient(source: string): boolean {
  const head = source.slice(0, 800);
  return /^\s*["']use client["']\s*;?/m.test(head) || head.includes('"use client"') || head.includes("'use client'");
}

function fileImportsServerOnly(source: string): boolean {
  return /import\s+["']server-only["']/.test(source) || /import\s+["']server-only["'];/.test(source);
}

const ENV_SECRET_RE = /process\.env\.(?!NEXT_PUBLIC_)([A-Z0-9_]+)/g;

function fileUsesSecretEnv(source: string): boolean {
  ENV_SECRET_RE.lastIndex = 0;
  return ENV_SECRET_RE.exec(source) !== null;
}

function isRouteHandler(file: string): boolean {
  const rel = posixRel(file);
  return rel.startsWith("app/api/") && rel.endsWith("/route.ts");
}

function isBarrelIndex(file: string): boolean {
  return path.basename(file) === "index.ts" || path.basename(file) === "index.tsx";
}

function provinPublicComponent(rel: string): boolean {
  if (!rel.startsWith("components/")) return false;
  if (rel.startsWith("components/iriss")) return false;
  if (rel.startsWith("components/admin/iriss")) return false;
  if (rel.startsWith("components/b2b")) return false;
  if (rel.startsWith("components/admin")) return false;
  return (
    rel.startsWith("components/home") ||
    rel.startsWith("components/pricing") ||
    rel.startsWith("components/services") ||
    rel.startsWith("components/vin-decoder")
  );
}

function isSharedIrissLib(specPath: string): boolean {
  return (
    specPath.includes("/iriss-criteria-shared/") ||
    specPath.includes("/iriss-criteria-types") ||
    specPath.includes("/iriss-criteria-migrate") ||
    specPath.includes("/iriss-criteria-taxonomy") ||
    specPath.includes("/iriss-status-chip")
  );
}

function isB2bModule(rel: string): boolean {
  return rel.startsWith("lib/b2b") || rel.startsWith("components/b2b") || rel.startsWith("app/api/partner");
}

function isProvinAdminLeakImport(targetRel: string): boolean {
  if (targetRel.startsWith("lib/admin-")) return true;
  if (targetRel.startsWith("lib/dealer-data-job-store")) return true;
  if (targetRel.startsWith("lib/dealer-data-job.ts")) return true;
  if (targetRel.startsWith("lib/client-report")) return false;
  return false;
}

function findStronglyConnectedComponents(
  nodes: string[],
  adj: Map<string, Set<string>>,
): string[][] {
  const index = new Map<string, number>();
  const lowlink = new Map<string, number>();
  const onStack = new Set<string>();
  const stack: string[] = [];
  let idx = 0;
  const sccs: string[][] = [];

  function strongconnect(v: string): void {
    index.set(v, idx);
    lowlink.set(v, idx);
    idx += 1;
    stack.push(v);
    onStack.add(v);

    for (const w of adj.get(v) ?? []) {
      if (!index.has(w)) {
        strongconnect(w);
        lowlink.set(v, Math.min(lowlink.get(v)!, lowlink.get(w)!));
      } else if (onStack.has(w)) {
        lowlink.set(v, Math.min(lowlink.get(v)!, index.get(w)!));
      }
    }

    if (lowlink.get(v) === index.get(v)) {
      const comp: string[] = [];
      let w: string;
      do {
        w = stack.pop()!;
        onStack.delete(w);
        comp.push(w);
      } while (w !== v);
      if (comp.length > 1) sccs.push(comp.sort());
    }
  }

  for (const n of nodes) {
    if (!index.has(n)) strongconnect(n);
  }
  return sccs;
}

const HEAVY_BARREL_HINTS = [
  "playwright",
  "puppeteer",
  "pdf-lib",
  "admin-order",
  "dealer-data-job-store",
  "vin-sources",
  "stripe",
  "@anthropic",
];

export function runCircularImportsAudit(): AuditReport {
  const files = collectSourceFiles();
  const fileSet = new Set(files);
  const sources = new Map<string, string>();
  for (const f of files) {
    sources.set(f, fs.readFileSync(f, "utf8"));
  }

  const adj = new Map<string, Set<string>>();
  for (const f of files) adj.set(f, new Set());

  for (const f of files) {
    const specs = parseImportSpecifiers(sources.get(f)!);
    for (const spec of specs) {
      const target = resolveImport(f, spec);
      if (target && fileSet.has(target)) {
        adj.get(f)!.add(target);
      }
    }
  }

  const findings: AuditFinding[] = [];
  let idSeq = 1;
  const nextId = () => `CIRC-${String(idSeq++).padStart(3, "0")}`;

  const sccs = findStronglyConnectedComponents(files, adj);
  for (const comp of sccs) {
    const rels = comp.map(posixRel);
    const cyclePath = rels.join(" -> ");
    findings.push({
      id: nextId(),
      kind: "cycle",
      title: `Importu cikls (${comp.length} moduļi)`,
      path: rels[0],
      detail: `${cyclePath} -> (atpakaļ uz ${rels[0]})`,
      risk: "Neprognozējama inicializācijas kārtība, grūtāks refaktors, lielāks bundle risks pie nejaušiem importiem.",
      recommendation:
        "Izņem kopīgo tipu/constantu moduli bez atkarībām atpakaļ uz augšējiem slāņiem vai invertē atkarību ar dependency injection / callback.",
    });
  }

  const serverOnlyFiles = new Set<string>();
  const secretEnvFiles = new Set<string>();
  const clientFiles = new Set<string>();
  for (const f of files) {
    const src = sources.get(f)!;
    if (fileImportsServerOnly(src)) serverOnlyFiles.add(f);
    if (fileUsesSecretEnv(src)) secretEnvFiles.add(f);
    if (fileUsesUseClient(src)) clientFiles.add(f);
  }

  const directEdges: { from: string; to: string }[] = [];
  for (const f of files) {
    const specs = parseImportSpecifiers(sources.get(f)!);
    for (const spec of specs) {
      const target = resolveImport(f, spec);
      if (target && fileSet.has(target)) {
        directEdges.push({ from: f, to: target });
      }
    }
  }

  const reportedServerClient = new Set<string>();
  for (const { from, to } of directEdges) {
    if (!clientFiles.has(from)) continue;
    const fromRel = posixRel(from);
  const serverHit = serverOnlyFiles.has(to);
    const secretHit = secretEnvFiles.has(to) && !serverOnlyFiles.has(to);
    if (!serverHit && !secretHit) continue;
    const key = `${fromRel}->${posixRel(to)}`;
    if (reportedServerClient.has(key)) continue;
    reportedServerClient.add(key);
    findings.push({
      id: nextId(),
      kind: "server_in_client",
      title: serverHit
        ? "Tiešs server-only imports no use client faila"
        : "Tiešs imports no use client faila uz moduli ar secret process.env",
      path: fromRel,
      detail: key,
      risk: "Build/lint kļūda vai nejauša servera koda noplūde klienta bundle (secrets, DB, env).",
      recommendation:
        "Sadali tīru `*-types` / `*-shared` moduli bez server-only; servera IO tikai Server Components vai route handleros.",
    });
  }

  const reportedRouteClient = new Set<string>();
  for (const route of files.filter(isRouteHandler)) {
    const routeRel = posixRel(route);
    for (const { from, to } of directEdges) {
      if (from !== route) continue;
      if (!clientFiles.has(to)) continue;
      const key = `${routeRel}->${posixRel(to)}`;
      if (reportedRouteClient.has(key)) continue;
      reportedRouteClient.add(key);
      findings.push({
        id: nextId(),
        kind: "client_in_route",
        title: "Tiešs use client imports API route failā",
        path: routeRel,
        detail: key,
        risk: "Route handler var vilkt React client bundle vai hooks uz servera izpildi.",
        recommendation: "Pārvieto kopīgo loģiku uz `lib/` bez use client; komponenti tikai UI slānī.",
      });
    }
  }

  for (const f of files.filter(isBarrelIndex)) {
    const specs = parseImportSpecifiers(sources.get(f)!);
    const targets = specs
      .map((s) => resolveImport(f, s))
      .filter((t): t is string => Boolean(t && fileSet.has(t)));
    const heavy = targets.filter((t) => {
      const rel = posixRel(t);
      return (
        fileImportsServerOnly(sources.get(t)!) ||
        HEAVY_BARREL_HINTS.some((h) => rel.includes(h))
      );
    });
    if (targets.length >= 3 && heavy.length > 0) {
      findings.push({
        id: nextId(),
        kind: "barrel_heavy",
        title: "Barrel (index) velk smagu moduli",
        path: posixRel(f),
        detail: `Re-exporti: ${heavy.map(posixRel).join(", ")}`,
        risk: "Viena smalka importa rinda ievelk visu smago kopu (lēnāks build, nejaušs server-only).",
        recommendation: "Tiešie importi uz konkrētu failu vai šārs barrel tikai tipiem/constants.",
      });
    }
  }

  for (const f of files) {
    const rel = posixRel(f);
    if (!provinPublicComponent(rel)) continue;
    const specs = parseImportSpecifiers(sources.get(f)!);
    for (const spec of specs) {
      if (!spec.includes("iriss")) continue;
      const target = resolveImport(f, spec);
      if (!target) continue;
      const targetRel = posixRel(target);
      if (isSharedIrissLib(targetRel)) continue;
      if (targetRel.includes("iriss")) {
        findings.push({
          id: nextId(),
          kind: "brand_mix",
          title: "PROVIN publiskais UI importē IRISS moduli",
          path: rel,
          detail: `${rel} importē ${spec} (${targetRel})`,
          risk: "Zīmolu sajaukšana, grūtāk atdalīt PROVIN un IRISS deployus.",
          recommendation: "Kopīgo loģiku turēt `lib/iriss-criteria-shared` vai jaunā `lib/shared-*` bez IRISS nosaukumiem UI.",
          decision: "lēmums Claude/Nils",
        });
      }
    }
  }

  for (const f of files) {
    const rel = posixRel(f);
    if (!rel.startsWith("lib/iriss") || rel.startsWith("lib/iriss-criteria-shared")) continue;
    const specs = parseImportSpecifiers(sources.get(f)!);
    for (const spec of specs) {
      const target = resolveImport(f, spec);
      if (!target) continue;
      const targetRel = posixRel(target);
      if (
        targetRel.startsWith("lib/client-report") ||
        targetRel.startsWith("lib/admin-ai-prompts") ||
        targetRel.startsWith("lib/source-summary")
      ) {
        findings.push({
          id: nextId(),
          kind: "brand_mix",
          title: "IRISS lib importē PROVIN audit/komentāru kodu",
          path: rel,
          detail: `${rel} -> ${targetRel}`,
          risk: "IRISS funkcijas piesaistītas PROVIN AI/komentāru pipeline (grūti izdalīt produktus).",
          recommendation: "Kopīgos Prompt/helper moduļus pārvietot uz neitrālu `lib/platform-*` vai atļauto koplietošanas slāni.",
          decision: "lēmums Claude/Nils",
        });
      }
    }
  }

  for (const f of files) {
    const rel = posixRel(f);
    if (!isB2bModule(rel)) continue;
    const specs = parseImportSpecifiers(sources.get(f)!);
    for (const spec of specs) {
      const target = resolveImport(f, spec);
      if (!target) continue;
      const targetRel = posixRel(target);
      if (!isProvinAdminLeakImport(targetRel)) continue;
      findings.push({
        id: nextId(),
        kind: "b2b_provin_leak",
        title: "B2B kods importē PROVIN admin/store",
        path: rel,
        detail: `${rel} -> ${targetRel}`,
        risk: "Partneru plūsma saistīta ar admin order draft un iekšējiem veikaliem - grūtāk izolēt B2B API.",
        recommendation:
          "Definēt `lib/b2b-order-port.ts` (interface) un implementāciju servera slānī; B2B moduļi importē tikai portu un tipus.",
        decision: "lēmums Claude/Nils",
      });
    }
  }

  const dedupe = new Map<string, AuditFinding>();
  for (const finding of findings) {
    const key = `${finding.kind}|${finding.path}|${finding.detail}`;
    if (!dedupe.has(key)) dedupe.set(key, finding);
  }

  const unique = [...dedupe.values()].sort((a, b) => a.id.localeCompare(b.id));
  let renum = 1;
  for (const f of unique) {
    f.id = `CIRC-${String(renum++).padStart(3, "0")}`;
  }

  return { scannedFiles: files.length, findings: unique };
}