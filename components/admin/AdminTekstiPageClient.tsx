"use client";

import dynamic from "next/dynamic";

const AdminMessageTemplatesPage = dynamic(
  () => import("@/components/admin/AdminMessageTemplatesPage").then((m) => m.AdminMessageTemplatesPage),
  { ssr: false, loading: () => <p className="px-4 py-8 text-sm text-[var(--color-provin-muted)]">Ielādē šablonus…</p> },
);

export function AdminTekstiPageClient() {
  return <AdminMessageTemplatesPage />;
}