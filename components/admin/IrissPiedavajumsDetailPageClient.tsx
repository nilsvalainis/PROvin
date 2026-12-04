"use client";

import dynamic from "next/dynamic";
import type { ComponentProps } from "react";
import { IrissAdminLazyLoading } from "@/components/admin/IrissAdminLazyLoading";
import type { PiedavajumsDetail } from "@/components/admin/iriss-piedavajumi/PiedavajumsDetail";

const PiedavajumsDetailLazy = dynamic(
  () => import("@/components/admin/iriss-piedavajumi/PiedavajumsDetail").then((m) => m.PiedavajumsDetail),
  { ssr: false, loading: () => <IrissAdminLazyLoading /> },
);

export type IrissPiedavajumsDetailPageClientProps = ComponentProps<typeof PiedavajumsDetail>;

export function IrissPiedavajumsDetailPageClient(props: IrissPiedavajumsDetailPageClientProps) {
  return <PiedavajumsDetailLazy {...props} />;
}