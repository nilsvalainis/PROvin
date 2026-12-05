"use client";

import { Lock } from "lucide-react";
import { useTranslations, useLocale } from "next-intl";
import { useMemo, useState, type FormEvent } from "react";
import { Link } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/locales";
import { formatClientLinkAmount, formatClientLinkExpiryLong } from "@/lib/client-link";
import type { BusinessLinkPublicView } from "@/lib/business-link";
import { getVinOrPlateErrorKind, isValidVin, normalizeVin, sanitizeVinInput } from "@/lib/order-field-validation";
import { followStripeCheckoutUrl, trackMetaLead } from "@/lib/meta-pixel";

const inputClass =
  "mt-1.5 min-h-12 w-full rounded-xl border border-[#e5e5ea] bg-[#f5f5f7] px-4 text-[16px] text-[#1d1d1f] outline-none placeholder:text-[#aeaeb2] focus:border-[#1d1d1f] focus:bg-white";
const labelClass = "text-[14px] font-semibold text-[#1d1d1f]";
const sectionClass = "mt-3 rounded-2xl bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)]";
const sectionTitle = "text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8e8e93]";

const FORM_ERROR_KEYS = [
  "email",
  "vin",
  "vin_length",
  "vin_locked",
  "listing",
  "phone",
  "consent",
  "rate_limited",
  "not_found",
  "stripe_config",
  "session_failed",
  "network",
] as const;

export function BusinessLinkForm({ token, view }: { token: string; view: BusinessLinkPublicView }) {
  const t = useTranslations("BusinessLink");
  const locale = useLocale() as AppLocale;
  const [email, setEmail] = useState(view.prefillEmail);
  /** Ja saitē ir VIN, tas ir fiksēts: šo saiti nevar izmantot citam auto. */
  const vinLocked = Boolean(view.prefillVin);
  const [vin, setVin] = useState(view.prefillVin);
  const [listingUrl, setListingUrl] = useState("");
  const [phone, setPhone] = useState(view.prefillPhone);
  const [companyName, setCompanyName] = useState("");
  const [companyReg, setCompanyReg] = useState("");
  const [companyAddress, setCompanyAddress] = useState("");
  const [consent, setConsent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fieldErrors = useMemo(
    () =>
      Object.fromEntries(FORM_ERROR_KEYS.map((key) => [key, t(`form.errors.${key}`)])) as Record<
        (typeof FORM_ERROR_KEYS)[number],
        string
      >,
    [t],
  );

  const until = formatClientLinkExpiryLong(view.expiresAt);
  const amount = formatClientLinkAmount(view.amountCents);
  const vinHint = useMemo(() => {
    const n = normalizeVin(vin);
    return t("form.vinHintProgress", { current: Math.min(n.length, 17) });
  }, [vin, t]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const n = sanitizeVinInput(vin);
    const kind = getVinOrPlateErrorKind(n);
    if (kind) {
      setError(kind === "vinLength" ? fieldErrors.vin_length : fieldErrors.vin);
      return;
    }
    setLoading(true);
    try {
      if (isValidVin(n) || n.length >= 3) trackMetaLead();
      const res = await fetch("/api/business-link/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token,
          email,
          vin: n,
          listingUrl,
          phone,
          companyName,
          companyReg,
          companyAddress,
          withdrawalConsent: consent,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        url?: string;
        eventId?: string;
        value?: number;
        error?: string;
      };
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
    <form onSubmit={(e) => void onSubmit(e)} className="mx-auto w-full max-w-[420px] px-4 pb-10 pt-2">
      <header className="mb-8 flex items-center justify-between px-1">
        <p className="text-[17px] font-bold tracking-tight text-[#1d1d1f]">{t("form.brandHeader")}</p>
        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#aeaeb2]">{t("form.brandKicker")}</p>
      </header>

      <h1 className="text-[28px] font-bold leading-tight tracking-tight text-[#1d1d1f]">{view.productName}</h1>
      <p className="mt-2 text-[15px] leading-relaxed text-[#6e6e73]">{t("form.intro")}</p>

      <section className={`${sectionClass} mt-6`}>
        <p className={sectionTitle}>{t("form.sectionYourData")}</p>
        <label className="mt-3 block">
          <span className={labelClass}>{t("form.email")}</span>
          <input
            className={inputClass}
            type="email"
            autoComplete="email"
            inputMode="email"
            placeholder={t("form.emailPlaceholder")}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label className="mt-3 block">
          <span className={labelClass}>{t("form.vin")}</span>
          <input
            className={`${inputClass} uppercase`}
            type="text"
            autoComplete="off"
            spellCheck={false}
            placeholder={t("form.vinPlaceholder")}
            value={vin}
            readOnly={vinLocked}
            aria-readonly={vinLocked}
            onChange={(e) => {
              if (!vinLocked) setVin(sanitizeVinInput(e.target.value));
            }}
            onPaste={(e) => {
              e.preventDefault();
              if (!vinLocked) setVin(sanitizeVinInput(e.clipboardData.getData("text")));
            }}
          />
          <span className="mt-1 block text-[12px] text-[#aeaeb2]">{vinLocked ? t("form.vinLockedHint") : vinHint}</span>
        </label>
        <label className="mt-3 block">
          <span className={labelClass}>{t("form.listing")}</span>
          <input
            className={inputClass}
            type="url"
            inputMode="url"
            autoComplete="off"
            placeholder={t("form.listingPlaceholder")}
            value={listingUrl}
            onChange={(e) => setListingUrl(e.target.value)}
          />
        </label>
        <label className="mt-3 block">
          <span className={labelClass}>{t("form.phoneOptional")}</span>
          <input
            className={inputClass}
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder={t("form.phonePlaceholder")}
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
        </label>
      </section>

      <section className={sectionClass}>
        <p className={sectionTitle}>{t("form.sectionInvoice")}</p>
        <label className="mt-3 block">
          <span className={labelClass}>{t("form.company")}</span>
          <input className={inputClass} autoComplete="organization" value={companyName} onChange={(e) => setCompanyName(e.target.value)} />
        </label>
        <label className="mt-3 block">
          <span className={labelClass}>{t("form.companyReg")}</span>
          <input className={inputClass} autoComplete="off" value={companyReg} onChange={(e) => setCompanyReg(e.target.value)} />
        </label>
        <label className="mt-3 block">
          <span className={labelClass}>{t("form.companyAddress")}</span>
          <input className={inputClass} autoComplete="street-address" value={companyAddress} onChange={(e) => setCompanyAddress(e.target.value)} />
        </label>
      </section>

      <section className={sectionClass}>
        <p className={sectionTitle}>{t("form.sectionPayment")}</p>
        <div className="mt-3 flex items-start justify-between gap-3 text-[15px] text-[#1d1d1f]">
          <span>{view.productName}</span>
          <span>{amount}</span>
        </div>
        <div className="mt-3 flex items-center justify-between border-t border-[#f2f2f7] pt-3 text-[16px] font-bold text-[#1d1d1f]">
          <span>{t("form.totalLabel")}</span>
          <span>{amount}</span>
        </div>
      </section>

      <label className="mt-4 flex items-start gap-2.5 px-0.5 text-[12px] leading-snug text-[#6e6e73]">
        <input
          type="checkbox"
          className="mt-0.5 h-4 w-4 shrink-0 rounded border-[#d2d2d7]"
          checked={consent}
          onChange={(e) => setConsent(e.target.checked)}
        />
        <span>
          {t.rich("form.consent", {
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

      {error ? <p className="mt-3 text-[13px] font-medium text-red-600">{error}</p> : null}

      <button
        type="submit"
        disabled={loading}
        className="mt-5 flex min-h-14 w-full items-center justify-center rounded-2xl bg-[#22c55e] text-[17px] font-bold text-white shadow-sm transition hover:bg-[#16a34a] disabled:opacity-60"
      >
        {loading ? t("pay.preparing") : t("pay.button", { amount })}
      </button>
      <p className="mt-3 flex items-center justify-center gap-1.5 text-[12px] text-[#aeaeb2]">
        <Lock className="h-3.5 w-3.5" aria-hidden />
        {t("pay.stripeNote")}
      </p>
      <p className="mt-8 text-center text-[12px] leading-relaxed text-[#aeaeb2]">
        {t("form.linkValidity", { until })}
        <br />
        {t("form.linkValidityAfter")}
      </p>
    </form>
  );
}