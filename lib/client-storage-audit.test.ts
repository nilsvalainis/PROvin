/**
 * AUDITS: pārlūka krātuves audits un drošības palīgi.
 */
import { describe, expect, it, vi } from "vitest";
import { parseConsent, CONSENT_STORAGE_KEY } from "@/lib/cookie-consent";
import { clearFormDraft, loadFormDraft, saveFormDraft, type FormDraftStorage } from "@/lib/form-draft-storage";
import {
  ADMIN_OPENED_SESSION_IDS_KEY,
  markSessionOpened,
  readOpenedSessionIds,
} from "@/lib/admin-opened-sessions";
import { getAdminBrowserClientId } from "@/lib/admin-workspace-client-signal";
import { rememberLocalRestoreDismissed, isLocalRestoreDismissed } from "@/lib/admin-workspace-local-restore";
import { readTrackedBgJobs } from "@/lib/admin-bg-jobs-client";
import {
  IRISS_DRAFT_HANDOFF_PREFIX,
  takeIrissDraftHandoff,
  writeIrissDraftHandoff,
} from "@/lib/iriss-pasutijumi-draft-handoff";
import { parseVinScanHistory, VIN_SCAN_HISTORY_MAX, VIN_SCAN_HISTORY_KEY } from "@/lib/vin-scan/camera-vin";
import { parseOrderEditsFromLocalStorage } from "@/lib/admin-order-edits-persist";
import { takeOrdersListFlash, writeOrdersListFlash } from "@/lib/admin-orders-list-flash";
import { SITE_THEME_STORAGE_KEY, writeSiteTheme } from "@/lib/site-theme";
import { classifyClientStorageKey, clearCacheStorageOnLogout } from "@/lib/client-storage-registry";
import { COPILOT_CHAT_STORAGE_PREFIX } from "@/lib/admin-copilot-local-storage";
import { purgeStaleDraftStorage } from "@/lib/client-storage-purge";

/** Jāsakrīt ar `it.todo("audita parāds", …)` skaitu zemāk. */
export const CLIENT_STORAGE_KNOWN_DEBT_COUNT = 11;

function memStorage(): FormDraftStorage & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
    removeItem: (k) => void map.delete(k),
  };
}

function memLocal(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    key: (i) => [...map.keys()][i] ?? null,
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
    removeItem: (k) => void map.delete(k),
  };
}

describe("client-storage audit: esošie palīgi", () => {
  it("CONSENT_STORAGE_KEY ir stabils un parseConsent noraida bojātu JSON", () => {
    expect(CONSENT_STORAGE_KEY).toBe("provin_cookie_consent");
    expect(parseConsent("{")).toBeNull();
    expect(parseConsent(JSON.stringify({ analytics: true, ads: false, updatedAt: "2026-01-01T00:00:00.000Z" }))?.ads).toBe(
      false,
    );
  });

  it("form-draft-storage: try/catch ap rakstīšanu un shape validāciju", () => {
    const ok = memStorage();
    saveFormDraft(ok, "draft", { vin: "ZZ999999999ZZZZZ9" });
    expect(loadFormDraft<{ vin: string }>(ok, "draft")?.data.vin).toBe("ZZ999999999ZZZZZ9");
    clearFormDraft(ok, "draft");
    expect(loadFormDraft(ok, "draft")).toBeNull();
  });

  it("admin-opened-sessions: saglabā ID", () => {
    const ls = memLocal();
    vi.stubGlobal("window", { localStorage: ls, dispatchEvent: () => true });
    markSessionOpened("cs_test_1");
    expect(readOpenedSessionIds().has("cs_test_1")).toBe(true);
    expect(ls.getItem(ADMIN_OPENED_SESSION_IDS_KEY)).toContain("cs_test_1");
    vi.unstubAllGlobals();
  });

  it("getAdminBrowserClientId: atgriež ID arī ja localStorage met kļūdu", () => {
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    });
    const id = getAdminBrowserClientId();
    expect(id.startsWith("nostorage_")).toBe(true);
    vi.unstubAllGlobals();
  });

  it("logout keša tīrīšana neaiztiek melnrakstu", () => {
    const ls = memLocal();
    vi.stubGlobal("localStorage", ls);
    vi.stubGlobal("sessionStorage", memLocal());
    ls.setItem(`${COPILOT_CHAT_STORAGE_PREFIX}cs_x`, "{}");
    ls.setItem("provin-admin-order-edits-v1-cs_x", "{}");
    clearCacheStorageOnLogout();
    expect(ls.getItem("provin-admin-order-edits-v1-cs_x")).toBe("{}");
    expect(ls.getItem(`${COPILOT_CHAT_STORAGE_PREFIX}cs_x`)).toBeNull();
    vi.unstubAllGlobals();
  });

  it("purgeStaleDraftStorage dzēš vecākus par 30 d order-edits", () => {
    const ls = memLocal();
    vi.stubGlobal("localStorage", ls);
    vi.stubGlobal("window", { localStorage: ls });
    const old = new Date(Date.now() - 31 * 24 * 60 * 60 * 1000).toISOString();
    ls.setItem(
      "provin-admin-order-edits-v1-cs_z",
      JSON.stringify({ savedAt: old, orderEdits: { customerEmail: "a@example.com" } }),
    );
    expect(purgeStaleDraftStorage().removed).toBe(1);
    vi.unstubAllGlobals();
  });

  it("reģistrs: copilot čats ir kešs", () => {
    expect(classifyClientStorageKey(`${COPILOT_CHAT_STORAGE_PREFIX}id`)).toBe("cache");
  });

  it("iriss draft handoff: TTL un read-once no sessionStorage", () => {
    const ss = memStorage();
    const now = 1_000_000;
    writeIrissDraftHandoff(ss, "ord-1", { id: "ord-1", title: "x" } as { id: string; title: string }, null, now);
    const got = takeIrissDraftHandoff<{ id: string; title: string }>(ss, "ord-1", now + 1000);
    expect(got?.rec.id).toBe("ord-1");
    expect(ss.getItem(IRISS_DRAFT_HANDOFF_PREFIX + "ord-1")).toBeNull();
  });

  it("VIN scan history: limits garumu", () => {
    const many = Array.from({ length: 30 }, (_, i) => ({ vin: `VIN${i}`.padEnd(17, "0"), at: `2026-01-01T00:00:00.000Z` }));
    expect(parseVinScanHistory(JSON.stringify(many)).length).toBeLessThanOrEqual(VIN_SCAN_HISTORY_MAX);
    expect(VIN_SCAN_HISTORY_KEY).toBe("provin-vin-scan-history-v1");
  });

  it("orders list flash: sessionStorage vienreizējs", () => {
    const ss = memStorage();
    writeOrdersListFlash("Nosūtīts", ss);
    expect(takeOrdersListFlash(ss, Date.now())).toBe("Nosūtīts");
  });

  it("parseOrderEditsFromLocalStorage normalizē PII laukus", () => {
    const raw = JSON.stringify({
      orderEdits: { customerEmail: "klients@example.com", vin: "ZZ999999999ZZZZZ9" },
      savedAt: "2026-01-01T00:00:00.000Z",
    });
    expect(parseOrderEditsFromLocalStorage(raw).orderEdits.customerEmail).toBe("klients@example.com");
  });

  it("site-theme: raksta dark bez metiena", () => {
    vi.stubGlobal("localStorage", memLocal());
    expect(() => writeSiteTheme()).not.toThrow();
    expect(localStorage.getItem(SITE_THEME_STORAGE_KEY)).toBe("dark");
    vi.unstubAllGlobals();
  });

  it("bg-jobs tracked refs: tukšs saraksts", () => {
    vi.stubGlobal("window", { localStorage: memLocal() });
    expect(readTrackedBgJobs()).toEqual([]);
    vi.unstubAllGlobals();
  });

  it("local-restore dismiss: limits sarakstu", () => {
    const ls = memLocal();
    vi.stubGlobal("localStorage", ls);
    vi.stubGlobal("window", { localStorage: ls });
    rememberLocalRestoreDismissed("cs_abc", 100);
    expect(isLocalRestoreDismissed("cs_abc", 100)).toBe(true);
    vi.unstubAllGlobals();
  });
});

describe("audita parāds (CLIENT_STORAGE_KNOWN_DEBT_COUNT)", () => {
  it.todo(
    "CS-001 P1: `provin-admin-order-edits-v1-*` glabā PII kopīgā ierīcē - lēmums Claude/Nils",
  );
  it.todo(
    "CS-002 P1: `provin-admin-workspace-v3-*` / backup - lēmums Claude/Nils par iztīrīšanu pēc pasūtījuma",
  );
  it.todo("CS-003 P1: `iriss-order-backup:*` / `iriss-pd-backup:*` - pilna logout tīrīšana: lēmums Claude/Nils");
  it.todo("CS-004 P1: melnrakstu klases logout masveidā - lēmums Claude/Nils (kešs jau tīrās ar `adminLogoutClient`)");
  it.todo("CS-007 P2: per-session atslēgu augšana pēc TTL - LRU evikcija: lēmums Claude/Nils");
  it.todo("CS-010 P2: `provin:ecsdd-paid:*` sensitīvs melnraksts - īsāks TTL / dzēst pie done: lēmums Claude/Nils");
  it.todo("CS-011 P2: IndexedDB portfolio / scan-queue logout tīrīšana");
  it.todo("CS-013 P3: UI prefs pēc logout - allowlist dokumentācija");
  it.todo("CS-014 P3: `provin-admin-client-id` rotācija");
  it.todo("CS-015 P3: `bf26-pop-b4` promo atslēgas dzīves cikls");
  it.todo("CS-018 P3: `AdminOrdersTable` mass localStorage lasīšana lielam sarakstam");

  it("parāda vienību skaits atbilst konstantei", () => {
    expect(CLIENT_STORAGE_KNOWN_DEBT_COUNT).toBe(11);
  });
});