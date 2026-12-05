import { headers } from "next/headers";
import { createTranslator } from "next-intl";
import { B2B_LOCALE_COOKIE, DEFAULT_LOCALE, isAppLocale, type AppLocale } from "@/i18n/locales";
import { loadAppMessages } from "@/lib/i18n/load-app-messages";
import { BUSINESS_LINK_LANG_HEADER } from "@/lib/business-link-locale-constants";

export { BUSINESS_LINK_LANG_HEADER };

function parseCookieValue(cookieHeader: string | null | undefined, name: string): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const [rawKey, ...rest] = part.split("=");
    if (rawKey?.trim() !== name) continue;
    const value = rest.join("=").trim();
    return value ? decodeURIComponent(value) : null;
  }
  return null;
}

/**
 * Business link locale: explicit `?lang=` (middleware header), B2B cookie, Accept-Language, then Latvian.
 */
export function resolveBusinessLinkLocale(
  cookie: string | null | undefined,
  acceptLanguage: string | null | undefined,
  searchParamsLang: string | null | undefined,
): AppLocale {
  const fromQuery = searchParamsLang?.trim().toLowerCase();
  if (isAppLocale(fromQuery)) return fromQuery;

  const fromCookie = cookie?.trim().toLowerCase();
  if (isAppLocale(fromCookie)) return fromCookie;

  const accept = acceptLanguage ?? "";
  for (const part of accept.split(",")) {
    const tag = part.split(";")[0]?.trim().toLowerCase() ?? "";
    const base = tag.split("-")[0] ?? "";
    if (isAppLocale(base)) return base;
  }

  return DEFAULT_LOCALE;
}

export async function resolveBusinessLinkLocaleFromHeaders(): Promise<AppLocale> {
  const h = await headers();
  return resolveBusinessLinkLocale(
    parseCookieValue(h.get("cookie"), B2B_LOCALE_COOKIE),
    h.get("accept-language"),
    h.get(BUSINESS_LINK_LANG_HEADER),
  );
}

/** Server translations for /b/* routes outside `[locale]`. */
export async function getBusinessLinkTranslations() {
  const locale = await resolveBusinessLinkLocaleFromHeaders();
  const messages = await loadAppMessages(locale);
  const t = createTranslator({ locale, messages, namespace: "BusinessLink" });
  return { locale, t };
}