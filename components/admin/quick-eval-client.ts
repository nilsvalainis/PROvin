"use client";

import type { ListingPeekStatus } from "@/lib/listing-peek-store";

/** Ātrā vērtējuma API no lapas. `null` = neizdevās (tīkls vai servera kļūda). */
export async function postQuickEval(peekId: string, body: Record<string, unknown>, keepalive = false): Promise<Record<string, unknown> | null> {
  try {
    const res = await fetch("/api/admin/quick-evals", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ peekId, ...body }),
      keepalive,
    });
    const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    return res.ok && data?.ok !== false ? (data ?? {}) : null;
  } catch {
    return null;
  }
}

export async function changeQuickEvalStatus(peekId: string, status: ListingPeekStatus, reason?: string): Promise<boolean> {
  return Boolean(await postQuickEval(peekId, { action: "set_status", status, ...(reason ? { reason } : {}) }));
}

/**
 * Pārlāde pēc statusa maiņas, ar vienu atkārtojumu. Next pazaudē pārlādi, kas pārklājas ar iepriekšējo vai ar vēstures
 * soli, un cita servera instance pieteikumu sarakstu tur kešā 3 s.
 */
export function refreshAfterChange(router: { refresh(): void }): void {
  router.refresh();
  window.setTimeout(() => router.refresh(), 3_500);
}
