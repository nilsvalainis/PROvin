"use client";

import { ClientLinkNeutralPage } from "@/components/client-link/ClientLinkNeutralPage";
import { ClientLinkTokenErrorActions } from "@/components/client-link/ClientLinkTokenErrorActions";
import { ClientLinkTokenLegalFooter } from "@/components/client-link/ClientLinkTokenLegalFooter";

type Props = {
  error: Error & { digest?: string };
  reset: () => void;
};

export default function ClientSecureLinkError({ error, reset }: Props) {
  return (
    <>
      <ClientLinkNeutralPage />
      <ClientLinkTokenErrorActions error={error} reset={reset} />
      <ClientLinkTokenLegalFooter />
    </>
  );
}