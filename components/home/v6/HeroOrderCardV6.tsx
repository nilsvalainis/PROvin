"use client";

import { useContext, useEffect, useId, useState, type KeyboardEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import tp5Styles from "@/components/test-pricing-5/test-pricing-5.module.css";
import { Tp5VinHighlightContext } from "@/components/test-pricing-5/Tp5MobilePricingCard";
import type { CheckoutVinNotice } from "@/lib/checkout-vin-notice";
import { getHomeV6HeroCopy, heroV6OptionIds } from "@/lib/home-hero-v6-copy";
import { sanitizeVinInput } from "@/lib/order-field-validation";
import { REPORT_PURPOSE_CHOICES, type ReportPurposeChoice } from "@/lib/report-purpose";
import { recordSampleReportClick } from "@/lib/sample-report-click-client";
import { publicAnchorRel } from "@/lib/seo-crawl-links";
import type { Tp5InlineFieldErrors } from "@/lib/test-pricing-5-inline-checkout";
import {
  getTp5MobileCtaLabel,
  getTp5MobileService,
  TP5_MOBILE_CHECKOUT_PLAN,
  type Tp5MobileServiceId,
} from "@/lib/test-pricing-5-mobile";
import {
  PromoOmnibusLine,
  PromoPrice,
  useBlackFridayBrandedPrice,
  useBlackFridayPlanPrice,
  usePromoText,
} from "@/components/promo/BlackFridayPromo";
import {
  BlackFridayHeroOmnibusB,
  BlackFridayHeroPriceB,
  BlackFridayHeroRibbonB,
  bfHeroClasses,
} from "@/components/promo/BlackFridayB";
import { BF_HERO_CARD_ATTR } from "@/lib/promo/black-friday-hero";
import { formatPromoEur } from "@/lib/promo/black-friday";
import {
  TP5_AUDITS_SAMPLE_REPORT_HREF,
  TP5_DEALER_SAMPLE_REPORT_HREF,
  TP5_MINI_SAMPLE_REPORT_HREF,
  getTp5UiCopy,
} from "@/lib/test-pricing-5-ui-copy";
import type { UrgentPhase, UrgentProduct } from "@/lib/urgent-order";
import { ctaLabelWithUrgent, formatUrgentEur, getUrgentCopy } from "@/lib/urgent-order-copy";
import styles from "./hero-v6.module.css";
import consentStyles from "@/components/dealer-consent/dealer-consent.module.css";
import { DealerConsentField } from "@/components/dealer-consent/DealerConsentField";
import { dealerConsentErrorText } from "@/lib/dealer-data-consent";

const SAMPLE_BY_ID: Partial<Record<Tp5MobileServiceId, string>> = {
  audits: TP5_AUDITS_SAMPLE_REPORT_HREF,
  mini: TP5_MINI_SAMPLE_REPORT_HREF,
  dealer: TP5_DEALER_SAMPLE_REPORT_HREF,
};

function ShieldIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M12 3l7 3v6c0 4.5-3 7.7-7 9-4-1.3-7-4.5-7-9V6z" />
      <path d="M9 12l2 2 4-4" />
    </svg>
  );
}

function GaugeIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M4 16a8 8 0 1 1 16 0" />
      <path d="M12 16l4-5" />
      <circle cx="12" cy="16" r="1.2" />
    </svg>
  );
}

function WrenchIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M14.5 5.5a4 4 0 0 0 4.9 4.9L20 11l-9 9a2.1 2.1 0 0 1-3-3l9-9 .6.6" />
      <path d="M14.5 5.5L17 3" />
    </svg>
  );
}

/**
 * Dīlera rindas cena (makets v4, 1. risinājums): akcijas laikā pārsvītrotā cena mazāka virs jaunās,
 * bez «-20 %» kapsulas. Bez akcijas - parastā cena.
 */
function DealerRowPrice({ regularLabel }: { regularLabel: string }) {
  const locale = useLocale();
  const promo = useBlackFridayPlanPrice(TP5_MOBILE_CHECKOUT_PLAN.dealer);
  if (!promo) return <>{regularLabel}</>;
  return (
    <span data-promo={promo.promoId}>
      <s className={styles.rOld}>{formatPromoEur(promo.regularCents, locale)}</s>
      {formatPromoEur(promo.promoCents, locale)}
    </span>
  );
}

type Props = {
  activeId: Tp5MobileServiceId;
  onSelect: (id: Tp5MobileServiceId) => void;
  /** Telefonā lauki atveras pēc paketes izvēles (vai ja tā jau iepriekš izvēlēta). */
  picked: boolean;
  vin: string;
  listingUrl: string;
  errors: Tp5InlineFieldErrors;
  globalError: string | null;
  loading: boolean;
  onVinChange: (value: string) => void;
  onVinLeave?: () => void;
  /** Viena rinda zem VIN (Nils 23.12): CSDD marka / modelis vai neitrāls brīdinājums. Pasūtīšanu neaiztur. */
  vinNotice?: CheckoutVinNotice;
  onListingUrlChange: (value: string) => void;
  onSubmit: () => void;
  /**
   * Dīlera datu piezīme pēc VIN (Nils 02.12): «weak» - mierīgs brīdinājums (apmaksu nebloķē),
   * «blocked» - markas dati nav pieejami (poga atslēgta, piedāvā PROVIN auditu).
   */
  dealerNotice?: { kind: "weak" | "blocked" | "hint"; text: string; switchLabel?: string } | null;
  /**
   * Obligāta piekrišana dīlera datiem (Nils 02.12, «A»). Tikai dīlera datu produktam.
   * Poga paliek klikšķināma (Nils 03.12); klikšķis bez ķekša -> `errorTick` > 0 (kļūdas stāvoklis).
   */
  dealerConsent?: { checked: boolean; text: string; onChange: (checked: boolean) => void; errorTick?: number } | null;
  /** Dīlera dati: «Kāpēc pārbaudi šo auto?» (Nils 23.12). Neobligāts; otrs pieskāriens izvēli noņem. */
  dealerPurpose?: { value: ReportPurposeChoice | null; onChange: (value: ReportPurposeChoice | null) => void } | null;
  /**
   * «Steidzami» piepirkums (Nils 05.12; 17.12 makets M1: divas radio rindas virs pogas, «Standarta» iepriekš izvēlēta).
   * `quote` null - opciju nerāda (izslēgts / limits pilns / MINI). Nekas netiek pievienots bez klienta klikšķa.
   */
  urgent?: {
    product: UrgentProduct;
    quote: { phase: UrgentPhase; priceCents: number } | null;
    selected: boolean;
    onSelect: (selected: boolean) => void;
  } | null;
};

export function HeroOrderCardV6({
  activeId,
  onSelect,
  picked,
  vin,
  listingUrl,
  errors,
  globalError,
  loading,
  onVinChange,
  onVinLeave,
  vinNotice = null,
  onListingUrlChange,
  onSubmit,
  dealerNotice = null,
  dealerConsent = null,
  dealerPurpose = null,
  urgent = null,
}: Props) {
  const locale = useLocale();
  const copy = getHomeV6HeroCopy(locale);
  const uiCopy = getTp5UiCopy(locale);
  const tPurpose = useTranslations("Order.dealerPurpose");
  const vinHighlight = useContext(Tp5VinHighlightContext);
  const [keepId, setKeepId] = useState<Tp5MobileServiceId | null>(null);
  useEffect(() => {
    if (activeId !== "audits" && activeId !== "dealer") setKeepId(activeId);
  }, [activeId]);
  const ids = heroV6OptionIds(activeId, keepId);
  const [isMobile, setIsMobile] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 900px)");
    const apply = () => setIsMobile(mq.matches);
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);
  /** Telefonā pirms paketes izvēles lauki ir savērsti - tos nedrīkst sasniegt ar Tab. */
  const fieldsHidden = isMobile && !picked;
  const onOptionsKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!["ArrowDown", "ArrowUp", "ArrowRight", "ArrowLeft"].includes(e.key)) return;
    e.preventDefault();
    const dir = e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : -1;
    const next = ids[(ids.indexOf(activeId) + dir + ids.length) % ids.length]!;
    onSelect(next);
    window.requestAnimationFrame(() =>
      (e.currentTarget?.querySelector(`[data-id="${next}"]`) as HTMLButtonElement | null)?.focus(),
    );
  };
  const service = getTp5MobileService(activeId, locale);
  const sample = SAMPLE_BY_ID[activeId] ?? null;
  /** Black Friday (tikai dīlera dati): izcelšana, lente, spilgtāka zaļā, bez «JAUNUMS». */
  /** Tikai BF zīmola izcelšanai; cena/Omnibus nāk no BlackFridayHero*B (arī vienkāršai akcijai). */
  const bfDealer = useBlackFridayBrandedPrice("dealer");
  /** Poga (arī telefonā) ar akcijas cenu, ja Black Friday aktīvs. */
  const ctaBaseLabel = usePromoText(TP5_MOBILE_CHECKOUT_PLAN[activeId], getTp5MobileCtaLabel(service, false));
  const fast = activeId === "dealer" || activeId === "mini";
  const urgentCopy = getUrgentCopy(locale);
  /** «Steidzami» tikai izvēlētajam produktam un tikai, ja serveris to atļauj. */
  const urgentQuote = urgent && urgent.product === activeId ? urgent.quote : null;
  const urgentOn = Boolean(urgentQuote && urgent?.selected);
  const urgentProduct = urgentQuote ? (activeId as UrgentProduct) : null;
  const ctaLabel = urgentOn && urgentQuote ? ctaLabelWithUrgent(ctaBaseLabel, urgentQuote.priceCents) : ctaBaseLabel;
  const turnValue =
    activeId === "audits" || activeId === "dealer"
      ? urgentOn && urgentQuote
        ? urgentCopy.turnaround[activeId][urgentQuote.phase]
        : urgentCopy.standardTurnaround[activeId]
      : fast
        ? copy.turnaroundFast
        : "24-72 h";
  const dealerBlocked = activeId === "dealer" && dealerNotice?.kind === "blocked";
  /** Ķeksis tikai dīlera datiem (ne bloķētai markai). */
  const consentShown = activeId === "dealer" && !dealerBlocked && dealerConsent != null;
  const uid = useId();

  return (
    <div
      {...{ [BF_HERO_CARD_ATTR]: "" }}
      className={`${styles.card}${picked ? ` ${styles.isPicked}` : ""}${activeId === "dealer" ? ` ${styles.isDealer}` : ""}`}
    >
      <div className={`${styles.options}${bfDealer ? "" : ` ${styles.optionsR1}`}`} role="radiogroup" aria-label={uiCopy.packageTabsAria} onKeyDown={onOptionsKey}>
        {ids.map((id) => {
          const opt = copy.options[id];
          const s = getTp5MobileService(id, locale);
          const on = id === activeId;
          /**
           * 1. risinājums «Vienādas rindas» (Nils 03.12, makets v4): visas rindas vienā augstumā (nosaukums + viena
           * rinda + cena). Audits ar zilu fonu un «Populārākais»; dīlera dati blāvāki ar «JAUNUMS» un pelēku atmaksas
           * rindu. Dīlera saturs un ķeksis - zem kartītēm. Black Friday zīmola režīmā - vecais izkārtojums.
           */
          if (!bfDealer) {
            const isDealer = id === "dealer";
            return (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={on}
                data-id={id}
                data-row="r1"
                tabIndex={on ? 0 : -1}
                className={`${styles.option} ${styles.rRow} ${isDealer ? styles.rDealer : styles.rMain}${on ? ` ${styles.optionOn}` : ""}`}
                onClick={() => onSelect(id)}
              >
                <span className={styles.radio} aria-hidden />
                <span className={styles.rText}>
                  <b className={styles.rName}>
                    <span>{opt?.name ?? s.title}</span>
                    {id === "audits" ? <i className={`${styles.rTag} ${styles.rTagPop}`}>{copy.popularBadge}</i> : null}
                    {isDealer ? <i className={`${styles.rTag} ${styles.rTagNew}`}>{uiCopy.newBadge}</i> : null}
                  </b>
                  {isDealer ? (
                    <small className={styles.rRefund}>
                      <ShieldIcon />
                      {copy.guaranteeShort}
                    </small>
                  ) : (
                    <small className={styles.rSub}>{opt?.sub ?? s.description}</small>
                  )}
                  {isDealer ? null : <PromoOmnibusLine planId={TP5_MOBILE_CHECKOUT_PLAN[id]} />}
                </span>
                <em className={styles.rPrice}>
                  {isDealer ? (
                    <DealerRowPrice regularLabel={s.price} />
                  ) : (
                    <PromoPrice planId={TP5_MOBILE_CHECKOUT_PLAN[id]} regularLabel={s.price} />
                  )}
                </em>
              </button>
            );
          }
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={on}
              data-id={id}
              tabIndex={on ? 0 : -1}
              className={`${styles.option} ${id === "dealer" ? styles.optionDealer : styles.optionMain}${on ? ` ${styles.optionOn}` : ""}${id === "dealer" && bfDealer ? ` ${bfHeroClasses.dealer}` : ""}`}
              onClick={() => onSelect(id)}
            >
              <span className={`${styles.radio}${id === "dealer" && bfDealer ? ` ${bfHeroClasses.radio}` : ""}`} aria-hidden />
              <span className={styles.optionText}>
                <b>
                  {opt?.name ?? s.title}
                  {id === "dealer" && !bfDealer ? <i className={styles.newBadge}>{uiCopy.newBadge}</i> : null}
                </b>
                <small>{opt?.sub ?? s.description}</small>
                {id === "dealer" ? <BlackFridayHeroOmnibusB /> : <PromoOmnibusLine planId={TP5_MOBILE_CHECKOUT_PLAN[id]} />}
                {id === "dealer" ? (
                  <span className={`${styles.guarantee}${bfDealer ? ` ${bfHeroClasses.green}` : ""}`}>
                    <ShieldIcon />
                    {copy.guaranteeShort}
                  </span>
                ) : null}
              </span>
              <em>
                {id === "dealer" ? (
                  <BlackFridayHeroPriceB regularLabel={s.price} />
                ) : (
                  <PromoPrice planId={TP5_MOBILE_CHECKOUT_PLAN[id]} regularLabel={s.price} />
                )}
              </em>
              {id === "dealer" ? <BlackFridayHeroRibbonB /> : null}
            </button>
          );
        })}
      </div>

      <div className={styles.expand} inert={fieldsHidden || undefined}>
        <div className={styles.expandInner}>
          {activeId === "dealer" && !bfDealer ? (
            <div className={styles.rDet} data-dealer-details>
              <span>
                <GaugeIcon />
                {copy.dealerFeatures[0]}
              </span>
              <span>
                <WrenchIcon />
                {copy.dealerFeatures[1]}
              </span>
              <PromoOmnibusLine planId={TP5_MOBILE_CHECKOUT_PLAN.dealer} className={styles.rOmni} />
            </div>
          ) : null}
          <label className={styles.field}>
            <span>{copy.vinLabel}</span>
            <input
              type="text"
              name="vin"
              className={`${styles.input}${errors.vin ? ` ${styles.inputError}` : vinHighlight ? ` ${tp5Styles.inlineInputPrefilled}` : ""}`}
              value={vin}
              onChange={(e) => onVinChange(sanitizeVinInput(e.target.value))}
              onPaste={(e) => {
                e.preventDefault();
                onVinChange(sanitizeVinInput(e.clipboardData.getData("text")));
              }}
              onBlur={onVinLeave}
              placeholder={copy.vinPlaceholder}
              aria-invalid={errors.vin ? true : undefined}
              aria-describedby={errors.vin ? `${uid}-vin` : undefined}
              autoComplete="off"
              spellCheck={false}
            />
          </label>
          {errors.vin ? (
            <p id={`${uid}-vin`} className={styles.fieldError}>
              {errors.vin}
            </p>
          ) : null}
          {/* Rinda ir vienmēr DOM, lai ekrāna lasītājs paziņo CSDD atbildi. */}
          <p className={styles.vinNote} data-vin-notice={vinNotice && !errors.vin ? vinNotice.kind : undefined} aria-live="polite">
            {vinNotice && !errors.vin ? vinNotice.text : null}
          </p>
          {activeId === "dealer" && dealerNotice ? (
            dealerNotice.kind === "blocked" ? (
              <div className={styles.dealerNoteBlocked} role="alert" data-dealer-notice="blocked">
                <p>{dealerNotice.text}</p>
                {dealerNotice.switchLabel ? (
                  <button type="button" className={styles.dealerNoteBtn} onClick={() => onSelect("audits")}>
                    {dealerNotice.switchLabel}
                  </button>
                ) : null}
              </div>
            ) : (
              <p className={styles.dealerNote} data-dealer-notice={dealerNotice.kind}>
                {dealerNotice.text}
              </p>
            )
          ) : null}
          {activeId === "dealer" && !dealerBlocked && dealerPurpose ? (
            <div className={styles.purpose} role="group" aria-labelledby={`${uid}-purpose`} data-dealer-purpose>
              <span id={`${uid}-purpose`}>{tPurpose("question")}</span>
              <div className={styles.purposeChoices}>
                {REPORT_PURPOSE_CHOICES.map((choice) => {
                  const on = dealerPurpose.value === choice;
                  return (
                    <button
                      key={choice}
                      type="button"
                      aria-pressed={on}
                      className={styles.purposeChoice}
                      onClick={() => dealerPurpose.onChange(on ? null : choice)}
                    >
                      {tPurpose(choice)}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}
          {service.hideListingUrl ? null : (
            <>
              <label className={styles.field}>
                <span>{copy.listingLabel}</span>
                <input
                  type="url"
                  name="listingUrl"
                  className={`${styles.input}${errors.listingUrl ? ` ${styles.inputError}` : ""}`}
                  value={listingUrl}
                  onChange={(e) => onListingUrlChange(e.target.value)}
                  placeholder={copy.listingPlaceholder}
                  aria-invalid={errors.listingUrl ? true : undefined}
                  aria-describedby={errors.listingUrl ? `${uid}-listing` : undefined}
                  autoComplete="url"
                  inputMode="url"
                />
              </label>
              {errors.listingUrl ? (
                <p id={`${uid}-listing`} className={styles.fieldError}>
                  {errors.listingUrl}
                </p>
              ) : null}
            </>
          )}

        </div>
      </div>

      {urgentQuote ? null : (
        <div className={styles.turn} data-urgent-turn>
          <span>
            ⏱ {copy.turnaround} <b>{turnValue}</b>
          </span>
        </div>
      )}
      <div className={`${styles.expand} ${styles.expandCta}`} inert={fieldsHidden || undefined}>
        <div className={styles.expandInner}>
          {globalError ? (
            <p className={tp5Styles.checkoutError} role="alert">
              {globalError}
            </p>
          ) : null}
          {consentShown && dealerConsent ? (
            <DealerConsentField
              tone="dark"
              className={styles.consent}
              checkedClassName={styles.consentOn}
              checked={dealerConsent.checked}
              text={dealerConsent.text}
              errorText={dealerConsentErrorText(locale)}
              errorTick={dealerConsent.errorTick ?? 0}
              onChange={dealerConsent.onChange}
            />
          ) : null}
          {urgentQuote && urgentProduct ? (
            <div className={styles.uBox} data-urgent-panel="open">
              <div className={styles.uChoices} role="radiogroup" aria-label={urgentCopy.toggle}>
                <button
                  type="button"
                  role="radio"
                  aria-checked={!urgentOn}
                  className={styles.uChoice}
                  onClick={() => urgent?.onSelect(false)}
                  data-urgent-choice="standard"
                >
                  <span className={styles.uDot} aria-hidden />
                  <span className={styles.uText}>
                    <b>{urgentCopy.standard}</b>
                    <small>{urgentCopy.standardTurnaround[urgentProduct]}</small>
                  </span>
                  <span className={styles.uPrice}>{urgentCopy.free}</span>
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={urgentOn}
                  className={styles.uChoice}
                  onClick={() => urgent?.onSelect(true)}
                  data-urgent-choice="urgent"
                >
                  <span className={styles.uDot} aria-hidden />
                  <span className={styles.uText}>
                    <b>{urgentCopy.urgentSub}</b>
                    <small>{urgentCopy.head[urgentProduct][urgentQuote.phase]}</small>
                    <span className={styles.uRef}>
                      <ShieldIcon />
                      {urgentCopy.refundNote}
                    </span>
                  </span>
                  <span className={styles.uPrice}>+{formatUrgentEur(urgentQuote.priceCents, locale)}</span>
                </button>
              </div>
            </div>
          ) : null}
          <div className={`${tp5Styles.ctaWrap} ${styles.cta}`}>
            <button
              type="button"
              className={`${tp5Styles.liquidCta}${consentShown && !dealerConsent?.checked ? ` ${consentStyles.ctaSoft}` : ""}`}
              onClick={onSubmit}
              disabled={loading || dealerBlocked}
            >
              <span className={tp5Styles.liquidCtaShimmer} aria-hidden />
              <span className={tp5Styles.liquidCtaLabel}>{ctaLabel}</span>
            </button>
          </div>
          {sample ? (
            <p className={styles.links}>
              <a href={sample} target="_blank" rel={publicAnchorRel(sample, "noopener noreferrer")} onClick={() => recordSampleReportClick()}>
                📄 {uiCopy.sampleReportLink}
              </a>
            </p>
          ) : null}
        </div>
      </div>

    </div>
  );
}
