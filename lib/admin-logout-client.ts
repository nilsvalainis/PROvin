"use client";

import { clearCacheStorageOnLogout } from "@/lib/client-storage-registry";
import { purgeStaleDraftStorage } from "@/lib/client-storage-purge";

/**
 * Admin / IRISS iziešana: HTTP sesiju izbeidz serverī un notīra tikai keša klases lokāli.
 * Melnrakstu pilna tīrīšana pie logout — atsevišķs produkta lēmums (sk. audita `it.todo`).
 */
export async function adminLogoutClient(loginHref = "/admin/login"): Promise<void> {
  clearCacheStorageOnLogout();
  purgeStaleDraftStorage();
  await fetch("/api/admin/logout", { method: "POST", credentials: "include" });
  window.location.href = loginHref;
}