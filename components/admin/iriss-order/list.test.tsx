import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }), usePathname: () => "/admin/iriss/pasutijumi" }));

import { IrissPasutijumiActions } from "@/components/admin/IrissPasutijumiActionsSheet";
import { IrissPasutijumiListClient } from "@/components/admin/IrissPasutijumiListClient";
import { irissPasutijumsToListRow } from "@/lib/iriss-pasutijumi-list-row";
import { IRISS_LIST_STATUS_DEFAULT_FILTER, IRISS_LIST_STATUS_FILTER_ALL, irissListViewFilter, irissListViewOf } from "@/lib/iriss-pasutijumi-status-filter";
import { IRISS_ORDER_STAGES, emptyIrissPasutijums, type IrissPasutijumsRecord } from "@/lib/iriss-pasutijumi-types";
import { renderHtml, renderText } from "@/lib/test-render";

const AT = "2026-12-23T08:00:00.000Z";
const row = (id: string, over: Partial<IrissPasutijumsRecord> = {}) =>
  irissPasutijumsToListRow({ ...emptyIrissPasutijums(id, AT), brandModel: `Auto ${id}`, clientFirstName: "Anna", clientLastName: "Paraudziņa", phone: "+37120000101", email: "anna@example.test", totalBudget: "28000", productionYears: "2018-2021", ...over });
const list = (rows: ReturnType<typeof row>[], hits: Record<string, number> = {}) => <IrissPasutijumiListClient rows={rows} initialListOrder={null} newHitsByOrder={hits} />;

describe("IRISS pasūtījumu saraksts", () => {
  it("rindā auto, klients, budžets un viens notikums; darbības zem «···»", () => {
    const html = renderHtml(list([row("a"), row("b", { listStatus: "reserved" })], { a: 5 }));
    const text = renderText(list([row("a"), row("b", { listStatus: "reserved" })], { a: 5 }));
    expect(html.match(/data-order-row=/g)).toHaveLength(2);
    expect(text).toContain("Anna Paraudziņa · 28 000 €");
    expect(text).toContain("5 jauni");
    expect(text).toContain("Rezervēts");
    expect(html).toContain('aria-label="Darbības: Auto a"');
    for (const gone of ["Zvanīt", "WhatsApp", "Kritēriji"]) expect(text).not.toContain(gone);
    expect(text).not.toMatch(/PROVIN|[\u2013\u2014]/);
  });

  it("piespraustie atsevišķi, dzēstie tikai miskastē", () => {
    const text = renderText(list([row("a", { pinnedAt: AT }), row("b"), row("c", { deletedAt: AT })]));
    expect(text).toContain("Piespraustie");
    expect(text).not.toContain("Auto c");
    expect(text).toContain("Miskaste 1");
  });

  it("«···» ir viss, kas agrāk bija kartītē", () => {
    const noop = () => undefined;
    const props = { newHits: 5, offerBadge: null, phone: true, busy: false, onClose: noop, onPin: noop, onAskDelete: noop, onRestore: noop, onSetStatus: noop, onSetSearch: noop };
    const r = row("a", { listingLinkAuto1: ["https://www.auto1.com/en/app/merchant/cars?manufacturer=AUDI"] });
    const html = renderHtml(<IrissPasutijumiActions row={r} {...props} />);
    const text = renderText(<IrissPasutijumiActions row={r} {...props} />);
    for (const label of ["Atvērt pasūtījumu", "Jaunie sludinājumi", "Zvanīt", "WhatsApp", "E-pasts", "Kritēriji", "2018-2021", "Meklējam", "Neaktīvs", "Meklēt jaunus sludinājumus", "Piespraust", "Atvērt visas saites", "Dzēst"]) expect(text, label).toContain(label);
    expect(html).toContain('href="tel:+37120000101"');
    expect(html).toMatch(/href="https:[^"]*37120000101[^"]*" target="_blank"/);
    // Datorā zvana nav (Nils 28.10), izdzēstam - tikai atjaunošana.
    expect(renderText(<IrissPasutijumiActions row={r} {...props} phone={false} />)).not.toContain("Zvanīt");
    const deleted = renderText(<IrissPasutijumiActions row={row("d", { deletedAt: AT })} {...props} newHits={0} />);
    expect(deleted).toContain("Atjaunot");
    expect(deleted).not.toContain("Dzēst");
  });
});

describe("Saraksta čipi", () => {
  const off = { trashOn: false, searchOnOnly: false };
  it("katrs čips dod savu skatu un atpazīst to atpakaļ", () => {
    for (const view of ["active", "all", ...IRISS_ORDER_STAGES] as const) expect(irissListViewOf(irissListViewFilter(view, IRISS_LIST_STATUS_FILTER_ALL).filter, off)).toBe(view);
    expect(irissListViewOf(IRISS_LIST_STATUS_DEFAULT_FILTER, { ...off, trashOn: true })).toBe("trash");
    expect(irissListViewOf(IRISS_LIST_STATUS_DEFAULT_FILTER, { ...off, searchOnOnly: true })).toBe("search-on");
  });
  it("vairāki posmi reizē paliek kā «Izlase»; miskaste izvēli nemaina", () => {
    const custom = { ...IRISS_LIST_STATUS_DEFAULT_FILTER, transit: false };
    expect(irissListViewOf(custom, off)).toBe("custom");
    expect(irissListViewFilter("trash", custom)).toEqual({ filter: custom, trashOn: true, searchOnOnly: false });
  });
});
