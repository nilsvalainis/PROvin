"use client";

import dynamic from "next/dynamic";
import type { ComponentProps } from "react";
import { IrissAdminLazyLoading } from "@/components/admin/IrissAdminLazyLoading";
import type { IrissPavadzimesListClient } from "@/components/admin/IrissPavadzimesListClient";

const IrissPavadzimesListLazy = dynamic(
  () => import("@/components/admin/IrissPavadzimesListClient").then((m) => m.IrissPavadzimesListClient),
  { ssr: false, loading: () => <IrissAdminLazyLoading /> },
);

export type IrissPavadzimesListPageClientProps = ComponentProps<typeof IrissPavadzimesListClient>;

export function IrissPavadzimesListPageClient(props: IrissPavadzimesListPageClientProps) {
  return <IrissPavadzimesListLazy {...props} />;
}