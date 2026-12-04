/**
 * Web push un service worker drošības audita palīgfunkcijas (tikai testiem un docs).
 * Nesaskaņo automātiski ar API — testi salīdzina ar faktisko uzvedību.
 */

/** Reģistrs: ja pievieno/noņem it.todo push audita testā, atjauno šo skaitli. */
export const PUSH_SW_KNOWN_DEBT_COUNT = 2;

/** Zināmi publiskie push servisi (Web Push). */
export const KNOWN_PUSH_ENDPOINT_HOST_SUFFIXES = [
  "fcm.googleapis.com",
  "updates.push.services.mozilla.com",
  "notify.windows.com",
  "web.push.apple.com",
  "push.services.mozilla.com",
] as const;

/** Spogulis: pašreizējā `/api/admin/push` POST validācija. */
export function pushSubscriptionPassesCurrentApiRules(
  endpoint: string,
  keys: { p256dh: string; auth: string },
): boolean {
  return endpoint.startsWith("https://") && Boolean(keys.p256dh) && Boolean(keys.auth);
}

export function isAllowlistedPushEndpoint(endpoint: string): boolean {
  let host: string;
  try {
    host = new URL(endpoint).hostname.toLowerCase();
  } catch {
    return false;
  }
  return KNOWN_PUSH_ENDPOINT_HOST_SUFFIXES.some((suffix) => host === suffix || host.endsWith(`.${suffix}`));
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