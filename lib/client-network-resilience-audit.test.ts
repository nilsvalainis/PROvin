/**
 * AUDITS (1. solis): klienta tīkla noturība - reģresa testi esošajiem palīgiem + it.todo par produkta parādu.
 * Detalizēts inventārs: docs/audits/client-network-resilience.md
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  companyVerifyLoadError,
  isCompanyVerifyAbortError,
  requestCompanyVerify,
} from "@/lib/b2b-company-verify-client";
import { enqueueWorkspacePersist, clearAllWorkspacePersistQueues } from "@/lib/admin-workspace-persist-queue";
import { WORKSPACE_SAVE_FAILED_LABEL, isWorkspacePersistHardFailure } from "@/lib/admin-workspace-persist-client";
import {
  clearIrissLocalBackup,
  irissSameJson,
  readIrissLocalBackup,
  writeIrissLocalBackup,
} from "@/lib/iriss-order-save-status";
import { followStripeCheckoutUrl } from "@/lib/meta-pixel";

/** Jāsaskan ar it.todo skaitu šajā failā (CI reģistrs par zināmo parādu). */
export const CLIENT_NET_KNOWN_DEBT_COUNT = 10;

describe("CLIENT_NET_KNOWN_DEBT_COUNT", () => {
  it("matches the number of it.todo debt markers in this file", () => {
    const path = fileURLToPath(import.meta.url);
    const source = readFileSync(path, "utf8");
    const todoCount = (source.match(/\bit\.todo\(/g) ?? []).length;
    expect(todoCount).toBe(CLIENT_NET_KNOWN_DEBT_COUNT);
  });
});

describe("followStripeCheckoutUrl (checkout redirect)", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns false without url and does not touch location", () => {
    const href = vi.fn();
    vi.stubGlobal("window", { location: { href: "" } });
    expect(followStripeCheckoutUrl({})).toBe(false);
    expect(href).not.toHaveBeenCalled();
  });

  it("assigns window.location.href when url is present", () => {
    const location = { href: "" };
    vi.stubGlobal("window", { location });
    expect(followStripeCheckoutUrl({ url: "https://checkout.stripe.test/cs_test_example" })).toBe(true);
    expect(location.href).toBe("https://checkout.stripe.test/cs_test_example");
  });
});

describe("isCompanyVerifyAbortError", () => {
  it("detects AbortError, TimeoutError and timeout message", () => {
    const abort = new DOMException("aborted", "AbortError");
    const timeout = Object.assign(new Error("timeout"), { name: "TimeoutError" });
    expect(isCompanyVerifyAbortError(abort)).toBe(true);
    expect(isCompanyVerifyAbortError(timeout)).toBe(true);
    expect(isCompanyVerifyAbortError(new Error("Pieprasījums noildza"))).toBe(true);
    expect(isCompanyVerifyAbortError(new TypeError("Failed to fetch"))).toBe(false);
  });

  it("maps abort to Latvian user copy via companyVerifyLoadError", () => {
    const err = Object.assign(new Error("timeout"), { name: "TimeoutError" });
    expect(companyVerifyLoadError(err)).toBe("Pārbaudes pieprasījums noildza. Mēģini vēlreiz.");
  });
});

describe("requestCompanyVerify timeout (fake timers)", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("resolves with timeout error when fetch never settles", async () => {
    vi.useFakeTimers();
    const hang = new Promise<Response>(() => undefined);
    const promise = requestCompanyVerify({
      kind: "partner",
      id: "ptr_test",
      timeoutMs: 50,
      fetchImpl: () => hang,
    });
    await vi.advanceTimersByTimeAsync(60);
    const result = await promise;
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain("noildza");
  });
});

describe("workspace persist hard failure label", () => {
  it("treats store_not_durable as hard failure for operator banner", () => {
    expect(isWorkspacePersistHardFailure("store_not_durable")).toBe(true);
    expect(WORKSPACE_SAVE_FAILED_LABEL).toBe("Nav saglabāts!");
  });
});

describe("enqueueWorkspacePersist", () => {
  afterEach(() => {
    clearAllWorkspacePersistQueues();
  });

  it("runs jobs for the same sessionId strictly in order", async () => {
    const order: number[] = [];
    const a = enqueueWorkspacePersist("sess-audit", async () => {
      await new Promise((r) => setTimeout(r, 5));
      order.push(1);
      return { ok: true, workspaceSavedAt: "", generation: 1, durable: true, storageBackend: "t", workspaceRevision: 1, workspaceChecksum: "c" };
    });
    const b = enqueueWorkspacePersist("sess-audit", async () => {
      order.push(2);
      return { ok: true, workspaceSavedAt: "", generation: 2, durable: true, storageBackend: "t", workspaceRevision: 2, workspaceChecksum: "c2" };
    });
    await Promise.all([a, b]);
    expect(order).toEqual([1, 2]);
  });
});

describe("IRISS local backup (form survive refresh)", () => {
  it("round-trips draft data in memory storage", () => {
    const storage = new Map<string, string>();
    const kv = {
      getItem: (k: string) => storage.get(k) ?? null,
      setItem: (k: string, v: string) => {
        storage.set(k, v);
      },
      removeItem: (k: string) => {
        storage.delete(k);
      },
    };
    const key = "pd-backup-test";
    const draft = { vin: "ZZ9999ZZZZZ99999", note: "tests @example.com" };
    writeIrissLocalBackup(kv, key, draft, new Date("2026-12-04T10:00:00Z"));
    const back = readIrissLocalBackup<typeof draft>(kv, key, new Date("2026-12-04T10:05:00Z"));
    expect(back?.data).toEqual(draft);
    expect(irissSameJson(back?.data, draft)).toBe(true);
    clearIrissLocalBackup(kv, key);
    expect(readIrissLocalBackup(kv, key, new Date("2026-12-04T10:05:00Z"))).toBeNull();
  });
});

describe("product debt (components) - tracked via it.todo", () => {
  it.todo("OrderForm /api/checkout un operator-order: kopīgs fetch ar timeout un AbortController unmount");
  it.todo("OrderForm: sessionStorage melnraksts VIN/e-pasts/tālrunis pirms Stripe (atjaunināšana)");
  it.todo("Publiskie checkout (ProvinSelectSection, business-link, client-link, B2B pack/topup): timeout + vienota kļūda");
  it.todo("OrderUpsellPayButton: karājošs /api/checkout/upsell atbrīvo busy pēc timeout");
  it.todo("admin-workspace-persist-client PATCH/GET: timeout un signal uz navigāciju prom");
  it.todo("IrissPasutijumsEditor un OrderRoom: ilgi fetch bez termiņa mobilajā tīklā");
  it.todo("IrissLogistikaClient / CargoPlan: masveida fetch bez kopīga timeout slāņa");
  it.todo("AutoparksV2 Iegade/Serviss: .catch(null) bez lietotāja atkārtot pogas");
  it.todo("void fetch adminā (badge/cargo-plan): vai kļūdas jārāda operatoram - lēmums Claude/Nils");
  it.todo("Kopīgs lib/client-fetch.ts (timeout, lv kļūda, retry) admin + publiskajai lapai - lēmums Claude/Nils");
});