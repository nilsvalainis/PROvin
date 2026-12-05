import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { RootHtml } from "@/components/RootHtml";
import { LocaleHtmlLang } from "@/components/LocaleHtmlLang";
import { CookieConsent } from "@/components/CookieConsent";
import { WhatsAppFab } from "@/components/WhatsAppFab";
import { LenisProvider } from "@/components/providers/LenisProvider";
import { Header } from "@/components/Header";
import { SkipToContent } from "@/components/SkipToContent";
import { HomeReloadScrollToTop } from "@/components/home/HomeReloadScrollToTop";
import { SiteJsonLd } from "@/components/seo/SiteJsonLd";
import { getCompanyPublicBrand } from "@/lib/company";
import { PUBLIC_LOCALES } from "@/i18n/locales";
import { routing } from "@/i18n/routing";
import { DEFAULT_OG_IMAGE_PATH } from "@/lib/seo-public-paths";
import { openGraphLocale, openGraphLocaleAlternates } from "@/lib/seo-public-metadata";
import { getPublicSiteOrigin } from "@/lib/site-url";
import { CLIENT_MESSAGE_NAMESPACES, pickClientMessages } from "@/lib/i18n/client-messages";
import { BlackFridayBannerSlot, BlackFridayProvider } from "@/components/promo/BlackFridayPromo";
import { BlackFridayOverlaysB, BlackFridayTopBarB } from "@/components/promo/BlackFridayB";
import { blackFridayEnabledFromEnv } from "@/lib/promo/black-friday-checkout";
import "./design-direction-theme.css";
import "./public-a11y.css";

type Props = { children: ReactNode; params: Promise<{ locale: string }> };

export const viewport: Viewport = {
  themeColor: "#030304",
  width: "device-width",
  initialScale: 1,
  /** iPhone / Android ar izcirtumu — lai `env(safe-area-inset-*)` strādā */
  viewportFit: "cover",
};

export function generateStaticParams() {
  return PUBLIC_LOCALES.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!routing.locales.includes(locale as (typeof routing.locales)[number])) notFound();
  const t = await getTranslations({ locale, namespace: "Meta" });
  const keywords = t.raw("keywords") as string[];

  return {
    metadataBase: new URL(getPublicSiteOrigin()),
    title: {
      default: t("title"),
      template: "%s",
    },
    description: t("description"),
    keywords: Array.isArray(keywords) ? keywords : undefined,
    openGraph: {
      title: t("ogTitle"),
      description: t("ogDescription"),
      siteName: getCompanyPublicBrand(),
      locale: openGraphLocale(locale),
      alternateLocale: openGraphLocaleAlternates(locale),
      type: "website",
      images: [
        {
          url: DEFAULT_OG_IMAGE_PATH,
          width: 1200,
          height: 630,
          alt: t("ogImageAlt"),
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: t("ogTitle"),
      description: t("ogDescription"),
      images: [DEFAULT_OG_IMAGE_PATH],
    },
    robots: { index: true, follow: true },
    icons: {
      icon: [
        { url: "/favicon.ico", sizes: "48x48" },
        { url: "/icon", type: "image/png", sizes: "512x512" },
      ],
      apple: [{ url: "/apple-icon", type: "image/png", sizes: "180x180" }],
    },
  };
}

export default async function LocaleLayout({ children, params }: Props) {
  const { locale } = await params;
  if (!routing.locales.includes(locale as (typeof routing.locales)[number])) {
    notFound();
  }

  setRequestLocale(locale);
  // Klientam tikai klienta komponenšu vārdnīcas (nevis viss katalogs katrā lapā).
  const messages = pickClientMessages(await getMessages(), CLIENT_MESSAGE_NAMESPACES);

  const tMetaDesc = await getTranslations({ locale, namespace: "Meta" });
  const blackFridayEnabled = blackFridayEnabledFromEnv();
  /** SSR/CSR pirmais rāmis: akcijas rādījumam (CLS-001/002), ne maksājumam. */
  const blackFridayInitialNowMs = blackFridayEnabled ? Date.now() : null;

  return (
    <RootHtml lang={locale} consentModeDefaults>
    <NextIntlClientProvider locale={locale} messages={messages}>
      <SiteJsonLd locale={locale} description={tMetaDesc("description")} />
      <BlackFridayProvider enabled={blackFridayEnabled} initialNowMs={blackFridayInitialNowMs}>
      <LenisProvider>
        <HomeReloadScrollToTop />
        <LocaleHtmlLang />
        <SkipToContent />
        {/* Black Friday josla (vieta gala dizainam): tikai publiskajā vietnē, tikai akcijas laikā. */}
        <BlackFridayBannerSlot>
          <BlackFridayTopBarB />
        </BlackFridayBannerSlot>
        <Header />
        <main
          id="main-content"
          tabIndex={-1}
          className="relative z-10 min-w-0 max-w-full overflow-x-clip pt-0 pb-0"
        >
          {children}
        </main>
        <CookieConsent />
        <WhatsAppFab />
        <BlackFridayOverlaysB />
      </LenisProvider>
      </BlackFridayProvider>
    </NextIntlClientProvider>
    </RootHtml>
  );
}
