"use client";

import dynamic from "next/dynamic";
import type { ComponentProps } from "react";
import { IrissAdminLazyLoading } from "@/components/admin/IrissAdminLazyLoading";
import type { IrissPasutijumsEditor } from "@/components/admin/IrissPasutijumsEditor";

const IrissPasutijumsEditorLazy = dynamic(
  () => import("@/components/admin/IrissPasutijumsEditor").then((m) => m.IrissPasutijumsEditor),
  { ssr: false, loading: () => <IrissAdminLazyLoading /> },
);

export type IrissPasutijumsEditorPageClientProps = ComponentProps<typeof IrissPasutijumsEditor>;

export function IrissPasutijumsEditorPageClient(props: IrissPasutijumsEditorPageClientProps) {
  return <IrissPasutijumsEditorLazy {...props} />;
}