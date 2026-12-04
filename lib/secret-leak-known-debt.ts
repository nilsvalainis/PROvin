import type { SecretLeakFinding } from "./secret-leak-scan";

/** Zināmais parāds (P2). Jaunus trūkumus pievieno šeit ar pārskatīšanu. */
export const KNOWN_SECRET_LEAK_DEBT: readonly SecretLeakFinding[] = [
  {
    "id": "missing-server-only|lib/admin-morning-summary-email.ts|lieto noslēpumus (CRON_SECRET) bez import \"server-only\"",
    "rule": "missing-server-only",
    "priority": "P2",
    "file": "lib/admin-morning-summary-email.ts",
    "detail": "lieto noslēpumus (CRON_SECRET) bez import \"server-only\""
  },
  {
    "id": "missing-server-only|lib/cron-bearer.ts|lieto noslēpumus (CRON_SECRET) bez import \"server-only\"",
    "rule": "missing-server-only",
    "priority": "P2",
    "file": "lib/cron-bearer.ts",
    "detail": "lieto noslēpumus (CRON_SECRET) bez import \"server-only\""
  },
  {
    "id": "missing-server-only|lib/marketplace/apify-client.ts|lieto noslēpumus (APIFY_TOKEN) bez import \"server-only\"",
    "rule": "missing-server-only",
    "priority": "P2",
    "file": "lib/marketplace/apify-client.ts",
    "detail": "lieto noslēpumus (APIFY_TOKEN) bez import \"server-only\""
  },
  {
    "id": "missing-server-only|lib/marketplace/providers/carapis.ts|lieto noslēpumus (CARAPIS_API_KEY) bez import \"server-only\"",
    "rule": "missing-server-only",
    "priority": "P2",
    "file": "lib/marketplace/providers/carapis.ts",
    "detail": "lieto noslēpumus (CARAPIS_API_KEY) bez import \"server-only\""
  },
  {
    "id": "missing-server-only|lib/meta-capi.ts|lieto noslēpumus (META_CAPI_ACCESS_TOKEN) bez import \"server-only\"",
    "rule": "missing-server-only",
    "priority": "P2",
    "file": "lib/meta-capi.ts",
    "detail": "lieto noslēpumus (META_CAPI_ACCESS_TOKEN) bez import \"server-only\""
  },
  {
    "id": "missing-server-only|lib/operator-order-auth.ts|lieto noslēpumus (OPERATOR_ORDER_SECRET) bez import \"server-only\"",
    "rule": "missing-server-only",
    "priority": "P2",
    "file": "lib/operator-order-auth.ts",
    "detail": "lieto noslēpumus (OPERATOR_ORDER_SECRET) bez import \"server-only\""
  },
  {
    "id": "missing-server-only|lib/pavadzimes-sync-secret.ts|lieto noslēpumus (PAVADZIMES_SYNC_SECRET) bez import \"server-only\"",
    "rule": "missing-server-only",
    "priority": "P2",
    "file": "lib/pavadzimes-sync-secret.ts",
    "detail": "lieto noslēpumus (PAVADZIMES_SYNC_SECRET) bez import \"server-only\""
  },
  {
    "id": "missing-server-only|lib/stripe.ts|lieto noslēpumus (STRIPE_SECRET_KEY) bez import \"server-only\"",
    "rule": "missing-server-only",
    "priority": "P2",
    "file": "lib/stripe.ts",
    "detail": "lieto noslēpumus (STRIPE_SECRET_KEY) bez import \"server-only\""
  },
  {
    "id": "missing-server-only|lib/vin-sources/nummerplade.ts|lieto noslēpumus (NUMMERPLADE_API_KEY) bez import \"server-only\"",
    "rule": "missing-server-only",
    "priority": "P2",
    "file": "lib/vin-sources/nummerplade.ts",
    "detail": "lieto noslēpumus (NUMMERPLADE_API_KEY) bez import \"server-only\""
  }
] as const;

export const KNOWN_SECRET_LEAK_DEBT_COUNT = KNOWN_SECRET_LEAK_DEBT.length;
