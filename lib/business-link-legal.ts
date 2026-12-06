import { B2B_LOCALE_COOKIE, DEFAULT_LOCALE, isAppLocale, type AppLocale } from "@/i18n/locales";
import { clientLinkLegalHrefs } from "@/lib/client-link-i18n";

export function resolveBusinessLinkLocale(cookieValue?: string | null): AppLocale {
  return isAppLocale(cookieValue) ? cookieValue : DEFAULT_LOCALE;
}

/** Juridiskās lapas `/b/` kontekstā (valoda no `provin-b2b-locale` vai noklusējums). */
export function businessLinkLegalHrefs(locale?: string | null): { terms: string; privacy: string } {
  return clientLinkLegalHrefs(resolveBusinessLinkLocale(locale));
}

/** Klienta pārlūkā: nolasa B2B locale sīkdatni. */
export function businessLinkLegalHrefsFromDocument(): { terms: string; privacy: string; locale: AppLocale } {
  if (typeof document === "undefined") {
    const locale = DEFAULT_LOCALE;
    return { ...clientLinkLegalHrefs(locale), locale };
  }
  const raw = document.cookie
    .split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${B2B_LOCALE_COOKIE}=`))
    ?.slice(B2B_LOCALE_COOKIE.length + 1);
  const locale = resolveBusinessLinkLocale(raw);
  return { ...clientLinkLegalHrefs(locale), locale };
}