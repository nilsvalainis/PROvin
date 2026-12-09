/**
 * Statisks CORS / OPTIONS / Access-Control-* skart punktu saraksts PROVIN Next lietotnē.
 * Atjaunināt kopā ar lib/security-audit/cors-audit.test.ts un docs/cors-epasts-audits.md.
 */

export type CorsTouchpointKind = "middleware" | "next-config" | "vercel" | "route" | "relay";

export type CorsTouchpoint = {
  id: string;
  kind: CorsTouchpointKind;
  /** Repo saknes relatīvs ceļš. */
  path: string;
  summary: string;
  /** false = nav paredzēts atvērt cross-origin ar ACAO. */
  allowsCrossOriginBrowser?: boolean;
};

export const CORS_TOUCHPOINTS: readonly CorsTouchpoint[] = [
  {
    id: "middleware-api-gate",
    kind: "middleware",
    path: "middleware.ts",
    summary:
      "/api/admin/* sesija + CSRF Origin; /api/partner/* POST/PUT/PATCH/DELETE ar to pašu Origin loģiku. Nav Access-Control-Allow-Origin.",
    allowsCrossOriginBrowser: false,
  },
  {
    id: "middleware-matcher-admin",
    kind: "middleware",
    path: "middleware.ts",
    summary: "matcher ietver /api/admin/:path* (arī ceļi ar punktu faila nosaukumā).",
    allowsCrossOriginBrowser: false,
  },
  {
    id: "lib-admin-api-gate",
    kind: "middleware",
    path: "lib/admin-api-gate.ts",
    summary: "allowedAdminApiOrigins, adminApiOriginAllowed, decideAdminApiGate, decidePartnerApiCsrf.",
    allowsCrossOriginBrowser: false,
  },
  {
    id: "next-config-security-headers",
    kind: "next-config",
    path: "next.config.ts",
    summary: "async headers(): CSP, HSTS, X-Frame-Options u.c. Bez CORS ACAO.",
    allowsCrossOriginBrowser: false,
  },
  {
    id: "vercel-json",
    kind: "vercel",
    path: "vercel.json",
    summary: "Funkciju maxDuration un crons; bez CORS galviņu.",
    allowsCrossOriginBrowser: false,
  },
  {
    id: "api-checkout-route",
    kind: "route",
    path: "app/api/checkout/route.ts",
    summary: "Publisks POST bez ACAO (cross-origin lasījums bloķēts bez Access-Control-Allow-Origin).",
    allowsCrossOriginBrowser: false,
  },
  {
    id: "api-listing-peek-route",
    kind: "route",
    path: "app/api/listing-peek/route.ts",
    summary: "Publiska forma bez ACAO atbildes.",
    allowsCrossOriginBrowser: false,
  },
] as const;

/** Ļaunprātīgs Origin audita testiem. */
export const EVIL_ORIGIN = "https://evil.example";