"use client";

import dynamic from "next/dynamic";
import type { ComponentProps } from "react";
import { IrissAdminLazyLoading } from "@/components/admin/IrissAdminLazyLoading";
import type { AutoparksV2Cabinet } from "@/components/admin/iriss-autoparks-v2/AutoparksV2Cabinet";

const AutoparksV2CabinetLazy = dynamic(
  () => import("@/components/admin/iriss-autoparks-v2/AutoparksV2Cabinet").then((m) => m.AutoparksV2Cabinet),
  { ssr: false, loading: () => <IrissAdminLazyLoading /> },
);

export type AutoparksV2CabinetPageClientProps = ComponentProps<typeof AutoparksV2Cabinet>;

export function AutoparksV2CabinetPageClient(props: AutoparksV2CabinetPageClientProps) {
  return <AutoparksV2CabinetLazy {...props} />;
}