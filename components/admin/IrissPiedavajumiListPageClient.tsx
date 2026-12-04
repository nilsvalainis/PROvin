"use client";

import dynamic from "next/dynamic";
import type { ComponentProps } from "react";
import { IrissAdminLazyLoading } from "@/components/admin/IrissAdminLazyLoading";
import type { PiedavajumiList } from "@/components/admin/iriss-piedavajumi/PiedavajumiList";

const PiedavajumiListLazy = dynamic(
  () => import("@/components/admin/iriss-piedavajumi/PiedavajumiList").then((m) => m.PiedavajumiList),
  { ssr: false, loading: () => <IrissAdminLazyLoading /> },
);

export type IrissPiedavajumiListPageClientProps = ComponentProps<typeof PiedavajumiList>;

export function IrissPiedavajumiListPageClient(props: IrissPiedavajumiListPageClientProps) {
  return <PiedavajumiListLazy {...props} />;
}