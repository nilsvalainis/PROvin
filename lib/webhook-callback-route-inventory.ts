import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

/** Ārējās puses webhook / worker atzvana / cron maršruta klase. */
export type ExternalIngressKind =
  | "stripe_webhook"
  | "dropbox_webhook"
  | "relay_worker_callback"
  | "pdf_inbox_worker"
  | "ctr_ingest"
  | "ecsdd_worker_api"
  | "iriss_aivars_worker"
  | "iriss_sync"
  | "iriss_external_api"
  | "operator_integration"
  | "vercel_cron"
  | "blob_upload_callback"
  | "csp_ingest"
  | "public_analytics";

export type WebhookRouteRecord = {
  /** Ceļš no repoa saknes, piem. `app/api/webhooks/stripe/route.ts`. */
  file: string;
  /** API ceļš bez `route.ts`, piem. `/api/webhooks/stripe`. */
  apiPath: string;
  kind: ExternalIngressKind;
};

const RELAY_CALLBACK = /\/relay-callback\/route\.ts$/;
const WEBHOOKS = /^app\/api\/webhooks\//;
const CRON = /^app\/api\/cron\//;

function walkRouteFiles(dir: string, acc: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) walkRouteFiles(full, acc);
    else if (name === "route.ts") acc.push(full);
  }
  return acc;
}

export function discoverAppApiRouteFiles(repoRoot: string): string[] {
  const apiDir = join(repoRoot, "app", "api");
  return walkRouteFiles(apiDir).sort();
}

function apiPathFromFile(repoRoot: string, file: string): string {
  const rel = relative(repoRoot, file).replace(/\\/g, "/");
  const without = rel.replace(/^app\/api\//, "").replace(/\/route\.ts$/, "");
  const segments = without.split("/").map((seg) => (seg.startsWith("[") && seg.endsWith("]") ? `:${seg.slice(1, -1)}` : seg));
  return `/api/${segments.join("/")}`;
}

function classifyRouteFile(relFile: string): ExternalIngressKind | null {
  if (WEBHOOKS.test(relFile)) {
    if (relFile.includes("stripe")) return "stripe_webhook";
    if (relFile.includes("dropbox")) return "dropbox_webhook";
    return "stripe_webhook";
  }
  if (RELAY_CALLBACK.test(relFile)) return "relay_worker_callback";
  if (relFile === "app/api/csp-report/route.ts") return "csp_ingest";
  if (relFile === "app/api/vin-dekoders/event/route.ts") return "public_analytics";
  if (relFile === "app/api/operator-order/route.ts") return "operator_integration";
  if (relFile === "app/api/ctr/ingest/route.ts") return "ctr_ingest";
  if (relFile === "app/api/iriss/pavadzimes/sync/route.ts") return "iriss_sync";
  if (relFile.startsWith("app/api/iriss/aivars/")) return "iriss_aivars_worker";
  if (
    relFile === "app/api/iriss/csdd-registrs/route.ts" ||
    relFile.startsWith("app/api/iriss/logistics/")
  ) {
    return "iriss_external_api";
  }
  if (
    relFile === "app/api/ecsdd/relay-callback/route.ts" ||
    relFile === "app/api/ecsdd/pdf-inbox/route.ts" ||
    relFile === "app/api/ecsdd/paid-sms/route.ts"
  ) {
    return relFile.endsWith("relay-callback/route.ts") ? "relay_worker_callback" : "ecsdd_worker_api";
  }
  if (relFile === "app/api/carfax/pdf-inbox/route.ts" || relFile === "app/api/carvertical/login-code/route.ts") {
    return "pdf_inbox_worker";
  }
  if (relFile === "app/api/admin/notify-blob-upload/route.ts" || relFile === "app/api/admin/copilot/pdf-blob-upload/route.ts") {
    return "blob_upload_callback";
  }
  if (CRON.test(relFile)) return "vercel_cron";
  return null;
}

const MANUAL_EXTERNAL_ROUTES: WebhookRouteRecord[] = [
  {
    file: "app/api/carvertical/relay-callback/route.ts",
    apiPath: "/api/carvertical/relay-callback",
    kind: "relay_worker_callback",
  },
  {
    file: "app/api/autodna/relay-callback/route.ts",
    apiPath: "/api/autodna/relay-callback",
    kind: "relay_worker_callback",
  },
  {
    file: "app/api/ltab/relay-callback/route.ts",
    apiPath: "/api/ltab/relay-callback",
    kind: "relay_worker_callback",
  },
  {
    file: "app/api/traficom/relay-callback/route.ts",
    apiPath: "/api/traficom/relay-callback",
    kind: "relay_worker_callback",
  },
];

/** Statiski atrod visus ārējos webhook / callback / cron ienākošos maršrutus. */
export function listExternalIngressRoutes(repoRoot: string): WebhookRouteRecord[] {
  const files = discoverAppApiRouteFiles(repoRoot);
  const out: WebhookRouteRecord[] = [];
  for (const abs of files) {
    const rel = relative(repoRoot, abs).replace(/\\/g, "/");
    const kind = classifyRouteFile(rel);
    if (!kind) continue;
    out.push({ file: rel, apiPath: apiPathFromFile(repoRoot, abs), kind });
  }
  const byFile = new Map(out.map((r) => [r.file, r]));
  for (const manual of MANUAL_EXTERNAL_ROUTES) {
    if (!byFile.has(manual.file)) byFile.set(manual.file, manual);
  }
  return [...byFile.values()].sort((a, b) => a.file.localeCompare(b.file));
}

export function readRouteSource(repoRoot: string, relFile: string): string {
  return readFileSync(join(repoRoot, relFile), "utf8");
}