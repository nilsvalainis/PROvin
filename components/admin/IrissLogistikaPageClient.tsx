"use client";

import dynamic from "next/dynamic";
import type { ComponentProps } from "react";
import { IrissAdminLazyLoading } from "@/components/admin/IrissAdminLazyLoading";
import type { IrissLogistikaClient } from "@/components/admin/iriss-logistika/IrissLogistikaClient";

const IrissLogistikaLazy = dynamic(
  () => import("@/components/admin/iriss-logistika/IrissLogistikaClient").then((m) => m.IrissLogistikaClient),
  { ssr: false, loading: () => <IrissAdminLazyLoading /> },
);

export type IrissLogistikaPageClientProps = ComponentProps<typeof IrissLogistikaClient>;

export function IrissLogistikaPageClient(props: IrissLogistikaPageClientProps) {
  return <IrissLogistikaLazy {...props} />;
}