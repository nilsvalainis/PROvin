/**
 * Vitest: statiski ceļi cron route importiem (Vite dynamic-import-vars prasība).
 * Produkcijas loģiku nemaina.
 */
export const cronRouteImporters: Record<
  string,
  () => Promise<{ GET?: (req: Request) => Promise<Response>; POST?: (req: Request) => Promise<Response> }>
> = {
  "admin-audit-sla-warning": () => import("@/app/api/cron/admin-audit-sla-warning/route"),
  "admin-drafts-daily-backup": () => import("@/app/api/cron/admin-drafts-daily-backup/route"),
  "auction-archive-remind": () => import("@/app/api/cron/auction-archive-remind/route"),
  "business-poga-digest": () => import("@/app/api/cron/business-poga-digest/route"),
  "contradiction-dismissed-digest": () => import("@/app/api/cron/contradiction-dismissed-digest/route"),
  "contradiction-feedback-weekly": () => import("@/app/api/cron/contradiction-feedback-weekly/route"),
  "csdd-paid-auto": () => import("@/app/api/cron/csdd-paid-auto/route"),
  "dealer-coverage-refresh": () => import("@/app/api/cron/dealer-coverage-refresh/route"),
  "dealer-data-sweep": () => import("@/app/api/cron/dealer-data-sweep/route"),
  "iriss-autoparks-registrs": () => import("@/app/api/cron/iriss-autoparks-registrs/route"),
  "iriss-listings-daily-sync": () => import("@/app/api/cron/iriss-listings-daily-sync/route"),
  "iriss-marketplace-auto": () => import("@/app/api/cron/iriss-marketplace-auto/route"),
  "iriss-marketplace-ttl": () => import("@/app/api/cron/iriss-marketplace-ttl/route"),
  "iriss-offer-deadlines": () => import("@/app/api/cron/iriss-offer-deadlines/route"),
  "iriss-waybill-reminders": () => import("@/app/api/cron/iriss-waybill-reminders/route"),
  "izmaksas-snapshots": () => import("@/app/api/cron/izmaksas-snapshots/route"),
  "morning-summary": () => import("@/app/api/cron/morning-summary/route"),
  "order-auto-intake": () => import("@/app/api/cron/order-auto-intake/route"),
  "order-listing-history-retry": () => import("@/app/api/cron/order-listing-history-retry/route"),
  "quick-eval-cleanup": () => import("@/app/api/cron/quick-eval-cleanup/route"),
  "review-ask": () => import("@/app/api/cron/review-ask/route"),
  "termini-atgadinajumi": () => import("@/app/api/cron/termini-atgadinajumi/route"),
  "unpaid-orders-remind": () => import("@/app/api/cron/unpaid-orders-remind/route"),
  "vin-memory-auction-ingest": () => import("@/app/api/cron/vin-memory-auction-ingest/route"),
  "vin-memory-lot-vins": () => import("@/app/api/cron/vin-memory-lot-vins/route"),
  "vin-memory-sync": () => import("@/app/api/cron/vin-memory-sync/route"),
  "vin-model-learn": () => import("@/app/api/cron/vin-model-learn/route"),
  "vin-scan-canary": () => import("@/app/api/cron/vin-scan-canary/route"),
};