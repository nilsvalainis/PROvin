import "server-only";

import { envAdminId, appendStaffAudit } from "@/lib/staff-store";

/** Neobligāts staff žurnāla ieraksts admin darbības mēģinājumam (neveiksmes auditam). */
export async function recordAdminStaffAttempt(input: {
  feature: string;
  ok: boolean;
  target?: string;
  detail?: string;
  userId?: string;
}): Promise<void> {
  const feature = input.feature.trim().slice(0, 80);
  if (!feature) return;
  try {
    await appendStaffAudit({
      userId: input.userId?.trim() || envAdminId(),
      action: "admin_attempt",
      target: (input.target ?? feature).slice(0, 120),
      meta: {
        feature,
        ok: input.ok,
        ...(input.detail ? { detail: input.detail.slice(0, 200) } : {}),
      },
    });
  } catch {
    /* žurnāls nav obligāts darbības plūsmai */
  }
}