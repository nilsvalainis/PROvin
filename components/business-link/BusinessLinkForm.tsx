"use client";

import { Lock } from "lucide-react";
import Link from "next/link";
import { useMemo, useState, type FormEvent } from "react";
import { formatClientLinkAmount, formatClientLinkExpiryLong } from "@/lib/client-link";
import type { BusinessLinkPublicView } from "@/lib/business-link";
import { businessLinkLegalLinks } from "@/lib/business-link-legal";
import {
  VIN_INCOMPLETE_LENGTH_ERROR_LV,
  getVinOrPlateErrorKind,
  isValidVin,
  normalizeVin,
  sanitizeVinInput,
} from "@/lib/order-field-validation";
import { followStripeCheckoutUrl, trackMetaLead } from "@/lib/meta-pixel";

const inputClass =
  "mt-1.5 min-h-12 w-full rounded-xl border border-[#e5e5ea] bg-[#f5f5f7] px-4 text-[16px] text-[#1d1d1f] outline-none placeholder:text-[#aeaeb2] focus:border-[#1d1d1f] focus:bg-white";
const labelClass = "text-[14px] font-semibold text-[#1d1d1f]";
const sectionClass = "mt-3 rounded-2xl bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)]";
const sectionTitle = "text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8e8e93]";

const fieldError: Record<string, string> = {
  email: "Lauks nav aizpildīts pareizi.",
  vin: "Lūdzu, ievadiet derīgu VIN kodu (17 zīmes) vai valsts numurzīmi (3-6 zīmes).",
  vin_length: VIN_INCOMPLETE_LENGTH_ERROR_LV,
  vin_locked: "Šī saite ir paredzēta tikai norādītajam auto.",
  listing: "Lūdzu, ievadiet derīgu saiti uz sludinājumu.",
  phone: "Lūdzu, ievadiet tālruņa numuru ar vismaz 8 cipariem.",
  consent: "Lai turpinātu uz apmaksu, atzīmējiet apstiprinājumu (noteikumi, privātuma politika, pilnvarojums un atteikuma tiesības).",
  rate_limited: "Pārāk daudz pieprasījumu. Uzgaidiet īsu brīdi un mēģiniet vēlreiz.",
  not_found: "Saite nav derīga.",
  stripe_config: "Apmaksa šobrīd nav pieejama. Mēģiniet vēlāk.",
  session_failed: "Neizdevās sagatavot apmaksu. Mēģiniet vēlreiz.",
  network: "Tīkla kļūda. Mēģiniet vēlreiz.",
};

export function BusinessLinkForm({
  token,
  view,
  locale,
}: {
  token: string;
  view: BusinessLinkPublicView;
  /** No servera `Cookie` galvenes. Tukšs = LV. Renderī `document.cookie` nelasa. */
  locale?: string | null;
}) {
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
  const legal = useMemo(() => businessLinkLegalLinks(locale), [locale]);

  const until = formatClientLinkExpiryLong(view.expiresAt);
  const amount = formatClientLinkAmount(view.amountCents);
  const vinHint = useMemo(() => {
    const n = normalizeVin(vin);
    return `17 zīmes · ${Math.min(n.length, 17)}/17`;
  }, [vin]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const n = sanitizeVinInput(vin);
    const kind = getVinOrPlateErrorKind(n);
    if (kind) {
      setError(kind === "vinLength" ? VIN_INCOMPLETE_LENGTH_ERROR_LV : fieldError.vin);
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
        setError(fieldError[data.error ?? ""] ?? fieldError.session_failed);
      }
    } catch {
      setError(fieldError.network);
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={(e) => void onSubmit(e)} className="mx-auto w-full max-w-[420px] px-4 pb-10 pt-2">
      <header className="mb-8 flex items-center justify-between px-1">
        <p className="text-[17px] font-bold tracking-tight text-[#1d1d1f]">PROVIN</p>
        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#aeaeb2]">PROVIN BUSINESS</p>
      </header>

      <h1 className="text-[28px] font-bold leading-tight tracking-tight text-[#1d1d1f]">{view.productName}</h1>
      <p className="mt-2 text-[15px] leading-relaxed text-[#6e6e73]">
        Ievadiet savus datus un auto informāciju. Pasūtījums tiks izveidots pēc apmaksas.
      </p>

      <section className={`${sectionClass} mt-6`}>
        <p className={sectionTitle}>Jūsu dati</p>
        <label className="mt-3 block">
          <span className={labelClass}>E-pasts</span>
          <input
            className={inputClass}
            type="email"
            autoComplete="email"
            inputMode="email"
            placeholder="epasts@piemers.lv"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label className="mt-3 block">
          <span className={labelClass}>VIN kods</span>
          <input
            className={`${inputClass} uppercase`}
            type="text"
            autoComplete="off"
            spellCheck={false}
            placeholder="WBA..."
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
          <span className="mt-1 block text-[12px] text-[#aeaeb2]">
            {vinLocked ? "Saite ir piesaistīta šim auto" : vinHint}
          </span>
        </label>
        <label className="mt-3 block">
          <span className={labelClass}>Sludinājuma saite (neobligāti)</span>
          <input
            className={inputClass}
            type="url"
            inputMode="url"
            autoComplete="off"
            placeholder="https://..."
            value={listingUrl}
            onChange={(e) => setListingUrl(e.target.value)}
          />
        </label>
        <label className="mt-3 block">
          <span className={labelClass}>Tālrunis (neobligāti)</span>
          <input
            className={inputClass}
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder="+371 ..."
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
        </label>
      </section>

      <section className={sectionClass}>
        <p className={sectionTitle}>Rēķina rekvizīti (neobligāti)</p>
        <label className="mt-3 block">
          <span className={labelClass}>Uzņēmums</span>
          <input className={inputClass} autoComplete="organization" value={companyName} onChange={(e) => setCompanyName(e.target.value)} />
        </label>
        <label className="mt-3 block">
          <span className={labelClass}>Reģ. nr.</span>
          <input className={inputClass} autoComplete="off" value={companyReg} onChange={(e) => setCompanyReg(e.target.value)} />
        </label>
        <label className="mt-3 block">
          <span className={labelClass}>Juridiskā adrese</span>
          <input className={inputClass} autoComplete="street-address" value={companyAddress} onChange={(e) => setCompanyAddress(e.target.value)} />
        </label>
      </section>

      <section className={sectionClass}>
        <p className={sectionTitle}>Apmaksa</p>
        <div className="mt-3 flex items-start justify-between gap-3 text-[15px] text-[#1d1d1f]">
          <span>{view.productName}</span>
          <span>{amount}</span>
        </div>
        <div className="mt-3 flex items-center justify-between border-t border-[#f2f2f7] pt-3 text-[16px] font-bold text-[#1d1d1f]">
          <span>Kopā apmaksai</span>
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
          Apstiprinu, ka esmu iepazinies ar{" "}
          <Link href={legal.terms} className="underline" target="_blank">
            Lietošanas noteikumiem
          </Link>{" "}
          un{" "}
          <Link href={legal.privacy} className="underline" target="_blank">
            Privātuma politiku
          </Link>
          , pilnvaroju PROVIN iegūt transportlīdzekļa datus manā vārdā, piekrītu digitālā pakalpojuma tūlītējai izpildei un apzinos, ka zaudēju atteikuma tiesības, kad izpilde ir sākusies.
        </span>
      </label>

      {error ? <p className="mt-3 text-[13px] font-medium text-red-600">{error}</p> : null}

      <button
        type="submit"
        disabled={loading}
        className="mt-5 flex min-h-14 w-full items-center justify-center rounded-2xl bg-[#22c55e] text-[17px] font-bold text-white shadow-sm transition hover:bg-[#16a34a] disabled:opacity-60"
      >
        {loading ? "Sagatavo…" : `Maksāt ${amount}`}
      </button>
      <p className="mt-3 flex items-center justify-center gap-1.5 text-[12px] text-[#aeaeb2]">
        <Lock className="h-3.5 w-3.5" aria-hidden />
        Droša apmaksa ar Stripe
      </p>
      <p className="mt-8 text-center text-[12px] leading-relaxed text-[#aeaeb2]">
        Saite ir personīga un vienreizēja un derīga līdz {until}.
        <br />
        Pēc apmaksas tā vairs nebūs aktīva.
      </p>
    </form>
  );
}
