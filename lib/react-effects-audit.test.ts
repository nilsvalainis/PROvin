/**
 * React efektu higiēnas audits (1. solis): reģistrē zināmo tehnisko parādu skaitu
 * un verificē esošos palīgfunkcijus. Katram parādam - `it.todo` līdz produkta labojumam.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { watchProvinUserscript } from "@/lib/provin-userscript-presence";
import { acquireAdminScrollLock, adminScrollLockDepth, setAdminScrollLockEnvForTests, type AdminScrollLockTarget } from "@/lib/admin-scroll-lock";
import { ORDER_PRESENCE_HEARTBEAT_MS } from "@/components/admin/useOrderPresence";
import { nextLiveElement } from "@/lib/use-live-element-by-id";
import { openGeneratedHtmlDocument } from "@/lib/admin-open-window";

/** Jāsaskan ar `REACT_EFFECTS_DEBT_IDS` un `it.todo("RE-…")` skaitu šajā failā. */
export const REACT_EFFECTS_KNOWN_DEBT_COUNT = 20;

const REACT_EFFECTS_DEBT_IDS = [
  "RE-001",
  "RE-002",
  "RE-003",
  "RE-004",
  "RE-005",
  "RE-006",
  "RE-007",
  "RE-008",
  "RE-009",
  "RE-010",
  "RE-011",
  "RE-012",
  "RE-013",
  "RE-014",
  "RE-015",
  "RE-016",
  "RE-017",
  "RE-018",
  "RE-019",
  "RE-020",
] as const;

function scrollTarget(scrollTop = 0): AdminScrollLockTarget & { classes: Set<string> } {
  const classes = new Set<string>();
  return {
    classes,
    scrollTop,
    classList: {
      add(token: string) {
        classes.add(token);
      },
      remove(token: string) {
        classes.delete(token);
      },
    },
  };
}

afterEach(() => {
  setAdminScrollLockEnvForTests(null);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("react-effects audit: esošie palīgi", () => {
  it("REACT_EFFECTS_KNOWN_DEBT_COUNT atbilst REACT_EFFECTS_DEBT_IDS", () => {
    expect(REACT_EFFECTS_DEBT_IDS.length).toBe(REACT_EFFECTS_KNOWN_DEBT_COUNT);
  });

  it("nextLiveElement atgriež jaunu mezglu, kad vecais ir atvienots", () => {
    const fresh = { isConnected: true };
    const stale = { isConnected: false };
    expect(nextLiveElement(stale, () => fresh)).toBe(fresh);
  });

  it("useOrderPresence heartbeat intervāls ir 20 s", () => {
    expect(ORDER_PRESENCE_HEARTBEAT_MS).toBe(20_000);
  });

  it("acquireAdminScrollLock atbrīvo klasi tikai pēc pēdējā release", () => {
    const html = scrollTarget();
    setAdminScrollLockEnvForTests({ html, mainScroll: null });
    const a = acquireAdminScrollLock();
    const b = acquireAdminScrollLock();
    expect(adminScrollLockDepth()).toBe(2);
    a();
    expect(adminScrollLockDepth()).toBe(1);
    b();
    expect(adminScrollLockDepth()).toBe(0);
  });

  it("watchProvinUserscript cleanup izsauc clearInterval", () => {
    let intervalId = 0;
    const cleared: number[] = [];
    class FakeMutationObserver {
      observe() {}
      disconnect() {}
    }
    vi.stubGlobal("MutationObserver", FakeMutationObserver);
    vi.stubGlobal("window", {
      setInterval() {
        intervalId = 42;
        return intervalId;
      },
      clearInterval(id: number) {
        cleared.push(id);
      },
      setTimeout(fn: () => void) {
        fn();
        return 1;
      },
      clearTimeout() {},
    });
    vi.stubGlobal("document", {
      documentElement: {
        getAttribute: () => null,
        setAttribute: () => undefined,
        removeAttribute: () => undefined,
      },
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => true,
    });
    const stop = watchProvinUserscript(() => undefined, () => undefined, 5);
    expect(intervalId).toBe(42);
    stop();
    expect(cleared).toContain(42);
  });

  it("openGeneratedHtmlDocument standalone ceļā izsauc revokeObjectURL uz lejupielādes blob", () => {
    const revoked: string[] = [];
    const popup = {
      closed: true,
      location: { href: "" },
      document: { open() {}, write() {}, close() {} },
      close() {},
    };
    vi.stubGlobal("window", {
      open: () => popup,
      setTimeout: (fn: () => void) => {
        fn();
        return 1;
      },
      matchMedia: () => ({ matches: false }),
      navigator: {},
    });
    vi.stubGlobal("URL", {
      createObjectURL: () => "blob:audit-test",
      revokeObjectURL: (u: string) => revoked.push(u),
    });
    vi.stubGlobal("document", {
      body: { appendChild: (el: { click: () => void }) => el },
      createElement: () => ({
        href: "",
        download: "",
        rel: "",
        click() {},
        remove() {},
      }),
    });
    openGeneratedHtmlDocument("<p>ZZ999-9</p>", "zz999-9.html");
    expect(revoked).toContain("blob:audit-test");
  });
});

describe("react-effects audit: zināmais parāds (RE-*)", () => {
  it.todo("RE-001 IrissOrderRoom.tsx:1080 - offer-links fetch ik 20 s bez visibility pauzes");
  it.todo("RE-002 AdminTraficomFiAutoPanel.tsx:86 - avota load ik 2-5 s bez visibility pauzes");
  it.todo("RE-003 AdminQuickEvalAutoPanel.tsx:60 - router.refresh ik 8 s bez visibility pauzes");
  it.todo("RE-004 AdminQuickEvalDetail.tsx:387 - router.refresh ik 4 s (pending) bez visibility pauzes");
  it.todo("RE-005 AdminCsddPaidReportButton.tsx:149,300,359 - vairāki fetch intervāli bez visibility pauzes");
  it.todo("RE-006 Admin avota paneļi (Autodna/Ecsdd/Ltab/CarVertical) - load ik 5-10 s bez visibility pauzes");
  it.todo("RE-007 useActiveBgJob.ts - sekojošs fetch bez visibility pauzes");
  it.todo("RE-008 AdminOrderVinScanCard.tsx:200 - tick ik 4 s bez visibility pauzes");
  it.todo("RE-009 AdminCarfaxSourceBlock.tsx:439 - refresh ik 60 s bez visibility pauzes");
  it.todo("RE-010 AutoparksV2Serviss.tsx:373 - onReload ik 4 s bez visibility pauzes");
  it.todo("RE-011 useDealerDataJobControls.ts:116 - client-marks fetch bez cancelled/unmount karoga");
  it.todo("RE-012 OrderDetailWorkspace.tsx:4157 - react-hooks/exhaustive-deps izslēgums (stale closure risks)");
  it.todo("RE-013 IrissPasutijumsEditor.tsx:827,930 - react-hooks/exhaustive-deps izslēgums autosaglabāšanā");
  it.todo("RE-014 IrissSludinajumiListClient.tsx - liels klienta state (pilns sludinājumu payloads)");
  it.todo("RE-015 OrderDetailWorkspace.tsx - portfolio Blob + blobUrl state/atmiņa lieliem pielikumiem");
  it.todo("RE-016 useLiveElementById.ts:38 - MutationObserver uz document.body subtree (smags observers)");
  it.todo("RE-017 PDF/priekšskatījumi - createObjectURL tikai ar delay revoke (ne uzreiz unmount)");
  it.todo("RE-018 lēmums Claude/Nils - vai pulksteņa setInterval (badgeNow/nowMs) jāpauzē paslēptā cilnē");
  it.todo("RE-019 lēmums Claude/Nils - IRISS/admin badge un offer-links polling biežums");
  it.todo("RE-020 lēmums Claude/Nils - useOrderPresence heartbeat 20 s vs mazāks slaids redzamā cilnē");
});