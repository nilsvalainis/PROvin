/**
 * Vienreizējas migrācijas (saglabā datus, maina tikai atslēgu, ja vajag).
 */
import { migrateIrissListPrefs } from "@/lib/iriss-listings-operator-prefs";
import { getLocalStorage } from "@/lib/safe-browser-storage";

/** Izsauc esošo LIST prefs migrāciju (t.sk. `provin-iriss-list-sort` -> v4). */
export function migrateLegacyListingSortPrefs(): boolean {
  const storage = getLocalStorage();
  if (!storage) return false;
  migrateIrissListPrefs(storage);
  return true;
}