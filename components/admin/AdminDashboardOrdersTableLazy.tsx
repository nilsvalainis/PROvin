"use client";

import dynamic from "next/dynamic";
import type { ComponentProps } from "react";
import type { AdminOrdersTable as AdminOrdersTableType } from "@/components/admin/AdminOrdersTable";

const AdminOrdersTable = dynamic(
  () => import("@/components/admin/AdminOrdersTable").then((m) => m.AdminOrdersTable),
  {
    loading: () => (
      <div className="py-16 text-center text-sm text-zinc-500" role="status">
        Ielādē sarakstu…
      </div>
    ),
  },
);

type Props = ComponentProps<typeof AdminOrdersTableType>;

export function AdminDashboardOrdersTableLazy(props: Props) {
  return <AdminOrdersTable {...props} />;
}