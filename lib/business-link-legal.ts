import { B2B_LOCALE_COOKIE, DEFAULT_LOCALE, isAppLocale, type AppLocale } from "@/i18n/locales";
import { clientLinkLegalHrefs } from "@/lib/client-link-i18n";

export function resolveBusinessLinkLocale(cookieValue?: string | null): AppLocale {
  return isAppLocale(cookieValue) ? cookieValue : DEFAULT_LOCALE;
}

function cookieValueFromHeader(cookieHeader: string | null | undefined, name: string): string | undefined {
  if (!cookieHeader) return undefined;
  for (const part of cookieHeader.split(";")) {
    const trimmed = part.trim();
    if (!trimmed.startsWith(`${name}=`)) continue;
    const raw = trimmed.slice(name.length + 1);
    try {
      return decodeURIComponent(raw);
    } catch {
      return raw;
    }
  }
  return undefined;
}

/** Tā pati `provin-b2b-locale` vērtība, ko serveris redz `Cookie` galvenē un pārlūks `document.cookie`. */
export function businessLinkLocaleFromCookieHeader(cookieHeader: string | null | undefined): AppLocale {
  return resolveBusinessLinkLocale(cookieValueFromHeader(cookieHeader, B2B_LOCALE_COOKIE));
}

/** Juridiskās lapas `/b/` kontekstā (valoda no `provin-b2b-locale` vai noklusējums). */
export function businessLinkLegalHrefs(locale?: string | null): { terms: string; privacy: string } {
  return clientLinkLegalHrefs(resolveBusinessLinkLocale(locale));
}

/** Saites + locale. Serveris un klients saņem vienu un to pašu `locale` prop, lai hidratācija sakrīt. */
export function businessLinkLegalLinks(locale?: string | null): { terms: string; privacy: string; locale: AppLocale } {
  const resolved = resolveBusinessLinkLocale(locale);
  return { ...clientLinkLegalHrefs(resolved), locale: resolved };
}

/** Klienta pārlūkā: nolasa B2B locale sīkdatni. Renderī nelietot - SSR un klients citādi nesakrīt. */
export function businessLinkLegalHrefsFromDocument(): { terms: string; privacy: string; locale: AppLocale } {
  if (typeof document === "undefined") return businessLinkLegalLinks(null);
  return businessLinkLegalLinks(businessLinkLocaleFromCookieHeader(document.cookie));
}