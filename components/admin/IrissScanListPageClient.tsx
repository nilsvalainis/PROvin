"use client";

import dynamic from "next/dynamic";
import type { ComponentProps } from "react";
import { IrissAdminLazyLoading } from "@/components/admin/IrissAdminLazyLoading";
import type { IrissScanListClient } from "@/components/admin/IrissScanListClient";

const IrissScanListLazy = dynamic(
  () => import("@/components/admin/IrissScanListClient").then((m) => m.IrissScanListClient),
  { ssr: false, loading: () => <IrissAdminLazyLoading /> },
);

export type IrissScanListPageClientProps = ComponentProps<typeof IrissScanListClient>;

export function IrissScanListPageClient(props: IrissScanListPageClientProps) {
  return <IrissScanListLazy {...props} />;
}