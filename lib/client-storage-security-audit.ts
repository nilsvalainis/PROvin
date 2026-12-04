/**
 * Klienta krātuves (localStorage u.c.) audita palīgfunkcijas — tikai testiem un docs.
 */

/** Reģistrs: ja pievieno/noņem it.todo storage audita testā, atjauni šo skaitli. */
export const CLIENT_STORAGE_KNOWN_DEBT_COUNT = 3;

export type ClientStorageSensitivity = "auth" | "pii" | "workspace" | "pref" | "analytics";

export type ClientStorageKeyRule = {
  pattern: RegExp;
  sensitivity: ClientStorageSensitivity;
  note: string;
};

/** Zināmas atslēgas / prefiksi un to sensitivitāte (no koda inventāra). */
export const CLIENT_STORAGE_KEY_RULES: readonly ClientStorageKeyRule[] = [
  { pattern: /^provin-admin-workspace-v3-/, sensitivity: "workspace", note: "PRO pasūtījuma darba zona (VIN, avoti, komentāri)" },
  { pattern: /^provin-admin-workspace-backup-v1-/, sensitivity: "workspace", note: "Darba zonas rezerves kopijas" },
  { pattern: /^provin-admin-order-edits-v1-/, sensitivity: "workspace", note: "Pasūtījuma lauku melnraksti" },
  { pattern: /^provin-admin-copilot-chat-v1:/, sensitivity: "pii", note: "Copilot čats (var saturēt pasūtījuma kontekstu)" },
  { pattern: /^provin-vin-scan-history-v1$/, sensitivity: "pii", note: "VIN skenēšanas vēsture" },
  { pattern: /^provin-vin-scan-snapshot:/, sensitivity: "pii", note: "VIN SCAN kešs (snapshots)" },
  { pattern: /^provin-admin-search-recent$/, sensitivity: "pii", note: "Nesen meklētie VIN / pasūtījumi" },
  { pattern: /^provin-admin-client-id$/, sensitivity: "pref", note: "Anonīms pārlūka id (nav sesijas tokens)" },
  { pattern: /^provin_pending_/, sensitivity: "analytics", note: "Publiskā checkout / userscript gaidīšana" },
  { pattern: /^provin-cookie-consent$/, sensitivity: "pref", note: "Sīkdatņu piekrišana" },
  { pattern: /^admin_ws$/, sensitivity: "pref", note: "Admin workspace cookie (PRO/IRISS)" },
];

export function classifyClientStorageKey(key: string): ClientStorageSensitivity {
  for (const rule of CLIENT_STORAGE_KEY_RULES) {
    if (rule.pattern.test(key)) return rule.sensitivity;
  }
  return "pref";
}

/** Vai admin logout maršrutā ir pārlūka krātuves tīrīšana. */
export function logoutRouteClearsBrowserStorage(logoutRouteSource: string): boolean {
  return /localStorage|sessionStorage|indexedDB|caches\.|clear\(/i.test(logoutRouteSource);
}

/** Sensitīvas atslēgas, kas paliktu kopīgā datorā pēc logout (ja netiek tīrītas). */
export function sensitiveKeysSurvivingLogout(keys: string[]): string[] {
  return keys.filter((k) => {
    const s = classifyClientStorageKey(k);
    return s === "workspace" || s === "pii" || s === "auth";
  });
}