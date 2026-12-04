"use client";

import { IrissCarSharePublicUnavailable } from "@/components/iriss-car-share-public/IrissCarSharePublicView";
import { IrissPublicTokenErrorActions } from "@/components/iriss-public/IrissPublicTokenErrorActions";

type Props = {
  error: Error & { digest?: string };
  reset: () => void;
};

export default function IrissCarShareLinkError({ error, reset }: Props) {
  return (
    <>
      <IrissCarSharePublicUnavailable />
      <IrissPublicTokenErrorActions error={error} reset={reset} />
    </>
  );
}