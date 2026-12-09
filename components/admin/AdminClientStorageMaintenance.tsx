"use client";

import { useEffect } from "react";
import { migrateLegacyListingSortPrefs } from "@/lib/client-storage-migrate";
import { purgeStaleDraftStorage } from "@/lib/client-storage-purge";

/** Vienreiz admin sesijā: veco melnrakstu TTL un nelielas migrācijas. */
export function AdminClientStorageMaintenance() {
  useEffect(() => {
    purgeStaleDraftStorage();
    migrateLegacyListingSortPrefs();
  }, []);
  return null;
}