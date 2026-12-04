"use client";

import dynamic from "next/dynamic";
import type { ComponentProps } from "react";
import { IrissAdminLazyLoading } from "@/components/admin/IrissAdminLazyLoading";
import type { IrissSludinajumiListClient } from "@/components/admin/IrissSludinajumiListClient";

const IrissSludinajumiListLazy = dynamic(
  () => import("@/components/admin/IrissSludinajumiListClient").then((m) => m.IrissSludinajumiListClient),
  { ssr: false, loading: () => <IrissAdminLazyLoading /> },
);

export type IrissSludinajumiListPageClientProps = ComponentProps<typeof IrissSludinajumiListClient>;

export function IrissSludinajumiListPageClient(props: IrissSludinajumiListPageClientProps) {
  return <IrissSludinajumiListLazy {...props} />;
}