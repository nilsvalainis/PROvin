"use client";

import { Info, Lock } from "lucide-react";
import { useTranslations, useLocale } from "next-intl";
import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import { Link } from "@/i18n/navigation";
import { b2bDateLocale, type AppLocale } from "@/i18n/locales";
import { formatClientLinkAmount } from "@/lib/client-link";
import type { BusinessLinkCar } from "@/lib/business-link";
import { LegalReveal } from "@/components/LegalReveal";
import { followStripeCheckoutUrl, trackMetaLead } from "@/lib/meta-pixel";
import { isValidVin } from "@/lib/order-field-validation";

/** Apstiprinātais dizains: docs/makets-business-poga/GALA-lapa.md (V4). */

export type BusinessPartnerPageView = {
  amountCents: number;
  vin: string;
  car: BusinessLinkCar;
  partnerName: string;
  partnerLogoOnDarkUrl: string;
  /** Pakalpojuma sniedzēja rekvizīti (paslēpti zem «PROVIN»). */
  legalLine: string;
};

type ServiceItem = { title: string; description: string };

const PARTNER_ERROR_KEYS = [
  "email",
  "phone",
  "consent",
  "vin_locked",
  "rate_limited",
  "not_found",
  "stripe_config",
  "session_failed",
  "network",
] as const;

function Wordmark({ className = "" }: { className?: string }) {
  return (
    <span className={`font-extrabold tracking-[-0.035em] ${className}`}>
      PRO<span className="text-[#5c9dff]">VIN</span>
    </span>
  );
}

function Check() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-[#5c9dff] lg:h-[18px] lg:w-[18px]">
      <path d="M20 6 9 17l-5-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Services({ className, items, footnote }: { className: string; items: ServiceItem[]; footnote: string }) {
  return (
    <div className={className}>
      <ul className="mt-3 lg:mt-6">
        {items.map((item) => (
          <li key={item.title} className="flex gap-2.5 border-t border-white/[0.08] py-[9px] lg:gap-3 lg:py-[11px]">
            <Check />
            <div>
              <p className="text-[14px] font-semibold text-white">{item.title}</p>
              <p className="mt-0.5 text-[12px] leading-snug text-[#a1a1aa] lg:mt-[3px] lg:text-[13px]">{item.description}</p>
            </div>
          </li>
        ))}
      </ul>
      <p className="mt-2.5 text-[11px] leading-normal text-[#71717a] lg:mt-3.5 lg:text-[12px]">{footnote}</p>
    </div>
  );
}

function carMeta(car: BusinessLinkCar, locale: AppLocale): string {
  const km = car.mileageKm
    ? `${Number(car.mileageKm).toLocaleString(b2bDateLocale(locale)).replace(/\u00a0/g, " ")} km`
    : "";
  return [car.year, km, car.fuel, car.gearbox].filter(Boolean).join(" · ");
}

function Field({ label, optional, optionalLabel, children }: { label: string; optional?: boolean; optionalLabel: string; children: ReactNode }) {
  return (
    <label className="mt-2.5 block lg:mt-3.5">
      <span className="text-[13px] font-semibold">
        {label}
        {optional ? <span className="font-normal opacity-60"> {optionalLabel}</span> : null}
      </span>
      {children}
    </label>
  );
}

const inputClass =
  "mt-[5px] h-11 w-full rounded-xl border border-white/[0.12] bg-black/35 px-3.5 text-[16px] text-white outline-none placeholder:text-[#52525b] focus:border-[#5c9dff] lg:mt-[7px] lg:h-12 lg:border-[#e5e5ea] lg:bg-white lg:text-[#1d1d1f] lg:placeholder:text-[#aeaeb2] lg:focus:border-[#1d1d1f]";

export function BusinessPartnerLinkPage({ token, view }: { token: string; view: BusinessPartnerPageView }) {
  const t = useTranslations("BusinessLink");
  const locale = useLocale() as AppLocale;
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [companyReg, setCompanyReg] = useState("");
  const [companyAddress, setCompanyAddress] = useState("");
  const [consent, setConsent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fieldErrors = useMemo(
    () =>
      Object.fromEntries(PARTNER_ERROR_KEYS.map((key) => [key, t(`partner.errors.${key}`)])) as Record<
        (typeof PARTNER_ERROR_KEYS)[number],
        string
      >,
    [t],
  );

  const services = t.raw("services.items") as ServiceItem[];

  const amount = formatClientLinkAmount(view.amountCents);
  const meta = carMeta(view.car, locale);
  const hasVin = isValidVin(view.vin);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      trackMetaLead();
      const res = await fetch("/api/business-link/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token,
          email,
          vin: view.vin,
          listingUrl: "",
          phone,
          companyName,
          companyReg,
          companyAddress,
          withdrawalConsent: consent,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { url?: string; eventId?: string; value?: number; error?: string };
      if (!res.ok || !followStripeCheckoutUrl(data)) {
        const code = data.error ?? "";
        setError(fieldErrors[code as keyof typeof fieldErrors] ?? fieldErrors.session_failed);
      }
    } catch {
      setError(fieldErrors.network);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-dvh bg-[linear-gradient(180deg,#17181c_0%,#09090b_420px)] font-[family-name:var(--font-inter)] text-[#f4f4f5] antialiased lg:grid lg:grid-cols-2 lg:bg-none">
      {/* Kreisā puse: partneris, produkts, auto (datorā arī pakalpojumi) */}
      <section className="relative overflow-hidden px-4 pt-4 lg:flex lg:items-center lg:justify-end lg:bg-[#09090b] lg:px-14 lg:py-10">
        {view.car.imageUrl ? (
          <>
            <div
              aria-hidden
              className="absolute -inset-[60px] hidden scale-110 bg-cover bg-center opacity-[0.38] blur-[48px] saturate-[.6] lg:block"
              style={{ backgroundImage: `url(${JSON.stringify(view.car.imageUrl)})` }}
            />
            <div aria-hidden className="absolute inset-0 hidden bg-[linear-gradient(180deg,rgba(9,9,11,.55),rgba(9,9,11,.85))] lg:block" />
          </>
        ) : null}
        <div className="relative w-full lg:max-w-[500px]">
          <div className="flex flex-col items-start gap-2 lg:gap-2.5">
            {view.partnerLogoOnDarkUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={view.partnerLogoOnDarkUrl} alt={view.partnerName} className="h-[22px] w-auto lg:h-[30px]" referrerPolicy="no-referrer" />
            ) : view.partnerName ? (
              <p className="text-[19px] font-bold tracking-tight lg:text-[22px]">{view.partnerName}</p>
            ) : null}
            <p className="flex items-center gap-2 text-[12px] text-[#a1a1aa]">
              {t("partner.collabLine")} <Wordmark className="text-[14px] text-white" />
            </p>
          </div>

          <p className="mt-4 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#5c9dff] lg:mt-10 lg:text-[12px]">
            {t("partner.productKicker")}
          </p>
          <h1 className="mt-1.5 text-[20px] font-extrabold leading-[1.15] tracking-[-0.03em] lg:mt-2.5 lg:text-[26px]">
            {t("partner.headline")}
          </h1>

          <div className={`mt-3.5 grid items-start gap-3 lg:mt-[26px] lg:items-center lg:gap-[18px] ${view.car.imageUrl ? "grid-cols-[112px_1fr] lg:grid-cols-[200px_1fr]" : ""}`}>
            {view.car.imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={view.car.imageUrl}
                alt=""
                className="h-20 w-full rounded-[10px] border border-white/10 object-cover lg:h-[134px] lg:rounded-[14px]"
                referrerPolicy="no-referrer"
              />
            ) : null}
            <div className="min-w-0">
              <p className="text-[15px] font-bold tracking-[-0.02em] lg:text-[20px]">{view.car.title || t("partner.carFallbackTitle")}</p>
              {meta ? <p className="mt-[3px] text-[12px] text-[#a1a1aa] lg:mt-1.5 lg:text-[14px]">{meta}</p> : null}
              <p className="mt-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-white/55 lg:mt-3 lg:text-[11px]">
                {hasVin ? t("partner.vinLabel") : t("partner.plateLabel")}
              </p>
              <p className="mt-0.5 break-all font-mono text-[13.5px] font-semibold tracking-[0.04em] lg:mt-1.5 lg:text-[18px] lg:tracking-[0.08em]">
                {view.vin}
              </p>
              {hasVin ? null : <p className="mt-1 text-[11px] text-[#a1a1aa] lg:text-[12px]">{t("partner.vinFromPlateHint")}</p>}
            </div>
          </div>

          <Services className="hidden lg:block" items={services} footnote={t("services.footnote")} />
        </div>
      </section>

      {/* Labā puse: apmaksa (telefonā tumša, uzreiz zem auto) */}
      <section className="px-4 lg:flex lg:items-center lg:bg-white lg:px-14 lg:py-10 lg:text-[#1d1d1f]">
        <form onSubmit={(e) => void onSubmit(e)} className="w-full lg:max-w-[420px]">
          <div className="mt-[18px] border-t border-white/10 pt-4 lg:mt-0 lg:border-0 lg:pt-0">
            <p className="text-[13px] font-semibold text-[#a1a1aa] lg:text-[15px] lg:text-[#6e6e73]">{t("partner.checkoutProduct")}</p>
            <p className="mt-1 text-[30px] font-extrabold tracking-[-0.03em] lg:text-[40px]">{amount}</p>
            <p className="mt-1 text-[13px] leading-normal text-[#a1a1aa] lg:mt-2 lg:text-[14px] lg:text-[#6e6e73]">{t("partner.checkoutLead")}</p>
            <div className="mt-2.5 flex gap-2.5 rounded-xl border border-white/[0.08] bg-white/5 px-3 py-2.5 text-[12px] leading-normal text-[#a1a1aa] lg:mt-4 lg:border-0 lg:bg-[#f5f5f7] lg:px-3.5 lg:py-3 lg:text-[#6e6e73]">
              <Info className="mt-px h-4 w-4 shrink-0 opacity-70" aria-hidden />
              <span>
                {t("partner.infoBefore")}{" "}
                <Link href="/" locale={locale} target="_blank" className="font-semibold text-white underline lg:text-[#1d1d1f]">
                  {t("partner.infoLink")}
                </Link>
                {t("partner.infoAfter")}
              </span>
            </div>
          </div>

          <div className="my-3.5 h-px bg-white/10 lg:my-5 lg:bg-[#1d1d1f]/10" />

          <Field label={t("form.email")} optionalLabel={t("form.optional")}>
            <input
              className={inputClass}
              type="email"
              autoComplete="email"
              inputMode="email"
              placeholder={t("form.emailPlaceholder")}
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </Field>
          <Field label={t("form.phone")} optional optionalLabel={t("form.optional")}>
            <input
              className={inputClass}
              type="tel"
              autoComplete="tel"
              inputMode="tel"
              placeholder={t("form.phonePlaceholderShort")}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </Field>

          <details className="mt-3 border-t border-white/10 pt-2.5 lg:mt-4 lg:border-[#1d1d1f]/10 lg:pt-3.5">
            <summary className="flex cursor-pointer list-none justify-between text-[13px] font-semibold after:opacity-50 after:content-['+'] [&::-webkit-details-marker]:hidden">
              {t("partner.invoiceSummary")}
            </summary>
            <Field label={t("form.company")} optionalLabel={t("form.optional")}>
              <input className={inputClass} autoComplete="organization" value={companyName} onChange={(e) => setCompanyName(e.target.value)} />
            </Field>
            <Field label={t("form.companyReg")} optionalLabel={t("form.optional")}>
              <input className={inputClass} autoComplete="off" value={companyReg} onChange={(e) => setCompanyReg(e.target.value)} />
            </Field>
            <Field label={t("form.companyAddress")} optionalLabel={t("form.optional")}>
              <input className={inputClass} autoComplete="street-address" value={companyAddress} onChange={(e) => setCompanyAddress(e.target.value)} />
            </Field>
          </details>

          <label className="mt-3 flex items-start gap-2.5 text-[12px] leading-normal text-[#a1a1aa] lg:mt-4 lg:text-[#6e6e73]">
            <input
              type="checkbox"
              className="mt-0.5 h-4 w-4 shrink-0 accent-[#2563eb]"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
            />
            <span>
              {t.rich("partner.consent", {
                terms: (chunks) => (
                  <Link href="/lietosanas-noteikumi" locale={locale} className="underline" target="_blank">
                    {chunks}
                  </Link>
                ),
                privacy: (chunks) => (
                  <Link href="/privatuma-politika" locale={locale} className="underline" target="_blank">
                    {chunks}
                  </Link>
                ),
              })}
            </span>
          </label>

          {error ? <p className="mt-3 text-[13px] font-medium text-red-400 lg:text-red-600">{error}</p> : null}

          <button
            type="submit"
            disabled={loading}
            style={{ fontWeight: 700 }}
            className="mt-3.5 flex h-[52px] w-full items-center justify-center rounded-[14px] bg-[#2563eb] text-[17px] font-bold text-white transition hover:bg-[#1d4ed8] disabled:opacity-60 lg:mt-[18px] lg:h-14"
          >
            {loading ? t("pay.preparing") : t("pay.button", { amount })}
          </button>
          <p className="mt-3 flex items-center justify-center gap-1.5 text-[12px] opacity-60">
            <Lock className="h-3.5 w-3.5" aria-hidden />
            {t("pay.stripeNote")}
          </p>
          <LegalReveal line={view.legalLine} tone="light" align="center" className="mt-6 hidden lg:block" />
        </form>
      </section>

      {/* Telefonā pakalpojumi zem formas */}
      <section className="px-4 pb-6 pt-5 lg:hidden">
        <Services className="" items={services} footnote={t("services.footnote")} />
        <LegalReveal line={view.legalLine} tone="dark" align="center" className="mt-6" />
      </section>
    </div>
  );
}