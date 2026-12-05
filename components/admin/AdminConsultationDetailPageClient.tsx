"use client";

import dynamic from "next/dynamic";
import type { ComponentProps } from "react";
import type { AdminConsultationDetailView as AdminConsultationDetailViewType } from "@/components/admin/AdminConsultationDetailView";
import { AdminOrderDetailLoading } from "@/components/admin/AdminOrderDetailLoading";

const AdminConsultationDetailView = dynamic(
  () => import("@/components/admin/AdminConsultationDetailView").then((m) => m.AdminConsultationDetailView),
  { ssr: false, loading: () => <AdminOrderDetailLoading /> },
);

type Props = ComponentProps<typeof AdminConsultationDetailViewType>;

export function AdminConsultationDetailPageClient(props: Props) {
  return <AdminConsultationDetailView {...props} />;
}