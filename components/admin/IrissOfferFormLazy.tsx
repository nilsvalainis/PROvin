"use client";

import dynamic from "next/dynamic";
import type { ComponentProps } from "react";
import type { IrissOfferForm as IrissOfferFormType } from "@/components/admin/IrissOfferForm";

const IrissOfferForm = dynamic(
  () => import("@/components/admin/IrissOfferForm").then((m) => m.IrissOfferForm),
  {
    loading: () => (
      <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/40 p-4" role="status">
        <div className="rounded-2xl bg-white px-6 py-4 text-sm text-zinc-600 shadow-lg">Ielādē piedāvājuma formu…</div>
      </div>
    ),
  },
);

type Props = ComponentProps<typeof IrissOfferFormType>;

export function IrissOfferFormLazy(props: Props) {
  return <IrissOfferForm {...props} />;
}