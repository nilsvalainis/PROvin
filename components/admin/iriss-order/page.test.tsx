import { createElement } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/admin/iriss/pasutijumi/new",
  useSearchParams: () => new URLSearchParams(),
}));

import { IrissPasutijumsEditor } from "@/components/admin/IrissPasutijumsEditor";
import { IrissOrderStageBar, IrissOrderStatusFields, irissStageNote } from "@/components/admin/IrissOrderStagePath";
import { emptyIrissPasutijums, type IrissPasutijumsRecord } from "@/lib/iriss-pasutijumi-types";
import { renderHtml, renderText } from "@/lib/test-render";

const rec = (patch: Partial<IrissPasutijumsRecord> = {}): IrissPasutijumsRecord => ({ ...emptyIrissPasutijums("00000000-0000-4000-8000-000000000001", "2026-12-23T08:00:00.000Z"), ...patch });

describe("Jauns pasūtījums", () => {
  it("svarīgākie lauki redzami uzreiz, bez «Trūkst»", () => {
    const html = renderHtml(createElement(IrissPasutijumsEditor, { initialRecord: rec(), unsavedDraft: true }));
    for (const label of ["Vārds, uzvārds", "Tālrunis", "Marka un modelis", "Gads no", "Nobraukums līdz", "Cena līdz", "Degviela", "Ātrumkārba", "Virsbūve", "Redzamas līgumā"]) {
      expect(html, label).toContain(`aria-label="${label}"`);
    }
    expect(html.toLowerCase()).not.toContain("trūkst");
    expect(html).toContain("Izveidot pasūtījumu");
  });

  it("pēc automātiskās izveides forma paliek, līdz nospiež «Gatavs»", () => {
    const text = renderText(createElement(IrissPasutijumsEditor, { initialRecord: rec({ brandModel: "VW" }), quickForm: true }));
    expect(text).toContain("Jauns pasūtījums");
    expect(text).toContain("Gatavs");
    expect(text).not.toContain("Trūkst");
  });

  it("atvērts pasūtījums rāda pārskatu", () => {
    const text = renderText(createElement(IrissPasutijumsEditor, { initialRecord: rec({ brandModel: "VW Sharan" }) }));
    expect(text).not.toContain("Jauns pasūtījums");
    expect(text).toContain("Trūkst");
  });
});

describe("Posmu josla", () => {
  const signals = { pdSent: { label: "PD-0017", at: "2026-11-19T10:00:00.000Z" } };

  it("AUTO un posma avots redzams zem joslas un sadaļā «Statuss un vēsture»", () => {
    expect(irissStageNote(rec(), signals)).toBe("AUTO, PD-0017 · 19.11");
    expect(irissStageNote(rec())).toBe("");
    const bar = renderHtml(<IrissOrderStageBar rec={rec()} signals={signals} onChange={() => undefined} />);
    expect(bar.match(/aria-current="step"[^>]*>([^<]+)/)?.[1]).toBe("Piedāvāts");
    const fields = renderText(<IrissOrderStatusFields rec={rec()} signals={signals} onChange={() => undefined} onInactiveReason={() => undefined} onSetSearch={() => undefined} />);
    expect(fields).toContain("AUTO, PD-0017 · 19.11");
    expect(fields).toContain("Neaktīvs");
  });

  it("neaktīvam neviens posms nav iezīmēts, iemesls redzams", () => {
    const r = rec({ listStatus: "inactive", inactiveReason: "Klients pārdomāja" });
    const bar = renderHtml(<IrissOrderStageBar rec={r} onChange={() => undefined} />);
    expect(bar).not.toContain("aria-current");
    expect(bar).toContain("Neaktīvs, Klients pārdomāja");
  });
});
