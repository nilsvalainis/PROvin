/**
 * Atlikušie admin maršruti bez Vitest: bez sesijas 401 (vai dokumentēts izņēmums).
 * Ģenerēts no lib/api-route-coverage.ts (api-testi-6).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({ hasSession: false }));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/admin-auth", () => ({
  getAdminSession: vi.fn(async () => (auth.hasSession ? { email: "admin@test.local" } : null)),
  getAdminOrStaffActor: vi.fn(async () => (auth.hasSession ? { kind: "admin" as const } : null)),
  adminAuthConfigured: vi.fn(() => true),
  verifyAdminCredentials: vi.fn(() => false),
  setAdminSessionCookie: vi.fn(),
}));
vi.mock("@/lib/staff-auth", async () => {
  const { NextResponse } = await import("next/server");
  const deny = { ok: false as const, response: NextResponse.json({ error: "unauthorized" }, { status: 401 }) };
  return {
    getStaffSession: vi.fn(async () => null),
    getAdminOrStaffActor: vi.fn(async () => (auth.hasSession ? { kind: "admin" as const } : null)),
    requireIrissSectionApi: vi.fn(async () => deny),
    requireLogisticsApi: vi.fn(async () => deny),
    requireAdminOnlyApi: vi.fn(async () => deny),
    envAdminDisplayName: () => "Admin",
    setStaffSessionCookie: vi.fn(),
    signTotpChallenge: vi.fn(),
    verifyTotpChallenge: vi.fn(),
  };
});
vi.mock("@/lib/admin-login-guard-store", () => ({
  readAdminLoginGuard: vi.fn(async () => ({ allowed: true, delayMs: 0 })),
  noteAdminLoginFailure: vi.fn(),
  clearAdminLoginGuard: vi.fn(),
}));
vi.mock("@/lib/staff-store", () => ({
  appendStaffAudit: vi.fn(),
  authenticateStaffPassword: vi.fn(async () => ({ ok: false as const, error: "invalid" as const })),
  createStaffSession: vi.fn(),
  envAdminId: () => "env-admin",
  STAFF_LOGIN_MAX_ATTEMPTS: 10,
  STAFF_LOGIN_WINDOW_MS: 60_000,
  peekStaffInvite: vi.fn(async () => null),
  acceptStaffInvite: vi.fn(async ({ password }: { password?: string }) =>
    (password?.length ?? 0) < 12 ? { ok: false, error: "weak_password" } : { ok: false, error: "expired" },
  ),
}));
vi.mock("@/lib/staff-totp", () => ({ verifyTotpCode: vi.fn(() => false) }));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: vi.fn(async () => ({ ok: true, retryAfterSec: 0 })),
}));
vi.mock("@/lib/rate-limit-memory", () => ({
  checkRateLimit: vi.fn(() => ({ ok: true, retryAfterSec: 0 })),
}));

type Case = {
  label: string;
  importPath: string;
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  expectStatus: number;
  needsBody?: boolean;
  body?: unknown;
  params?: Record<string, string>;
};

const CASES: Case[] = [
  {
    "label": "admin/affected-client-reports",
    "importPath": "@/app/api/admin/affected-client-reports/route",
    "method": "GET",
    
    "expectStatus": 401,
    "needsBody": false
  },
  {
    "label": "admin/asv-photo/pdf-batch",
    "importPath": "@/app/api/admin/asv-photo/pdf-batch/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/asv-photo",
    "importPath": "@/app/api/admin/asv-photo/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/auto-records-photo/pdf-batch",
    "importPath": "@/app/api/admin/auto-records-photo/pdf-batch/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/auto-records-photo",
    "importPath": "@/app/api/admin/auto-records-photo/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/autodna/download",
    "importPath": "@/app/api/admin/autodna/download/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/autodna/fona/pdf",
    "importPath": "@/app/api/admin/autodna/fona/pdf/route",
    "method": "GET",
    
    "expectStatus": 401,
    "needsBody": false
  },
  {
    "label": "admin/autodna/get-report",
    "importPath": "@/app/api/admin/autodna/get-report/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/autodna/order-status",
    "importPath": "@/app/api/admin/autodna/order-status/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/carfax/inbox",
    "importPath": "@/app/api/admin/carfax/inbox/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/carvertical/pdf",
    "importPath": "@/app/api/admin/carvertical/pdf/route",
    "method": "GET",
    
    "expectStatus": 401,
    "needsBody": false
  },
  {
    "label": "admin/cc-vin-photo/pdf-batch",
    "importPath": "@/app/api/admin/cc-vin-photo/pdf-batch/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/cc-vin-photo",
    "importPath": "@/app/api/admin/cc-vin-photo/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/copilot/pdf-blob-upload",
    "importPath": "@/app/api/admin/copilot/pdf-blob-upload/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true,
    "body": { "type": "blob.generate-client-token" }
  },
  {
    "label": "admin/copilot/vendor-pdf",
    "importPath": "@/app/api/admin/copilot/vendor-pdf/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/csdd-tech-data",
    "importPath": "@/app/api/admin/csdd-tech-data/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/csp-reports",
    "importPath": "@/app/api/admin/csp-reports/route",
    "method": "GET",
    
    "expectStatus": 401,
    "needsBody": false
  },
  {
    "label": "admin/dealer-check/pdf",
    "importPath": "@/app/api/admin/dealer-check/pdf/route",
    "method": "GET",
    
    "expectStatus": 401,
    "needsBody": false
  },
  {
    "label": "admin/dealer-check/server-pdf",
    "importPath": "@/app/api/admin/dealer-check/server-pdf/route",
    "method": "GET",
    
    "expectStatus": 401,
    "needsBody": false
  },
  {
    "label": "admin/dealer-photos/pdf-batch",
    "importPath": "@/app/api/admin/dealer-photos/pdf-batch/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/debug/persistence",
    "importPath": "@/app/api/admin/debug/persistence/route",
    "method": "GET",
    
    "expectStatus": 401,
    "needsBody": false
  },
  {
    "label": "admin/ecsdd/paid/auto-send",
    "importPath": "@/app/api/admin/ecsdd/paid/auto-send/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/ecsdd/paid/auto-status",
    "importPath": "@/app/api/admin/ecsdd/paid/auto-status/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/ecsdd/paid/report",
    "importPath": "@/app/api/admin/ecsdd/paid/report/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/ecsdd/paid/sms-link",
    "importPath": "@/app/api/admin/ecsdd/paid/sms-link/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/ecsdd",
    "importPath": "@/app/api/admin/ecsdd/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/google-contacts/oauth/callback",
    "importPath": "@/app/api/admin/google-contacts/oauth/callback/route",
    "method": "GET",
    
    "expectStatus": 401,
    "needsBody": false
  },
  {
    "label": "admin/google-contacts/oauth",
    "importPath": "@/app/api/admin/google-contacts/oauth/route",
    "method": "GET",
    
    "expectStatus": 401,
    "needsBody": false
  },
  {
    "label": "admin/incident-photo/pdf-batch",
    "importPath": "@/app/api/admin/incident-photo/pdf-batch/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/incident-photo",
    "importPath": "@/app/api/admin/incident-photo/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/invoice/[sessionId]/pdf",
    "importPath": "@/app/api/admin/invoice/[sessionId]/pdf/route",
    "method": "GET",
    "params": {
      "sessionId": "cs_test_session_1"
    },
    "expectStatus": 401,
    "needsBody": false
  },
  {
    "label": "admin/invoice/[sessionId]",
    "importPath": "@/app/api/admin/invoice/[sessionId]/route",
    "method": "GET",
    "params": {
      "sessionId": "cs_test_session_1"
    },
    "expectStatus": 401,
    "needsBody": false
  },
  {
    "label": "admin/iriss-autoparks-v2/cela-bez-logistikas",
    "importPath": "@/app/api/admin/iriss-autoparks-v2/cela-bez-logistikas/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/iriss-autoparks-v2/cenu-lapa/[id]",
    "importPath": "@/app/api/admin/iriss-autoparks-v2/cenu-lapa/[id]/route",
    "method": "PATCH",
    "params": {
      "id": "00000000-0000-4000-8000-000000000001"
    },
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/iriss-autoparks-v2/dropbox-pareizot-saites",
    "importPath": "@/app/api/admin/iriss-autoparks-v2/dropbox-pareizot-saites/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/iriss-autoparks-v2/main-foto-atiestatit",
    "importPath": "@/app/api/admin/iriss-autoparks-v2/main-foto-atiestatit/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/iriss-autoparks-v2/pamatdati/[id]/foto/kandidati/[dropboxId]",
    "importPath": "@/app/api/admin/iriss-autoparks-v2/pamatdati/[id]/foto/kandidati/[dropboxId]/route",
    "method": "GET",
    "params": {
      "id": "00000000-0000-4000-8000-000000000001",
      "dropboxId": "dbx_test_1"
    },
    "expectStatus": 401,
    "needsBody": false
  },
  {
    "label": "admin/iriss-autoparks-v2/pamatdati/[id]/foto/kandidati",
    "importPath": "@/app/api/admin/iriss-autoparks-v2/pamatdati/[id]/foto/kandidati/route",
    "method": "GET",
    "params": {
      "id": "00000000-0000-4000-8000-000000000001"
    },
    "expectStatus": 401,
    "needsBody": false
  },
  {
    "label": "admin/iriss-autoparks-v2/pamatdati/[id]/foto",
    "importPath": "@/app/api/admin/iriss-autoparks-v2/pamatdati/[id]/foto/route",
    "method": "POST",
    "params": {
      "id": "00000000-0000-4000-8000-000000000001"
    },
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/iriss-autoparks-v2/pamatdati/[id]/saite",
    "importPath": "@/app/api/admin/iriss-autoparks-v2/pamatdati/[id]/saite/route",
    "method": "POST",
    "params": {
      "id": "00000000-0000-4000-8000-000000000001"
    },
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/iriss-autoparks-v2/pamatdati/bulk-import",
    "importPath": "@/app/api/admin/iriss-autoparks-v2/pamatdati/bulk-import/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/iriss-autoparks-v2/serviss/[id]/faili/[fileId]",
    "importPath": "@/app/api/admin/iriss-autoparks-v2/serviss/[id]/faili/[fileId]/route",
    "method": "GET",
    "params": {
      "id": "00000000-0000-4000-8000-000000000001",
      "fileId": "file_test_1"
    },
    "expectStatus": 401,
    "needsBody": false
  },
  {
    "label": "admin/iriss-autoparks-v2/serviss/[id]/rekini/[invoiceId]/ai",
    "importPath": "@/app/api/admin/iriss-autoparks-v2/serviss/[id]/rekini/[invoiceId]/ai/route",
    "method": "POST",
    "params": {
      "id": "00000000-0000-4000-8000-000000000001",
      "invoiceId": "inv_test_1"
    },
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/iriss-autoparks-v2/vesture/[id]",
    "importPath": "@/app/api/admin/iriss-autoparks-v2/vesture/[id]/route",
    "method": "GET",
    "params": {
      "id": "00000000-0000-4000-8000-000000000001"
    },
    "expectStatus": 401,
    "needsBody": false
  },
  {
    "label": "admin/iriss-listings/damage-translate",
    "importPath": "@/app/api/admin/iriss-listings/damage-translate/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/iriss-listings/login",
    "importPath": "@/app/api/admin/iriss-listings/login/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/iriss-listings/marks",
    "importPath": "@/app/api/admin/iriss-listings/marks/route",
    "method": "PATCH",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/iriss-listings/match-status",
    "importPath": "@/app/api/admin/iriss-listings/match-status/route",
    "method": "PATCH",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/iriss-listings/order-ov",
    "importPath": "@/app/api/admin/iriss-listings/order-ov/route",
    "method": "PUT",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/iriss-listings/photos-zip",
    "importPath": "@/app/api/admin/iriss-listings/photos-zip/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/iriss-listings/search-costs",
    "importPath": "@/app/api/admin/iriss-listings/search-costs/route",
    "method": "PUT",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/iriss-listings/session-health",
    "importPath": "@/app/api/admin/iriss-listings/session-health/route",
    "method": "GET",
    
    "expectStatus": 401,
    "needsBody": false
  },
  {
    "label": "admin/iriss-listings/vin-ocr",
    "importPath": "@/app/api/admin/iriss-listings/vin-ocr/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/iriss-logistics/address-place",
    "importPath": "@/app/api/admin/iriss-logistics/address-place/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/iriss-logistics/address-suggest",
    "importPath": "@/app/api/admin/iriss-logistics/address-suggest/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/iriss-logistics/autoparks/[id]/files",
    "importPath": "@/app/api/admin/iriss-logistics/autoparks/[id]/files/route",
    "method": "POST",
    "params": {
      "id": "00000000-0000-4000-8000-000000000001"
    },
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/iriss-logistics/autoparks/dropbox-migrate",
    "importPath": "@/app/api/admin/iriss-logistics/autoparks/dropbox-migrate/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/iriss-logistics/autoparks/dropbox-sync",
    "importPath": "@/app/api/admin/iriss-logistics/autoparks/dropbox-sync/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/iriss-logistics/autoparks/sasaiste",
    "importPath": "@/app/api/admin/iriss-logistics/autoparks/sasaiste/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/iriss-logistics/cabinet-prefs",
    "importPath": "@/app/api/admin/iriss-logistics/cabinet-prefs/route",
    "method": "PATCH",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/iriss-logistics/directions",
    "importPath": "@/app/api/admin/iriss-logistics/directions/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/iriss-logistics/maps-config",
    "importPath": "@/app/api/admin/iriss-logistics/maps-config/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/iriss-logistics/maps-usage",
    "importPath": "@/app/api/admin/iriss-logistics/maps-usage/route",
    "method": "GET",
    
    "expectStatus": 401,
    "needsBody": false
  },
  {
    "label": "admin/iriss-logistics/parse-listing",
    "importPath": "@/app/api/admin/iriss-logistics/parse-listing/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/iriss-logistics/points",
    "importPath": "@/app/api/admin/iriss-logistics/points/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/iriss-logistics/route-templates/[id]",
    "importPath": "@/app/api/admin/iriss-logistics/route-templates/[id]/route",
    "method": "PATCH",
    "params": {
      "id": "00000000-0000-4000-8000-000000000001"
    },
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/iriss-logistics/route-templates",
    "importPath": "@/app/api/admin/iriss-logistics/route-templates/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/iriss-marketplace/estimate",
    "importPath": "@/app/api/admin/iriss-marketplace/estimate/route",
    "method": "GET",
    
    "expectStatus": 401,
    "needsBody": false
  },
  {
    "label": "admin/iriss-marketplace/load",
    "importPath": "@/app/api/admin/iriss-marketplace/load/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/iriss-marketplace/status",
    "importPath": "@/app/api/admin/iriss-marketplace/status/route",
    "method": "GET",
    
    "expectStatus": 401,
    "needsBody": false
  },
  {
    "label": "admin/iriss-marketplace/usage",
    "importPath": "@/app/api/admin/iriss-marketplace/usage/route",
    "method": "GET",
    
    "expectStatus": 401,
    "needsBody": false
  },
  {
    "label": "admin/iriss-pasutijumi/[id]/client-links",
    "importPath": "@/app/api/admin/iriss-pasutijumi/[id]/client-links/route",
    "method": "GET",
    "params": {
      "id": "00000000-0000-4000-8000-000000000001"
    },
    "expectStatus": 401,
    "needsBody": false
  },
  {
    "label": "admin/iriss-pasutijumi/[id]/dzintarzeme-tame",
    "importPath": "@/app/api/admin/iriss-pasutijumi/[id]/dzintarzeme-tame/route",
    "method": "POST",
    "params": {
      "id": "00000000-0000-4000-8000-000000000001"
    },
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/iriss-pasutijumi/[id]/generated-document/[docId]",
    "importPath": "@/app/api/admin/iriss-pasutijumi/[id]/generated-document/[docId]/route",
    "method": "GET",
    "params": {
      "id": "00000000-0000-4000-8000-000000000001",
      "docId": "doc_test_1"
    },
    "expectStatus": 401,
    "needsBody": false
  },
  {
    "label": "admin/iriss-pasutijumi/[id]/google-contact",
    "importPath": "@/app/api/admin/iriss-pasutijumi/[id]/google-contact/route",
    "method": "POST",
    "params": {
      "id": "00000000-0000-4000-8000-000000000001"
    },
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/iriss-pasutijumi/[id]/offer/[offerId]/client-link",
    "importPath": "@/app/api/admin/iriss-pasutijumi/[id]/offer/[offerId]/client-link/route",
    "method": "POST",
    "params": {
      "id": "00000000-0000-4000-8000-000000000001",
      "offerId": "off_test_1"
    },
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/iriss-pasutijumi/[id]/offer/[offerId]/photo/[attId]",
    "importPath": "@/app/api/admin/iriss-pasutijumi/[id]/offer/[offerId]/photo/[attId]/route",
    "method": "GET",
    "params": {
      "id": "00000000-0000-4000-8000-000000000001",
      "offerId": "off_test_1",
      "attId": "att_test_1"
    },
    "expectStatus": 401,
    "needsBody": false
  },
  {
    "label": "admin/iriss-pasutijumi/[id]/offer/[offerId]/print",
    "importPath": "@/app/api/admin/iriss-pasutijumi/[id]/offer/[offerId]/print/route",
    "method": "GET",
    "params": {
      "id": "00000000-0000-4000-8000-000000000001",
      "offerId": "off_test_1"
    },
    "expectStatus": 401,
    "needsBody": false
  },
  {
    "label": "admin/iriss-pasutijumi/[id]/print",
    "importPath": "@/app/api/admin/iriss-pasutijumi/[id]/print/route",
    "method": "GET",
    "params": {
      "id": "00000000-0000-4000-8000-000000000001"
    },
    "expectStatus": 401,
    "needsBody": false
  },
  {
    "label": "admin/iriss-pasutijumi/[id]/read-listing",
    "importPath": "@/app/api/admin/iriss-pasutijumi/[id]/read-listing/route",
    "method": "POST",
    "params": {
      "id": "00000000-0000-4000-8000-000000000001"
    },
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/iriss-pasutijumi/[id]/room-hits",
    "importPath": "@/app/api/admin/iriss-pasutijumi/[id]/room-hits/route",
    "method": "GET",
    "params": {
      "id": "00000000-0000-4000-8000-000000000001"
    },
    "expectStatus": 401,
    "needsBody": false
  },
  {
    "label": "admin/iriss-pasutijumi/[id]",
    "importPath": "@/app/api/admin/iriss-pasutijumi/[id]/route",
    "method": "PATCH",
    "params": {
      "id": "00000000-0000-4000-8000-000000000001"
    },
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/iriss-pasutijumi/export",
    "importPath": "@/app/api/admin/iriss-pasutijumi/export/route",
    "method": "GET",
    
    "expectStatus": 401,
    "needsBody": false
  },
  {
    "label": "admin/iriss-pasutijumi/google-contacts-backfill",
    "importPath": "@/app/api/admin/iriss-pasutijumi/google-contacts-backfill/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/iriss-piedavajumi/[id]/foto/[n]",
    "importPath": "@/app/api/admin/iriss-piedavajumi/[id]/foto/[n]/route",
    "method": "GET",
    "params": {
      "id": "00000000-0000-4000-8000-000000000001",
      "n": "1"
    },
    "expectStatus": 401,
    "needsBody": false
  },
  {
    "label": "admin/iriss-piedavajumi/cars",
    "importPath": "@/app/api/admin/iriss-piedavajumi/cars/route",
    "method": "GET",
    
    "expectStatus": 401,
    "needsBody": false
  },
  {
    "label": "admin/iriss-scan/[id]",
    "importPath": "@/app/api/admin/iriss-scan/[id]/route",
    "method": "PATCH",
    "params": {
      "id": "00000000-0000-4000-8000-000000000001"
    },
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/iriss-scan/ecarstrade-links",
    "importPath": "@/app/api/admin/iriss-scan/ecarstrade-links/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/iriss-scan",
    "importPath": "@/app/api/admin/iriss-scan/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/iriss/autoparks/accepted-for-trade",
    "importPath": "@/app/api/admin/iriss/autoparks/accepted-for-trade/route",
    "method": "GET",
    
    "expectStatus": 401,
    "needsBody": false
  },
  {
    "label": "admin/iriss/logistika/points",
    "importPath": "@/app/api/admin/iriss/logistika/points/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/iriss/logistika/print",
    "importPath": "@/app/api/admin/iriss/logistika/print/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/iriss/logistika/route",
    "importPath": "@/app/api/admin/iriss/logistika/route/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/iriss/logistika/totp",
    "importPath": "@/app/api/admin/iriss/logistika/totp/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/iriss/logistika/trips",
    "importPath": "@/app/api/admin/iriss/logistika/trips/route",
    "method": "GET",
    
    "expectStatus": 401,
    "needsBody": false
  },
  {
    "label": "admin/iriss/vpn",
    "importPath": "@/app/api/admin/iriss/vpn/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/izmaksas/thresholds",
    "importPath": "@/app/api/admin/izmaksas/thresholds/route",
    "method": "GET",
    
    "expectStatus": 401,
    "needsBody": false
  },
  {
    "label": "admin/kfzgutachten/list",
    "importPath": "@/app/api/admin/kfzgutachten/list/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/kfzgutachten/parse",
    "importPath": "@/app/api/admin/kfzgutachten/parse/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/limits",
    "importPath": "@/app/api/admin/limits/route",
    "method": "GET",
    
    "expectStatus": 401,
    "needsBody": false
  },
  {
    "label": "admin/listing-analysis-photo/pdf-batch",
    "importPath": "@/app/api/admin/listing-analysis-photo/pdf-batch/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/listing-analysis-photo",
    "importPath": "@/app/api/admin/listing-analysis-photo/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/listing-cover-from-photo",
    "importPath": "@/app/api/admin/listing-cover-from-photo/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/listing-peek-comment",
    "importPath": "@/app/api/admin/listing-peek-comment/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/listing-peek-photo",
    "importPath": "@/app/api/admin/listing-peek-photo/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/listing-peeks/open-count",
    "importPath": "@/app/api/admin/listing-peeks/open-count/route",
    "method": "GET",
    
    "expectStatus": 401,
    "needsBody": false
  },
  {
    "label": "admin/login",
    "importPath": "@/app/api/admin/login/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true,
    "body": { "username": "nobody", "password": "wrong-password-12" }
  },
  {
    "label": "admin/ltab/apply",
    "importPath": "@/app/api/admin/ltab/apply/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/ltab/pdf",
    "importPath": "@/app/api/admin/ltab/pdf/route",
    "method": "GET",
    
    "expectStatus": 401,
    "needsBody": false
  },
  {
    "label": "admin/ltab",
    "importPath": "@/app/api/admin/ltab/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/menu-layout",
    "importPath": "@/app/api/admin/menu-layout/route",
    "method": "PUT",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/message-templates/[id]/history/[ts]/restore",
    "importPath": "@/app/api/admin/message-templates/[id]/history/[ts]/restore/route",
    "method": "POST",
    "params": {
      "id": "00000000-0000-4000-8000-000000000001",
      "ts": "2026-01-01T00-00-00-000Z"
    },
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/message-templates/[id]/history/[ts]",
    "importPath": "@/app/api/admin/message-templates/[id]/history/[ts]/route",
    "method": "GET",
    "params": {
      "id": "00000000-0000-4000-8000-000000000001",
      "ts": "2026-01-01T00-00-00-000Z"
    },
    "expectStatus": 401,
    "needsBody": false
  },
  {
    "label": "admin/message-templates/[id]/history",
    "importPath": "@/app/api/admin/message-templates/[id]/history/route",
    "method": "GET",
    "params": {
      "id": "00000000-0000-4000-8000-000000000001"
    },
    "expectStatus": 401,
    "needsBody": false
  },
  {
    "label": "admin/message-templates/[id]/reset",
    "importPath": "@/app/api/admin/message-templates/[id]/reset/route",
    "method": "POST",
    "params": {
      "id": "00000000-0000-4000-8000-000000000001"
    },
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/message-templates/[id]",
    "importPath": "@/app/api/admin/message-templates/[id]/route",
    "method": "PUT",
    "params": {
      "id": "00000000-0000-4000-8000-000000000001"
    },
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/message-templates/[id]/test",
    "importPath": "@/app/api/admin/message-templates/[id]/test/route",
    "method": "POST",
    "params": {
      "id": "00000000-0000-4000-8000-000000000001"
    },
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/message-templates",
    "importPath": "@/app/api/admin/message-templates/route",
    "method": "GET",
    
    "expectStatus": 401,
    "needsBody": false
  },
  {
    "label": "admin/message-templates/whatsapp-prefill",
    "importPath": "@/app/api/admin/message-templates/whatsapp-prefill/route",
    "method": "GET",
    
    "expectStatus": 401,
    "needsBody": false
  },
  {
    "label": "admin/notify-blob-upload",
    "importPath": "@/app/api/admin/notify-blob-upload/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true,
    "body": { "type": "blob.generate-client-token" }
  },
  {
    "label": "admin/orders/active-count",
    "importPath": "@/app/api/admin/orders/active-count/route",
    "method": "GET",
    
    "expectStatus": 401,
    "needsBody": false
  },
  {
    "label": "admin/orders/export",
    "importPath": "@/app/api/admin/orders/export/route",
    "method": "GET",
    
    "expectStatus": 401,
    "needsBody": false
  },
  {
    "label": "admin/orders/unread-ids",
    "importPath": "@/app/api/admin/orders/unread-ids/route",
    "method": "GET",
    
    "expectStatus": 401,
    "needsBody": false
  },
  {
    "label": "admin/outvin/capabilities",
    "importPath": "@/app/api/admin/outvin/capabilities/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/outvin/history",
    "importPath": "@/app/api/admin/outvin/history/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/outvin/purchase",
    "importPath": "@/app/api/admin/outvin/purchase/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/partner-leads/[id]",
    "importPath": "@/app/api/admin/partner-leads/[id]/route",
    "method": "PATCH",
    "params": {
      "id": "00000000-0000-4000-8000-000000000001"
    },
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/partners/[id]/embed",
    "importPath": "@/app/api/admin/partners/[id]/embed/route",
    "method": "PATCH",
    "params": {
      "id": "00000000-0000-4000-8000-000000000001"
    },
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/partners",
    "importPath": "@/app/api/admin/partners/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/partners/unseen-count",
    "importPath": "@/app/api/admin/partners/unseen-count/route",
    "method": "GET",
    
    "expectStatus": 401,
    "needsBody": false
  },
  {
    "label": "admin/pkd-commission-invoice/[invoiceId]",
    "importPath": "@/app/api/admin/pkd-commission-invoice/[invoiceId]/route",
    "method": "PUT",
    "params": {
      "invoiceId": "inv_test_1"
    },
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/pkd-commission-invoice/create",
    "importPath": "@/app/api/admin/pkd-commission-invoice/create/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/pkd-commission-invoice/pdf",
    "importPath": "@/app/api/admin/pkd-commission-invoice/pdf/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/pro-today",
    "importPath": "@/app/api/admin/pro-today/route",
    "method": "GET",
    
    "expectStatus": 401,
    "needsBody": false
  },
  {
    "label": "admin/push",
    "importPath": "@/app/api/admin/push/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/scrape-listing",
    "importPath": "@/app/api/admin/scrape-listing/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/search",
    "importPath": "@/app/api/admin/search/route",
    "method": "GET",
    
    "expectStatus": 401,
    "needsBody": false
  },
  {
    "label": "admin/source-block-photo/pdf-batch",
    "importPath": "@/app/api/admin/source-block-photo/pdf-batch/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/source-block-photo",
    "importPath": "@/app/api/admin/source-block-photo/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/sources/asv",
    "importPath": "@/app/api/admin/sources/asv/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/sources/joj",
    "importPath": "@/app/api/admin/sources/joj/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/sources/oneautoapi",
    "importPath": "@/app/api/admin/sources/oneautoapi/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/sources/speckr",
    "importPath": "@/app/api/admin/sources/speckr/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/sources/thecarapi/photo",
    "importPath": "@/app/api/admin/sources/thecarapi/photo/route",
    "method": "GET",
    
    "expectStatus": 401,
    "needsBody": false
  },
  {
    "label": "admin/staff/accept-invite",
    "importPath": "@/app/api/admin/staff/accept-invite/route",
    "method": "POST",
    
    "expectStatus": 400,
    "needsBody": true,
    "body": { "token": "invite-token-test-1234", "password": "short" }
  },
  {
    "label": "admin/traficom/apply",
    "importPath": "@/app/api/admin/traficom/apply/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/traficom/pdf",
    "importPath": "@/app/api/admin/traficom/pdf/route",
    "method": "GET",
    
    "expectStatus": 401,
    "needsBody": false
  },
  {
    "label": "admin/traficom",
    "importPath": "@/app/api/admin/traficom/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/traficom/session",
    "importPath": "@/app/api/admin/traficom/session/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/unpaid-orders/[sessionId]/preview",
    "importPath": "@/app/api/admin/unpaid-orders/[sessionId]/preview/route",
    "method": "GET",
    "params": {
      "sessionId": "cs_test_session_1"
    },
    "expectStatus": 401,
    "needsBody": false
  },
  {
    "label": "admin/vendor-archive-photos/move",
    "importPath": "@/app/api/admin/vendor-archive-photos/move/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/vendor-archive-photos",
    "importPath": "@/app/api/admin/vendor-archive-photos/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/vin-memory-archive",
    "importPath": "@/app/api/admin/vin-memory-archive/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/vin-memory",
    "importPath": "@/app/api/admin/vin-memory/route",
    "method": "GET",
    
    "expectStatus": 401,
    "needsBody": false
  },
  {
    "label": "admin/vin-scan/history",
    "importPath": "@/app/api/admin/vin-scan/history/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/vin-scan/smartid",
    "importPath": "@/app/api/admin/vin-scan/smartid/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/vin-scan/traficom",
    "importPath": "@/app/api/admin/vin-scan/traficom/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  },
  {
    "label": "admin/vin-sources/fetch",
    "importPath": "@/app/api/admin/vin-sources/fetch/route",
    "method": "POST",
    
    "expectStatus": 401,
    "needsBody": true
  }
];

beforeEach(() => {
  auth.hasSession = false;
});

describe.each(CASES)("$label", ({ importPath, method, expectStatus, needsBody, body, params }) => {
  it(`bez sesijas ${expectStatus}`, async () => {
    const mod = await import(importPath);
    const handler = mod[method] as (req: Request, c?: unknown) => Promise<Response>;
    const url = params
      ? "http://localhost/" + Object.values(params).join("/")
      : "http://localhost/";
    const ctx = params ? { params: Promise.resolve(params) } : undefined;
    const payload = needsBody ? JSON.stringify(body ?? {}) : undefined;
    const res = await handler(
      new Request(url, {
        method,
        headers: needsBody ? { "Content-Type": "application/json" } : undefined,
        body: payload,
      }),
      ctx,
    );
    expect(res.status).toBe(expectStatus);
  }, 45_000);
});
