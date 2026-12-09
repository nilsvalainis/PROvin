export type PublicSiteOriginEnv = {
  NEXT_PUBLIC_SITE_URL?: string;
  NODE_ENV?: string;
  VERCEL_ENV?: string;
  VERCEL_URL?: string;
};

/**
 * Derīgs `origin` no `NEXT_PUBLIC_SITE_URL`: `metadataBase`, sitemap, robots.
 * Vērtība bez shēmas (piem. `provin.lv`) citādi lauž `new URL(...)`; kļūdainu URL: drošs noklusējums.
 * Produkcijas hosts vienmēr `www.provin.lv`, arī ja env ir apex (`https://provin.lv`).
 */
export function getPublicSiteOriginFromEnv(env: PublicSiteOriginEnv = process.env as PublicSiteOriginEnv): string {
  const raw = (env.NEXT_PUBLIC_SITE_URL ?? "").trim().replace(/\/$/, "");
  if (!raw) return "http://localhost:3000";
  try {
    const normalized = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    const url = new URL(normalized);
    if (url.hostname === "provin.lv" || url.hostname === "www.provin.lv") {
      url.protocol = "https:";
      url.hostname = "www.provin.lv";
      url.port = "";
    }
    return url.origin;
  } catch {
    return "http://localhost:3000";
  }
}

export function getPublicSiteOrigin(): string {
  return getPublicSiteOriginFromEnv(process.env);
}

export function isProductionLikeDeployment(env: PublicSiteOriginEnv = process.env as PublicSiteOriginEnv): boolean {
  return env.NODE_ENV === "production" || env.VERCEL_ENV === "production";
}

/**
 * Stripe / OAuth atgriešanās URL: tikai no env (`NEXT_PUBLIC_SITE_URL`), nekad no `Host` vai `VERCEL_URL`.
 */
export function getTrustedPaymentOrigin(env: PublicSiteOriginEnv = process.env as PublicSiteOriginEnv): string {
  const configured = (env.NEXT_PUBLIC_SITE_URL ?? "").trim();
  if (configured) return getPublicSiteOriginFromEnv(env);
  if (isProductionLikeDeployment(env)) return getPublicSiteOriginFromEnv(env);
  return "http://localhost:3000";
}

/** Admin UI saites production: kanonisks env origin, ne preview request host. */
export function getTrustedAdminUiOrigin(env: PublicSiteOriginEnv = process.env as PublicSiteOriginEnv): string | null {
  const configured = (env.NEXT_PUBLIC_SITE_URL ?? "").trim();
  if (configured) return getPublicSiteOriginFromEnv(env);
  if (isProductionLikeDeployment(env)) return getPublicSiteOriginFromEnv(env);
  return null;
}
