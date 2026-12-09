/**
 * Audits: JSON shēmu versijas un migrācijas (1. solis).
 * Dokumentācija: docs/audits/datu-shemas-migracijas.md
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanDateStr, parseDotOrIsoDateToMs } from "@/lib/clean-date-str";
import { parseOrderFlagsIndex } from "@/lib/admin-orders-flags-index-core";
import { retainIrissOmittedFields } from "@/lib/iriss-pasutijumi-store";
import { emptyIrissPasutijums, parseIrissPasutijumsListStatus } from "@/lib/iriss-pasutijumi-types";
import { parseIrissPasutijumsPatchBody } from "@/lib/iriss-pasutijumi-body";
import { normalizeAutoparksV2State } from "@/lib/iriss-autoparks-v2";
import { parseB2bInviteDoc } from "@/lib/b2b-partner-invite-store";

/** Skaitāms `it.todo` ar P1/P2 šajā failā (atjaunināt, ja pievieno/noņem todo). */
export const SCHEMA_MIGRATION_KNOWN_DEBT_COUNT = 7;

const blobs = new Map<string, string>();

vi.mock("@vercel/blob", () => ({
  put: vi.fn(async (pathname: string, body: string) => {
    blobs.set(pathname, body);
    return { pathname, etag: `"${blobs.size}-${body.length}"` };
  }),
  list: vi.fn(async ({ prefix }: { prefix: string }) => ({
    blobs: [...blobs.entries()]
      .filter(([k]) => k.startsWith(prefix))
      .map(([pathname, body]) => ({ pathname, size: body.length, uploadedAt: new Date() })),
    hasMore: false,
  })),
  del: vi.fn(async (paths: string[]) => {
    for (const p of paths) blobs.delete(p);
  }),
  get: vi.fn(async (pathname: string) => {
    const body = blobs.get(pathname);
    if (body === undefined) return null;
    return { statusCode: 200, stream: new Response(body).body, blob: { etag: `"${body.length}"` } };
  }),
}));
vi.mock("@/lib/admin-stripe-cache", () => ({
  getStripeCheckoutSessionMeta: async () => ({ checkoutLine: "provin_audit" }),
}));
vi.mock("@/lib/admin-orders", () => ({ getCheckoutSessionDetail: async () => null }));
vi.mock("@/lib/admin-dashboard-draft-index", () => ({
  dashboardDraftEntryFromOrderEdits: () => ({}),
  upsertDashboardDraftIndexEntry: async () => undefined,
}));
vi.mock("@/lib/admin-ai-historical-context", () => ({ invalidateHistoricalReportsIndexCache: () => undefined }));
vi.mock("@/lib/admin-ai-order-context", () => ({ invalidateAiOrderContextCache: () => undefined }));
vi.mock("@/lib/admin-ai-aggregate-knowledge", () => ({
  recordAuditAggregateLearningFromDraft: async () => undefined,
  invalidateAuditLearningsCache: () => undefined,
}));

const PRO_SID = "cs_audit_schema_zz999";
const IRISS_ORDER_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

describe("JSON shēmu migrācijas audits", () => {
  describe("pareiza uzvedība (vecu ierakstu fiksūras)", () => {
    it("vecam IRISS PATCH body trūkst jauno lauku - noklusējumi tukši, pārējie lauki paliek", () => {
      const old = {
        ...emptyIrissPasutijums("p-audit-1", "2026-01-01T10:00:00.000Z"),
        brandModel: "Volvo XC60",
        totalBudget: "16000",
        equipmentRequired: "Āķis",
      } as Record<string, unknown>;
      for (const k of ["budgetIncludes", "doors", "maxRepairCostEur", "sellerType"]) delete old[k];
      const rec = parseIrissPasutijumsPatchBody("p-audit-1", old);
      expect(rec?.brandModel).toBe("Volvo XC60");
      expect(rec?.doors ?? "").toBe("");
    });

    it("retainIrissOmittedFields saglabā advance, ja PATCH to neietver", () => {
      const existing = {
        ...emptyIrissPasutijums("p-audit-2", "2026-01-01T10:00:00.000Z"),
        advance: { amount: "500", paidAt: "", method: "", invoiceNo: "" },
        communicationEvents: [{ id: "e1", at: "2026-01-01T10:00:00.000Z", kind: "note", text: "Zvans" }],
      } as never;
      const incoming = parseIrissPasutijumsPatchBody("p-audit-2", {
        ...emptyIrissPasutijums("p-audit-2", "2026-01-01T10:00:00.000Z"),
        notes: "tikai piezīme",
      })!;
      const out = retainIrissOmittedFields(existing, incoming, incoming);
      expect(out.advance?.amount).toBe("500");
    });

    it("karodziņu indekss: nezināma v rinda ar brīdinājumu, pārbūvei null", () => {
      const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
      expect(parseOrderFlagsIndex({ v: 2, builtAt: "2026-01-01T00:00:00Z", entries: {} })).toBeNull();
      expect(warn).toHaveBeenCalled();
      warn.mockRestore();
      expect(parseOrderFlagsIndex({ v: 1, builtAt: "2026-01-01T00:00:00Z", entries: {} }, { logWarnings: false })?.v).toBe(1);
    });

    it("B2B invite: vecs rindas bez cenu objektiem iegūst null defaults", () => {
      const doc = parseB2bInviteDoc({
        invites: [
          {
            token: "inv_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
            createdAt: "2026-09-01T00:00:00.000Z",
            expiresAt: "2026-09-20T00:00:00.000Z",
          },
        ],
      });
      expect(doc.invites[0]?.walletPrices.business).toBeNull();
    });

    it("datumu normalizācija: 00.MM.YYYY un DD.MM.YYYY / ISO parse", () => {
      expect(cleanDateStr("00.01.2026")).toBe("01.01.2026");
      expect(parseDotOrIsoDateToMs("15.03.2024")).toBe(Date.UTC(2024, 2, 15));
      expect(parseDotOrIsoDateToMs("2024-03-15")).toBe(Date.UTC(2024, 2, 15));
    });

    it("Autoparks v2: viens nederīgs autoId netrkaucē pārējo stāvokli", () => {
      const state = normalizeAutoparksV2State({
        version: 1,
        cars: {
          "car_ok": { fields: { plate: "ZZ999" } },
          "../bad": { fields: { plate: "X" } },
        },
        history: [],
      });
      expect(state.version).toBe(1);
      expect(state.cars.car_ok?.fields.plate).toBe("ZZ999");
      expect(state.cars["../bad"]).toBeUndefined();
    });

    it("parseIrissPasutijumsListStatus: tukšam joprojām active", () => {
      expect(parseIrissPasutijumsListStatus("reserved")).toBe("reserved");
      expect(parseIrissPasutijumsListStatus("")).toBe("active");
    });
  });

  describe("PRO pasūtījuma JSON (Blob mock)", () => {
    beforeEach(() => {
      blobs.clear();
      vi.stubEnv("ADMIN_ORDER_DRAFT_BLOB_PREFIX", "admin-order-drafts/");
      vi.stubEnv("BLOB_READ_WRITE_TOKEN", "vercel_blob_rw_audit_fake");
      vi.stubEnv("ADMIN_ORDER_DRAFT_DIR", "off");
      vi.stubEnv("VERCEL", "");
    });

    afterEach(() => {
      vi.unstubAllEnvs();
    });

    it("augšējā līmeņa lauks, ko kods nepazīst, paliek pēc patchOrderDraft", async () => {
      const { patchOrderDraft, readOrderDraftUncached } = await import("@/lib/admin-order-draft-store");
      const { invalidateOrderDraftCache } = await import("@/lib/admin-order-draft-cache");
      invalidateOrderDraftCache(PRO_SID);

      const seed = {
        sessionId: PRO_SID,
        updatedAt: "2026-01-01T00:00:00.000Z",
        workspaceRevision: 0,
        orderEdits: { vin: "WDD0000000ZZ99999", customerEmail: "audit@example.com" },
        forwardCompatMarker: "keep-me-until-policy",
      };
      blobs.set(`admin-order-drafts/${PRO_SID}.json`, JSON.stringify(seed));

      await patchOrderDraft(PRO_SID, { orderEdits: { notes: "pēc PATCH" } });
      const loaded = await readOrderDraftUncached(PRO_SID);
      expect(loaded?.orderEdits.notes).toBe("pēc PATCH");

      const raw = JSON.parse(blobs.get(`admin-order-drafts/${PRO_SID}.json`)!) as Record<string, unknown>;
      expect(raw.forwardCompatMarker).toBe("keep-me-until-policy");
    });
  });

  describe("IRISS pasūtījuma fails (FS)", () => {
    const dirs: string[] = [];

    afterEach(() => {
      for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
      dirs.length = 0;
      vi.resetModules();
      vi.unstubAllEnvs();
    });

    async function loadStore(dir: string) {
      vi.stubEnv("ADMIN_IRISS_PASUTIJUMI_DIR", dir);
      vi.stubEnv("VERCEL", "");
      vi.stubEnv("BLOB_READ_WRITE_TOKEN", "");
      vi.stubEnv("IRISS_PASUTIJUMI_LOCAL_MIRROR_DIR", "disabled");
      vi.stubEnv("IRISS_PASUTIJUMI_LOCAL_FULL_BUNDLE", "0");
      vi.resetModules();
      return import("@/lib/iriss-pasutijumi-store");
    }

    it("nezināms augšējā līmeņa lauks paliek pēc writeIrissPasutijums", async () => {
      const dir = mkdtempSync(path.join(os.tmpdir(), "schema-iriss-"));
      dirs.push(dir);
      const legacy = {
        id: IRISS_ORDER_ID,
        createdAt: "2024-03-01T10:00:00.000Z",
        updatedAt: "2024-11-02T15:30:00.000Z",
        workspaceRevision: 1,
        clientFirstName: "Anna",
        brandModel: "Toyota Yaris",
        legacyMarker: "audit-unknown-field",
      };
      writeFileSync(path.join(dir, `${IRISS_ORDER_ID}.json`), JSON.stringify(legacy), "utf8");

      const store = await loadStore(dir);
      const loaded = await store.readIrissPasutijums(IRISS_ORDER_ID);
      expect(loaded).not.toBeNull();
      const saved = await store.writeIrissPasutijums(
        { ...loaded!, notes: "saglabāts" },
        { expectedWorkspaceRevision: loaded!.workspaceRevision },
      );
      expect(saved.ok).toBe(true);

      const raw = JSON.parse(readFileSync(path.join(dir, `${IRISS_ORDER_ID}.json`), "utf8")) as Record<string, unknown>;
      expect(raw.notes).toBe("saglabāts");
      expect(raw.legacyMarker).toBe("audit-unknown-field");
    });

    it("nezināms listStatus failā tiek saglabāts (ar brīdinājumu)", async () => {
      const dir = mkdtempSync(path.join(os.tmpdir(), "schema-iriss-status-"));
      dirs.push(dir);
      const legacy = {
        id: IRISS_ORDER_ID,
        createdAt: "2024-03-01T10:00:00.000Z",
        updatedAt: "2024-11-02T15:30:00.000Z",
        workspaceRevision: 0,
        brandModel: "VW Golf",
        listStatus: "legacy_custom_status",
      };
      writeFileSync(path.join(dir, `${IRISS_ORDER_ID}.json`), JSON.stringify(legacy), "utf8");
      const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
      const store = await loadStore(dir);
      const loaded = await store.readIrissPasutijums(IRISS_ORDER_ID);
      expect(loaded?.listStatus).toBe("legacy_custom_status");
      expect(warn).toHaveBeenCalled();
      warn.mockRestore();
    });
  });

  describe("pavadzīmju indekss (FS)", () => {
    const dirs: string[] = [];

    afterEach(() => {
      for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
      dirs.length = 0;
      vi.resetModules();
      vi.unstubAllEnvs();
    });

    it("bojāts index.json atgriež indexReadError, nevis klusu tukšu sarakstu kā derīgu", async () => {
      const dir = mkdtempSync(path.join(os.tmpdir(), "schema-pav-"));
      dirs.push(dir);
      const dataDir = path.join(dir, ".data", "iriss-pavadzimes");
      const { mkdirSync } = await import("node:fs");
      mkdirSync(dataDir, { recursive: true });
      writeFileSync(path.join(dataDir, "index.json"), "{ broken", "utf8");
      const prevCwd = process.cwd();
      process.chdir(dir);
      vi.stubEnv("BLOB_READ_WRITE_TOKEN", "");
      vi.resetModules();
      try {
        const store = await import("@/lib/iriss-pavadzimes-store");
        const listed = await store.listIrissPavadzimesCached();
        expect(listed.indexReadError).toBe("json_syntax");
        expect(listed.rows).toHaveLength(0);
      } finally {
        process.chdir(prevCwd);
      }
    });
  });

  describe("zināma parāda", () => {
    it.todo(
      "P1: Vercel rollback stratēģija (read-only rollback vai obligāts schemaVersion) papildus forward-compat - lēmums Claude/Nils",
    );
    it.todo("P1: invoice-counter Blob bez ifMatch CAS - labots atsevišķā PR #1692, šeit tikai uzraudzība");
    it.todo("P2: admin-orders-flags-index v:2 migrācija (tagad warn + null, vajag migrateV1ToV2)");
    it.todo("P2: nezināms listStatus: meklēšanas/UI uzvedība ar saglabātu raw - lēmums Claude/Nils");
    it.todo("P2: vienota schemaVersion konvencija visiem JSON dokumentiem - docs/it.todo");
    it.todo("P2: googleContactStatus ārpus enum tiek nomests parse laikā");
    it.todo(
      "P2: admin-menu-layout-store - nav faila schemaVersion; top-level atslēgas daļēji neaizsargātas - lēmums Claude/Nils",
    );
  });
});