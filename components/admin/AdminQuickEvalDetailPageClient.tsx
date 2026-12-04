"use client";

import dynamic from "next/dynamic";
import { AdminOrderDetailLoading } from "@/components/admin/AdminOrderDetailLoading";
import type { AdminQuickEvalDetailViewProps } from "@/components/admin/AdminQuickEvalDetailView";

const AdminQuickEvalDetailView = dynamic(
  () => import("@/components/admin/AdminQuickEvalDetailView").then((m) => m.AdminQuickEvalDetailView),
  { ssr: false, loading: () => <AdminOrderDetailLoading /> },
);

export function AdminQuickEvalDetailPageClient(props: AdminQuickEvalDetailViewProps) {
  return <AdminQuickEvalDetailView {...props} />;
}