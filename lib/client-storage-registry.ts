/**
 * Centralizēts pārlūka atslēgu reģistrs: klase (kešs / melnraksts / prefs).
 * Atslēgu nosaukumus nemaina — tikai klasifikācija logout un uzturēšanai.
 */

import { getLocalStorage, getSessionStorage, safeRemoveItem } from "@/lib/safe-browser-storage";

export type ClientStorageClass = "cache" | "draft" | "preference";

export type ClientStorageSurface = "local" | "session";

export type ClientStorageRule = {
  prefix: string;
  class: ClientStorageClass;
  surface: ClientStorageSurface;
};

/** Garāki prefiksi pirms īsākiem (pārklāšanās novēršanai). */
export const CLIENT_STORAGE_RULES: readonly ClientStorageRule[] = [
  // —— Melnraksti (logout: netīrīt bez lēmuma) ——
  { prefix: "provin-admin-workspace-backup-v1-", class: "draft", surface: "local" },
  { prefix: "provin-admin-workspace-v3-", class: "draft", surface: "local" },
  { prefix: "provin-admin-workspace-v2-", class: "draft", surface: "local" },
  { prefix: "provin-admin-internal-v1-", class: "draft", surface: "local" },
  { prefix: "provin-admin-order-edits-v1-", class: "draft", surface: "local" },
  { prefix: "provin-admin-consultation-edits-v1-", class: "draft", surface: "local" },
  { prefix: "provin-admin-consultation-ws-backup-v1-", class: "draft", surface: "local" },
  { prefix: "provin-admin-consultation-ws-v1-", class: "draft", surface: "local" },
  { prefix: "provin-admin-portfolio-v1-", class: "draft", surface: "local" },
  { prefix: "iriss-order-backup:", class: "draft", surface: "local" },
  { prefix: "iriss-pd-backup:", class: "draft", surface: "local" },
  { prefix: "iriss-offer-draft:", class: "draft", surface: "local" },
  { prefix: "iriss-draft-handoff:", class: "draft", surface: "session" },
  { prefix: "provin:ecsdd-paid:", class: "draft", surface: "local" },

  // —— Kešs (logout: drīkst dzēst) ——
  { prefix: "provin-admin-copilot-chat-v1:", class: "cache", surface: "local" },
  { prefix: "provin-vin-scan-v2:", class: "cache", surface: "local" },
  { prefix: "admin-badge:", class: "cache", surface: "session" },
  { prefix: "provin-admin-orders-flash", class: "cache", surface: "session" },
  { prefix: "provin-fact-check-dismissed:", class: "cache", surface: "session" },
  { prefix: "provin-admin-bg-jobs-v1", class: "cache", surface: "local" },
  { prefix: "provin-admin-search-recent", class: "cache", surface: "local" },
  { prefix: "provin-admin-opened-session-ids-v1", class: "cache", surface: "local" },
  { prefix: "provin-admin-opened-sessions-seeded-v1", class: "cache", surface: "local" },
  { prefix: "provin-admin-audit-complete-v1", class: "cache", surface: "local" },
  { prefix: "provin-admin-local-restore-dismissed-", class: "cache", surface: "local" },
  { prefix: "provin-admin-copilot-pos-v2", class: "cache", surface: "local" },
  { prefix: "provin-cc-photo:", class: "cache", surface: "session" },

  // —— Preferences (logout: atstāj) ——
  { prefix: "provin-admin-client-id", class: "preference", surface: "local" },
  { prefix: "provin-admin-dark", class: "preference", surface: "local" },
  { prefix: "provin-admin-banner-cards-hidden", class: "preference", surface: "local" },
  { prefix: "admin-sidebar-collapsed", class: "preference", surface: "local" },
  { prefix: "provin-menu-v3-", class: "preference", surface: "local" },
  { prefix: "provin-pro-home-view", class: "preference", surface: "local" },
  { prefix: "iriss-order-sort-v1", class: "preference", surface: "local" },
  { prefix: "iriss-list-dataset", class: "preference", surface: "local" },
  { prefix: "provin-iriss-list-v", class: "preference", surface: "local" },
  { prefix: "provin-iriss-list-sort", class: "preference", surface: "local" },
  { prefix: "iriss-pasutijumi-list-", class: "preference", surface: "local" },
  { prefix: "iriss.logistics.", class: "preference", surface: "local" },
  { prefix: "iriss-log-print-duplex-v1", class: "preference", surface: "local" },
  { prefix: "iriss-waybill-saruna-seen", class: "preference", surface: "local" },
  { prefix: "provin-admin-ui-accordion-v1-", class: "preference", surface: "local" },
  { prefix: "provin_cookie_consent", class: "preference", surface: "local" },
  { prefix: "provin-site-theme", class: "preference", surface: "local" },
  { prefix: "azvin-demo-locale", class: "preference", surface: "local" },
  { prefix: "bf26-pop-b4", class: "preference", surface: "local" },
  { prefix: "provin-vin-scan-history-v1", class: "preference", surface: "local" },
  { prefix: "provin.admin.equipment.open", class: "preference", surface: "local" },
];

export function classifyClientStorageKey(key: string): ClientStorageClass | null {
  if (!key) return null;
  for (const rule of CLIENT_STORAGE_RULES) {
    if (key.startsWith(rule.prefix) || key === rule.prefix) return rule.class;
  }
  return null;
}

export function classifyClientStorageKeySurface(key: string): ClientStorageSurface | null {
  for (const rule of CLIENT_STORAGE_RULES) {
    if (key.startsWith(rule.prefix) || key === rule.prefix) return rule.surface;
  }
  return null;
}

function allRegisteredKeys(storage: Storage): string[] {
  const out: string[] = [];
  try {
    for (let i = 0; i < storage.length; i++) {
      const k = storage.key(i);
      if (k && classifyClientStorageKey(k)) out.push(k);
    }
  } catch {
    /* ignore */
  }
  return out;
}

/** Logout u.c.: dzēš tikai norādītās klases. */
export function clearClientStorageByClass(
  classes: readonly ClientStorageClass[],
): { removedLocal: number; removedSession: number } {
  const want = new Set(classes);
  let removedLocal = 0;
  let removedSession = 0;

  const local = getLocalStorage();
  if (local) {
    for (const key of allRegisteredKeys(local)) {
      const cls = classifyClientStorageKey(key);
      if (cls && want.has(cls)) {
        safeRemoveItem(local, key);
        removedLocal++;
      }
    }
  }

  const session = getSessionStorage();
  if (session) {
    for (const key of allRegisteredKeys(session)) {
      const cls = classifyClientStorageKey(key);
      if (cls && want.has(cls)) {
        safeRemoveItem(session, key);
        removedSession++;
      }
    }
  }

  return { removedLocal, removedSession };
}

export function clearCacheStorageOnLogout(): { removedLocal: number; removedSession: number } {
  return clearClientStorageByClass(["cache"]);
}