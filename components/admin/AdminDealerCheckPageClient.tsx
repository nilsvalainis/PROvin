"use client";

import dynamic from "next/dynamic";
import type { ComponentProps } from "react";
import { IrissAdminLazyLoading } from "@/components/admin/IrissAdminLazyLoading";
import type { AdminDealerCheckPage } from "@/components/admin/AdminDealerCheckPage";

const AdminDealerCheckLazy = dynamic(
  () => import("@/components/admin/AdminDealerCheckPage").then((m) => m.AdminDealerCheckPage),
  { ssr: false, loading: () => <IrissAdminLazyLoading /> },
);

export type AdminDealerCheckPageClientProps = ComponentProps<typeof AdminDealerCheckPage>;

export function AdminDealerCheckPageClient(props: AdminDealerCheckPageClientProps) {
  return <AdminDealerCheckLazy {...props} />;
}