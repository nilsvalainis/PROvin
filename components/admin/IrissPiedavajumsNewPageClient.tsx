"use client";

import dynamic from "next/dynamic";
import type { ComponentProps } from "react";
import { IrissAdminLazyLoading } from "@/components/admin/IrissAdminLazyLoading";
import type { PiedavajumsNew } from "@/components/admin/iriss-piedavajumi/PiedavajumsNew";

const PiedavajumsNewLazy = dynamic(
  () => import("@/components/admin/iriss-piedavajumi/PiedavajumsNew").then((m) => m.PiedavajumsNew),
  { ssr: false, loading: () => <IrissAdminLazyLoading /> },
);

export type IrissPiedavajumsNewPageClientProps = ComponentProps<typeof PiedavajumsNew>;

export function IrissPiedavajumsNewPageClient(props: IrissPiedavajumsNewPageClientProps) {
  return <PiedavajumsNewLazy {...props} />;
}