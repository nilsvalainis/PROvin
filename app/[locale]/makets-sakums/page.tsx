import { Fragment, Suspense, type ReactNode } from "react";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import productHeroStyles from "@/app/[locale]/demo/page.module.css";
import { Footer } from "@/components/Footer";
import { HomeFaqSection } from "@/components/home/HomeFaqSection";
import { HomeRiskAuditGuideSection } from "@/components/home/HomeRiskAuditGuideSection";
import { HomeVinSeoSection } from "@/components/home/HomeVinSeoSection";
import { HomeCoverageV6 } from "@/components/home/v6/HomeCoverageV6";
import { HomeDealerStory } from "@/components/home/v6/HomeDealerStory";
import { HomeFreeCheckV6 } from "@/components/home/v6/HomeFreeCheckV6";
import { HomePromisesV6 } from "@/components/home/v6/HomePromisesV6";
import { HomeReviewsV6 } from "@/components/home/v6/HomeReviewsV6";
import { heroVariantCss } from "@/components/makets-sakums/heroVariantCss";
import { MaketsFaq, MaketsOrderCta, MaketsValue, MaketsVinBlogRow } from "@/components/makets-sakums/MaketsSections";
import { MaketsTestBar } from "@/components/makets-sakums/MaketsTestBar";
import { ProvinPricingHero } from "@/components/pricing/ProvinPricingHero";
import tp5Styles from "@/components/test-pricing-5/test-pricing-5.module.css";
import type { VinDecoderLabels } from "@/components/vin-decoder/VinDecoderTool";
import { isAppLocale } from "@/i18n/locales";
import { HOME_PRICING_CHECKOUT_SOURCE } from "@/lib/home-pricing-checkout";
import { isMaketsAvailable, maketsSectionOrder, parseMaketsFlags, type MaketsSection } from "@/lib/makets-sakums";
import { getMaketsCopy } from "@/lib/makets-sakums-copy";
import { maketsGuardSnippet } from "@/lib/makets-sakums-guard";
import { homePath } from "@/lib/paths";
import { URGENT_DEFAULT_SETTINGS, urgentQuote } from "@/lib/urgent-order";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata(): Promise<Metadata> {
  if (!isMaketsAvailable()) notFound();
  return { title: "Makets - sākumlapa", robots: { index: false, follow: false } };
}

/** Sākumlapas makets ar slēdžiem (Nils 22.12). Tikai priekšskatījumā; ražošanā 404. */
export default async function MaketsSakumsPage({ params, searchParams }: Props) {
  if (!isMaketsAvailable()) notFound();
  const { locale } = await params;
  if (!isAppLocale(locale)) notFound();
  setRequestLocale(locale);

  const flags = parseMaketsFlags(await searchParams);
  const decoderLabels = (await getTranslations({ locale })).raw("VinDecoder") as VinDecoderLabels;
  const heroNew = flags.sakums !== "tagad";

  const now = Date.now();
  const pick = (product: "audits" | "dealer") => {
    const { phase, priceCents } = urgentQuote(product, now, URGENT_DEFAULT_SETTINGS);
    return { phase, priceCents };
  };

  const sections: Record<MaketsSection, ReactNode> = {
    avoti: <HomeCoverageV6 />,
    vertiba: flags.bloks ? <MaketsValue locale={locale} /> : <HomePromisesV6 />,
    atsauksmes: (
      <>
        <HomeReviewsV6 />
        {flags.seciba ? <MaketsOrderCta locale={locale} /> : null}
      </>
    ),
    vin: <HomeFreeCheckV6 decoderLabels={decoderLabels} home={homePath(locale)} />,
    sludinajums: (
      <Suspense fallback={null}>
        <HomeRiskAuditGuideSection />
      </Suspense>
    ),
    dileris: <HomeDealerStory />,
    buj: flags.apaksa ? <MaketsFaq /> : <HomeFaqSection />,
    vinblogs: flags.apaksa ? <MaketsVinBlogRow /> : <HomeVinSeoSection />,
  };

  return (
    <div
      className={`home-page-canvas-root ${productHeroStyles.demoRoot} ${tp5Styles.homePageCanvas}`}
      data-makets-hero={flags.sakums}
    >
      <script dangerouslySetInnerHTML={{ __html: maketsGuardSnippet({ audits: pick("audits"), dealer: pick("dealer") }) }} />
      {flags.sakums === "tagad" ? null : <style dangerouslySetInnerHTML={{ __html: heroVariantCss(flags.sakums) }} />}
      <div className="home-hero-pricing-unified demo-design-dir flex min-h-0 min-w-0 flex-col bg-transparent text-zinc-100">
        <ProvinPricingHero
          checkoutSource={HOME_PRICING_CHECKOUT_SOURCE}
          sectionId="home-hero"
          mobileTitleId="marketing-hero-product-title"
          desktopTitleId="marketing-hero-product-title-desktop"
          fieldsOpen={heroNew}
        />
        <div id="site-content" className="min-w-0 scroll-mt-14 bg-transparent pb-0 text-white home-body-ink">
          {maketsSectionOrder(flags).map((id) => (
            <Fragment key={id}>{sections[id]}</Fragment>
          ))}
          <section className="demo-design-dir__section bg-transparent pb-0">
            <Footer />
          </section>
        </div>
      </div>
      <MaketsTestBar flags={flags} cookies={getMaketsCopy(locale).cookies} />
    </div>
  );
}
