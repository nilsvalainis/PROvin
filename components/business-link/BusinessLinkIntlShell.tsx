import type { ReactNode } from "react";
import { headers } from "next/headers";
import { NextIntlClientProvider } from "next-intl";
import { RootHtml } from "@/components/RootHtml";
import { LocaleHtmlLang } from "@/components/LocaleHtmlLang";
import { B2B_LOCALE_COOKIE } from "@/i18n/locales";
import { loadAppMessages } from "@/lib/i18n/load-app-messages";
import { pickClientMessages } from "@/lib/i18n/client-messages";
import { BUSINESS_LINK_LANG_HEADER } from "@/lib/business-link-locale-constants";
import { resolveBusinessLinkLocale } from "@/lib/business-link-locale";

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

export async function BusinessLinkIntlShell({ children }: { children: ReactNode }) {
  const h = await headers();
  const locale = resolveBusinessLinkLocale(
    parseCookieValue(h.get("cookie"), B2B_LOCALE_COOKIE),
    h.get("accept-language"),
    h.get(BUSINESS_LINK_LANG_HEADER),
  );
  const messages = pickClientMessages(await loadAppMessages(locale), ["BusinessLink"]);

  return (
    <RootHtml lang={locale}>
      <NextIntlClientProvider locale={locale} messages={messages}>
        <LocaleHtmlLang />
        <div className="min-h-dvh bg-[#f5f5f7] text-[#1d1d1f]">{children}</div>
      </NextIntlClientProvider>
    </RootHtml>
  );
}