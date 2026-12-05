"use client";

import dynamic from "next/dynamic";
import type { ComponentProps } from "react";
import { AdminOrdersTableLoading } from "@/components/admin/AdminOrdersTableLoading";
import type { AdminOrdersTable } from "@/components/admin/AdminOrdersTable";

const AdminOrdersTableLazy = dynamic(
  () => import("@/components/admin/AdminOrdersTable").then((m) => m.AdminOrdersTable),
  { ssr: false, loading: () => <AdminOrdersTableLoading /> },
);

export type AdminOrdersTablePageClientProps = ComponentProps<typeof AdminOrdersTable>;

export function AdminOrdersTablePageClient(props: AdminOrdersTablePageClientProps) {
  return <AdminOrdersTableLazy {...props} />;
}