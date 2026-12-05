/**
 * AUDITS 1. solis: esošās alerting / kļūdu visibility uzvedība (bez tīkla).
 * Trūkumi: it.todo + ALERTING_KNOWN_DEBT_COUNT jāsaskan ar docs/audits/alerting.md.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { buildMorningSummary } from "@/lib/admin-morning-summary";
import {
  authorizeMorningSummaryCron,
  buildMorningSummaryEmailText,
  isMorningSummarySendSlot,
} from "@/lib/admin-morning-summary-email";
import {
  authorizeCostSnapshotCron,
  isCostSnapshotRefreshSlot,
} from "@/lib/admin-costs-refresh";
import {
  collectCostAlerts,
  costAlertBannerText,
  costAlertLevel,
  costUsagePercent,
  type CostSourceView,
} from "@/lib/admin-costs";
import { autoIngestChipForPart } from "@/lib/admin-auto-ingest";
import { sourcesFailingInARow, type SourceHealthDoc } from "@/lib/source-health";
import { getAdminOrderNotifyEmail } from "@/lib/notify";
import { runUnpaidOrdersAdminReminder } from "@/lib/admin-unpaid-remind-cron";

const stripeClaims = new Map<string, "claimed" | "done">();

vi.mock("@/lib/stripe-webhook-dedupe-store", () => ({
  tryBeginStripeEvent: async (key: string) => {
    if (stripeClaims.has(key)) return false;
    stripeClaims.set(key, "claimed");
    return true;
  },
  releaseStripeEvent: async (key: string) => {
    if (stripeClaims.get(key) !== "done") stripeClaims.delete(key);
  },
  completeStripeEvent: async (key: string) => {
    stripeClaims.set(key, "done");
  },
}));

import { runStripeFulfillmentStepOnce } from "@/lib/stripe-webhook-step";

/** Jāatjaunina, ja pievieno vai noņem it.todo par zināmo parādu. */
export const ALERTING_KNOWN_DEBT_COUNT = 4;

function costRow(id: string, usd: number, limitUsd: number | null): CostSourceView {
  return {
    id: id as CostSourceView["id"],
    group: "api",
    label: id,
    subtitle: "",
    usd,
    units: 0,
    percent: 0,
    limitUsd,
    limitUnits: null,
    remainingUsd: null,
    remainingUnits: null,
    hard: false,
    sourceOfLimit: "account",
    freshness: "live",
    badge: "live",
    updatedAt: null,
    googleQuota: false,
    perRunUsd: null,
    editable: false,
    liveApi: "none",
  };
}

describe("alerting audit: izmaksu sliekšņi", () => {
  it("costAlertLevel atdala 80 % un 100 % no zemākā", () => {
    expect(costAlertLevel(79.9)).toBeNull();
    expect(costAlertLevel(80)).toBe(80);
    expect(costAlertLevel(100)).toBe(100);
    expect(costUsagePercent(3.6, 4.5)).toBeCloseTo(80, 5);
  });

  it("collectCostAlerts apkopo avotus virs sliekšņa", () => {
    const alerts = collectCostAlerts([costRow("apify", 3.6, 4.5), costRow("gemini", 1, 10)]);
    expect(alerts.map((a) => a.source)).toEqual(["apify"]);
    expect(alerts[0]?.level).toBe(80);
  });

  it("costAlertBannerText piemin rīta kopsavilkumu 80/100 gadījumā", () => {
    const alerts = collectCostAlerts([costRow("apify", 3.6, 4.5)]);
    expect(costAlertBannerText(alerts)).toMatch(/80 %/);
    expect(costAlertBannerText(alerts)).toMatch(/rīta kopsavilkumā/i);
  });
});

describe("alerting audit: rīta kopsavilkums", () => {
  const NOW = Date.parse("2026-12-04T06:00:00.000Z"); // 08:00 Europe/Riga (EET)

  it("isMorningSummarySendSlot ir tikai Rīgas 08:00", () => {
    expect(isMorningSummarySendSlot(NOW)).toBe(true);
    expect(isMorningSummarySendSlot(NOW + 3_600_000)).toBe(false);
  });

  it("authorizeMorningSummaryCron prasa Bearer CRON_SECRET", () => {
    expect(authorizeMorningSummaryCron(null, "secret")).toEqual({
      ok: false,
      status: 401,
      error: "missing_authorization",
    });
    expect(authorizeMorningSummaryCron("Bearer wrong", "secret")).toEqual({
      ok: false,
      status: 403,
      error: "forbidden",
    });
    expect(authorizeMorningSummaryCron("Bearer secret", "secret")).toEqual({ ok: true });
  });

  it("buildMorningSummaryEmailText iekļauj avotu streak un izmaksas", () => {
    const base = buildMorningSummary([], [], NOW);
    const summary = {
      ...base,
      failingSources: [{ id: "autodna", streak: 3, msg: "relay_timeout" }],
      costAlerts: collectCostAlerts([costRow("anthropic", 32, 40)]),
    };
    const text = buildMorningSummaryEmailText(summary, { pageUrl: "https://www.provin.lv/admin/kopsavilkums", nowMs: NOW });
    expect(text).toMatch(/autodna: 3 reizes pēc kārtas/);
    expect(text).toMatch(/Izmaksas/);
    expect(text).toMatch(/Anthropic/);
  });

  it("buildMorningSummaryEmailText iekļauj operācijas kļūdas", () => {
    const base = buildMorningSummary([], [], NOW);
    const text = buildMorningSummaryEmailText(
      { ...base, operationalAlertLines: ["Cron (failed): cron/izmaksas-snapshots · cron/izmaksas-snapshots"] },
      { pageUrl: "https://www.provin.lv/admin/kopsavilkums", nowMs: NOW },
    );
    expect(text).toMatch(/Operācijas kļūdas \(24 h\)/);
    expect(text).toMatch(/Cron/);
  });
});

describe("alerting audit: izmaksu snapshot cron", () => {
  it("isCostSnapshotRefreshSlot un auth atbilst rīta snapshot plānam", () => {
    const sixRiga = Date.parse("2026-12-04T04:00:00.000Z");
    expect(isCostSnapshotRefreshSlot(sixRiga)).toBe(true);
    expect(authorizeCostSnapshotCron("Bearer x", "x")).toEqual({ ok: true });
  });
});

describe("alerting audit: avotu veselība", () => {
  it("sourcesFailingInARow prasa noklusējuma 3 secīgas kļūdas", () => {
    const doc: SourceHealthDoc = {
      sources: {
        carvertical: {
          lastOkAt: null,
          lastErrAt: "2026-12-04T00:00:00.000Z",
          okCount: 0,
          errCount: 3,
          failStreak: 3,
          errors: [{ at: "2026-12-04T00:00:00.000Z", msg: "login" }],
        },
      },
    };
    const rows = sourcesFailingInARow(doc, 3);
    expect(rows).toEqual([{ id: "carvertical", streak: 3, msg: "login" }]);
  });
});

describe("alerting audit: admin pasūtījuma UI signāli", () => {
  it("autoIngestChipForPart rāda kļūdu operatoram", () => {
    expect(autoIngestChipForPart("error")).toMatchObject({ tone: "failed", label: "kļūda" });
  });
});

describe("alerting audit: admin e-pasta adrese", () => {
  const env = { ...process.env };

  afterEach(() => {
    process.env = { ...env };
  });

  it("getAdminOrderNotifyEmail izmanto ADMIN_NOTIFY_EMAIL vai SMTP_USER", () => {
    process.env.ADMIN_NOTIFY_EMAIL = "admin@example.com";
    expect(getAdminOrderNotifyEmail()).toBe("admin@example.com");
    delete process.env.ADMIN_NOTIFY_EMAIL;
    process.env.SMTP_USER = "ops@example.com";
    expect(getAdminOrderNotifyEmail()).toBe("ops@example.com");
    process.env.SMTP_USER = "not-an-email";
    expect(getAdminOrderNotifyEmail()).toBeNull();
  });
});

describe("alerting audit: Stripe fulfillment soļi", () => {
  beforeEach(() => stripeClaims.clear());

  it("runStripeFulfillmentStepOnce atbrīvo soli pēc kļūmes atkārtojumam", async () => {
    const fail = vi.fn(async () => {
      throw new Error("smtp_down");
    });
    await expect(runStripeFulfillmentStepOnce("customer-email", "cs_test_zz999", fail)).rejects.toThrow("smtp_down");
    const ok = vi.fn(async () => {});
    expect(await runStripeFulfillmentStepOnce("customer-email", "cs_test_zz999", ok)).toBe("ran");
    expect(ok).toHaveBeenCalledTimes(1);
  });
});

vi.mock("@/lib/admin-unpaid-orders", () => ({
  listUnpaidAdminOrders: vi.fn(),
}));

describe("alerting audit: neapmaksātie cron", () => {
  it("runUnpaidOrdersAdminReminder apstājas, ja Stripe saraksts neizdodas", async () => {
    const { listUnpaidAdminOrders } = await import("@/lib/admin-unpaid-orders");
    vi.mocked(listUnpaidAdminOrders).mockResolvedValue({
      rows: [],
      stripeError: "Neizdevās ielādēt",
    });
    const r = await runUnpaidOrdersAdminReminder();
    expect(r.skipped).toBe("stripe_error");
    expect(r.pushSent).toBe(0);
  });
});

describe("alerting known debt (nav implementēts)", () => {
  it.todo("lēmums Claude/Nils: ārējs kļūdu uzraudzības serviss (piem. Sentry/APM)");
  it.todo("izmaksu 80%/100% tūlītējs push, ne tikai rīta e-pasts un /admin/izmaksas");
  it.todo("Stripe webhook admin Telegram/e-pasta kļūma redzama admin pasūtījumā, ne tikai Vercel logos");
  it.todo("klienta skaidrs stāvoklis pēc apmaksas, kamēr ielāde/atgriešanās vēl nav pabeigta");
});

describe("alerting audit: health", () => {
  it("ORDER_ADMIN_NOTE_INVOICE_PERSIST_FAILED teksts admin čipam", async () => {
    const { ORDER_ADMIN_NOTE_INVOICE_PERSIST_FAILED } = await import("@/lib/order-admin-note-set");
    expect(ORDER_ADMIN_NOTE_INVOICE_PERSIST_FAILED).toBe("Rēķina saglabāšana neizdevās");
  });
});