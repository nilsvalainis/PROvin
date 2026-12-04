/**
 * AUDITS: klienta tīkla noturība - reģresa testi + atlikušais parāds (it.todo).
 * Detalizēts inventārs: docs/audits/client-network-resilience.md
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import { companyVerifyLoadError, isCompanyVerifyAbortError } from "@/lib/b2b-company-verify-client";
import { enqueueWorkspacePersist, clearAllWorkspacePersistQueues } from "@/lib/admin-workspace-persist-queue";
import { WORKSPACE_SAVE_FAILED_LABEL, isWorkspacePersistHardFailure } from "@/lib/admin-workspace-persist-client";
import {
  clearIrissLocalBackup,
  irissSameJson,
  readIrissLocalBackup,
  writeIrissLocalBackup,
} from "@/lib/iriss-order-save-status";
import { followStripeCheckoutUrl } from "@/lib/meta-pixel";
import {
  CLIENT_FETCH_DEFAULT_TIMEOUT_MS,
  clientFetchTransportFailed,
  clientFetchWithTimeout,
} from "@/lib/client-fetch-timeout";
/** Jāsaskan ar it.todo skaitu šajā failā (CI reģistrs par zināmo parādu). */
export const CLIENT_NET_KNOWN_DEBT_COUNT = 4;

describe("CLIENT_NET_KNOWN_DEBT_COUNT", () => {
  it("matches the number of it.todo debt markers in this file", () => {
    const path = fileURLToPath(import.meta.url);
    const source = readFileSync(path, "utf8");
    const todoCount = (source.match(/\bit\.todo\(/g) ?? []).length;
    expect(todoCount).toBe(CLIENT_NET_KNOWN_DEBT_COUNT);
  });
});

describe("clientFetchWithTimeout (kopīgais palīgs)", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("defaults timeout to 20 seconds", () => {
    expect(CLIENT_FETCH_DEFAULT_TIMEOUT_MS).toBe(20_000);
  });

  it("times out when fetch never settles", async () => {
    vi.useFakeTimers();
    const hang = new Promise<Response>(() => undefined);
    const promise = clientFetchWithTimeout("/api/example", {
      fetchImpl: () => hang,
      timeoutMs: 50,
    });
    await vi.advanceTimersByTimeAsync(60);
    expect(await promise).toEqual({ ok: false, kind: "timeout" });
  });

  it("surfaces HTTP status on completed response", async () => {
    const result = await clientFetchWithTimeout("/api/example", {
      fetchImpl: async () => new Response("x", { status: 503 }),
    });
    expect(result.ok).toBe(true);
    if (result.ok) expect(clientFetchTransportFailed(result)).toBe(true);
  });
});

describe("followStripeCheckoutUrl (checkout redirect)", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns false without url and does not touch location", () => {
    vi.stubGlobal("window", { location: { href: "" } });
    expect(followStripeCheckoutUrl({})).toBe(false);
  });

  it("assigns window.location.href when url is present", () => {
    const location = { href: "" };
    vi.stubGlobal("window", { location });
    expect(followStripeCheckoutUrl({ url: "https://checkout.stripe.test/cs_test_example" })).toBe(true);
    expect(location.href).toBe("https://checkout.stripe.test/cs_test_example");
  });
});

describe("isCompanyVerifyAbortError", () => {
  it("maps abort to Latvian user copy via companyVerifyLoadError", () => {
    const err = Object.assign(new Error("timeout"), { name: "TimeoutError" });
    expect(companyVerifyLoadError(err)).toBe("Pārbaudes pieprasījums noildza. Mēģini vēlreiz.");
    expect(isCompanyVerifyAbortError(err)).toBe(true);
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
  it.todo("OrderForm sessionStorage melnraksts (VIN, e-pasts, tālrunis) - lēmums Claude/Nils par personas datu risku");
  it.todo("void fetch adminā (badge/cargo-plan u.c.): vai rādīt offline - lēmums Claude/Nils");
  it.todo("IrissPasutijumsEditor / OrderRoom: atlikušie fetch bez termiņa");
  it.todo("ProvinPricingHero /api/checkout/test-pricing: timeout kā publiskajam checkout");
});