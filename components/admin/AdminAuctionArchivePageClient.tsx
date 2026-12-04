"use client";

import dynamic from "next/dynamic";
import type { ComponentProps } from "react";
import { AdminOrdersTableLoading } from "@/components/admin/AdminOrdersTableLoading";
import type { AdminAuctionArchiveClient } from "@/components/admin/AdminAuctionArchiveClient";

const AdminAuctionArchiveLazy = dynamic(
  () => import("@/components/admin/AdminAuctionArchiveClient").then((m) => m.AdminAuctionArchiveClient),
  { ssr: false, loading: () => <AdminOrdersTableLoading /> },
);

export type AdminAuctionArchivePageClientProps = ComponentProps<typeof AdminAuctionArchiveClient>;

export function AdminAuctionArchivePageClient(props: AdminAuctionArchivePageClientProps) {
  return <AdminAuctionArchiveLazy {...props} />;
}