/**
 * Web push un service worker drošības audita palīgfunkcijas (testi un docs).
 */

import { isAllowlistedPushEndpoint, isValidPushSubscriptionInput } from "@/lib/admin-push-endpoint-allowlist";

/** Reģistrs: ja pievieno/noņem it.todo push audita testā, atjauno šo skaitli. */
export const PUSH_SW_KNOWN_DEBT_COUNT = 0;

export { isAllowlistedPushEndpoint };

/** Pilna API validācija (allowlist + atslēgas). */
export function pushSubscriptionPassesCurrentApiRules(
  endpoint: string,
  keys: { p256dh: string; auth: string },
): boolean {
  return isValidPushSubscriptionInput(endpoint, keys);
}

export function adminSwMinimalPushOnly(swSource: string): boolean {
  const hasFetch = /\bfetch\b/.test(swSource) && /addEventListener\s*\(\s*["']fetch["']/.test(swSource);
  const hasCaches = /\bcaches\b/.test(swSource) && /addEventListener\s*\(\s*["']fetch["']/.test(swSource);
  return !hasFetch && !hasCaches;
}

export function swPushHandlerAvoidsOffOriginUrls(swSource: string): boolean {
  return /\/admin\(\\\/\|\$\)/.test(swSource) || /\^\\\/admin/.test(swSource) || /safeUrl|irissPushSafeUrl/.test(swSource);
}

export function sourceReferencesVapidPrivateKey(source: string): boolean {
  return /VAPID_PRIVATE_KEY/.test(source);
}