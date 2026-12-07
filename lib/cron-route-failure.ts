import "server-only";

import { appendOperationalAlert } from "@/lib/admin-operational-alerts-store";
import { sanitizeOperationalAlertMessage } from "@/lib/admin-operational-alerts";

/** Cron maršruta kļūda: Vercel logs + kopīgais rīta brīdinājumu žurnāls. */
export function recordCronRouteFailure(route: string, err: unknown, errorCode = "failed"): void {
  const detail = err instanceof Error ? err.message : typeof err === "string" ? err : "error";
  const safe = sanitizeOperationalAlertMessage(detail);
  console.error(`[${route}] failed`, err instanceof Error ? err.message : err);
  void appendOperationalAlert({
    kind: "cron_http",
    code: errorCode.slice(0, 64),
    message: safe || errorCode,
    route: route.replace(/\?.*$/, "").slice(0, 80),
  });
}