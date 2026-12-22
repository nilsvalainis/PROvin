import { describe, expect, it, vi } from "vitest";
import { parseCompanyInfo } from "@/scripts/iriss-ttr/csdd-company-core.mjs";
import { parseSyncInput, runSync } from "@/scripts/iriss-ttr/waybill-scripts-core.mjs";
import { processJob } from "@/scripts/iriss-ttr/waybill-worker-core.mjs";

/** Lapas uzbūve kā CSDD 22.12.2026; numuri izdomāti. */
const plates = (rows = [["B193-7", "24.03.2027", "Derīgs"], ["B762-7", "04.10.2027", "Derīgs"]]) => ({
  title: "Uzņēmuma tirdzniecības numuru dati:",
  headers: ["Numurs", "Derīgs līdz", "Statuss"],
  rows,
});
const certs = (rows: string[][]) => ({ title: "Uzņēmuma neizmantoto īpašumtiesību apliecību numuru intervāli:", headers: ["No", "Līdz"], rows });

describe("CSDD «Uzņēmuma dati»", () => {
  it("apliecību skaits pa intervāliem un numurzīmju derīgums", () => {
    expect(parseCompanyInfo([plates(), certs([["AC000001", "AC000015"]])])).toEqual({
      freeCertificates: 15,
      plates: [{ plate: "B193-7", validUntil: "2027-03-24" }, { plate: "B762-7", validUntil: "2027-10-04" }],
    });
    expect(parseCompanyInfo([certs([["AC000009", "AC000009"], ["AD000101", "AD000102"]])]).freeCertificates).toBe(3);
  });

  it("neatpazīta uzbūve ir «nav zināms», nekad 0", () => {
    for (const tables of [
      [],
      [plates()],
      [certs([])],
      [certs([["AC000005", "AC000001"]])],
      [certs([["AC000001", "AD000002"]])],
      [certs([["AC000001", "AC000002"], ["", ""]])],
      [certs([["AC000001", "AC900000"]])],
      [{ ...certs([["AC000001", "AC000002"]]), headers: ["No", "Līdz", "Skaits"] }],
      [certs([["AC000001", "AC000002"]]), certs([["AC000001", "AC000002"]])],
    ]) {
      expect(parseCompanyInfo(tables).freeCertificates, JSON.stringify(tables)).toBeNull();
    }
    expect(parseCompanyInfo([plates([["B193-7", "31.02.2027", "Derīgs"], ["Cits", "24.03.2027", ""]])]).plates).toEqual([]);
  });
});

describe("lasa tikai kā papildu lapu pēc darba", () => {
  const sync = { ok: true, plates: { "B193-7": [] }, maxNumber: "P02810", checked: 1 };
  const driver = (readCompanyInfo?: () => Promise<unknown>) => ({ open: async () => {}, close: async () => {}, readActiveWaybills: async () => sync, readCompanyInfo });
  const input = (company: boolean) => parseSyncInput({ ctx: 1, company }, () => ["B193-7"]);

  it("bez pieprasījuma lapu neatver; kļūda vai kavēšanās numuru rezultātu nemaina", async () => {
    const read = vi.fn(async () => ({ freeCertificates: 15, plates: [] }));
    expect(await runSync({ input: input(false), driver: driver(read) })).not.toHaveProperty("company");
    expect(read).not.toHaveBeenCalled();
    expect(await runSync({ input: input(true), driver: driver(read) })).toMatchObject({ ok: true, company: { freeCertificates: 15 } });
    const plain = { ...sync, platesChecked: ["B193-7"] };
    expect(await runSync({ input: input(true), driver: driver(async () => Promise.reject(new Error("CSDD 500"))) })).toEqual(plain);
    vi.useFakeTimers();
    const slow = runSync({ input: input(true), driver: driver(() => new Promise(() => {})) });
    await vi.advanceTimersByTimeAsync(20_000);
    expect(await slow).toEqual(plain);
    vi.useRealTimers();
  });

  it("worker: prasa tikai pēdējā sync, kad rezultāts jau nosūtīts", async () => {
    const order: string[] = [];
    const sent: unknown[] = [];
    const job = {
      id: "wbr_a",
      action: "stop_waybill",
      createdAt: "2026-12-22T10:00:00.000Z",
      waybillNo: "P02812",
      vehicle: { plate: "B193-7", brandModel: "" },
      auto: { standard: true, plate: "B193-7", company: "iriss", ctx: "ctx1", flow: "stop" },
    };
    const res = await processJob(job, {
      api: {
        claim: async () => true,
        event: async () => "",
        result: async () => void order.push("result"),
        plates: async (s: { company?: unknown }) => void sent.push(s.company),
      },
      vpnLease: async () => {},
      vpnRelease: async () => void order.push("release"),
      runScript: async (step: string, i: { company?: boolean }) => {
        order.push(i.company ? `${step}+company` : step);
        return step === "sync" ? { ...sync, platesChecked: ["B193-7"], company: { freeCertificates: 3, plates: [] } } : { ok: true, waybillNo: "P02812" };
      },
      readPdfBase64: async () => "",
      now: () => Date.parse("2026-12-22T10:01:00.000Z"),
      log: () => {},
      replaceStopEnabled: true,
    });
    expect(res.outcome).toBe("stopped");
    expect(order).toEqual(["stop", "result", "sync+company", "release"]);
    expect(sent).toEqual([{ freeCertificates: 3, plates: [], readAt: "2026-12-22T10:01:00.000Z" }]);
  });
});
