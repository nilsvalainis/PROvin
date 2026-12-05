/**
 * Web Push abonementu endpoint allowlist (serveris un testi).
 */

export const PUSH_ENDPOINT_HOST_SUFFIXES = [
  "fcm.googleapis.com",
  "updates.push.services.mozilla.com",
  "notify.windows.com",
  "web.push.apple.com",
  "push.apple.com",
] as const;

export function isAllowlistedPushEndpoint(endpoint: string): boolean {
  if (!endpoint.startsWith("https://")) return false;
  let host: string;
  try {
    host = new URL(endpoint).hostname.toLowerCase();
  } catch {
    return false;
  }
  return PUSH_ENDPOINT_HOST_SUFFIXES.some((suffix) => host === suffix || host.endsWith(`.${suffix}`));
}

export function isValidPushSubscriptionInput(
  endpoint: string,
  keys: { p256dh: string; auth: string },
): boolean {
  return isAllowlistedPushEndpoint(endpoint) && Boolean(keys.p256dh?.trim()) && Boolean(keys.auth?.trim());
}