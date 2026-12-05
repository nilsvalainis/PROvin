/**
 * Statusu pāreju audits (1. solis): esošo palīgu uzvedība + reģistrēts parāds (`it.todo`).
 * Dokumentācija: docs/audits/status-transitions.md
 */
import { describe, expect, it } from "vitest";

import { adminIngestFromDealerJob } from "@/lib/admin-mobile-ingest";
import { mergeDealerDataJobPatch } from "@/lib/dealer-data-job-merge";
import {
  decideDealerDataRun,
  decideDealerRefund,
  normalizeDealerDataJob,
  type DealerDataJob,
} from "@/lib/dealer-data-job-types";
import { wakeLogisticsOrder } from "@/lib/iriss-logistics-archive";
import type { LogisticsOrder } from "@/lib/iriss-logistics-types";
import { irissOrderStage } from "@/lib/iriss-order-stage";
import { canonicalIrissPasutijumsListStatus } from "@/lib/iriss-pasutijumi-types";
import { computeWaybillLifecycles } from "@/lib/iriss-pavadzimes-lifecycle";
import { irissPdAvailableActions } from "@/lib/iriss-piedavajumi";
import { resolvePartnerArchiveStatus } from "@/lib/b2b-partner-archive-rows";
import { parseWaybillRequest } from "@/lib/iriss-waybill-requests";
import { checkTransition } from "@/lib/status-transitions";

/** Saskaitīts ar `it.todo("...")` atradumiem zemāk (bez biznesa lēmumu rindām). */
export const STATUS_TRANSITIONS_KNOWN_DEBT_COUNT = 29;

const VIN = "ZZ999ZZZZZZZZZZZ9";

function dealerJob(partial: Partial<DealerDataJob>): DealerDataJob {
  const base = normalizeDealerDataJob(
    {
      vin: VIN,
      status: "pending",
      attempts: 0,
      createdAt: "2026-12-01T00:00:00.000Z",
      updatedAt: "2026-12-01T00:00:00.000Z",
      ...partial,
    },
    "cs_test_zz999",
  );
  if (!base) throw new Error("fixture");
  return base;
}

function logisticsOrder(status: LogisticsOrder["status"]): LogisticsOrder {
  return {
    id: "log-zz999",
    workspace: "iriss",
    source: "auction",
    auction: "Auto1",
    auctionUrl: "",
    listingUrl: "",
    listingParsed: null,
    make: "VW",
    model: "Passat",
    vin: VIN,
    title: "VW Passat",
    priceEur: null,
    mileageKm: null,
    pickupPointId: "",
    pickupSnapshot: null,
    pickupRef: "",
    pickupAddress: "",
    pickupLat: null,
    pickupLng: null,
    geocodeStatus: "pending",
    pickupDate: "",
    stockNo: "",
    freeParkingUntil: "",
    transportCostEur: null,
    transportCostAuto: false,
    status,
    archived: false,
    archivedAt: "",
    previousStatus: "",
    statusNote: "",
    nextAction: "",
    sellerContact: "",
    notes: "",
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
  };
}

describe("status transitions audit (esošie palīgi)", () => {
  it("decideDealerDataRun bloķē atkārtotu ielasi done bez force", () => {
    const job = dealerJob({ status: "done" });
    expect(decideDealerDataRun({ job, vin: VIN })).toEqual({ run: false, reason: "already_fetched" });
    expect(decideDealerDataRun({ job, vin: VIN, force: true })).toEqual({ run: true });
  });

  it("normalizeDealerDataJob nezināmu statusu mapē uz pending", () => {
    expect(normalizeDealerDataJob({ status: "exploded", vin: VIN }, "cs_x")?.status).toBe("pending");
  });

  it("mergeDealerDataJobPatch ļauj done pat ja ir refund (parāds DEALER-02)", () => {
    const refunded = mergeDealerDataJobPatch(
      "cs_x",
      dealerJob({
        status: "no_data",
        refund: { at: "t", amountCents: 100, stripeRefundId: "re_1", by: "a@example.com", reason: "x" },
      }),
      { vin: VIN, status: "done" },
    );
    expect(refunded.status).toBe("done");
    expect(refunded.refund?.stripeRefundId).toBe("re_1");
  });

  it("decideDealerRefund prasa no_data bez override", () => {
    expect(
      decideDealerRefund({ job: dealerJob({ status: "done" }), amountTotalCents: 2499, paid: true }),
    ).toMatchObject({ allowed: false, reason: "not_no_data" });
  });

  it("irissPdAvailableActions respektē gala statusus", () => {
    expect(irissPdAvailableActions("approved")).toEqual([]);
    expect(irissPdAvailableActions("sent")).toContain("revert");
  });

  it("irissOrderStage: listStatus completed -> sold", () => {
    expect(irissOrderStage({ listStatus: "completed" })).toBe("sold");
  });

  it("canonical listStatus mapē searching uz active", () => {
    expect(canonicalIrissPasutijumsListStatus("searching")).toBe("active");
  });

  it("parseWaybillRequest legacy stage partraukt -> tukšs", () => {
    const sample = parseWaybillRequest({
      id: "wbr_zz999",
      status: "queued",
      kind: "create",
      vin: VIN,
      plate: "ZZ999",
      validUntil: "2026-12-05T12:00:00.000Z",
      createdAt: "2026-12-04T12:00:00.000Z",
      updatedAt: "2026-12-04T12:00:00.000Z",
    });
    expect(parseWaybillRequest({ ...sample!, stage: "partraukt" })?.stage).toBe("");
  });

  it("computeWaybillLifecycles atzīmē interrupted, ja jaunāka izdošana pirms termiņa", () => {
    const rows = [
      { number: "P01001", plate: "ZZ999", issuedAt: "2026-12-01T10:00:00.000Z", validUntil: "2026-12-02T10:00:00.000Z" },
      { number: "P01002", plate: "ZZ999", issuedAt: "2026-12-01T14:00:00.000Z", validUntil: "2026-12-03T10:00:00.000Z" },
    ];
    const map = computeWaybillLifecycles(rows, new Date("2026-12-01T12:00:00.000Z"));
    expect(map.get(rows[0]!)?.lifecycle).toBe("interrupted");
    expect(map.get(rows[1]!)?.lifecycle).toBe("active");
  });

  it("wakeLogisticsOrder atceļ delivered arhīvu (parāds LOG-02)", () => {
    const archived = {
      ...logisticsOrder("delivered"),
      archived: true,
      archivedAt: "2026-12-02T00:00:00.000Z",
      previousStatus: "in_transit_to_warehouse" as const,
    };
    const woke = wakeLogisticsOrder(archived, "2026-12-03T00:00:00.000Z");
    expect(woke.archived).toBe(false);
    expect(woke.status).toBe("in_transit_to_warehouse");
  });

  it("adminIngestFromDealerJob retry_wait rāda kā running", () => {
    const ingest = adminIngestFromDealerJob({ status: "retry_wait", error: "", serviceEventCount: 0 });
    expect(ingest.state).toBe("running");
  });

  it("resolvePartnerArchiveStatus secība wallet_refunded pirms ready", () => {
    expect(
      resolvePartnerArchiveStatus({ reportReady: true, creditRestored: false, processing: true, walletRefunded: true }),
    ).toBe("wallet_refunded");
  });
});

describe("status transitions known debt (reģistrēts, nav labots)", () => {
  it.todo("PROVIN-01: vienots OrderWorkflowStatus enum");
  it.todo("PROVIN-02: dealerSends / auditSends neatgriezeniskums");
  it.todo("PROVIN-03: fullyReversed + DealerDataJob force ielase");
  it.todo("PROVIN-04: atkārtotas sūtīšanas idempotence matrica");

  it("DEALER-01: ir katalogs un brīdinājums par šķērsām pārejām", () => {
    const r = checkTransition("dealer_data_job", "no_data", "done");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toContain("undocumented");
  });
  it.todo("DEALER-02: status done pēc refund caur tiešu upsert");
  it.todo("DEALER-03: klusā nezināma statusa normalizācija");
  it.todo("DEALER-04: strukturēta DealerDataJob statusa vēsture");
  it.todo("DEALER-05: cron stale running -> failed pret operatoru");
  it.todo("DEALER-06: notify-email atkārtojumu politika");

  it.todo("B2B-01: dealerJobIndicatesProcessing done/failed");
  it.todo("B2B-02: wallet_refunded otrreizēja maiņa");
  it.todo("B2B-03: arhīva statuss tikai atvasinājums");

  it.todo("IRISS-ORD-02: posms vs listStatus desync");
  it.todo("IRISS-ORD-03: parseIrissPasutijumsListStatus fallback active");
  it.todo("IRISS-ORD-04: searching/offered kanons vs UI");
  it.todo("IRISS-ORD-05: statusHistory apiešana ar tiešu PATCH");

  it.todo("PD-01: store PATCH status ārpus applyIrissPdAction");
  it.todo("PD-02: revert/reopen biznesa neatgriezeniskums");
  it.todo("PD-03: expired effective vs stored status UI");

  it.todo("AP-01: changeAutoparksStatusV2 jebkura pāreja");
  it.todo("AP-02: restoreAutoparksCarV2 no sold");
  it.todo("AP-03: v1 events vs v2 history konsekvence");
  it.todo("AP-04: syncSoldOrders atkārtojuma risks");

  it.todo("WB-01: legacy stage partraukt");
  it.todo("WB-02: stop request issued vs pārtraukta");
  it.todo("WB-03: lifecycle bez glabātas vēstures");

  it.todo("LOG-01: upsertLogisticsOrder brīvās statusa pārejas");
  it.todo("LOG-02: wake no delivered/picked_up");
  it.todo("LOG-04: kravas bucket vs order status");

  it.todo("lēmums Claude/Nils: PROVIN atļautās pārejas (apmaksa, nosūtīts, review)");
  it.todo("lēmums Claude/Nils: DealerDataJob pārejas un refund locks");
  it.todo("lēmums Claude/Nils: B2B arhīva / maciņa gala statusi");
  it.todo("lēmums Claude/Nils: IRISS pasūtījuma listStatus + dealWorkflow");
  it.todo("lēmums Claude/Nils: PD statusu ceļš un revert");
  it.todo("lēmums Claude/Nils: Autoparks statusu ceļš un arhīvs");
  it.todo("lēmums Claude/Nils: pavadzīmes lifecycle un request");
  it.todo("lēmums Claude/Nils: loģistikas pipeline un wake");
});