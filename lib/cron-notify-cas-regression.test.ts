import { beforeEach, describe, expect, it, vi } from "vitest";
import type { UnpaidOrderRow } from "@/lib/admin-unpaid-orders-core";
import type { WaybillRequest } from "@/lib/iriss-waybill-requests";
import type { TerminiKalendars } from "@/lib/termini/kalendars";

vi.mock("server-only", () => ({}));

const store = vi.hoisted(() => ({
  byScope: new Map<string, Record<string, string>>(),
  onPush: null as null | (() => void),
  unpaidRows: [] as UnpaidOrderRow[],
  waybills: [] as WaybillRequest[],
}));

vi.mock("@/lib/cron-notify-dedupe-store", () => ({
  isCronNotifyStoreDurable: () => true,
  readCronNotifyEntries: vi.fn(async (scope: string) => ({ ...(store.byScope.get(scope) ?? {}) })),
  updateCronNotifyEntries: vi.fn(
    async (scope: string, mutate: (cur: Record<string, string>) => Record<string, string>) => {
      const current = { ...(store.byScope.get(scope) ?? {}) };
      store.byScope.set(scope, { ...mutate(current) });
      return true;
    },
  ),
  writeCronNotifyEntries: vi.fn(async () => {
    throw new Error("writeCronNotifyEntries nedrīkst tikt izsaukts CAS izsaucējos");
  }),
}));

vi.mock("@/lib/admin-push", () => ({
  sendAdminPush: vi.fn(async () => {
    store.onPush?.();
    return { sent: 1, removed: 0 };
  }),
}));

vi.mock("@/lib/admin-unpaid-orders", () => ({
  listUnpaidAdminOrders: vi.fn(async () => ({ rows: store.unpaidRows, stripeError: null })),
}));

vi.mock("@/lib/iriss-waybill-requests-store", () => ({
  readWaybillRequestsDoc: vi.fn(async () => ({ requests: store.waybills })),
}));

vi.mock("@/lib/iriss-aivars-wake", () => ({
  wakeAivars: vi.fn(async () => ({ ok: true as const })),
}));

import { runUnpaidOrdersAdminReminder } from "@/lib/admin-unpaid-remind-cron";
import { runWaybillReminders } from "@/lib/iriss-waybill-reminders";
import { runTerminiReminders } from "@/lib/termini/run";

const NOW = Date.parse("2026-12-04T08:00:00.000Z");

describe("cron-notify CAS izsaucēji saglabā paralēlos ierakstus (CC-009 / P1-4)", () => {
  beforeEach(() => {
    store.byScope.clear();
    store.onPush = null;
    store.unpaidRows = [];
    store.waybills = [];
  });

  it("runUnpaidOrdersAdminReminder saglabā ierakstu, ko paralēls izpildītājs pievienoja push laikā", async () => {
    store.unpaidRows = [
      {
        sessionId: "cs_unpaid_1",
        aliasSessionIds: [],
        email: "user@example.com",
        vin: "ZZ999-9",
        created: Math.floor((NOW - 30 * 3600_000) / 1000),
        amountTotal: 3999,
        currency: "EUR",
        status: "expired",
        paymentStatus: "unpaid",
        checkoutLine: "audit",
        productName: "Audits",
        ageHours: 30,
        attemptCount: 1,
        hasValidEmail: true,
        remindedAt: null,
        hidden: false,
        paymentPublicUrl: null,
        remindable: true,
      },
    ];
    store.onPush = () => {
      store.byScope.set("unpaid-orders", {
        ...(store.byScope.get("unpaid-orders") ?? {}),
        cs_concurrent: new Date(NOW).toISOString(),
      });
    };

    const res = await runUnpaidOrdersAdminReminder(NOW);
    expect(res.ok).toBe(true);
    const saved = store.byScope.get("unpaid-orders") ?? {};
    expect(saved.cs_concurrent).toBeDefined();
    expect(saved.cs_unpaid_1).toBeDefined();
  });

  it("runWaybillReminders saglabā paralēli pievienotu atslēgu pavadzīmju atgādinājumu krātuvē", async () => {
    store.waybills = [
      {
        id: "wbr_1",
        createdBy: "u1",
        createdByName: "",
        createdAt: "2026-12-03T07:00:00.000Z",
        updatedAt: "2026-12-03T07:00:00.000Z",
        vehicle: { brandModel: "Test Car", vin: "", plate: "ZZ999-9", orderId: "" },
        routeFrom: "",
        routeTo: "",
        validDays: 2,
        validHours: 48,
        validFrom: "2026-12-03T07:00:00.000Z",
        validUntil: "2026-12-05T07:00:00.000Z",
        noteUntrusted: "",
        status: "issued",
        waybillNo: "P1",
        pdfUrl: "",
        errorReason: "",
        lastReplyText: "",
        attempts: 1,
        pickedBy: "",
        pickedAt: "",
        plateBusyAtCreate: false,
        autoDisabled: false,
        tradeAct: false,
        representative: "",
        stage: "",
        stageAt: "",
        dropboxPath: "",
        dropboxError: "",
        dropboxAt: "",
      },
    ];
    store.onPush = () => {
      store.byScope.set("iriss-waybill-reminders", {
        ...(store.byScope.get("iriss-waybill-reminders") ?? {}),
        "soon:wbr_concurrent": new Date(NOW).toISOString(),
      });
    };

    const res = await runWaybillReminders(NOW);
    expect(res.ok).toBe(true);
    const saved = store.byScope.get("iriss-waybill-reminders") ?? {};
    expect(saved["soon:wbr_concurrent"]).toBeDefined();
    expect(saved["soon:wbr_1"]).toBeDefined();
  });

  it("runTerminiReminders saglabā paralēli pievienotu atslēgu termiņu krātuvē", async () => {
    const cal: TerminiKalendars = {
      once: [
        {
          id: "t_test_1",
          kind: "cits",
          date: "2026-12-05",
          title: "Testa termiņš",
        },
      ],
    };
    store.onPush = () => {
      store.byScope.set("termini", {
        ...(store.byScope.get("termini") ?? {}),
        "t_concurrent:2026-12-05:1": new Date(NOW).toISOString(),
      });
    };

    const res = await runTerminiReminders(NOW, cal);
    expect(res.ok).toBe(true);
    expect(res.sent).toBe(1);
    const saved = store.byScope.get("termini") ?? {};
    expect(saved["t_concurrent:2026-12-05:1"]).toBeDefined();
    expect(saved["t_test_1:2026-12-05:1"]).toBeDefined();
  });
});
