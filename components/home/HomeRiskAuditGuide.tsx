"use client";

import { EmailTypoHint } from "@/components/EmailTypoHint";
import { FreeEvalUrgent } from "@/components/home/FreeEvalUrgent";
import { useEffect, useId, useRef, useState, useTransition, type FormEvent } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { track } from "@vercel/analytics";
import { useLocale, useTranslations } from "next-intl";
import tp5Styles from "@/components/test-pricing-5/test-pricing-5.module.css";
import { Link } from "@/i18n/navigation";
import { homeHeroCheckoutHref } from "@/lib/home-hero-plan";
import { publicAnchorRel } from "@/lib/seo-crawl-links";
import {
  isPlausibleListingUrl,
  isValidOrderEmail,
  isValidOrderPhone,
  sanitizeVinInput,
  vinOrPlateErrorMessage,
} from "@/lib/order-field-validation";
import { FREE_EVAL_SECTION_ID, FREE_EVAL_SECTION_ID_LEGACY } from "@/lib/paths";
import { FREE_EVAL_PREFILL_EVENT, type FreeEvalPrefillDetail } from "@/lib/free-eval-prefill";
import { HEARD_ABOUT_OPTION_VALUES, isHeardAboutValue } from "@/lib/stripe-session";
import { trackMetaLead } from "@/lib/meta-pixel";
import { localizedEmailInputProps } from "@/lib/email-input-validity";

const TITLE = "text-[21px] font-bold leading-[1.2] tracking-[-0.025em] text-zinc-50";
const LEAD = "mt-2.5 text-[14.5px] leading-normal text-zinc-300 text-pretty";

function safeTrack(event: string, data?: Record<string, string | number | boolean>) {
  try {
    track(event, data);
  } catch {
    /* ignore */
  }
}

/**
 * Bezmaksas sludinājuma vērtējuma forma. Vienmēr pieņem pieteikumus; rindas laikā brīdina par ilgāku gaidīšanu un
 * piedāvā auditu vai dīlera datus. `initial` - tikai testiem.
 */
export function HomeRiskAuditGuide({ initial }: { initial?: { queue?: boolean; expanded?: boolean; success?: boolean; vin?: string; listingUrl?: string } } = {}) {
  const t = useTranslations("RiskAuditGuide");
  const locale = useLocale();
  const emailNative = localizedEmailInputProps(locale, t("errors.email"));
  const baseId = useId();
  const reduceMotion = useReducedMotion();
  const [queue, setQueue] = useState(initial?.queue ?? false);
  const [expanded, setExpanded] = useState(initial?.expanded ?? false);
  const [listingUrl, setListingUrl] = useState(initial?.listingUrl ?? "");
  const [vin, setVin] = useState(initial?.vin ?? "");
  const [heardAbout, setHeardAbout] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [rateLimited, setRateLimited] = useState(false);
  const [success, setSuccess] = useState(initial?.success ?? false);
  const card = useRef<HTMLDivElement>(null);
  const [pending, startTransition] = useTransition();

  const listingTrim = listingUrl.trim();
  const listingOk = listingTrim.length > 0 && isPlausibleListingUrl(listingTrim);
  const listingTouchedInvalid = listingTrim.length > 0 && !listingOk;
  const orderHref = homeHeroCheckoutHref("audits");

  // Sākumlapa ir statiska: vai ir rinda, pajautā, kad klients formu atver.
  useEffect(() => {
    if (!expanded) return;
    let live = true;
    fetch("/api/listing-peek")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { queue?: boolean } | null) => live && d && setQueue(d.queue === true))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [expanded]);

  // Pēc nosūtīšanas forma pazūd un lapa saraujas - telefonā «Paldies» paliktu virs ekrāna.
  useEffect(() => {
    if (success) card.current?.scrollIntoView({ block: "start", behavior: reduceMotion ? "auto" : "smooth" });
  }, [success, reduceMotion]);

  useEffect(() => {
    try {
      if (typeof sessionStorage !== "undefined" && sessionStorage.getItem("provin-risk-guide-view")) {
        return;
      }
      sessionStorage.setItem("provin-risk-guide-view", "1");
    } catch {
      /* private mode */
    }
    safeTrack("risk_guide_view");
  }, []);

  // Sākumlapas kartīte "Iesūti sludinājumu": ieliek saiti un atver formu (pārējie lauki paliek klientam).
  useEffect(() => {
    function onPrefill(event: Event) {
      const detail = (event as CustomEvent<FreeEvalPrefillDetail>).detail;
      if (detail?.listingUrl) setListingUrl(detail.listingUrl);
      if (detail?.vin) setVin(detail.vin);
      setExpanded(true);
      setFormError(null);
      setRateLimited(false);
      safeTrack("risk_guide_expand", { from: "home_free_tools" });
    }
    window.addEventListener(FREE_EVAL_PREFILL_EVENT, onPrefill);
    return () => window.removeEventListener(FREE_EVAL_PREFILL_EVENT, onPrefill);
  }, []);

  // Sākumlapā bloks ir paslēpts, līdz to atver kartīte vai saite ar #bezmaksas-novertejums.
  useEffect(() => {
    function fromHash() {
      const h = window.location.hash.replace(/^#/, "");
      if (h !== FREE_EVAL_SECTION_ID && h !== FREE_EVAL_SECTION_ID_LEGACY) return;
      // No /vin-dekoders: `?listing=` un `?vin=` priekšaizpilda formu.
      const q = new URLSearchParams(window.location.search);
      const l = q.get("listing")?.slice(0, 500);
      const v = q.get("vin")?.slice(0, 24);
      if (l) setListingUrl(l);
      if (v) setVin(v);
      setExpanded(true);
    }
    fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => window.removeEventListener("hashchange", fromHash);
  }, []);

  function submitFree(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    setRateLimited(false);

    const url = listingUrl.trim();
    const vinCode = sanitizeVinInput(vin);
    const mail = email.trim();
    const tel = phone.trim();
    if (!url || !isPlausibleListingUrl(url)) {
      setFormError(t("errors.listing"));
      return;
    }
    const vinMsg = vinOrPlateErrorMessage(vinCode, {
      vin: t("errors.vin"),
      vinLength: t("errors.vinLength"),
      vinLetters: t("errors.vinLetters"),
    });
    if (vinMsg) {
      setFormError(vinMsg);
      return;
    }
    if (!isHeardAboutValue(heardAbout)) {
      setFormError(t("errors.heard"));
      return;
    }
    if (!mail || !isValidOrderEmail(mail)) {
      setFormError(t("errors.email"));
      return;
    }
    if (!tel || !isValidOrderPhone(tel)) {
      setFormError(t("errors.phone"));
      return;
    }

    startTransition(async () => {
      trackMetaLead();
      safeTrack("risk_guide_free_submitted");
      try {
        const res = await fetch("/api/listing-peek", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: mail,
            phone: tel,
            listingUrl: url,
            vin: vinCode,
            heardAbout,
          }),
        });
        const data = (await res.json().catch(() => null)) as { error?: string; queue?: boolean } | null;

        if (res.status === 429) {
          safeTrack("risk_guide_rate_limited");
          if (data?.error === "contact_rate_limited" || data?.error === "email_rate_limited") {
            setRateLimited(true);
            setFormError(t("errors.rateLimited"));
          } else if (data?.error === "ip_rate_limited") {
            setFormError(t("errors.ipRateLimited"));
          } else {
            setFormError(t("errors.rateLimited"));
            setRateLimited(true);
          }
          return;
        }
        if (!res.ok) {
          if (data?.error === "invalid_listing") setFormError(t("errors.listing"));
          else if (data?.error === "vin_length") setFormError(t("errors.vinLength"));
          else if (data?.error === "invalid_vin") setFormError(t("errors.vin"));
          else if (data?.error === "invalid_heard") setFormError(t("errors.heard"));
          else if (data?.error === "invalid_email") setFormError(t("errors.email"));
          else if (data?.error === "invalid_phone") setFormError(t("errors.phone"));
          else setFormError(t("errors.generic"));
          return;
        }

        safeTrack("risk_guide_free_success", { queue: data?.queue === true });
        setQueue(data?.queue === true);
        setSuccess(true);
        setFormError(null);
        setRateLimited(false);
      } catch {
        setFormError(t("errors.generic"));
      }
    });
  }

  if (!expanded && !success) {
    // Tikai enkurs: atvēršanas poga ir sākumlapas kartītē «Iesūtīt sludinājumu».
    return (
      <div id={FREE_EVAL_SECTION_ID} className="scroll-mt-[calc(4.75rem+env(safe-area-inset-top,0px))]">
        <span id={FREE_EVAL_SECTION_ID_LEGACY} className="block scroll-mt-[calc(4.75rem+env(safe-area-inset-top,0px))]" aria-hidden />
      </div>
    );
  }

  return (
    <div
      id={FREE_EVAL_SECTION_ID}
      className="scroll-mt-[calc(4.75rem+env(safe-area-inset-top,0px))]"
    >
      <section
        id={FREE_EVAL_SECTION_ID_LEGACY}
        className="home-body-ink relative scroll-mt-[calc(4.75rem+env(safe-area-inset-top,0px))] bg-transparent"
        aria-labelledby={`${baseId}-heading`}
      >
      <div
        className="pointer-events-none h-px w-full bg-gradient-to-r from-transparent via-white/[0.12] to-transparent"
        aria-hidden
      />

      <div className="mx-auto w-full max-w-[80rem] px-[max(1rem,env(safe-area-inset-left,0px))] py-16 pr-[max(1rem,env(safe-area-inset-right,0px))] sm:py-20 lg:px-8 lg:py-24">
        <div
          ref={card}
          className="mx-auto w-full max-w-[460px] scroll-mt-24 rounded-[22px] border border-white/[0.12] bg-white/[0.03] p-5 text-left sm:p-7"
          data-free-eval={success ? "success" : "form"}
        >
                    <AnimatePresence mode="wait" initial={false}>
                      {success ? (
                        <motion.div
                          key="success"
                          initial={reduceMotion ? false : { opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={reduceMotion ? undefined : { opacity: 0 }}
                          transition={{ duration: reduceMotion ? 0 : 0.25 }}
                        >
                          <div role="status">
                            <h2 id={`${baseId}-heading`} className={TITLE}>
                              {t("success.title")}
                            </h2>
                            <p className={LEAD}>{t(queue ? "success.queueBody" : "success.body")}</p>
                          </div>
                          <FreeEvalUrgent vin={sanitizeVinInput(vin)} listingUrl={listingTrim} onChoose={(plan) => safeTrack("risk_guide_urgent_clicked", { plan, from: "success", queue })} />
                        </motion.div>
                      ) : (
                        <motion.form
                          key="form"
                          onSubmit={submitFree}
                          initial={reduceMotion ? false : { opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={reduceMotion ? undefined : { opacity: 0 }}
                          transition={{ duration: reduceMotion ? 0 : 0.22 }}
                        >
                          <h2 id={`${baseId}-heading`} className={TITLE}>
                            {t("title")}
                          </h2>
                          <p className={LEAD} data-free-eval-queue={queue || undefined}>
                            {t(queue ? "queueNotice" : "subtitle")}
                          </p>
                          <div className={`${tp5Styles.inlineFields} !mt-4`}>
                            <input
                              id={`${baseId}-listing`}
                              type="url"
                              inputMode="url"
                              autoComplete="url"
                              required
                              placeholder={t("form.listingLabel")}
                              aria-label={t("form.listingLabel")}
                              value={listingUrl}
                              onChange={(e) => setListingUrl(e.target.value)}
                              onBlur={() => {
                                if (listingTrim) {
                                  safeTrack("risk_guide_listing_entered", { hasUrl: listingOk });
                                }
                              }}
                              className={`${tp5Styles.inlineInput} ${listingTouchedInvalid ? tp5Styles.inlineInputError : ""}`}
                            />
                            {listingTouchedInvalid ? (
                              <p className={tp5Styles.inlineFieldError}>{t("errors.listing")}</p>
                            ) : null}
                            <input
                              id={`${baseId}-vin`}
                              type="text"
                              autoComplete="off"
                              spellCheck={false}
                              required
                              placeholder={t("form.vinLabel")}
                              aria-label={t("form.vinLabel")}
                              value={vin}
                              onChange={(e) => setVin(sanitizeVinInput(e.target.value))}
                              onPaste={(e) => {
                                e.preventDefault();
                                setVin(sanitizeVinInput(e.clipboardData.getData("text")));
                              }}
                              className={`${tp5Styles.inlineInput} uppercase placeholder:normal-case`}
                            />
                            <input
                              id={`${baseId}-email`}
                              type="email"
                              autoComplete="email"
                              required
                              lang={emailNative.lang}
                              placeholder={t("form.emailLabel")}
                              aria-label={t("form.emailLabel")}
                              value={email}
                              onChange={(e) => setEmail(e.target.value)}
                              onInvalid={emailNative.onInvalid}
                              onInput={emailNative.onInput}
                              className={tp5Styles.inlineInput}
                            />
                            <input
                              id={`${baseId}-phone`}
                              type="tel"
                              autoComplete="tel"
                              inputMode="tel"
                              required
                              placeholder={t("form.phoneLabel")}
                              aria-label={t("form.phoneLabel")}
                              value={phone}
                              onChange={(e) => setPhone(e.target.value)}
                              className={tp5Styles.inlineInput}
                            />
                            <select
                              id={`${baseId}-heard`}
                              required
                              aria-label={t("form.heardLabel")}
                              value={heardAbout}
                              onChange={(e) => setHeardAbout(e.target.value)}
                              className={tp5Styles.inlineInput}
                            >
                              <option value="">{t("form.heardLabel")}</option>
                              {HEARD_ABOUT_OPTION_VALUES.map((value) => (
                                <option key={value} value={value}>
                                  {t(`form.heard.${value}`)}
                                </option>
                              ))}
                            </select>
                          </div>

                          <EmailTypoHint email={email} className="mt-2 text-[12px] leading-snug text-white/55" />

                          {formError ? (
                            <div className="mt-3" role="alert">
                              <p className="text-[13px] leading-relaxed text-amber-200/90">{formError}</p>
                              {rateLimited ? (
                                <Link
                                  href={orderHref}
                                  rel={publicAnchorRel(orderHref)}
                                  onClick={() => safeTrack("risk_guide_audits_clicked")}
                                  className="mt-3 inline-flex min-h-[40px] items-center gap-2 text-[12px] font-medium uppercase tracking-[0.1em] text-white/55 transition hover:text-white"
                                >
                                  {t("errors.rateLimitedCta")}
                                  <ArrowRight className="h-3.5 w-3.5 shrink-0" strokeWidth={2} aria-hidden />
                                </Link>
                              ) : null}
                            </div>
                          ) : null}

                          <div className="mt-5">
                            <button
                              type="submit"
                              disabled={pending}
                              className="flex min-h-[50px] w-full items-center justify-center rounded-full bg-zinc-100 px-5 text-[15.5px] font-semibold text-zinc-950 transition-colors hover:bg-white disabled:cursor-wait disabled:opacity-50"
                            >
                              {pending ? t("form.submitting") : t("form.submit")}
                            </button>
                            <p className="mt-3 text-center text-[12.5px] leading-relaxed text-zinc-400">
                              {t("form.disclaimer")}
                            </p>
                          </div>
                          {queue ? (
                            <FreeEvalUrgent vin={sanitizeVinInput(vin)} listingUrl={listingOk ? listingTrim : ""} onChoose={(plan) => safeTrack("risk_guide_urgent_clicked", { plan, from: "form", queue })} />
                          ) : null}
                        </motion.form>
                      )}
                    </AnimatePresence>
        </div>
      </div>
      </section>
    </div>
  );
}
