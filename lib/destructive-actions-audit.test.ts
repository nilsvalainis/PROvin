/**
 * AUDITS 1. solis: destruktīvo darbību uzvedība (mock storage), bez produkta koda izmaiņām.
 * Trūkumi reģistrēti ar it.todo; produkta izvēles - "lēmums Claude/Nils".
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { applyCopilotActions } from "@/lib/admin-copilot-apply";
import { createDefaultSourceBlocks } from "@/lib/admin-source-blocks";
import {
  COPILOT_DESTRUCTIVE_ACTION_TYPES,
  isDestructiveCopilotAction,
} from "@/lib/admin-copilot-types";
import { capBulkVinTokens } from "@/lib/b2b-partner-bulk-vin";
import { prepareBulkVinDebit } from "@/lib/b2b-partner-bulk-vin-debit";
import { emptyB2bCreditWallet, grantB2bCredits, rememberB2bDebitKey } from "@/lib/b2b-partner-credits";
import {
  isIrissRecordDeleted,
  markIrissRecordDeleted,
  restoreIrissRecord,
} from "@/lib/iriss-pasutijumi-audit-fields";
import { emptyIrissPasutijums } from "@/lib/iriss-pasutijumi-types";
import { irissPdViewerCanDelete, irissPdViewerFromActor } from "@/lib/iriss-piedavajumi-staff";

vi.mock("server-only", () => ({}));

/** Sinhronizēt ar `DESTRUCTIVE_KNOWN_DEBT_IDS` garumu. */
export const DESTRUCTIVE_KNOWN_DEBT_IDS = [
  "blog-adspend-delete-nav-audita",
  "logistics-cabinet-access-delete-nav-audita",
] as const;

export const DESTRUCTIVE_KNOWN_DEBT_COUNT = DESTRUCTIVE_KNOWN_DEBT_IDS.length;

for (const debtId of DESTRUCTIVE_KNOWN_DEBT_IDS) {
  it.todo(`trūkums: ${debtId}`);
}

it.todo("lēmums Claude/Nils: b2b-bulk-viens-apstiprinājums-vs-otrs-modālis");
it.todo("lēmums Claude/Nils: partner-delete-vs-tikai-disabled-arhivs");

describe("destructive audit registry", () => {
  it("DESTRUCTIVE_KNOWN_DEBT_COUNT atbilst trūkumu sarakstam", () => {
    expect(DESTRUCTIVE_KNOWN_DEBT_COUNT).toBe(DESTRUCTIVE_KNOWN_DEBT_IDS.length);
    expect(DESTRUCTIVE_KNOWN_DEBT_COUNT).toBe(2);
  });
});

describe("Copilot destruktīvās darbības", () => {
  it("visi COPILOT_DESTRUCTIVE_ACTION_TYPES ir atpazīstami", () => {
    for (const type of COPILOT_DESTRUCTIVE_ACTION_TYPES) {
      expect(isDestructiveCopilotAction({ type })).toBe(true);
    }
    expect(isDestructiveCopilotAction({ type: "upsert_incident" })).toBe(false);
  });

  function autodnaWithMileageRow() {
    return applyCopilotActions(createDefaultSourceBlocks(), [
      {
        type: "upsert_mileage",
        source: "autodna",
        date: "10.03.2021",
        odometer: "120000",
        country: "Vācija",
        confidence: "high",
      },
    ]).sourceBlocks;
  }

  it("bez allowDestructive dzēšana tiek atlikta ar needs_confirm", () => {
    const blocks = autodnaWithMileageRow();
    const result = applyCopilotActions(
      blocks,
      [
        {
          type: "delete_mileage",
          source: "autodna",
          date: "10.03.2021",
          odometer: "120000",
          confidence: "high",
        },
      ],
      { onlyAuto: false },
    );
    expect(result.applied).toHaveLength(0);
    expect(result.skipped[0]?.reason).toBe("needs_confirm");
    expect(result.sourceBlocks.autodna.serviceHistory.some((r) => r.odometer === "120000")).toBe(true);
  });

  it("ar allowDestructive nobraukuma rindu noņem", () => {
    const blocks = autodnaWithMileageRow();
    const result = applyCopilotActions(
      blocks,
      [
        {
          type: "delete_mileage",
          source: "autodna",
          date: "10.03.2021",
          odometer: "120000",
          confidence: "high",
        },
      ],
      { allowDestructive: true },
    );
    expect(result.applied).toHaveLength(1);
    expect(result.sourceBlocks.autodna.serviceHistory.some((r) => r.odometer === "120000")).toBe(false);
  });
});

describe("IRISS pasūtījumu soft-delete", () => {
  it("deletedAt ļauj atjaunot bez lauku zuduma", () => {
    const base = { ...emptyIrissPasutijums("ZZ999-9", "2026-12-04T10:00:00.000Z"), brandModel: "VW Golf" };
    const gone = markIrissRecordDeleted(base, "2026-12-04T11:00:00.000Z");
    expect(isIrissRecordDeleted(gone)).toBe(true);
    const back = restoreIrissRecord(gone);
    expect(isIrissRecordDeleted(back)).toBe(false);
    expect(back.brandModel).toBe("VW Golf");
  });
});

describe("IRISS PD dzēšanas tiesības (servera loģika)", () => {
  const toms = irissPdViewerFromActor({
    kind: "staff",
    user: { id: "usr_toms", name: "Toms", sections: ["pasutijumi"] },
  });
  const admin = irissPdViewerFromActor({ kind: "admin", name: "Admin" });
  const rec = (extra: Record<string, unknown> = {}) => ({
    createdById: "usr_toms",
    status: "draft" as const,
    ...extra,
  });

  it("autors var dzēst draft; apstiprinātu - tikai admins", () => {
    expect(irissPdViewerCanDelete(rec(), toms)).toBe(true);
    expect(irissPdViewerCanDelete(rec({ status: "approved" }), toms)).toBe(false);
    expect(irissPdViewerCanDelete(rec({ status: "approved" }), admin)).toBe(true);
  });
});

describe("B2B masveida debets", () => {
  const NOW = Date.parse("2026-12-04T09:00:00.000Z");
  const VIN = "ZZ999ZZZZZZ999999";

  it("bulkKey atkārtojums nedebētē vēlreiz", () => {
    const now = new Date(NOW);
    let wallet = grantB2bCredits(emptyB2bCreditWallet(), "business", 5, now);
    wallet = rememberB2bDebitKey(wallet, "bulk_demo_01");
    const prep = prepareBulkVinDebit({
      wallet,
      plan: "business",
      items: [{ vin: VIN, auditPurpose: "client", listingUrl: "", reorder: false }],
      already: new Map(),
      nowMs: NOW,
      bulkKey: "bulk_demo_01",
    });
    expect(prep).toEqual({ ok: true, replay: true });
  });

  it("VIN skaits ir ierobežots pirms API", () => {
    const tokens = Array.from({ length: 25 }, (_, i) => `VIN${i}`);
    const capped = capBulkVinTokens(tokens);
    expect(capped.truncated).toBe(true);
    expect(capped.tokens.length).toBeLessThanOrEqual(20);
  });
});

type ListingsResetView = { summary: { runId: string }; vehicles: { id: string }[] };

const listingsState = vi.hoisted(() => {
  const state = {
    adminOnly: true,
    view: { summary: { runId: "run_zz999" }, vehicles: [{ id: "v1" }] } as ListingsResetView | null,
    saved: null as ListingsResetView | null,
  };
  return state;
});

vi.mock("@/lib/staff-auth", () => ({
  requireAdminOnlyApi: async () =>
    listingsState.adminOnly
      ? { ok: true as const, actor: { name: "admin.test@example.com" } }
      : {
          ok: false as const,
          response: new Response(JSON.stringify({ error: "forbidden" }), { status: 403 }),
        },
}));

vi.mock("@/lib/iriss-listings-aggregate-store", () => ({
  readIrissListingsLatestView: async () => listingsState.view,
  saveIrissListingsLatestView: async (v: ListingsResetView) => {
    listingsState.saved = v;
    return { ok: true as const };
  },
}));

describe("IRISS sludinājumu saraksta notīrīšana (API)", () => {
  beforeEach(() => {
    listingsState.adminOnly = true;
    listingsState.view = { summary: { runId: "run_zz999" }, vehicles: [{ id: "v1" }, { id: "v2" }] };
    listingsState.saved = null;
  });

  async function postReset(confirm?: string) {
    const { POST } = await import("@/app/api/admin/iriss-listings/reset/route");
    return POST(
      new Request("http://x/api/admin/iriss-listings/reset", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(confirm != null ? { confirm } : {}),
      }),
    );
  }

  it("bez admin atgriež 403", async () => {
    listingsState.adminOnly = false;
    expect((await postReset("NOTĪRĪT")).status).toBe(403);
    expect(listingsState.saved).toBeNull();
  });

  it("bez apstiprinājuma vārda - 400", async () => {
    expect((await postReset()).status).toBe(400);
    expect(listingsState.saved).toBeNull();
  });

  it("ar NOTĪRĪT notīra vehicles masīvu", async () => {
    const res = await postReset("NOTĪRĪT");
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean; removed: number };
    expect(body.removed).toBe(2);
    expect(listingsState.saved?.vehicles).toEqual([]);
  });
});

const partnerState = vi.hoisted(() => ({ admin: true, deleted: false }));
const partnerAuditLog = vi.hoisted(() => [] as unknown[]);

vi.mock("@/lib/admin-destructive-audit", () => ({
  recordAdminDestructiveDeletion: async (input: unknown) => {
    partnerAuditLog.push(input);
  },
  recordProOrderPhotoDeletion: async () => undefined,
}));

vi.mock("@/lib/admin-auth", () => ({
  getAdminSession: async () => partnerState.admin,
}));

const PARTNER_ID = "ptr_1234567890abcdef";

vi.mock("@/lib/b2b-partner-store", () => ({
  deleteB2bPartner: async (id: string) => {
    if (id !== PARTNER_ID) return { ok: false as const, error: "not_found" as const };
    partnerState.deleted = true;
    return { ok: true as const };
  },
  getB2bPartnerById: async () => null,
  updateB2bPartner: async () => ({ ok: false as const, error: "not_found" as const }),
}));

vi.mock("@/lib/b2b-partner-credit-store", () => ({
  deleteB2bCreditWallet: async () => undefined,
}));

describe("B2B partnera DELETE API", () => {
  beforeEach(() => {
    partnerState.admin = true;
    partnerState.deleted = false;
    partnerAuditLog.length = 0;
  });

  it("bez admin sesijas - 401", async () => {
    partnerState.admin = false;
    const { DELETE } = await import("@/app/api/admin/partners/[id]/route");
    const res = await DELETE(new Request("http://x"), { params: Promise.resolve({ id: PARTNER_ID }) });
    expect(res.status).toBe(401);
    expect(partnerState.deleted).toBe(false);
  });

  it("ar admin - izsauc dzēšanu un maka dzēšanu", async () => {
    const { DELETE } = await import("@/app/api/admin/partners/[id]/route");
    const res = await DELETE(new Request("http://x"), { params: Promise.resolve({ id: PARTNER_ID }) });
    expect(res.status).toBe(200);
    expect(partnerState.deleted).toBe(true);
    expect(partnerAuditLog).toHaveLength(1);
    const audit = partnerAuditLog[0] as { kind: string; recordId: string };
    expect(audit.kind).toBe("b2b-partner");
    expect(audit.recordId).toBe(PARTNER_ID);
  });
});