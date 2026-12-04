import { IRISS_PWA_MANIFEST_PATH, IRISS_PWA_SCOPE, IRISS_PWA_START_URL } from "@/lib/iriss-pwa";

export type PwaHeaderPair = { key: string; value: string };

export const PWA_MANIFEST_ROBOTS_HEADER: PwaHeaderPair = {
  key: "X-Robots-Tag",
  value: "noindex, nofollow",
};

/** Manifest un admin PWA ikonas: CDN/pārlūks pārvalidē pēc deploy. */
export const PWA_MANIFEST_CACHE_HEADER: PwaHeaderPair = {
  key: "Cache-Control",
  value: "public, max-age=0, must-revalidate",
};

export const ADMIN_PRO_MANIFEST_PATH = "/admin/manifest.webmanifest";
export const ADMIN_PRO_MANIFEST_ID = ADMIN_PRO_MANIFEST_PATH;
export const ADMIN_PRO_PWA_START_URL = "/admin/dashboard";
export const ADMIN_PRO_PWA_SCOPE = "/admin/";

export const IRISS_PWA_MANIFEST_ID = IRISS_PWA_MANIFEST_PATH;

export const ADMIN_IRISS_PWA_ICON_PATHS = [
  "/admin/iriss/icon-192.png",
  "/admin/iriss/icon-512.png",
  "/admin/iriss/icon-512-maskable.png",
  "/admin/iriss/apple-touch-icon.png",
] as const;

export const ADMIN_PRO_PWA_ICON_URLS = {
  manifest512: "/icon",
  apple180: "/apple-icon",
} as const;

export function adminPwaStaticResponseHeaders(): PwaHeaderPair[] {
  return [PWA_MANIFEST_ROBOTS_HEADER, PWA_MANIFEST_CACHE_HEADER];
}

/** next.config `headers()` noteikumi admin manifestiem un IRISS PWA ikonām (nav HTML maršruti). */
export function adminPwaStaticHeaderRoutes(): { source: string; headers: PwaHeaderPair[] }[] {
  const headers = adminPwaStaticResponseHeaders();
  return [
    { source: ADMIN_PRO_MANIFEST_PATH, headers },
    { source: IRISS_PWA_MANIFEST_PATH, headers },
    ...ADMIN_IRISS_PWA_ICON_PATHS.map((source) => ({ source, headers })),
  ];
}

export const IRISS_PWA_MANIFEST_CANONICAL = {
  id: IRISS_PWA_MANIFEST_ID,
  start_url: IRISS_PWA_START_URL,
  scope: IRISS_PWA_SCOPE,
} as const;

export const ADMIN_PRO_PWA_MANIFEST_CANONICAL = {
  id: ADMIN_PRO_MANIFEST_ID,
  short_name: "PROVIN",
  start_url: ADMIN_PRO_PWA_START_URL,
  scope: ADMIN_PRO_PWA_SCOPE,
} as const;