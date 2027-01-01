"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Link } from "@/i18n/navigation";
import { useLocale } from "next-intl";
import { useSearchParams } from "next/navigation";
import styles from "@/components/test-pricing-5/test-pricing-5.module.css";
import { EuropeDotMap } from "@/components/EuropeDotMap";
import { HeroOrderCardV6 } from "@/components/home/v6/HeroOrderCardV6";
import heroStyles from "@/components/home/v6/hero-v6.module.css";
import { Tp5CheckoutEmailModal, Tp5MiniConfirmModal } from "@/components/test-pricing-5/Tp5MiniConfirmModal";
import { Tp5VinHighlightContext } from "@/components/test-pricing-5/Tp5MobilePricingCard";
import { getHomeV6HeroCopy } from "@/lib/home-hero-v6-copy";
import { getTp5HeroCopy } from "@/lib/test-pricing-5-hero-copy";
import { TP5_MOBILE_CHECKOUT_PLAN, type Tp5MobileServiceId } from "@/lib/test-pricing-5-mobile";
import { getTp5UiCopy } from "@/lib/test-pricing-5-ui-copy";
import {
  reconcileTp5Errors,
  validateTp5InlineFields,
  type Tp5InlineFieldErrors,
} from "@/lib/test-pricing-5-inline-checkout";
import type { MiniCsddModalVariant } from "@/lib/mini-csdd-eligibility";
import { checkoutVinNotice } from "@/lib/checkout-vin-notice";
import { useCheckoutCsdd } from "@/components/pricing/useCheckoutCsdd";
import { normalizeVin } from "@/lib/order-field-validation";
import type { TestPricingPlanId } from "@/lib/test-pricing-plans";
import { useUrgentAvailability } from "@/hooks/useUrgentAvailability";
import { urgentProductForPlanId, type UrgentProduct } from "@/lib/urgent-order";
import { parseHeroPlanParam } from "@/lib/home-hero-plan";
import { publicOrderVinFromQuery, PUBLIC_ORDER_VIN_QUERY } from "@/lib/public-order-vin-prefill";
import { HERO_PREFILL_EVENT, type HeroPrefillDetail } from "@/lib/hero-prefill";
import { followStripeCheckoutUrl, trackMetaLead } from "@/lib/meta-pixel";
import { useBlackFridayBrandedPrice } from "@/components/promo/BlackFridayPromo";
import { BF_SELECT_DEALER_EVENT, focusHeroVinField } from "@/lib/promo/black-friday-hero";
import {
  dealerCheckoutPrecheck,
  dealerRefundClientText,
  dealerSwitchToAuditLabel,
  dealerUnavailableClientText,
  dealerWeakCoverageClientText,
} from "@/lib/dealer-data-availability";
import {
  DEALER_COVERAGE_HINT_ENABLED,
  DEALER_COVERAGE_HINT_PREVIEW_PARAM,
  dealerCoverageHint,
} from "@/lib/dealer-coverage-kb";
import { readOrderDraft, writeOrderDraft } from "@/lib/order-draft";
import { dealerConsentText, guardDealerConsent } from "@/lib/dealer-data-consent";

/**
 * `useSearchParams` atsevišķā Suspense bērnā: citādi statiskajā renderā viss hero (ar H1 un
 * cenu karti) pāriet uz klienta renderu un HTML tā nav (SEO, CLS). Parametri pienāk pēc hidratācijas.
 */
function HeroSearchParamsSync({ onChange }: { onChange: (params: URLSearchParams) => void }) {
  const searchParams = useSearchParams();
  useEffect(() => {
    onChange(new URLSearchParams(searchParams.toString()));
  }, [searchParams, onChange]);
  return null;
}

/** Telefonā «Atskaites piemērs» ved uz paketes sadaļu (dīlera dati - zemāk šajā lapā). */
const HERO_SAMPLE_TARGET: Partial<Record<Tp5MobileServiceId, string>> = {
  audits: "/pakalpojumi#paraugi",
  mini: "/pakalpojumi#pakalpojums-mini",
  dealer: "#dilera-dati",
};

/** Lapas enkurs - parasta saite; cita lapa - next-intl `Link` (valodas prefikss). */
function PillLink({ href, className, children }: { href: string; className: string; children: ReactNode }) {
  if (href.startsWith("#")) {
    return (
      <a href={href} className={className}>
        {children}
      </a>
    );
  }
  return (
    <Link href={href} className={className}>
      {children}
    </Link>
  );
}

type Props = {
  checkoutSource: string;
  sectionId?: string;
  mobileTitleId?: string;
  desktopTitleId?: string;
};

export function ProvinPricingHero({
  checkoutSource,
  sectionId = "provin-pricing-hero",
  mobileTitleId: _mobileTitleId = "provin-pricing-hero-title",
  desktopTitleId = "provin-pricing-hero-title-desktop",
}: Props) {
  const locale = useLocale();
  const uiCopy = getTp5UiCopy(locale);
  const [searchParams, setSearchParams] = useState<URLSearchParams>(() => new URLSearchParams());
  const [activeId, setActiveId] = useState<Tp5MobileServiceId>("audits");
  /** Telefonā pasūtījuma lauki atveras pēc paketes izvēles. */
  const [picked, setPicked] = useState(false);
  const [leadOpen, setLeadOpen] = useState(false);
  const planParamApplied = useRef(false);
  /** Klients pats izvēlējās paketi (vai to noteica `?plan=`) - akcija noklusēto izvēli vairs nemaina. */
  const userChose = useRef(false);
  /** Dīlera dati izvēlēti automātiski akcijas dēļ (pēc akcijas beigām atgriež AUDITS). */
  const autoDealer = useRef(false);
  const onSearchParams = useCallback((params: URLSearchParams) => {
    setSearchParams(params);
    // Kā agrāk `useState(initialPlan)`: `?plan=` / `?tab=` nosaka sākuma cilni tikai vienreiz.
    if (planParamApplied.current) return;
    planParamApplied.current = true;
    const plan = parseHeroPlanParam(params.get("plan") ?? params.get("tab"));
    if (plan) {
      userChose.current = true;
      setActiveId(plan);
      setPicked(true);
    }
  }, []);
  /** Black Friday (dīlera dati): kamēr akcija aktīva, noklusēti izvēlēti dīlera dati. */
  /** Tikai BF zīmola akcijā dīlera dati izvēlēti noklusēti (19,99 akcijā - nē). */
  const bfDealer = useBlackFridayBrandedPrice("dealer");
  const bfActive = Boolean(bfDealer);
  useEffect(() => {
    if (userChose.current) return;
    if (bfActive) {
      autoDealer.current = true;
      setActiveId("dealer");
    } else if (autoDealer.current) {
      autoDealer.current = false;
      setActiveId("audits");
    }
  }, [bfActive]);
  /** Black Friday CTA bez pārlādes: dīlera dati + fokuss VIN laukā. */
  useEffect(() => {
    const onSelect = () => {
      userChose.current = true;
      setActiveId("dealer");
      setPicked(true);
      focusHeroVinField();
    };
    window.addEventListener(BF_SELECT_DEALER_EVENT, onSelect);
    return () => window.removeEventListener(BF_SELECT_DEALER_EVENT, onSelect);
  }, []);
  const [vin, setVin] = useState("");
  const [listingUrl, setListingUrl] = useState("");
  const [errors, setErrors] = useState<Tp5InlineFieldErrors>({});
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [miniConfirm, setMiniConfirm] = useState<MiniCsddModalVariant | null>(null);
  const [emailConfirmPlan, setEmailConfirmPlan] = useState<TestPricingPlanId | null>(null);
  /** VIN pirms apmaksas (Nils 23.12): CSDD apstiprina marku / modeli; brīdina tikai par acīmredzamu VIN kļūdu. */
  const { csdd: vinCsdd, miniVariant: lookupMiniVariant } = useCheckoutCsdd(vin);
  const [vinLeft, setVinLeft] = useState(false);
  const vinNotice = useMemo(() => checkoutVinNotice({ vin, csdd: vinCsdd, left: vinLeft, locale }), [locale, vin, vinCsdd, vinLeft]);
  const vinConfirm = vinNotice?.kind === "confirm" ? vinNotice.text : null;
  const heroCopy = getTp5HeroCopy(locale, activeId);
  const isDealer = activeId === "dealer";
  const v6 = getHomeV6HeroCopy(locale);
  /** Nils 02.12: dīlera datu pārbaude pēc VIN (Volvo - nepārdod; vājas markas/gadi - mierīgs brīdinājums). */
  const dealerPrecheck = useMemo(() => dealerCheckoutPrecheck(vin), [vin]);
  const dealerNotice = useMemo(() => {
    if (!dealerPrecheck) return null;
    if (dealerPrecheck.kind === "unavailable") {
      return {
        kind: "blocked" as const,
        text: dealerUnavailableClientText(dealerPrecheck.make, locale),
        switchLabel: dealerSwitchToAuditLabel(locale),
      };
    }
    /** Nils 03.12: zināšanu bāzes rinda «no kura gada / kādi ieraksti» - aiz karoga, līdz Nils lems par kartīti. */
    const hintOn = DEALER_COVERAGE_HINT_ENABLED || searchParams.get(DEALER_COVERAGE_HINT_PREVIEW_PARAM) === "1";
    const hint = hintOn ? dealerCoverageHint({ vin, locale }) : null;
    if (dealerPrecheck.kind === "weak") {
      return {
        kind: "weak" as const,
        text: hint ? `${hint.text} ${dealerRefundClientText(locale)}` : dealerWeakCoverageClientText(locale),
      };
    }
    if (hint) return { kind: "hint" as const, text: hint.text };
    return null;
  }, [dealerPrecheck, locale, vin, searchParams]);
  /** Obligāta piekrišana pirms dīlera datu apmaksas (Nils 02.12, «A»). */
  const [dealerConsentChecked, setDealerConsentChecked] = useState(false);
  /** Klikšķi bez ķekša (Nils 03.12): >0 - kļūdas stāvoklis pie ķekša; atzīmējot - 0. */
  const [dealerConsentErrorTick, setDealerConsentErrorTick] = useState(0);
  const onDealerConsentChange = useCallback((checked: boolean) => {
    setDealerConsentChecked(checked);
    if (checked) setDealerConsentErrorTick(0);
  }, []);
  const dealerConsent = useMemo(
    () => ({
      checked: dealerConsentChecked,
      text: dealerConsentText(locale),
      onChange: onDealerConsentChange,
      errorTick: dealerConsentErrorTick,
    }),
    [dealerConsentChecked, dealerConsentErrorTick, locale, onDealerConsentChange],
  );

  /**
   * «Steidzami» piepirkums (Nils 05.12, makets 3c): pieejamību nosaka serveris; izvēle tikai pēc klikšķa
   * un atiestatās, mainot produktu.
   */
  const { availability: urgentAvailability, refresh: refreshUrgent } = useUrgentAvailability();
  const [urgentSelected, setUrgentSelected] = useState(false);
  /** Atjaunotā «Steidzami» izvēle: jāpiemēro pēc tam, kad atjaunotā pakete jau ir uzstādīta. */
  const urgentRestore = useRef<{ plan: Tp5MobileServiceId; urgent: boolean } | null>(null);
  const [draftReady, setDraftReady] = useState(false);
  /**
   * Pēc atceltas apmaksas un pēc «Atpakaļ» atjauno paketi, VIN, saiti un termiņu no šīs cilnes
   * sessionStorage. `?plan=` un dekodera nodotais VIN ir svarīgāki (tie tiek piemēroti vēlāk / pirms).
   */
  useEffect(() => {
    const draft = readOrderDraft();
    if (draft) {
      if (draft.chosen && !userChose.current) {
        userChose.current = true;
        setActiveId(draft.plan);
        urgentRestore.current = { plan: draft.plan, urgent: draft.urgent };
      }
      if (draft.vin) setVin((cur) => cur || draft.vin);
      if (draft.listingUrl) setListingUrl((cur) => cur || draft.listingUrl);
      if (draft.chosen || draft.vin || draft.listingUrl) setPicked(true);
    }
    setDraftReady(true);
  }, []);
  useEffect(() => {
    const restore = urgentRestore.current;
    if (restore && restore.plan === activeId) {
      urgentRestore.current = null;
      setUrgentSelected(restore.urgent);
      return;
    }
    setUrgentSelected(false);
  }, [activeId]);
  /** Saglabā izvēli cilnei un paziņo apakšējai joslai (tā seko klienta paketei). */
  useEffect(() => {
    if (!draftReady) return;
    writeOrderDraft({ plan: activeId, chosen: userChose.current, vin, listingUrl, urgent: urgentSelected });
  }, [draftReady, activeId, vin, listingUrl, urgentSelected]);
  const urgentProductNow: UrgentProduct | null = activeId === "audits" || activeId === "dealer" ? activeId : null;
  const urgentQuoteNow = urgentProductNow && urgentAvailability ? urgentAvailability[urgentProductNow] : null;
  const urgentActive = Boolean(urgentSelected && urgentQuoteNow);
  const urgentProp = useMemo(
    () =>
      urgentProductNow
        ? { product: urgentProductNow, quote: urgentQuoteNow, selected: urgentSelected, onSelect: setUrgentSelected }
        : null,
    [urgentProductNow, urgentQuoteNow, urgentSelected],
  );

  const cancelled = searchParams.get("atcelts") === "1";

  /** Saites / VIN kļūda pazūd, tiklīdz lauks izlabots. */
  useEffect(() => {
    setErrors((prev) => reconcileTp5Errors(prev, listingUrl, vin, locale));
  }, [listingUrl, vin, locale]);

  /** VIN / numurzīme, kas ielikta no bezmaksas pārbaudes: lauks nomirgo zaļš un paliek zaļš, līdz to maina. */
  const [prefilledVin, setPrefilledVin] = useState("");

  useEffect(() => {
    const prefilled = publicOrderVinFromQuery(searchParams.get(PUBLIC_ORDER_VIN_QUERY));
    if (prefilled) {
      setVin(prefilled);
      setPrefilledVin(prefilled);
      setPicked(true);
    }
  }, [searchParams]);

  useEffect(() => {
    function onPrefill(event: Event) {
      const detail = (event as CustomEvent<HeroPrefillDetail>).detail;
      const value = publicOrderVinFromQuery(detail?.vin);
      if (!value && !detail?.plan) return;
      setErrors({});
      setGlobalError(null);
      if (value) setVin(value);
      if (detail.listingUrl) setListingUrl(detail.listingUrl);
      if (detail.plan) {
        userChose.current = true;
        setActiveId(detail.plan);
      }
      setPicked(true);
      // Notīra un ieliek no jauna, lai animācija atkārtojas arī ar to pašu VIN.
      if (!value) return;
      setPrefilledVin("");
      window.requestAnimationFrame(() => setPrefilledVin(value));
    }
    window.addEventListener(HERO_PREFILL_EVENT, onPrefill);
    return () => window.removeEventListener(HERO_PREFILL_EVENT, onPrefill);
  }, []);
  const vinHighlight = Boolean(prefilledVin) && vin === prefilledVin;

  const submitCheckout = useCallback(
    async (planId: TestPricingPlanId, customerEmail?: string) => {
      setGlobalError(null);
      const validation = validateTp5InlineFields(listingUrl, vin, locale);
      if (!validation.ok) {
        setErrors(validation.errors);
        return;
      }
      setErrors({});
      trackMetaLead();
      setLoading(true);
      try {
        /** Tīkla kļūme (fetch noraidīts): saprotams teksts pārlūka «Failed to fetch» vietā; dati paliek formā. */
        const res = await fetch("/api/checkout/test-pricing", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            planId,
            locale,
            listingUrl: listingUrl.trim(),
            vin: normalizeVin(vin),
            customerEmail: customerEmail?.trim() || undefined,
            withdrawalConsent: true,
            ...(planId === TP5_MOBILE_CHECKOUT_PLAN.dealer && dealerConsentChecked ? { dealerConsent: 1 } : {}),
            ...(urgentActive && urgentQuoteNow && urgentProductForPlanId(planId) === urgentProductNow
              ? { urgent: true, urgentPhase: urgentQuoteNow.phase }
              : {}),
            sourcePage: checkoutSource,
          }),
        }).catch(() => null);
        if (!res) {
          setGlobalError(uiCopy.checkoutNetworkError);
          return;
        }
        const data = (await res.json().catch(() => ({}))) as {
          url?: string;
          eventId?: string;
          value?: number;
          error?: string;
          errors?: string[];
          code?: string;
        };
        if (data.code === "urgent_unavailable" || data.code === "urgent_changed") {
          // Limits pilns / izslēgts / robežlaiks pārgāja: atsvaidzina opciju; klients izlemj vēlreiz.
          if (data.code === "urgent_unavailable") setUrgentSelected(false);
          void refreshUrgent();
        }
        if (!res.ok || !followStripeCheckoutUrl(data)) {
          throw new Error(data.errors?.[0] ?? data.error ?? uiCopy.checkoutErrorFallback);
        }
      } catch (e) {
        setGlobalError(e instanceof Error ? e.message : uiCopy.checkoutErrorFallback);
      } finally {
        setLoading(false);
      }
    },
    [
      checkoutSource,
      dealerConsentChecked,
      listingUrl,
      locale,
      refreshUrgent,
      uiCopy.checkoutErrorFallback,
      uiCopy.checkoutNetworkError,
      urgentActive,
      urgentProductNow,
      urgentQuoteNow,
      vin,
    ],
  );

  const requestServiceCheckout = useCallback(
    async (serviceId: Tp5MobileServiceId) => {
      setGlobalError(null);
      const validation = validateTp5InlineFields(listingUrl, vin, locale);
      if (!validation.ok) {
        setErrors(validation.errors);
        return;
      }
      setErrors({});
      if (serviceId === "dealer" && dealerPrecheck?.kind === "unavailable") {
        setGlobalError(dealerUnavailableClientText(dealerPrecheck.make, locale));
        return;
      }
      const consentOk = guardDealerConsent({
        required: serviceId === "dealer",
        checked: dealerConsentChecked,
        onMissing: () => setDealerConsentErrorTick((t) => t + 1),
        proceed: () => undefined,
      });
      if (!consentOk) return;
      if (serviceId !== "mini") {
        setEmailConfirmPlan(TP5_MOBILE_CHECKOUT_PLAN[serviceId]);
        return;
      }
      setLoading(true);
      const variant = await lookupMiniVariant();
      setLoading(false);
      setMiniConfirm(variant);
    },
    [dealerConsentChecked, dealerPrecheck, listingUrl, locale, lookupMiniVariant, vin],
  );

  const submitCheckoutForActive = useCallback(() => {
    void requestServiceCheckout(activeId);
  }, [activeId, requestServiceCheckout]);

  const selectService = useCallback((id: Tp5MobileServiceId) => {
    userChose.current = true;
    setGlobalError(null);
    setDealerConsentErrorTick(0);
    setActiveId(id);
    setPicked(true);
  }, []);

  const closeMiniConfirm = useCallback(() => {
    setMiniConfirm(null);
  }, []);

  const closeEmailConfirm = useCallback(() => {
    setEmailConfirmPlan(null);
  }, []);

  const continueMiniCheckout = useCallback(
    (email: string) => {
      setMiniConfirm(null);
      void submitCheckout(TP5_MOBILE_CHECKOUT_PLAN.mini, email);
    },
    [submitCheckout],
  );

  const switchToAuditsCheckout = useCallback(
    (email: string) => {
      setMiniConfirm(null);
      setActiveId("audits");
      void submitCheckout(TP5_MOBILE_CHECKOUT_PLAN.audits, email);
    },
    [submitCheckout],
  );

  const continueEmailCheckout = useCallback(
    (email: string) => {
      const planId = emailConfirmPlan;
      setEmailConfirmPlan(null);
      if (planId) void submitCheckout(planId, email);
    },
    [emailConfirmPlan, submitCheckout],
  );

  const titleWords = heroCopy.titlePrefix.trim().split(/\s+/);

  return (
    <Tp5VinHighlightContext.Provider value={vinHighlight}>
    <div className={styles.heroPricingShell}>
      <Suspense fallback={null}>
        <HeroSearchParamsSync onChange={onSearchParams} />
      </Suspense>
      <section id={sectionId} className={heroStyles.hero} aria-labelledby={desktopTitleId}>
        <div className={heroStyles.map} aria-hidden>
          <EuropeDotMap />
        </div>
        <div className={heroStyles.inner}>
          {cancelled ? <p className={`${styles.cancelNote} ${heroStyles.cancel}`}>{uiCopy.cancelNote}</p> : null}
          <div className={heroStyles.copy}>
            <h1 key={isDealer ? "dealer" : "audit"} id={desktopTitleId} className={heroStyles.title}>
              {titleWords.map((word, i) => (
                <span key={`${word}-${i}`} className={heroStyles.word} style={{ "--d": i } as CSSProperties}>
                  {word}{" "}
                </span>
              ))}
              <em className={`${heroStyles.word} ${heroStyles.accent}`} style={{ "--d": titleWords.length } as CSSProperties}>
                {heroCopy.titleAccent}
              </em>
            </h1>
            <p className={`${heroStyles.lead}${leadOpen ? ` ${heroStyles.leadOpen}` : ""}`}>
              {isDealer ? v6.dealerLeadFirst : v6.leadFirst}{" "}
              <span className={heroStyles.leadRest}>{isDealer ? v6.dealerLeadRest : v6.leadRest}</span>{" "}
              {leadOpen ? null : (
                <button type="button" className={heroStyles.readMore} onClick={() => setLeadOpen(true)}>
                  {v6.readMore}
                </button>
              )}
            </p>
            <p className={heroStyles.rating}>
              <i aria-hidden>★</i> <b>5,0</b> {v6.rating}
            </p>
          </div>
          <div className={heroStyles.cardCol}>
            <HeroOrderCardV6
              activeId={activeId}
              onSelect={selectService}
              picked={picked}
              vin={vin}
              listingUrl={listingUrl}
              errors={errors}
              globalError={globalError}
              loading={loading}
              onVinChange={(value) => {
                setVinLeft(false);
                setVin(value);
              }}
              onVinLeave={() => setVinLeft(true)}
              vinNotice={vinNotice}
              onListingUrlChange={setListingUrl}
              onSubmit={submitCheckoutForActive}
              dealerNotice={dealerNotice}
              dealerConsent={dealerConsent}
              urgent={urgentProp}
            />
            <div className={heroStyles.pills}>
              <PillLink href={HERO_SAMPLE_TARGET[activeId] ?? HERO_SAMPLE_TARGET.audits!} className={`${heroStyles.pill} ${heroStyles.pillSample}`}>
                📄 {v6.samplePill}
              </PillLink>
              <PillLink href={isDealer ? "/pakalpojumi#pakalpojums-dealer" : "#segums"} className={heroStyles.pill}>
                {v6.includedPill} ↓
              </PillLink>
            </div>
          </div>
        </div>
      </section>
      <Tp5MiniConfirmModal
        open={miniConfirm !== null}
        variant={miniConfirm ?? "normal"}
        locale={locale}
        vehicleLine={vinConfirm}
        onContinueMini={continueMiniCheckout}
        onSwitchAudits={switchToAuditsCheckout}
        onClose={closeMiniConfirm}
      />
      <Tp5CheckoutEmailModal
        open={emailConfirmPlan !== null}
        locale={locale}
        vehicleLine={vinConfirm}
        onContinue={continueEmailCheckout}
        onClose={closeEmailConfirm}
      />
    </div>
    </Tp5VinHighlightContext.Provider>
  );
}
