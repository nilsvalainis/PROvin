import type { Metadata } from "next";
import { Suspense } from "react";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { isAppLocale } from "@/i18n/locales";
import { Footer } from "@/components/Footer";
import { HomeFaqSection } from "@/components/home/HomeFaqSection";
import { HomeCoverageV6 } from "@/components/home/v6/HomeCoverageV6";
import { HomeDealerStory } from "@/components/home/v6/HomeDealerStory";
import { HomeFreeCheckV6 } from "@/components/home/v6/HomeFreeCheckV6";
import { HomePromisesV6 } from "@/components/home/v6/HomePromisesV6";
import { HomeReviewsV6 } from "@/components/home/v6/HomeReviewsV6";
import { HomeRiskAuditGuideSection } from "@/components/home/HomeRiskAuditGuideSection";
import { HomeVinSeoSection } from "@/components/home/HomeVinSeoSection";
import type { VinDecoderLabels } from "@/components/vin-decoder/VinDecoderTool";
import { homePath } from "@/lib/paths";
import HomePricingHero from "@/components/home/HomePricingHero";
import { JsonLd } from "@/components/seo/JsonLd";
import { buildServiceOffersJsonLd } from "@/lib/seo-json-ld";
import { buildPublicPageMetadata } from "@/lib/seo-public-metadata";
import productHeroStyles from "@/app/[locale]/demo/page.module.css";
import tp5Styles from "@/components/test-pricing-5/test-pricing-5.module.css";

type Props = {
  params: Promise<{ locale: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  // `/.env`, `/llms.txt` u.c. nonāk šeit kā `[locale]`: 404, nevis 500 (static→dynamic).
  if (!isAppLocale(locale)) notFound();
  const t = await getTranslations({ locale, namespace: "Meta" });
  const tAll = await getTranslations({ locale });
  const decoderLabels = tAll.raw("VinDecoder") as VinDecoderLabels;
  return buildPublicPageMetadata({
    locale,
    path: "",
    title: t("title"),
    description: t("description"),
    ogTitle: t("ogTitle"),
    ogDescription: t("ogDescription"),
    ogImageAlt: t("ogImageAlt"),
    keywords: t.raw("keywords") as string[],
  });
}

export default async function HomePage({ params }: Props) {
  const { locale } = await params;
  if (!isAppLocale(locale)) notFound();
  const t = await getTranslations({ locale, namespace: "Meta" });
  const tAll = await getTranslations({ locale });
  const decoderLabels = tAll.raw("VinDecoder") as VinDecoderLabels;
  const offers = buildServiceOffersJsonLd(
    locale,
    { mini: t("offerMiniName"), audits: t("offerAuditsName"), dealer: t("offerDealerName") },
    { mini: t("offerMiniDesc"), audits: t("offerAuditsDesc"), dealer: t("offerDealerDesc") },
  );

  return (
    <div className={`home-page-canvas-root ${productHeroStyles.demoRoot} ${tp5Styles.homePageCanvas}`}>
      <JsonLd data={offers} />
      <div className="home-hero-pricing-unified demo-design-dir flex min-h-0 min-w-0 flex-col bg-transparent text-zinc-100">
        {/* Bez ārējā Suspense: hero (H1 + cenu karte) jābūt servera HTML pirmajā kadrā, citādi CLS. useSearchParams ir savā Suspense iekšā. */}
        <HomePricingHero />

        <div id="site-content" className="home-body-ink provin-hash-scroll-margin min-w-0 bg-transparent pb-0 text-white">
          <HomeCoverageV6 />
          <HomeFreeCheckV6 decoderLabels={decoderLabels} home={homePath(locale)} />
          <HomeDealerStory />
          {/* VW gadījums («No bojājuma Somijā…») paslēpts 04.11 pēc Nila lūguma - pārveidosim un atgriezīsim. */}
          <HomePromisesV6 />
          <HomeReviewsV6 />
          <HomeVinSeoSection />
          <Suspense fallback={null}>
            <HomeRiskAuditGuideSection />
          </Suspense>
          <HomeFaqSection />

          <section className="demo-design-dir__section bg-transparent pb-0">
            <Footer />
          </section>
        </div>
      </div>
    </div>
  );
}
