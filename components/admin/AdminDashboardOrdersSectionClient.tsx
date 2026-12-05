"use client";

import dynamic from "next/dynamic";
import type {
  AdminDashboardOrdersEmptyToolbarProps,
  AdminDashboardOrdersSectionProps,
} from "@/components/admin/AdminDashboardOrdersSection";
import { AdminOrdersTableLoading } from "@/components/admin/AdminOrdersTableLoading";

const AdminDashboardOrdersSectionLazy = dynamic(
  () => import("@/components/admin/AdminDashboardOrdersSection").then((m) => m.AdminDashboardOrdersSection),
  { ssr: false, loading: () => <AdminOrdersTableLoading /> },
);

const AdminDashboardOrdersEmptyToolbarLazy = dynamic(
  () =>
    import("@/components/admin/AdminDashboardOrdersSection").then((m) => m.AdminDashboardOrdersEmptyToolbar),
  { ssr: false, loading: () => null },
);

export function AdminDashboardOrdersSectionClient(props: AdminDashboardOrdersSectionProps) {
  return <AdminDashboardOrdersSectionLazy {...props} />;
}

export function AdminDashboardOrdersEmptyToolbarClient(props: AdminDashboardOrdersEmptyToolbarProps) {
  return <AdminDashboardOrdersEmptyToolbarLazy {...props} />;
}