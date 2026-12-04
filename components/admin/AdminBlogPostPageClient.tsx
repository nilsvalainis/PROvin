"use client";

import dynamic from "next/dynamic";
import type { ComponentProps } from "react";

const AdminBlogPostEditorLazy = dynamic(
  () => import("@/components/admin/AdminBlogPostEditor").then((m) => m.AdminBlogPostEditor),
  {
    ssr: false,
    loading: () => (
      <p className="px-1 py-8 text-sm text-[var(--color-provin-muted)]" role="status">
        Ielādē redaktoru…
      </p>
    ),
  },
);

export type AdminBlogPostPageClientProps = ComponentProps<typeof AdminBlogPostEditorLazy>;

export function AdminBlogPostPageClient(props: AdminBlogPostPageClientProps) {
  return <AdminBlogPostEditorLazy {...props} />;
}