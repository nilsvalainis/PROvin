import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

/**
 * Statisko importu grafs testiem: kādi projekta faili nonāk pārlūka gabalā, ja lapa importē `entry`.
 * `import type` un tikai tipiem lietoti importi neskaitās (TypeScript tos izmet). `import()` pēc izvēles.
 */
const ROOT = process.cwd();
const cache = new Map<string, { statics: string[]; dynamics: string[] }>();

function resolve(from: string, spec: string): string | null {
  const base = spec.startsWith("@/")
    ? path.join(ROOT, spec.slice(2))
    : spec.startsWith(".")
      ? path.resolve(path.dirname(from), spec)
      : null;
  if (!base) return null;
  for (const ext of ["", ".ts", ".tsx", ".mjs", ".js", "/index.ts", "/index.tsx"]) {
    const p = base + ext;
    if (fs.existsSync(p) && fs.statSync(p).isFile()) return p;
  }
  return null;
}

function importsOf(file: string): { statics: string[]; dynamics: string[] } {
  const hit = cache.get(file);
  if (hit) return hit;
  const out = { statics: [] as string[], dynamics: [] as string[] };
  cache.set(file, out);
  if (!/\.(tsx?|m?js)$/.test(file)) return out;
  const js = ts.transpileModule(fs.readFileSync(file, "utf8"), {
    fileName: file,
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ESNext, jsx: ts.JsxEmit.Preserve },
  }).outputText;
  const add = (list: string[], spec: string) => {
    const r = resolve(file, spec);
    if (r) list.push(r);
  };
  for (const n of ts.createSourceFile("m.jsx", js, ts.ScriptTarget.ESNext, false, ts.ScriptKind.JSX).statements) {
    if ((ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) && n.moduleSpecifier && ts.isStringLiteral(n.moduleSpecifier)) {
      add(out.statics, n.moduleSpecifier.text);
    }
  }
  for (const m of js.matchAll(/\bimport\(\s*["']([^"']+)["']\s*\)/g)) add(out.dynamics, m[1]!);
  return out;
}

/** Visi sasniedzamie faili (relatīvi) -> kurš failu importē pirmais (kļūdas ziņai). */
export function reachableModules(entry: string, opts: { dynamic?: boolean } = {}): Map<string, string | null> {
  const start = path.join(ROOT, entry);
  const seen = new Map<string, string | null>([[start, null]]);
  const queue = [start];
  while (queue.length > 0) {
    const f = queue.shift()!;
    const { statics, dynamics } = importsOf(f);
    for (const d of opts.dynamic ? [...statics, ...dynamics] : statics) {
      if (seen.has(d)) continue;
      seen.set(d, f);
      queue.push(d);
    }
  }
  const rel = (p: string) => path.relative(ROOT, p).split(path.sep).join("/");
  return new Map([...seen].map(([k, v]) => [rel(k), v === null ? null : rel(v)]));
}

/** `a > b > c` ceļš līdz modulim, lai testa kļūda uzreiz rāda, kurš imports to ievilka. */
export function importChain(graph: Map<string, string | null>, target: string): string {
  const chain: string[] = [];
  for (let cur: string | null | undefined = target; cur; cur = graph.get(cur)) chain.push(cur);
  return chain.reverse().join(" > ");
}
