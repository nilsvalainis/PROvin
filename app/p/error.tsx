"use client";

import { IrissOfferPublicUnavailable } from "@/components/iriss-offer-public/IrissOfferPublicUnavailable";
import { IrissPublicTokenErrorActions } from "@/components/iriss-public/IrissPublicTokenErrorActions";

type Props = {
  error: Error & { digest?: string };
  reset: () => void;
};

export default function IrissOfferLinkError({ error, reset }: Props) {
  return (
    <>
      <IrissOfferPublicUnavailable />
      <IrissPublicTokenErrorActions error={error} reset={reset} />
    </>
  );
}