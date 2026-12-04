"use client";

import dynamic from "next/dynamic";
import type { ComponentProps } from "react";
import { IrissAdminLazyLoading } from "@/components/admin/IrissAdminLazyLoading";
import type { IrissPasutijumiListClient } from "@/components/admin/IrissPasutijumiListClient";

const IrissPasutijumiListLazy = dynamic(
  () => import("@/components/admin/IrissPasutijumiListClient").then((m) => m.IrissPasutijumiListClient),
  { ssr: false, loading: () => <IrissAdminLazyLoading /> },
);

export type IrissPasutijumiListPageClientProps = ComponentProps<typeof IrissPasutijumiListClient>;

export function IrissPasutijumiListPageClient(props: IrissPasutijumiListPageClientProps) {
  return <IrissPasutijumiListLazy {...props} />;
}