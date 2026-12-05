"use client";

import dynamic from "next/dynamic";
import type { ComponentProps } from "react";
import type { IrissPasutijumsEditor as IrissPasutijumsEditorType } from "@/components/admin/IrissPasutijumsEditor";

const IrissPasutijumsEditor = dynamic(
  () => import("@/components/admin/IrissPasutijumsEditor").then((m) => m.IrissPasutijumsEditor),
  {
    loading: () => (
      <div className="px-4 py-10 text-center text-sm text-zinc-500" role="status">
        Ielādē pasūtījumu…
      </div>
    ),
  },
);

type Props = ComponentProps<typeof IrissPasutijumsEditorType>;

export function IrissPasutijumsEditorLazy(props: Props) {
  return <IrissPasutijumsEditor {...props} />;
}