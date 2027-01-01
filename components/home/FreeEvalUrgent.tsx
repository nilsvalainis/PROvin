"use client";

import { useLocale, useTranslations } from "next-intl";
import { usePromoText } from "@/components/promo/BlackFridayPromo";
import { heroPrefillHref, requestHeroPrefill, type HeroPrefillPlan } from "@/lib/hero-prefill";
import { homePath } from "@/lib/paths";

const BTN =
  "mt-2.5 flex min-h-[50px] items-center justify-center rounded-full border px-5 text-center text-[15.5px] no-underline transition-colors";
const NOTE = "mt-1.5 text-center text-[12.5px] leading-[1.45] text-zinc-400";

/** «Steidzami?»: audits un dīlera dati ar jau ievadīto auto. Rindas laikā zem formas, pēc nosūtīšanas vienmēr. */
export function FreeEvalUrgent({ vin, listingUrl, onChoose }: { vin: string; listingUrl: string; onChoose?: (plan: HeroPrefillPlan) => void }) {
  const t = useTranslations("RiskAuditGuide.urgent");
  const home = homePath(useLocale());
  const dealer = usePromoText("dealer", t("dealer"));
  const link = (plan: HeroPrefillPlan) => ({
    href: heroPrefillHref(home, { vin, plan }),
    onClick: (e: { preventDefault: () => void }) => {
      onChoose?.(plan);
      // Tajā pašā lapā formu aizpilda bez pārlādes; saite paliek jaunai cilnei.
      if (requestHeroPrefill({ vin, listingUrl, plan })) e.preventDefault();
    },
  });
  return (
    <section aria-label={t("title")} className="mt-5 border-t border-white/[0.12] pt-[18px]" data-free-eval-urgent="">
      <h3 className="text-[14.5px] font-bold text-zinc-100">{t("title")}</h3>
      <p className="mt-1 text-[14.5px] leading-normal text-zinc-400">{t("body")}</p>
      <a {...link("audits")} className={`${BTN} border-transparent bg-[#1a6fd4] font-bold text-white hover:bg-[#155fb8]`}>
        {t("audit")}
      </a>
      <p className={NOTE}>{t("auditNote")}</p>
      <a {...link("dealer")} className={`${BTN} border-white/[0.22] font-semibold text-zinc-100 hover:bg-white/[0.06]`}>
        {dealer}
      </a>
      <p className={NOTE}>{t("dealerNote")}</p>
    </section>
  );
}
