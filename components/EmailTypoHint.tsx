"use client";

import { useTranslations } from "next-intl";
import { suggestEmailFix } from "@/lib/email-typo";

/** Maigs palīgteksts zem e-pasta lauka; nebloķē iesniegšanu. Stils - kā esošie palīgteksti. */
export function EmailTypoHint({ email, className }: { email: string; className?: string }) {
  const t = useTranslations("Order");
  const suggestion = suggestEmailFix(email);
  if (!suggestion) return null;
  return (
    <p className={className ?? "mt-1 text-[11px] font-normal leading-snug text-[#86868b]"} role="status" aria-live="polite">
      {t("emailTypoHint", { suggestion })}
    </p>
  );
}
