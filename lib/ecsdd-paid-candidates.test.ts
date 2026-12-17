/**
 * 17.12 (Nils): CSDD maksas izziņa - ja reģistrācijas numuram e.csdd nerāda izziņas pogu («no_button», piem. eksportēts
 * auto ar individuālo numuru «8R»), automātiski mēģina tranzīta numuru («QC…») un adminā rāda, kurš lietots.
 * Dati izdomāti.
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { emptyCsddFields } from "@/lib/admin-source-blocks";
import { requestEcsddPaidSmsLinkCandidates } from "@/lib/ecsdd-paid";
import {
  paidPlateFallbackNoteLv,
  paidReportPlateCandidates,
  resolvePaidQuery,
  resolvePaidQueryCandidates,
  transitPlatesFromCsddText,
} from "@/lib/ecsdd-paid-logic";

describe("numuru secība izziņai", () => {
  it("individuālais/reģistrācijas numurs pirmais, tranzīta pēdējais", () => {
    expect(paidReportPlateCandidates(["QC123", "8R", "8r", null])).toEqual(["8R", "QC123"]);
  });

  it("tranzīta numurs no CSDD teksta, ja reģistrs to neatdod", () => {
    expect(transitPlatesFromCsddText("Reģistrācijas numurs 8R\nTranzīta numurs QC 123\n")).toEqual(["QC123"]);
    const csdd = { ...emptyCsddFields(), registrationNumber: "8R", rawUnprocessedData: "Tranzīta numurs QC123" };
    expect(resolvePaidQueryCandidates(csdd, "WBA5K11010G330660")).toEqual(["8R", "QC123"]);
    expect(resolvePaidQuery(csdd, "WBA5K11010G330660")).toBe("8R");
  });

  it("bez numura - VIN", () => {
    expect(resolvePaidQueryCandidates({ ...emptyCsddFields() }, "WBA5K11010G330660")).toEqual(["WBA5K11010G330660"]);
  });
});

describe("requestEcsddPaidSmsLinkCandidates", () => {
  it("no_button pirmajam -> otrais (tranzīta) numurs; Smart-ID tikai pirmajā izsaukumā", async () => {
    const request = vi.fn(async (q: string) =>
      q === "8R" ? ({ status: "no_button" } as const) : ({ status: "ok", number: "1800", body: "CSDD 1 QC123", plate: "QC123" } as const),
    );
    const out = await requestEcsddPaidSmsLinkCandidates(["8R", "QC123"], { login: true }, request);
    expect(out).toMatchObject({ query: "QC123", fallbackFrom: "8R", result: { status: "ok" } });
    expect(request).toHaveBeenNthCalledWith(1, "8R", { login: true });
    expect(request).toHaveBeenNthCalledWith(2, "QC123", { login: false });
    expect(paidPlateFallbackNoteLv(out.query, out.fallbackFrom)).toBe(
      "Izziņa pēc tranzīta numura QC123 - numuram 8R e.csdd nerāda izziņas pogu",
    );
  });

  it("cits statuss (needs_login, not_found) - nākamo nemēģina", async () => {
    const request = vi.fn(async () => ({ status: "needs_login" }) as const);
    const out = await requestEcsddPaidSmsLinkCandidates(["8R", "QC123"], {}, request);
    expect(request).toHaveBeenCalledTimes(1);
    expect(out).toMatchObject({ query: "8R", fallbackFrom: null });
    expect(paidPlateFallbackNoteLv(out.query, out.fallbackFrom)).toBe("");
  });

  it("pirmais numurs der - viens izsaukums", async () => {
    const request = vi.fn(async () => ({ status: "ok", number: "1800", body: "CSDD 1 8R", plate: "8R" }) as const);
    const out = await requestEcsddPaidSmsLinkCandidates(["8R", "QC123"], {}, request);
    expect(request).toHaveBeenCalledTimes(1);
    expect(out.query).toBe("8R");
  });
});
