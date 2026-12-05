import { DEFAULT_LOCALE, isAppLocale, type AppLocale } from "@/i18n/locales";
import { getPublicSiteOrigin } from "@/lib/site-url";

/** E-pastiem vajag absolūtu saiti. Tukšs env un lokālais hosts nav klienta CTA. */
const PUBLIC_AUDITS_ORIGIN = "https://www.provin.lv";

function publicAuditsOrigin(): string {
  const origin = getPublicSiteOrigin().replace(/\/$/, "");
  try {
    const host = new URL(origin).hostname.replace(/^\[|\]$/g, "");
    if (host === "localhost" || host === "127.0.0.1" || host === "::1" || host.endsWith(".localhost")) {
      return PUBLIC_AUDITS_ORIGIN;
    }
  } catch {
    return PUBLIC_AUDITS_ORIGIN;
  }
  return origin || PUBLIC_AUDITS_ORIGIN;
}

/** Kanoniskā publiskā AUDITS CTA (`localePrefix: always`, `?plan=audits`). */
export function publicAuditsPlanCtaUrl(locale?: string | null): string {
  const loc: AppLocale = isAppLocale(locale) ? locale : DEFAULT_LOCALE;
  return `${publicAuditsOrigin()}/${loc}?plan=audits`;
}