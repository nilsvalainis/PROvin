import { DEFAULT_LOCALE, isAppLocale, type AppLocale } from "@/i18n/locales";
import { getPublicSiteOrigin } from "@/lib/site-url";

/** Kanoniskā publiskā AUDITS CTA (`localePrefix: always`, `?plan=audits`). */
export function publicAuditsPlanCtaUrl(locale?: string | null): string {
  const loc: AppLocale = isAppLocale(locale) ? locale : DEFAULT_LOCALE;
  return `${getPublicSiteOrigin().replace(/\/$/, "")}/${loc}?plan=audits`;
}