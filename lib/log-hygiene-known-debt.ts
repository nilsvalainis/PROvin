/** Sinhronizēts ar lib/log-hygiene-scan.ts. Jauns pārkāpums ārpus saraksta = sarkans CI. */
import type { LogHygieneKnownDebt } from "./log-hygiene-scan";
import { violationKey } from "./log-hygiene-scan";

export const LOG_HYGIENE_KNOWN_DEBT: LogHygieneKnownDebt[] = [
  {
    "file": "app/api/admin/affected-client-reports/route.ts",
    "line": 25,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[admin affected-client-reports]\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/admin/ai-polish-lv/route.ts",
    "line": 48,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[ai-polish-lv] route:\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/admin/asv-photo/route.ts",
    "line": 76,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[asv-photo] GET\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/admin/asv-photo/route.ts",
    "line": 193,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[asv-photo] DELETE\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/admin/auto-records-photo/route.ts",
    "line": 76,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[auto-records-photo] GET\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/admin/auto-records-photo/route.ts",
    "line": 193,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[auto-records-photo] DELETE\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/admin/badges/route.ts",
    "line": 23,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[admin/badges]\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/admin/cc-vin-photo/route.ts",
    "line": 82,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[cc-vin-photo] GET\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/admin/cc-vin-photo/route.ts",
    "line": 199,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[cc-vin-photo] DELETE\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/admin/consultation-draft/route.ts",
    "line": 33,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[consultation-draft] GET\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/admin/consultation-draft/route.ts",
    "line": 86,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[consultation-draft] POST\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/admin/consultation-draft/route.ts",
    "line": 203,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[consultation-draft] PATCH\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/admin/consultation-slot-photo/route.ts",
    "line": 68,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[consultation-slot-photo] GET\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/admin/consultation-slot-photo/route.ts",
    "line": 120,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[consultation-slot-photo] POST\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/admin/consultation-slot-photo/route.ts",
    "line": 158,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[consultation-slot-photo] DELETE\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/admin/copilot/pdf-blob-upload/route.ts",
    "line": 83,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[api/admin/copilot/pdf-blob-upload]\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/admin/incident-photo/route.ts",
    "line": 76,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[incident-photo] GET\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/admin/incident-photo/route.ts",
    "line": 193,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[incident-photo] DELETE\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/admin/iriss-pasutijumi/export/route.ts",
    "line": 64,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[admin iriss export]\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/admin/listing-analysis-photo/route.ts",
    "line": 76,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[listing-analysis-photo] GET\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/admin/listing-analysis-photo/route.ts",
    "line": 194,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[listing-analysis-photo] DELETE\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/admin/listing-peeks/open-count/route.ts",
    "line": 22,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[admin/listing-peeks/open-count]\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/admin/manual-orders/route.ts",
    "line": 83,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[atra-parbaude] dealer convert\", err);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/admin/manual-orders/route.ts",
    "line": 112,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[dealer-check] convert\", err);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/admin/manual-orders/route.ts",
    "line": 142,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[manual-orders] POST\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/admin/manual-orders/route.ts",
    "line": 190,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[manual-orders] PATCH\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/admin/manual-orders/route.ts",
    "line": 213,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[manual-orders] DELETE\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/admin/notify-blob-upload/route.ts",
    "line": 91,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[api/admin/notify-blob-upload]\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/admin/order-draft/route.ts",
    "line": 89,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[order-draft] GET\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/admin/order-draft/route.ts",
    "line": 146,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[order-draft] POST\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/admin/order-draft/route.ts",
    "line": 364,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[order-draft] PATCH\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/admin/order-upsell/mark/route.ts",
    "line": 68,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[order-upsell] dealer enqueue failed\", err);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/admin/order-vin-scan-photos/route.ts",
    "line": 126,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[order-vin-scan-photos] POST\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/admin/order-vin-scan/route.ts",
    "line": 152,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[order-vin-scan] POST\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/admin/orders/active-count/route.ts",
    "line": 23,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[admin/orders/active-count]\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/admin/orders/export/route.ts",
    "line": 47,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[admin orders export]\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/admin/partner-client-report/route.ts",
    "line": 79,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[api/admin/partner-client-report]\", e);",
    "note": "Kļūdas žurnālā tiek nodots vesels Error; var saturēt klienta datus no ziņojuma/stack."
  },
  {
    "file": "app/api/admin/partners/unseen-count/route.ts",
    "line": 23,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[admin/partners/unseen-count]\", e);",
    "note": "Kļūdas žurnālā tiek nodots vesels Error; var saturēt klienta datus no ziņojuma/stack."
  },
  {
    "file": "app/api/admin/pkd-commission-invoice/create/route.ts",
    "line": 18,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[api/admin/pkd-commission-invoice/create]\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/admin/pkd-commission-invoice/pdf/route.ts",
    "line": 81,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[api/admin/pkd-commission-invoice/pdf]\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/admin/pro-today/route.ts",
    "line": 49,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[admin/pro-today]\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/admin/report-pdf/route.ts",
    "line": 47,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[api/admin/report-pdf]\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/admin/report-preview/route.ts",
    "line": 41,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[report-preview]\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/admin/search/route.ts",
    "line": 18,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[admin/search]\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/admin/source-block-photo/route.ts",
    "line": 79,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[source-block-photo] GET\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/admin/source-block-photo/route.ts",
    "line": 197,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[source-block-photo] DELETE\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/admin/unpaid-orders/route.ts",
    "line": 33,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[admin/unpaid-orders]\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/admin/vin-memory-archive/route.ts",
    "line": 75,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[admin vin-memory-archive]\", err);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/ai/analyze/route.ts",
    "line": 57,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[ai/analyze] route:\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/business-link/checkout/route.ts",
    "line": 139,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[business-link/checkout]\", e);",
    "note": "Kļūdas žurnālā tiek nodots vesels Error; var saturēt klienta datus no ziņojuma/stack."
  },
  {
    "file": "app/api/checkout/upsell/route.ts",
    "line": 85,
    "kind": "raw-error-object",
    "severity": "P1",
    "snippet": "console.error(\"[checkout/upsell]\", e);",
    "note": "Kļūdas žurnālā tiek nodots vesels Error; var saturēt klienta datus no ziņojuma/stack."
  },
  {
    "file": "app/api/client-link/checkout/route.ts",
    "line": 121,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[client-link/checkout]\", e);",
    "note": "Kļūdas žurnālā tiek nodots vesels Error; var saturēt klienta datus no ziņojuma/stack."
  },
  {
    "file": "app/api/cron/admin-audit-sla-warning/route.ts",
    "line": 36,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[cron/admin-audit-sla-warning] failed\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/cron/admin-drafts-daily-backup/route.ts",
    "line": 24,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[cron/admin-drafts-daily-backup] failed\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/cron/business-poga-digest/route.ts",
    "line": 25,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[cron/business-poga-digest] failed\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/cron/contradiction-feedback-weekly/route.ts",
    "line": 34,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[cron/contradiction-feedback-weekly] failed\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/cron/dealer-coverage-refresh/route.ts",
    "line": 25,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[cron dealer-coverage-refresh]\", err);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/cron/dealer-data-sweep/route.ts",
    "line": 127,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[cron/dealer-data-sweep] failed\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/cron/iriss-listings-daily-sync/route.ts",
    "line": 41,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[cron/iriss-listings-daily-sync] failed\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/cron/iriss-marketplace-auto/route.ts",
    "line": 30,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[cron/iriss-marketplace-auto] failed\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/cron/iriss-waybill-reminders/route.ts",
    "line": 27,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[cron/iriss-waybill-reminders] failed\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/cron/izmaksas-snapshots/route.ts",
    "line": 33,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[cron/izmaksas-snapshots] failed\", err);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/cron/morning-summary/route.ts",
    "line": 44,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[cron/morning-summary] push failed\", err);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/cron/morning-summary/route.ts",
    "line": 76,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[cron/morning-summary] failed\", err);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/cron/quick-eval-cleanup/route.ts",
    "line": 31,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[cron quick-eval-cleanup]\", err);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/cron/review-ask/route.ts",
    "line": 21,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[cron/review-ask] failed\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/cron/termini-atgadinajumi/route.ts",
    "line": 20,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[cron/termini-atgadinajumi] failed\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/cron/unpaid-orders-remind/route.ts",
    "line": 21,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[cron/unpaid-orders-remind] failed\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/cron/vin-memory-auction-ingest/route.ts",
    "line": 30,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[cron vin-memory-auction-ingest]\", err);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/cron/vin-memory-lot-vins/route.ts",
    "line": 26,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[cron vin-memory-lot-vins]\", err);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/cron/vin-memory-sync/route.ts",
    "line": 25,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[cron vin-memory-sync]\", err);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/cron/vin-model-learn/route.ts",
    "line": 24,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[cron vin-model-learn]\", err);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/cron/vin-scan-canary/route.ts",
    "line": 22,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[cron/vin-scan-canary] failed\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/listing-peek/route.ts",
    "line": 107,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[listing-peek] auto failed:\", err);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/listing-peek/route.ts",
    "line": 126,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[listing-peek] notify email failed:\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/operator-order/route.ts",
    "line": 133,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[operator-order] plate→vin / VIN SCAN:\", err);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/partner/archive/route.ts",
    "line": 18,
    "kind": "raw-error-object",
    "severity": "P1",
    "snippet": "console.error(\"[api/partner/archive]\", e);",
    "note": "Kļūdas žurnālā tiek nodots vesels Error; var saturēt klienta datus no ziņojuma/stack."
  },
  {
    "file": "app/api/partner/business-poga/route.ts",
    "line": 16,
    "kind": "raw-error-object",
    "severity": "P1",
    "snippet": "console.error(\"[partner/business-poga]\", e);",
    "note": "Kļūdas žurnālā tiek nodots vesels Error; var saturēt klienta datus no ziņojuma/stack."
  },
  {
    "file": "app/api/partner/lead/route.ts",
    "line": 44,
    "kind": "raw-error-object",
    "severity": "P1",
    "snippet": "console.error(\"[partner-lead] store:\", e);",
    "note": "Kļūdas žurnālā tiek nodots vesels Error; var saturēt klienta datus no ziņojuma/stack."
  },
  {
    "file": "app/api/provin-select-consultation/route.ts",
    "line": 79,
    "kind": "raw-error-object",
    "severity": "P1",
    "snippet": "console.error(\"[provin-select-consultation]\", e);",
    "note": "Kļūdas žurnālā tiek nodots vesels Error; var saturēt klienta datus no ziņojuma/stack."
  },
  {
    "file": "app/api/webhooks/stripe/route.ts",
    "line": 123,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.warn(\"[stripe webhook] paid index upsert failed:\", err);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/webhooks/stripe/route.ts",
    "line": 131,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.warn(\"[stripe webhook] client link consume failed:\", err);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/webhooks/stripe/route.ts",
    "line": 143,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.warn(\"[stripe webhook] business link consume failed:\", err);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/webhooks/stripe/route.ts",
    "line": 176,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"Telegram notify:\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/webhooks/stripe/route.ts",
    "line": 182,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"Email notify:\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/webhooks/stripe/route.ts",
    "line": 191,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"invoice persist:\", err);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/webhooks/stripe/route.ts",
    "line": 262,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[stripe webhook] Customer payment confirmation email failed:\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/webhooks/stripe/route.ts",
    "line": 342,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[stripe webhook] b2b pack credits:\", err);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/webhooks/stripe/route.ts",
    "line": 361,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[stripe webhook] dealer data enqueue:\", err);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/webhooks/stripe/route.ts",
    "line": 370,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[stripe webhook] dealer data job:\", err);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/webhooks/stripe/route.ts",
    "line": 399,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[stripe webhook] consultation draft seed:\", err);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/webhooks/stripe/route.ts",
    "line": 413,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[stripe webhook] order draft seed:\", err);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/webhooks/stripe/route.ts",
    "line": 450,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[stripe webhook] plate→vin:\", err);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/webhooks/stripe/route.ts",
    "line": 477,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[stripe webhook] dealer data (plate):\", err);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/webhooks/stripe/route.ts",
    "line": 489,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[stripe webhook] quick eval auto import:\", err);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/webhooks/stripe/route.ts",
    "line": 522,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[stripe webhook] csdd paid auto:\", err);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/webhooks/stripe/route.ts",
    "line": 544,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[stripe webhook] auto intake:\", err);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/webhooks/stripe/route.ts",
    "line": 655,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[stripe webhook] dedupe begin failed:\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/webhooks/stripe/route.ts",
    "line": 665,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(`[stripe webhook] ${event.type}:`, e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/webhooks/stripe/route.ts",
    "line": 676,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[stripe webhook] dedupe begin failed:\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "app/api/webhooks/stripe/route.ts",
    "line": 684,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(`[stripe webhook] ${event.type}:`, e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "lib/admin-audit-sla-warning-run.ts",
    "line": 108,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[audit-sla-warning] notify failed\", row.id, e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "lib/admin-consultation-draft-store.ts",
    "line": 345,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[consultation-draft] ensureConsultationDraftSeed\", sessionId, e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "lib/admin-costs-persist.ts",
    "line": 58,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[admin-costs] ai persist failed\", err);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "lib/admin-costs-persist.ts",
    "line": 64,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[admin-costs] persist failed\", opts.source, err);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "lib/admin-customer-history-load.ts",
    "line": 19,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.warn(\"[customer-history] listing peeks failed\", err);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "lib/admin-customer-history-load.ts",
    "line": 23,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.warn(\"[customer-history] paid sessions failed\", err);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "lib/admin-customer-history-load.ts",
    "line": 29,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.warn(\"[customer-history] draft summaries failed\", err);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "lib/admin-free-source-seed.ts",
    "line": 64,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(`[free-source-seed] ${label}:`, err);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "lib/admin-iriss-pasutijumi-backup.ts",
    "line": 57,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[admin iriss export] list pdf\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "lib/admin-order-detail-page-load.ts",
    "line": 232,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.warn(\"[admin-order-detail] customer history failed\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "lib/admin-orders.ts",
    "line": 132,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.warn(\"[admin-orders] payment adjustments read failed\", err);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "lib/admin-orders.ts",
    "line": 276,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.warn(\"[admin-orders] background stripe index refresh failed\", err);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "lib/admin-push.ts",
    "line": 53,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[admin-push] send failed\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "lib/b2b-partner-place-vin-order.ts",
    "line": 98,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[partner/orders] auto sources:\", err);",
    "note": "Kļūdas žurnālā tiek nodots vesels Error; var saturēt klienta datus no ziņojuma/stack."
  },
  {
    "file": "lib/b2b-partner-place-vin-order.ts",
    "line": 118,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[partner/orders] csdd paid auto:\", err);",
    "note": "Kļūdas žurnālā tiek nodots vesels Error; var saturēt klienta datus no ziņojuma/stack."
  },
  {
    "file": "lib/b2b-partner-place-vin-order.ts",
    "line": 134,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(args.dealerOnlyRaw ? \"[partner/orders] dealer raw job:\" : \"[partner/orders] dealer data job:\", err);",
    "note": "Kļūdas žurnālā tiek nodots vesels Error; var saturēt klienta datus no ziņojuma/stack."
  },
  {
    "file": "lib/business-partner-sales.ts",
    "line": 29,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[business-partner-sales]\", e);",
    "note": "Kļūdas žurnālā tiek nodots vesels Error; var saturēt klienta datus no ziņojuma/stack."
  },
  {
    "file": "lib/email/send-transactional.ts",
    "line": 175,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[email] sendAdminNewOrderNotificationEmail SMTP:\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "lib/email/send-transactional.ts",
    "line": 262,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[email] sendAdminAuditSlaWarningEmail SMTP:\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "lib/email/send-transactional.ts",
    "line": 362,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[email] sendAdminNewPartnerNotificationEmail SMTP:\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "lib/email/send-transactional.ts",
    "line": 372,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[email] jauna partnera paziņojums neizdevās\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "lib/email/send-transactional.ts",
    "line": 423,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[email] trySendAdminPartnerLeadEmail SMTP:\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "lib/email/send-transactional.ts",
    "line": 522,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[email] sendPaymentConfirmationEmail SMTP:\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "lib/email/send-transactional.ts",
    "line": 725,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[email] sendReportReadyEmail SMTP:\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "lib/email/send-transactional.ts",
    "line": 961,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[b2b] verify e-pasts neizdevās\", err);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "lib/email/send-transactional.ts",
    "line": 1024,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[b2b] paroles atjaunošanas e-pasts neizdevās\", err);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "lib/email/send-transactional.ts",
    "line": 1097,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[dealer-data] atmaksas e-pasts neizdevās\", err);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "lib/email/send-transactional.ts",
    "line": 1134,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[b2b] maka atmaksas e-pasts neizdevās\", err);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "lib/email/send-transactional.ts",
    "line": 1212,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[dealer-data] operatora e-pasts neizdevās\", err);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "lib/email/send-transactional.ts",
    "line": 1246,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[review-ask] e-pasts neizdevās\", err);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "lib/email/send-transactional.ts",
    "line": 1353,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[email] B2B rēķina e-pasts neizdevās\", err);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "lib/email/send-transactional.ts",
    "line": 1422,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[email] neapmaksātā atgādinājums neizdevās\", err);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "lib/invoice-counter.ts",
    "line": 173,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[invoice-counter] background repair failed\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "lib/invoice-sequence-repair.ts",
    "line": 18,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[invoice-sequence-repair] listPaidCheckoutSessions failed\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "lib/iriss-pasutijumi-store.ts",
    "line": 887,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[iriss offer image] byte write failed\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "lib/iriss-pasutijumi-store.ts",
    "line": 1089,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[iriss offer image] hydrate failed, keep blobPath\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "lib/listing-peek-conversion-load.ts",
    "line": 17,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.warn(\"[listing-peek-conversion] paid sessions failed\", err);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "lib/listing-peek-conversion-load.ts",
    "line": 22,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.warn(\"[listing-peek-conversion] draft summaries failed\", err);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "lib/listing-peek-conversion-load.ts",
    "line": 42,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.warn(\"[listing-peek-conversion] load failed\", err);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "lib/listing-peek-send-comment.ts",
    "line": 44,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[listing-peek] send comment failed:\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "lib/manual-order-checkout.ts",
    "line": 97,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[manual-order-pay] stripe checkout\", e);",
    "note": "Kļūdas žurnālā tiek nodots vesels Error; var saturēt klienta datus no ziņojuma/stack."
  },
  {
    "file": "lib/manual-order-fulfill.ts",
    "line": 69,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[manual-order-pay] paid email failed\", err);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "lib/manual-order-fulfill.ts",
    "line": 89,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[manual-order-pay] telegram failed\", err);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "lib/notify-report-ready-handler.ts",
    "line": 272,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[api/admin/notify-report-ready] parse phase1\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "lib/notify-report-ready-handler.ts",
    "line": 336,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[api/admin/notify-report-ready] parse phase2\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "lib/notify-report-ready-handler.ts",
    "line": 488,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[api/admin/notify-report-ready]\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "lib/notify-report-ready-handler.ts",
    "line": 544,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[api/admin/notify-report-ready] send log\", e);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "lib/oneauto-api.ts",
    "line": 248,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[oneauto] onResults failed\", err);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "lib/oneauto-api.ts",
    "line": 299,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[oneauto] cost persist failed\", err);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "lib/order-plate-vin-resolve.ts",
    "line": 258,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[plate→vin] dealer enqueue:\", err);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "lib/order-upsell-checkout.ts",
    "line": 94,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[order-upsell] stripe checkout\", e);",
    "note": "Kļūdas žurnālā tiek nodots vesels Error; var saturēt klienta datus no ziņojuma/stack."
  },
  {
    "file": "lib/order-upsell-fulfill.ts",
    "line": 61,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[order-upsell] paid email failed\", err);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "lib/order-upsell-fulfill.ts",
    "line": 80,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[order-upsell] telegram failed\", err);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "lib/order-upsell-fulfill.ts",
    "line": 88,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[order-upsell] dealer enqueue failed\", err);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "lib/order-vin-scan-run.ts",
    "line": 84,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[order-vin-scan] persist failed\", sessionId, err);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "lib/staff-invite-email.ts",
    "line": 19,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[iriss-staff] uzaicinājuma e-pasts neizdevās\", err);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  },
  {
    "file": "lib/stripe-charge-events.ts",
    "line": 210,
    "kind": "raw-error-object",
    "severity": "P2",
    "snippet": "console.error(\"[stripe webhook] dispute push failed:\", err);",
    "note": "Vesels Error/exception objekts servera logā (drošāk: tikai err.message.slice)."
  }
];

export const LOG_HYGIENE_KNOWN_DEBT_KEYS = new Set(
  LOG_HYGIENE_KNOWN_DEBT.map((d) => violationKey(d)),
);
