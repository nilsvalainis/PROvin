"use client";

import type { ReactNode } from "react";
import { AdminAuditDeadlineTickProvider } from "@/components/admin/AdminAuditDeadlineTickProvider";
import { AdminColorSchemeHintContext } from "@/components/admin/useAdminMobileViewport";
import { AdminViewportHintContext } from "@/lib/use-admin-is-phone";

/** Tas, ko serveris zināja, zīmējot lapu: laiks un (ja pārlūks to jau pierakstīja) loga platums un krāsu režīms. */
export type AdminRenderSnapshot = { serverNowMs: number; viewportWidth: number | null; colorScheme: "light" | "dark" | null };

/**
 * Pirmā renderēšana pārlūkā (hidratācija) lieto tās pašas vērtības kā serveris, tāpēc HTML netiek pārzīmēts
 * un rindas DOM zem pirksta nemainās. Pēc tam komponentes pāriet uz īsto laiku un platumu.
 */
export function AdminRenderSnapshotProvider({ snapshot, children }: { snapshot: AdminRenderSnapshot; children: ReactNode }) {
  return (
    <AdminViewportHintContext.Provider value={snapshot.viewportWidth}>
      <AdminColorSchemeHintContext.Provider value={snapshot.colorScheme}>
        <AdminAuditDeadlineTickProvider serverNowMs={snapshot.serverNowMs}>{children}</AdminAuditDeadlineTickProvider>
      </AdminColorSchemeHintContext.Provider>
    </AdminViewportHintContext.Provider>
  );
}
