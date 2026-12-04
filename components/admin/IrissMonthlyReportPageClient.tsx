"use client";

import dynamic from "next/dynamic";
import type { ComponentProps } from "react";
import { IrissAdminLazyLoading } from "@/components/admin/IrissAdminLazyLoading";
import type { IrissMonthlyReportView } from "@/components/admin/IrissMonthlyReportView";

const IrissMonthlyReportLazy = dynamic(
  () => import("@/components/admin/IrissMonthlyReportView").then((m) => m.IrissMonthlyReportView),
  { ssr: false, loading: () => <IrissAdminLazyLoading /> },
);

export type IrissMonthlyReportPageClientProps = ComponentProps<typeof IrissMonthlyReportView>;

export function IrissMonthlyReportPageClient(props: IrissMonthlyReportPageClientProps) {
  return <IrissMonthlyReportLazy {...props} />;
}