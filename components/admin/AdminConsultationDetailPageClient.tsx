"use client";

import dynamic from "next/dynamic";
import type { ConsultationDraftState } from "@/lib/admin-consultation-draft-types";
import type { AdminOrderDetailClientModel } from "@/lib/admin-order-detail-client-model";
import { AdminOrderDetailLoading } from "@/components/admin/AdminOrderDetailLoading";

const AdminConsultationDetailView = dynamic(
  () => import("@/components/admin/AdminConsultationDetailView").then((m) => m.AdminConsultationDetailView),
  { ssr: false, loading: () => <AdminOrderDetailLoading /> },
);

export function AdminConsultationDetailPageClient({
  order,
  serverConsultationDraft,
  serverWorkspaceJson,
  consultationDraftPersistenceEnabled,
}: {
  order: AdminOrderDetailClientModel;
  serverConsultationDraft: ConsultationDraftState | null;
  serverWorkspaceJson: string | null;
  consultationDraftPersistenceEnabled: boolean;
}) {
  return (
    <AdminConsultationDetailView
      order={order}
      serverConsultationDraft={serverConsultationDraft}
      serverWorkspaceJson={serverWorkspaceJson}
      consultationDraftPersistenceEnabled={consultationDraftPersistenceEnabled}
    />
  );
}