"use client";

import { usePathname, useSearchParams } from "next/navigation";
import type { AppRouterInstance } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { buildPartnerLoginPath } from "@/lib/session-expiry-client";

/** Partnera 401: uz login ar drošu next (formas ievade paliek, kamēr lapā paliek). */
export function redirectPartnerSessionExpired(
  router: Pick<AppRouterInstance, "replace">,
  returnPath: string,
): void {
  router.replace(buildPartnerLoginPath(returnPath));
}

export function partnerReturnPath(pathname: string, searchParams: URLSearchParams | null): string {
  const q = searchParams?.toString() ?? "";
  return q ? `${pathname}?${q}` : pathname;
}

export function usePartnerReturnPath(): string {
  const pathname = usePathname() || "/partneriem";
  const searchParams = useSearchParams();
  return partnerReturnPath(pathname, searchParams);
}