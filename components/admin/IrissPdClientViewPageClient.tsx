"use client";

import dynamic from "next/dynamic";
import type { ComponentProps } from "react";
import { IrissAdminLazyLoading } from "@/components/admin/IrissAdminLazyLoading";
import type { PdClientView } from "@/components/iriss-piedavajumi/PdClientView";

const PdClientViewLazy = dynamic(
  () => import("@/components/iriss-piedavajumi/PdClientView").then((m) => m.PdClientView),
  { ssr: false, loading: () => <IrissAdminLazyLoading /> },
);

export type IrissPdClientViewPageClientProps = ComponentProps<typeof PdClientView>;

export function IrissPdClientViewPageClient(props: IrissPdClientViewPageClientProps) {
  return <PdClientViewLazy {...props} />;
}