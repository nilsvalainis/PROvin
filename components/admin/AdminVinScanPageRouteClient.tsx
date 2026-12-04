"use client";

import dynamic from "next/dynamic";
import type { ComponentProps } from "react";

const AdminAtraParbaudeShellLazy = dynamic(
  () => import("@/components/admin/AdminAtraParbaudePage").then((m) => m.AdminAtraParbaudeShell),
  {
    ssr: false,
    loading: () => (
      <p className="px-4 py-8 text-sm text-[var(--color-provin-muted)]" role="status">
        Ielādē VIN pārbaudi…
      </p>
    ),
  },
);

export type AdminVinScanPageRouteClientProps = ComponentProps<typeof AdminAtraParbaudeShellLazy>;

export function AdminVinScanPageRouteClient(props: AdminVinScanPageRouteClientProps) {
  return <AdminAtraParbaudeShellLazy {...props} />;
}