import "server-only";
import { cookies } from "next/headers";
import type { AdminRenderSnapshot } from "@/components/admin/AdminRenderSnapshot";
import { ADMIN_COLOR_SCHEME_COOKIE, ADMIN_VIEWPORT_COOKIE, parseAdminColorSchemeHint, parseAdminViewportHint } from "@/lib/admin-viewport-hint";

/** Servera puses vērtības admina čaulai (sk. `AdminRenderSnapshotProvider`). */
export async function readAdminRenderSnapshot(): Promise<AdminRenderSnapshot> {
  const jar = await cookies();
  return {
    serverNowMs: Date.now(),
    viewportWidth: parseAdminViewportHint(jar.get(ADMIN_VIEWPORT_COOKIE)?.value),
    colorScheme: parseAdminColorSchemeHint(jar.get(ADMIN_COLOR_SCHEME_COOKIE)?.value),
  };
}
