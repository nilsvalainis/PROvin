/**
 * Admin UI: Stripe pasūtījuma / konsultācijas sessionId no URL (gramatikas ✨ guard).
 */
export function readAdminOrderSessionIdFromLocation(): string {
  if (typeof window === "undefined") return "";
  const path = window.location.pathname;
  const patterns = [/\/admin\/orders\/([^/]+)/i, /\/admin\/konsultacijas\/([^/]+)/i];
  for (const re of patterns) {
    const m = path.match(re);
    if (m?.[1]) return m[1].trim();
  }
  return "";
}