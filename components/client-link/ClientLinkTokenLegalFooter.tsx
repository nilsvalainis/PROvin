"use client";

import { LegalReveal, companyLegalLine } from "@/components/LegalReveal";
import { getCompanyLegal } from "@/lib/company";

export function ClientLinkTokenLegalFooter() {
  return (
    <div className="mx-auto max-w-[420px] px-4 pb-10">
      <LegalReveal line={companyLegalLine(getCompanyLegal())} tone="light" align="center" />
    </div>
  );
}