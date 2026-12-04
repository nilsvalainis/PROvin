"use client";

import dynamic from "next/dynamic";
import type { MenuLayout } from "@/lib/admin-menu-layout";
import { IrissAdminLazyLoading } from "@/components/admin/IrissAdminLazyLoading";

const ProMobileMenuHomeLazy = dynamic(
  () => import("@/components/admin/ProMobileMenuHome").then((m) => m.ProMobileMenuHome),
  { ssr: false, loading: () => <IrissAdminLazyLoading /> },
);

export function ProMobileMenuHomePageClient({ initialLayout }: { initialLayout?: MenuLayout | null }) {
  return <ProMobileMenuHomeLazy initialLayout={initialLayout} />;
}