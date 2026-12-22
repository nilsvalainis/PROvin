import { describe, expect, it } from "vitest";
import {
  buildTodo,
  canTryLoginOnce,
  checkCooldownLeft,
  defaultIosPlate,
  jobSteps,
  plateBlockedByUnknown,
  plateRings,
  requestOutcome,
  searchMatches,
  WAYBILL_CHECK_COOLDOWN_MS,
} from "@/lib/iriss-waybill-ios";
import type { WaybillGauge } from "@/lib/iriss-waybill-gauges";
import type { WaybillRequest } from "@/lib/iriss-waybill-requests";
import type { WaybillPlateState } from "@/lib/iriss-waybill-plates";

const NOW = Date.parse("2026-12-22T09:00:00.000Z");

function gauge(over: Partial<WaybillGauge>): WaybillGauge {
  return { plate: "B193-7", busy: true, status: "ok" as WaybillGauge["status"], hoursLeft: 6, minutesLeft: 360, share: 0.1, brandModel: "Auto X", validUntil: new Date(NOW + 6 * 3_600_000).toISOString(), id: "i1", number: "P00001", ...over };
}

function req(over: Partial<WaybillRequest>): WaybillRequest {
  return {
    id: "r1", createdBy: "u", createdByName: "U", createdAt: new Date(NOW - 600_000).toISOString(), updatedAt: new Date(NOW - 300_000).toISOString(),
    vehicle: { brandModel: "Auto X", vin: "", plate: "B193-7", orderId: "" }, routeFrom: "", routeTo: "", validDays: null, validHours: 12, validFrom: "", validUntil: "",
    noteUntrusted: "", status: "error", waybillNo: "", pdfUrl: "", errorReason: "", lastReplyText: "", attempts: 1, pickedBy: "auto", pickedAt: "", plateBusyAtCreate: false,
    autoDisabled: false, tradeAct: false, representative: "", stage: "", stageAt: "", dropboxPath: "", dropboxError: "", dropboxAt: "",
    ...over,
  } as WaybillRequest;
}

const base = { rings: [], requests: [], plates: [], papers: null, suspended: false, isAdmin: false, nowMs: NOW };

describe("gredzeni", () => {
  it("brīva, aizņemta un izraksta", () => {
    const rings = plateRings(
      [gauge({}), gauge({ plate: "B762-7", busy: false, status: "free", validUntil: "", brandModel: "" }), gauge({ plate: "B192-7", busy: false, status: "issuing", brandModel: "Y" })],
      NOW,
    );
    expect(rings.map((r) => r.center)).toEqual(["6 h", "Brīva", "Izraksta"]);
    expect(rings[0].tone).toBe("ok");
  });
});

describe("Jārīkojas", () => {
  it("beidzas rāda tikai pēdējā stundā", () => {
    const soon = plateRings([gauge({ validUntil: new Date(NOW + 40 * 60_000).toISOString() })], NOW);
    const later = plateRings([gauge({ validUntil: new Date(NOW + 61 * 60_000).toISOString() })], NOW);
    expect(buildTodo({ ...base, rings: soon }).map((i) => i.kind)).toEqual(["expiring"]);
    expect(buildTodo({ ...base, rings: later })).toEqual([]);
  });

  it("nezināms rezultāts un noraidīts ir atsevišķi, vecā kļūda pazūd pēc jaunas pavadzīmes", () => {
    const unknown = req({ id: "u", handoffCheckCsdd: true });
    const failed = req({ id: "f", vehicle: { brandModel: "B", vin: "", plate: "B762-7", orderId: "" } });
    expect(buildTodo({ ...base, requests: [unknown, failed] }).map((i) => i.kind).sort()).toEqual(["failed", "unknown"]);
    const newer = req({ id: "n", status: "issued", createdAt: new Date(NOW - 60_000).toISOString() });
    expect(buildTodo({ ...base, requests: [unknown, newer] })).toEqual([]);
  });

  it("apturēts konts un apliecību brīdinājumi", () => {
    const items = buildTodo({
      ...base,
      suspended: true,
      papers: { version: 1, certificates: { free: 0, readAt: new Date(NOW).toISOString(), lowSince: new Date(NOW).toISOString() }, plates: {} },
    });
    expect(items.map((i) => i.kind)).toEqual(["suspended", "paper"]);
  });
});

describe("rezultāts nav zināms", () => {
  const plates = (checkedAt: string, ok = true): WaybillPlateState[] => [{ plate: "B193-7", busy: false, csddCheckedAt: checkedAt, csddCheckOk: ok }];
  const unknown = req({ handoffCheckCsdd: true });

  it("bloķē jaunu pieprasījumu līdz CSDD pārbaudei pēc tā", () => {
    expect(requestOutcome(unknown)).toBe("unknown");
    expect(plateBlockedByUnknown("B193-7", [unknown], plates(new Date(NOW - 3_600_000).toISOString()), NOW)?.id).toBe("r1");
    expect(plateBlockedByUnknown("B193-7", [unknown], plates(new Date(NOW - 10_000).toISOString()), NOW)).toBeNull();
    expect(plateBlockedByUnknown("B193-7", [unknown], plates(new Date(NOW - 10_000).toISOString(), false), NOW)?.id).toBe("r1");
  });
});

describe("soļi un tiesības", () => {
  it("aizstāšanai ir solis «Pārtrauc iepriekšējo», nekad «Anulē»", () => {
    const v = jobSteps({ kind: "create", stage: "annulling", status: "in_progress", replaceWaybillNo: "P00001", plateBusyAtCreate: true });
    expect(v.steps).toContain("Pārtrauc iepriekšējo");
    expect(v.steps[v.step]).toBe("Pārtrauc iepriekšējo");
    expect(v.steps.join(" ")).not.toMatch(/nul/i);
  });

  it("«Mēģināt vienu reizi» tikai adminam un tikai apturētam kontam", () => {
    expect(canTryLoginOnce({ isAdmin: true, suspended: true })).toBe(true);
    expect(canTryLoginOnce({ isAdmin: false, suspended: true })).toBe(false);
    expect(canTryLoginOnce({ isAdmin: true, suspended: false })).toBe(false);
  });

  it("pārbaude bloķēta 2 min", () => {
    expect(checkCooldownLeft(NOW, NOW + 60_000)).toBe(WAYBILL_CHECK_COOLDOWN_MS - 60_000);
    expect(checkCooldownLeft(NOW, NOW + WAYBILL_CHECK_COOLDOWN_MS)).toBe(0);
  });

  it("meklēšana ignorē diakritiku un secību", () => {
    expect(searchMatches("Škoda Octavia Combi", "octavia skoda")).toBe(true);
    expect(searchMatches("Škoda Octavia", "audi")).toBe(false);
  });
});

describe("defaultIosPlate", () => {
  const none = () => false;
  const ring = (plate: string, state: "free" | "busy" | "issuing", minutes = 0) => ({ plate, state, minutes });
  it("B192-7 nepiedāvā pirmo arī tad, ja tikai tā ir brīva", () => {
    expect(defaultIosPlate([ring("B193-7", "busy", 2400), ring("B762-7", "busy", 2040), ring("B192-7", "free")], none)).toBe("B762-7");
  });
  it("brīva ĪRISS zīme ir pirmā", () => {
    expect(defaultIosPlate([ring("B193-7", "busy", 10), ring("B762-7", "free"), ring("B192-7", "free")], none)).toBe("B762-7");
  });
  it("zīmi ar nezināmu rezultātu izlaiž", () => {
    expect(defaultIosPlate([ring("B193-7", "free"), ring("B762-7", "busy", 60)], (p) => p === "B193-7")).toBe("B762-7");
  });
});
