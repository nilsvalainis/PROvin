import type { Metadata } from "next";
import { cookies } from "next/headers";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { Footer } from "@/components/Footer";
import { GoogleAdsPurchaseConversion } from "@/components/GoogleAdsPurchaseConversion";
import { MetaPurchaseConversion } from "@/components/MetaPurchaseConversion";
import { ThanksSessionUrlCleanup } from "@/components/ThanksSessionUrlCleanup";
import { getGoogleAdsPurchaseLabel } from "@/lib/google-ads";
import { getCheckoutPaidState } from "@/lib/google-ads-purchase-value";
import { resolveThanksPageConversion } from "@/lib/google-ads-thanks-conversion";
import { contactMailtoHref, whatsappWebUrl } from "@/lib/contact";
import { thanksSteps, type ThanksStep } from "@/lib/thanks-order";
import {
  THANKS_SESSION_COOKIE_NAME,
  parseThanksCheckoutSessionId,
  readThanksSessionIdFromToken,
  signThanksSessionToken,
  thanksSessionCookieOptions,
} from "@/lib/thanks-session";
import productHeroStyles from "@/app/[locale]/demo/page.module.css";
import tp5Styles from "@/components/test-pricing-5/test-pricing-5.module.css";
import styles from "./paldies.module.css";

type Props = {
  searchParams: Promise<{ session_id?: string }>;
  params: Promise<{ locale: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Meta" });
  return {
    title: t("thanksTitle"),
    description: t("thanksDescription"),
    robots: { index: false, follow: false },
  };
}

export default async function ThanksPage({ searchParams, params }: Props) {
  const sp = await searchParams;
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Thanks" });
  const cookieStore = await cookies();
  const fromQuery = parseThanksCheckoutSessionId(sp.session_id);
  if (fromQuery) {
    const token = await signThanksSessionToken(fromQuery);
    if (token) cookieStore.set(THANKS_SESSION_COOKIE_NAME, token, thanksSessionCookieOptions());
  }
  const sid =
    fromQuery ?? (await readThanksSessionIdFromToken(cookieStore.get(THANKS_SESSION_COOKIE_NAME)?.value));
  // Konversija tikai apmaksātai Stripe sesijai (neapmaksāta / viltota / Stripe kļūda = nekā).
  const checkout = sid ? await getCheckoutPaidState(sid) : null;
  const paidValue = checkout?.valueEur ?? null;
  const conversion = await resolveThanksPageConversion({
    sessionId: sid,
    label: getGoogleAdsPurchaseLabel(),
    getPaidValueEur: async () => paidValue,
  });

  // «Maksājumu neredzam» tikai tad, ja to skaidri pasaka Stripe (vai sesijas nav) - ne tad, ja Stripe neatbild.
  const paid = checkout != null && checkout.status !== "missing";
  const order = paid ? checkout.order : null;
  const steps = thanksSteps(t.raw("steps") as ThanksStep[], order, {
    locale,
    nowMs: Date.now(),
    reportTitles: { dealer: t("reportStepDealer"), mini: t("reportStepMini") },
  });
  const tContact = await getTranslations({ locale, namespace: "Footer" });

  return (
    <div className={`home-page-canvas-root ${productHeroStyles.demoRoot} ${tp5Styles.homePageCanvas}`}>
      <div className="demo-design-dir flex min-h-0 min-w-0 flex-col bg-transparent text-zinc-100">
        <div className={styles.wrap}>
          {paid ? (
            <>
            <svg className={styles.check} viewBox="0 0 80 80" aria-hidden>
              <circle cx="40" cy="40" r="36" />
              <path d="M24 41l11 11 21-23" />
            </svg>
            <h1 className={styles.title}>{t("title")}</h1>
            <p className={styles.lead}>{t("body")}</p>
            <ol className={styles.steps}>
              {steps.map((step, j) => (
                <li key={step.title} className={styles.step} style={{ ["--j" as string]: j }}>
                  <i className={styles.dot} aria-hidden>
                    {j === 0 ? (
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M5 12.5l4.5 4.5L19 7.5" />
                      </svg>
                    ) : null}
                  </i>
                  <b className={styles.stepTitle}>{step.title}</b>
                  {step.note ? <span className={styles.stepNote}>{step.note}</span> : null}
                </li>
              ))}
            </ol>
            {order?.car ? (
              <p className={styles.session}>
                {t(order.car.kind === "vin" ? "vinLabel" : "plateLabel")} {order.car.value}
              </p>
            ) : null}
            </>
          ) : (
            <>
              <h1 className={styles.title}>{t("unpaidTitle")}</h1>
              <p className={styles.lead}>{t("unpaidBody")}</p>
            </>
          )}
          <div className={styles.actions}>
            {sid && paid && (
              // PDF lejupielāde (API), ne lapas navigācija.
              // eslint-disable-next-line @next/next/no-html-link-for-pages
              <a href="/api/invoice/download" className={`${styles.btnSolid} provin-press`}>
                {t("downloadInvoice")}
              </a>
            )}
            {paid ? null : (
              <>
                <a href={contactMailtoHref()} className={`${styles.btnSolid} provin-press`}>
                  {tContact("emailCta")}
                </a>
                <a href={whatsappWebUrl()} target="_blank" rel="noopener noreferrer" className={`${styles.btn} provin-press`}>
                  {tContact("whatsapp")}
                </a>
              </>
            )}
            <Link href="/" className={`${styles.btn} provin-press`}>
              {t("back")}
            </Link>
          </div>
        </div>
        <Footer />
      </div>
      <ThanksSessionUrlCleanup />
      {conversion ? (
        <GoogleAdsPurchaseConversion
          transactionId={conversion.transactionId}
          value={conversion.value}
          label={conversion.label}
        />
      ) : null}
      {sid && paidValue != null ? <MetaPurchaseConversion transactionId={sid} value={paidValue} /> : null}
    </div>
  );
}
