/**
 * Pēc admin iziešanas: noņem sensitīvo localStorage un portfeļa IndexedDB.
 * Drīkst importēt tikai no admin klienta komponentēm.
 */

export function shouldClearAdminStorageKey(key: string): boolean {
  if (key === "provin-admin-search-recent" || key === "provin-vin-scan-history-v1") return true;
  if (key.startsWith("provin-admin-workspace-v3-")) return true;
  if (key.startsWith("provin-admin-workspace-backup-v1-")) return true;
  if (key.startsWith("provin-admin-workspace-v2-")) return true;
  if (key.startsWith("provin-admin-order-edits-v1-")) return true;
  if (key.startsWith("provin-admin-copilot-chat-v1:")) return true;
  if (key.startsWith("provin-vin-scan-")) return true;
  return false;
}

export function clearAdminSensitiveLocalStorage(storage: Pick<Storage, "length" | "key" | "removeItem">): void {
  try {
    for (let i = storage.length - 1; i >= 0; i -= 1) {
      const key = storage.key(i);
      if (key && shouldClearAdminStorageKey(key)) storage.removeItem(key);
    }
  } catch {
    /* privātais režīms */
  }
}

export const ADMIN_PORTFOLIO_IDB_NAME = "provin-admin";

export function clearAdminPortfolioIndexedDb(): Promise<void> {
  if (typeof indexedDB === "undefined") return Promise.resolve();
  return new Promise((resolve) => {
    const req = indexedDB.deleteDatabase(ADMIN_PORTFOLIO_IDB_NAME);
    const done = () => resolve();
    req.onsuccess = done;
    req.onerror = done;
    req.onblocked = done;
  });
}

export async function clearAdminSensitiveBrowserStorage(): Promise<void> {
  if (typeof window === "undefined") return;
  clearAdminSensitiveLocalStorage(window.localStorage);
  await clearAdminPortfolioIndexedDb();
}

/** POST uz logout API, pēc tam vienmēr tīra sensitīvo krātuvi. */
export async function adminClientLogout(fetchLogout: () => Promise<unknown>, afterClear?: () => void): Promise<void> {
  try {
    await fetchLogout();
  } finally {
    await clearAdminSensitiveBrowserStorage();
    afterClear?.();
  }
}