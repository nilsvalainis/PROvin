/** c) Veca pārlūka cilne nedrīkst nosūtīt novecojušu atskaites PDF. */
import { createElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AdminSendErrorLine } from "@/components/admin/AdminSendErrorLine";
import {
  assertPreparedReportFresh,
  assertTabFreshForReport,
  fetchServerReportState,
  reportBasisFromServer,
  STALE_REPORT_MESSAGE,
  StaleReportError,
  type ServerReportState,
} from "@/lib/report-send-freshness";
import { renderHtml } from "@/lib/test-render";

const server = (x: Partial<ServerReportState> = {}): ServerReportState => ({ revision: 7, checksum: "c7", orderEdits: { mileageComment: "Km sakrīt" }, ...x });
const tab = (x: Partial<Parameters<typeof assertTabFreshForReport>[1]> = {}) => ({ revision: 7, mergedDuringFlush: false, orderEditsNewer: () => false, ...x });

afterEach(() => vi.unstubAllGlobals());

describe("pirms PDF izveides", () => {
  it("cilne ir uz servera jaunākās revīzijas - drīkst", () => {
    expect(() => assertTabFreshForReport(server(), tab())).not.toThrow();
  });
  it("serverī jaunāka darba zona, svaigi apvienoti dati vai jaunāki pasūtījuma lauki - aptur ar «Atsvaidzini»", () => {
    for (const t of [tab({ revision: 6 }), tab({ mergedDuringFlush: true }), tab({ orderEditsNewer: () => true })]) {
      expect(() => assertTabFreshForReport(server(), t)).toThrow(StaleReportError);
    }
    expect(STALE_REPORT_MESSAGE).toContain("Atsvaidzini");
  });
});

describe("pirms jau sagatavota PDF sūtīšanas", () => {
  const basis = reportBasisFromServer(server());
  it("nekas nav mainījies vai mainījies tikai ar PDF nesaistīts lauks - sūta", () => {
    expect(() => assertPreparedReportFresh(basis, server())).not.toThrow();
    expect(() => assertPreparedReportFresh(basis, server({ orderEdits: { mileageComment: "Km sakrīt", clientLangOverride: "en" } }))).not.toThrow();
    // Tas pats saturs ar jaunāku numuru nav novecojis.
    expect(() => assertPreparedReportFresh(basis, server({ revision: 8 }))).not.toThrow();
  });
  it("darba zona vai PDF teksta lauks kopš sagatavošanas mainīts - nesūta", () => {
    expect(() => assertPreparedReportFresh(basis, server({ revision: 8, checksum: "c8" }))).toThrow(StaleReportError);
    expect(() => assertPreparedReportFresh(basis, server({ orderEdits: { mileageComment: "Km attīts" } }))).toThrow(StaleReportError);
  });
});

describe("servera stāvokļa ielase", () => {
  it("nolasa revīziju, kontrolsummu un laukus", async () => {
    const f = vi.fn(async () => Response.json({ workspaceRevision: 7, workspaceChecksum: "c7", orderEdits: { vin: "X" }, workspace: {} }));
    vi.stubGlobal("fetch", f);
    expect(await fetchServerReportState("cs_test_a")).toEqual({ revision: 7, checksum: "c7", orderEdits: { vin: "X" } });
  });
  it("neizdevās pārbaudīt - kļūda, nevis klusa sūtīšana", async () => {
    vi.stubGlobal("fetch", async () => new Response("{}", { status: 500 }));
    await expect(fetchServerReportState("cs_test_a")).rejects.toThrow("Neizdevās pārbaudīt");
    vi.stubGlobal("fetch", async () => Promise.reject(new TypeError("offline")));
    await expect(fetchServerReportState("cs_test_a")).rejects.toThrow("Neizdevās pārbaudīt");
  });
});

describe("kļūdas rinda sūtīšanas logos", () => {
  const html = (error: string | null) => renderHtml(createElement(AdminSendErrorLine, { error, onRefresh: async () => true, className: "x" }));
  it("«Atsvaidzini» poga tikai novecojušam pasūtījumam", () => {
    expect(html(STALE_REPORT_MESSAGE)).toMatch(/<button[^>]*>Atsvaidzini<\/button>/);
    expect(html("Cita kļūda")).toContain("Cita kļūda");
    expect(html("Cita kļūda")).not.toContain("<button");
    expect(html(null)).toBe("");
  });
});
