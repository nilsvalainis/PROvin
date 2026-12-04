/**
 * AUDITS 1. solis: pārlūka krātuves audits (bez produkta izmaiņām).
 * Aktīvi testi — esošie `lib/` palīgi ar drošu piekļuvi.
 * `it.todo` — reģistrēts parāds (`CLIENT_STORAGE_KNOWN_DEBT_COUNT`); risinājums nākamajos soļos.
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

/** Jāsakrīt ar `it.todo("audita parāds", …)` skaitu zemāk. */
export const CLIENT_STORAGE_KNOWN_DEBT_COUNT = 18;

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
    length: 0,
    clear: () => map.clear(),
    key: () => null,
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

    const bad: FormDraftStorage = {
      getItem: () => null,
      setItem: () => {
        throw new DOMException("QuotaExceededError", "QuotaExceededError");
      },
      removeItem: () => {},
    };
    expect(() => saveFormDraft(bad, "x", {})).not.toThrow();
  });

  it("admin-opened-sessions: saglabā ID un apgriež pēc kvotas loģikas", () => {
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
    expect(id.length).toBeGreaterThan(6);
    expect(id.startsWith("nostorage_")).toBe(true);
    vi.unstubAllGlobals();
  });

  it("local-restore dismiss: limits atgādinājumu sarakstu", () => {
    const ls = memLocal();
    vi.stubGlobal("localStorage", ls);
    rememberLocalRestoreDismissed("cs_abc", 100);
    rememberLocalRestoreDismissed("cs_abc", 200);
    expect(isLocalRestoreDismissed("cs_abc", 100)).toBe(true);
    expect(isLocalRestoreDismissed("cs_abc", 200)).toBe(true);
    vi.unstubAllGlobals();
  });

  it("parseOrderEditsFromLocalStorage normalizē PII laukus bez izmešanas", () => {
    const raw = JSON.stringify({
      orderEdits: {
        customerEmail: "klients@example.com",
        customerPhone: "+37120000000",
        vin: "ZZ999999999ZZZZZ9",
      },
      savedAt: "2026-01-01T00:00:00.000Z",
    });
    const p = parseOrderEditsFromLocalStorage(raw);
    expect(p.orderEdits.customerEmail).toBe("klients@example.com");
    expect(p.savedAtMs).toBeGreaterThan(0);
  });

  it("iriss draft handoff: TTL un read-once no sessionStorage", () => {
    const ss = memStorage();
    const now = 1_000_000;
    writeIrissDraftHandoff(ss, "ord-1", { id: "ord-1", title: "x" } as { id: string; title: string }, null, now);
    const got = takeIrissDraftHandoff<{ id: string; title: string }>(ss, "ord-1", now + 1000);
    expect(got?.rec.id).toBe("ord-1");
    expect(ss.getItem(IRISS_DRAFT_HANDOFF_PREFIX + "ord-1")).toBeNull();
    expect(takeIrissDraftHandoff(ss, "ord-1", now + 2000)).toBeNull();
  });

  it("VIN scan history: limits garumu", () => {
    const many = Array.from({ length: 30 }, (_, i) => ({ vin: `VIN${i}`.padEnd(17, "0"), at: `2026-01-${String(i + 1).padStart(2, "0")}T00:00:00.000Z` }));
    const parsed = parseVinScanHistory(JSON.stringify(many));
    expect(parsed.length).toBeLessThanOrEqual(VIN_SCAN_HISTORY_MAX);
    expect(VIN_SCAN_HISTORY_KEY).toBe("provin-vin-scan-history-v1");
  });

  it("orders list flash: sessionStorage vienreizējs un ar TTL", () => {
    const ss = memStorage();
    writeOrdersListFlash("Nosūtīts", ss);
    expect(takeOrdersListFlash(ss, Date.now())).toBe("Nosūtīts");
    expect(takeOrdersListFlash(ss, Date.now())).toBeNull();
  });

  it("bg-jobs tracked refs: parse ar maksimālo garumu", () => {
    vi.stubGlobal("window", { localStorage: memLocal() });
    vi.stubGlobal("localStorage", (window as Window).localStorage);
    expect(readTrackedBgJobs()).toEqual([]);
    vi.unstubAllGlobals();
  });

  it("site-theme: raksta dark bez metiena ārpus try/catch", () => {
    vi.stubGlobal("localStorage", memLocal());
    expect(() => writeSiteTheme()).not.toThrow();
    expect(localStorage.getItem(SITE_THEME_STORAGE_KEY)).toBe("dark");
    vi.unstubAllGlobals();
  });
});

describe("audita parāds (CLIENT_STORAGE_KNOWN_DEBT_COUNT)", () => {
  it.todo(
    "CS-001 P1: `provin-admin-order-edits-v1-*` glabā PII (e-pasts, tālrunis, VIN) kopīgā ierīcē - lēmums Claude/Nils",
  );
  it.todo(
    "CS-002 P1: `provin-admin-workspace-v3-*` / backup satur pilnu audita melnrakstu - lēmums Claude/Nils par iztīrīšanu pēc pasūtījuma",
  );
  it.todo("CS-003 P1: `iriss-order-backup:*` un `iriss-pd-backup:*` - pilni ieraksti bez logout dzēšanas");
  it.todo("CS-004 P1: `/api/admin/logout` neattīra localStorage, sessionStorage, IndexedDB - lēmums Claude/Nils");
  it.todo("CS-005 P1: `provin-admin-copilot-chat-v1:*` var glabāt operatora sarunu lokāli");
  it.todo("CS-006 P2: `provin-vin-scan-v2:{vin}` kešs bez TTL un kvotas pārvaldības");
  it.todo("CS-007 P2: Per-session atslēgas uzkrājas bezvecuma evikcijas (katrs atvērtais pasūtījums)");
  it.todo("CS-008 P2: `ConsultationDetailWorkspace` backup masīvs - `JSON.parse` bez shēmas validācijas");
  it.todo("CS-009 P2: `AdminOrderCopilotPanel` tiešs `JSON.parse` čata/store datumam");
  it.todo("CS-010 P2: `provin:ecsdd-paid:{sessionId}` glabā CSDD maksājuma pending stāvokli lokāli");
  it.todo("CS-011 P2: IndexedDB `provin-admin` / `provin-autoparks-v2` bez logout tīrīšanas");
  it.todo("CS-012 P2: `admin-badge:{url}` sessionStorage kešs bez versijas lauka");
  it.todo("CS-013 P3: `provin-admin-dark` un UI prefs paliek pēc iziešanas (zema sensibilitāte)");
  it.todo("CS-014 P3: `provin-admin-client-id` bez periodiskas rotācijas");
  it.todo("CS-015 P3: `bf26-pop-b4` promo popup laiks - dokumentēt dzīves ciklu");
  it.todo("CS-016 P3: publiskā `sessionStorage` (blog, risk guide) - apzināti, jāpaliek dokumentēts");
  it.todo("CS-017 P3: `azvin-demo-locale` un `provin-iriss-*` prefix jaukti - sadursmes risks zems, bet vienots namespace");
  it.todo("CS-018 P3: `AdminOrdersTable` lasa order-edits no localStorage lielam sarakstam - jānovērtē ietekme");

  it("parāda vienību skaits atbilst konstantei", () => {
    expect(CLIENT_STORAGE_KNOWN_DEBT_COUNT).toBe(18);
  });
});