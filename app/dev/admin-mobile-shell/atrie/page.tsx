"use client";

/** Playwright / vizuālais tests: ātro vērtējumu filtri telefonā (bez API). Produkcijā slēgts. */

import { Suspense } from "react";
import "../../../admin/mobile/glass.css";
import "../../../admin/mobile/pages-glass.css";
import { AdminShell } from "@/components/admin/AdminShell";
import { AdminMobileTopBar } from "@/components/admin/mobile/AdminMobileChrome";
import { AdminListingPeekMobileFilters } from "@/components/admin/AdminListingPeekMobileFilters";

export default function AdminMobileAtrieTestPage() {
  return (
    <AdminShell workspace="pro">
      <Suspense fallback={null}>
        <AdminMobileTopBar title="Ātrie vērtējumi" subtitle="Konversija 11,3% · 29 no 257 klientiem" />
        <AdminListingPeekMobileFilters tab="completed" q="" counts={{ pending: 0, completed: 195, rejected: 5, all: 200 }} />
      </Suspense>
    </AdminShell>
  );
}
