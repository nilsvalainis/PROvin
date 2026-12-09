import fs from "node:fs";
import path from "node:path";

/** Segmenti, kas nav «publisks bez admin/partner/iriss pieslēgšanās» (cron, webhook u.c.). */
const PATH_EXCLUDE = [
  "/admin/",
  "/partner/",
  "/iriss/",
  "/cron/",
  "/webhooks/",
  "relay-callback",
  "/ecsdd/",
  "/b2b-demo/",
] as const;

function routeFileToApiPath(routeFile: string, apiRoot: string): string {
  const rel = path.relative(apiRoot, routeFile).replace(/\\/g, "/");
  const withoutRoute = rel.replace(/\/route\.ts$/, "");
  const withParams = withoutRoute.replace(/\[([^\]]+)\]/g, ":$1");
  return `/api/${withParams}`;
}

/** Sākno app/api mapes route.ts failiem; izlaiž admin, partner, iriss, cron un webhook. */
export function listPublicApiRoutePaths(apiRoot = path.join(process.cwd(), "app/api")): string[] {
  const out: string[] = [];

  function walk(dir: string) {
    for (const name of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, name.name);
      if (name.isDirectory()) {
        walk(full);
        continue;
      }
      if (name.name !== "route.ts") continue;
      const normalized = full.replace(/\\/g, "/");
      if (PATH_EXCLUDE.some((seg) => normalized.includes(seg))) continue;
      out.push(routeFileToApiPath(full, apiRoot));
    }
  }

  walk(apiRoot);
  return out.sort();
}

/** Dokumentēts saraksts (2026-12): sinhronizācijas tests pret `listPublicApiRoutePaths`. */
export const DOCUMENTED_PUBLIC_API_ROUTES: readonly string[] = [
  "/api/ad-visit",
  "/api/ai/analyze",
  "/api/atskaite/:token",
  "/api/blog-comments",
  "/api/blog-views",
  "/api/business-link/checkout",
  "/api/carfax/pdf-inbox",
  "/api/carvertical/login-code",
  "/api/checkout",
  "/api/checkout/mini-csdd",
  "/api/checkout/test-pricing",
  "/api/checkout/upsell",
  "/api/client-link/checkout",
  "/api/csp-report",
  "/api/ctr/ingest",
  "/api/invoice/download",
  "/api/iriss-offer-link/respond",
  "/api/iriss-piedavajums/respond",
  "/api/izvele/:token",
  "/api/izvele/:token/foto/:n",
  "/api/listing-peek",
  "/api/operator-order",
  "/api/provin-select-consultation",
  "/api/sample-report-click",
  "/api/vin-dekoders",
  "/api/vin-dekoders/event",
] as const;

export type PublicApiGapPriority = "P1" | "P2";

export type PublicApiKnownGap = {
  route: string;
  priority: PublicApiGapPriority;
  issue: string;
};

/**
 * Zināmi aizsardzības trūkumi (kodu šajā PR nelabo). Tabula PR aprakstā.
 */
export const PUBLIC_API_KNOWN_GAPS: readonly PublicApiKnownGap[] = [
  {
    route: "POST /api/checkout/mini-csdd",
    priority: "P1",
    issue:
      "Publiski var izsaukt CSDD (`fetchCsddTechDataCounted`) tikai ar IP rate limit; nav dekodera dienas/mēneša kvotas (`decoderCsddBlocked`).",
  },
  {
    route: "POST /api/csp-report",
    priority: "P2",
    issue: "Nav IP rate limit (tikai 16 KiB ķermenis); iespējams reportu špams.",
  },
  {
    route: "POST /api/provin-select-consultation",
    priority: "P2",
    issue: "500 atbilde var atgriezt `detail` no kļūdas ziņas (iespējama iekšēja informācija).",
  },
  {
    route: "POST /api/listing-peek",
    priority: "P2",
    issue:
      "`after()` izsauc `runQuickEvalAuto` (ārējie avoti fonā); abuse ierobežo rate limit, bet nav globāla «neko maksas» ķeksna maršrutā.",
  },
] as const;