import { getLocale, getMessages, getTranslations } from "next-intl/server";
import type { FaqItem } from "@/components/FaqClient";
import { FreeEvalHashLink } from "@/components/home/FreeEvalHashLink";
import { JsonLd } from "@/components/seo/JsonLd";
import { LinkedVinCheckText, VinCheckTextLink } from "@/components/seo/VinCheckTextLink";
import tp5 from "@/components/test-pricing-5/test-pricing-5.module.css";
import { Link } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/locales";
import { blogLinkLocale, listBlogPosts, resolveBlogLocale } from "@/lib/blog/posts";
import { getMaketsCopy } from "@/lib/makets-sakums-copy";
import { MAKETS_FAQ_IDS } from "@/lib/makets-sakums";
import { faqPageHref, orderSectionHref, pakalpojumiHref, vinCheckHref } from "@/lib/paths";
import { buildFaqPageJsonLd } from "@/lib/seo-json-ld";
import { getTp5MobileCtaLabel, getTp5MobileService } from "@/lib/test-pricing-5-mobile";
import s from "./makets-sakums.module.css";

/** 3. punkts: audits kā slāņi virs parastas atskaites. */
export function MaketsValue({ locale }: { locale: AppLocale }) {
  const c = getMaketsCopy(locale).value;
  const price = getTp5MobileService("audits", locale).price;
  return (
    <section id="ko-sanem" className={s.section} aria-labelledby="ko-sanem-h">
      <div className={`${s.wrap} ${s.split}`}>
        <div>
          <h2 id="ko-sanem-h" className={s.h2}>
            {c.title(price)}
          </h2>
          <p className={s.lead}>{c.lead}</p>
        </div>
        <div className={s.stack}>
          <p className={s.stackHead}>
            {c.total} <b>{price}</b>
          </p>
          {c.layers.map((layer) => (
            <div key={layer.title} className={s.layer}>
              <h3>{layer.title}</h3>
              <p>{layer.body}</p>
            </div>
          ))}
          <div className={`${s.layer} ${s.base}`}>
            <h3>{c.base.title}</h3>
            <p>{c.base.body}</p>
          </div>
        </div>
      </div>
    </section>
  );
}

/** 2. punkts: esošā pasūtīšanas poga zem atsauksmēm. */
export function MaketsOrderCta({ locale }: { locale: AppLocale }) {
  return (
    <div className={`${s.wrap} ${s.orderCta}`}>
      <Link href={orderSectionHref()} className={tp5.liquidCtaLink} data-makets-order>
        <span className={tp5.liquidCtaShimmer} aria-hidden />
        <span className={tp5.liquidCtaLabel}>{getTp5MobileCtaLabel(getTp5MobileService("audits", locale), false)}</span>
      </Link>
    </div>
  );
}

/** 4. punkts: pieci jautājumi plānās līnijās. Kontakti ir tikai kājenē. */
export async function MaketsFaq() {
  const t = await getTranslations("Faq");
  const locale = await getLocale();
  const all = ((await getMessages()) as { Faq?: { items?: FaqItem[] } }).Faq?.items ?? [];
  const items = MAKETS_FAQ_IDS.flatMap((id) => all.find((item) => item.id === id) ?? []);
  return (
    <section id="biezi-jautajumi" className={s.section} aria-labelledby="home-faq-heading">
      <div className={`${s.wrap} ${s.split}`}>
        <div>
          <h2 id="home-faq-heading" className={s.h2}>
            {t("homeTitle")}
          </h2>
          <Link href={faqPageHref()} className={s.more}>
            {t("homeAll")}
          </Link>
        </div>
        <div className={s.faq}>
          {items.map((item) => (
            <details key={item.id}>
              <summary>{item.q}</summary>
              <p>
                <LinkedVinCheckText text={item.a} locale={locale} />
              </p>
            </details>
          ))}
        </div>
      </div>
      <JsonLd data={buildFaqPageJsonLd(locale, "", items)} />
    </section>
  );
}

/** 4. punkts: VIN teksts, četras saites un bloga raksti vienā rindā (H2, rindkopas un saišu teksti nemainīti). */
export async function MaketsVinBlogRow() {
  const t = await getTranslations("VinCheck");
  const locale = await getLocale();
  const posts = await listBlogPosts().catch(() => []);
  const links: Array<[string, string]> = [
    [vinCheckHref(), t("homeCta")],
    [vinCheckHref(), t("homeHistoryCta")],
    [pakalpojumiHref(), t("ctaServices")],
    [faqPageHref(), t("ctaFaq")],
  ];
  return (
    <section id="vin-koda-parbaude" className={s.section} aria-labelledby="home-vin-seo-heading">
      <div className={s.wrap}>
        <div className={s.row}>
          <div className={s.seoText}>
            <h2 id="home-vin-seo-heading" className={s.rowTitle}>
              {t("homeTitle")}
            </h2>
            <p>
              {t.rich("homeBody", {
                vinPage: (chunks) => <VinCheckTextLink>{chunks}</VinCheckTextLink>,
                freeEval: (chunks) => <FreeEvalHashLink className="underline underline-offset-[3px]">{chunks}</FreeEvalHashLink>,
              })}
            </p>
            <p>{t.rich("homeMore", { vinPage: (chunks) => <VinCheckTextLink>{chunks}</VinCheckTextLink> })}</p>
          </div>
          <nav aria-label={t("homeTitle")} className={s.linkCol}>
            {links.map(([href, label]) => (
              <Link key={label} href={href}>
                {label}
                <span aria-hidden>→</span>
              </Link>
            ))}
          </nav>
          {posts.length > 0 ? (
            <nav aria-label={t("relatedPostsTitle")} className={s.linkCol}>
              <p className={s.colTitle}>{t("relatedPostsTitle")}</p>
              {posts.slice(0, 2).map((post) => (
                <Link key={post.slug} href={`/blogs/${post.slug}`} locale={blogLinkLocale(post, locale)}>
                  {resolveBlogLocale(post, locale).content.title}
                  <span aria-hidden>→</span>
                </Link>
              ))}
            </nav>
          ) : null}
        </div>
      </div>
      <div className={s.tail} aria-hidden />
    </section>
  );
}
