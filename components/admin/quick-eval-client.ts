"use client";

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
