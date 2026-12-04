"use client";

import { useParams } from "next/navigation";
import { ClientReportLinkSegmentError } from "@/components/client-report-link/ClientReportLinkView";
import { resolveClientReportLinkLocale } from "@/lib/client-report-link";

type Props = {
  error: Error & { digest?: string };
  reset: () => void;
};

export default function ClientReportLinkError({ error, reset }: Props) {
  const params = useParams();
  const locale = resolveClientReportLinkLocale(typeof params?.locale === "string" ? params.locale : undefined);
  return <ClientReportLinkSegmentError locale={locale} error={error} reset={reset} />;
}