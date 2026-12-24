import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { AdminAuditSlaOrderBanner } from "@/components/admin/AdminAuditSlaWarningBanner";
import { renderHtml, renderText } from "@/lib/test-render";

const read = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");

/** 03.12 (Nila makets A «trīs rindas, viss redzams»): PRO pasūtījuma augšējā zona datorā. */
describe("PRO pasūtījuma augša - trīs rindas (datorā)", () => {
  const view = read("components/admin/AdminOrderDetailView.tsx");
  const ws = read("components/admin/OrderDetailWorkspace.tsx");

  it("1. rinda: Atpakaļ, Pasūtījums, Rezultāts, Piezīme, cena un 24 h josla vienā rindā (tikai datorā)", () => {
    const row = view.slice(view.indexOf("data-order-topbar"), view.indexOf("data-order-topbar") + 4200);
    for (const t of ["AdminCollapsedMenuButton", "Atpakaļ", "Pasūtījums", "AdminAuditResultColorControl", "AdminOrderNoteChip", "data-order-product", 'variant="pill"']) {
      expect(row).toContain(t);
    }
    expect(view).toMatch(/data-order-topbar/);
    // Telefonā (arī 768-1023 px) šīs rindas nav: tur ir OrderPhoneHead.
    expect(view.slice(view.indexOf("data-order-topbar") - 260, view.indexOf("data-order-topbar"))).toMatch(/isMobileViewport|phone/);
  });

  it("3. rinda (atsauksme) iet uz darba zonas joslu zem rīkjoslas; telefonā - sava apakšlapa", () => {
    expect(view).toContain("reviewRow={isMobileViewport ? undefined : reviewPanel}");
    expect(view).toContain('<IosSub sub="atsauksme">{reviewPanel}</IosSub>');
    expect(ws).toContain("data-order-review-row");
    expect(ws).toContain("max-md:hidden md:order-1 md:basis-full");
  });

  it("2. rinda: «Rādīt kartītes» + «Rādīt laukus» rīkjoslas labajā galā (slots joslā, ne galvenē)", () => {
    expect(ws).toContain("data-order-tools-slot");
    expect(ws).toContain("md:ml-auto");
    expect(view).not.toContain("-tools`}");
  });

  it("neko nenoņem: visas esošās vadīklas paliek", () => {
    for (const t of ["AdminReviewAskPanel", "AdminAuditResultColorControl", "AdminOrderNoteChip", "AdminCollapsedMenuButton", "partnerReportLangLabel", "PARTNER_VIN_AMOUNT_LABEL_LV"]) {
      expect(view).toContain(t);
    }
    for (const t of ["AdminSaveButton", "AdminWorkspaceRestoreMenu", "AdminFlashMaxButton", "AdminOrderCopilotTrigger", "AdminCommonPhrasesDrawerTrigger"]) {
      expect(ws).toContain(t);
    }
  });
});

describe("AdminAuditSlaOrderBanner - pill variants", () => {
  const created = Math.floor(Date.now() / 1000) - 21 * 3600;
  it("pill: viena rinda, noapaļota, bez apakšējās atstarpes; block saglabā veco izskatu", () => {
    const pill = renderHtml(<AdminAuditSlaOrderBanner variant="pill" createdUnixSec={created} windowMs={24 * 3600_000} />);
    expect(pill).toContain("whitespace-nowrap");
    expect(pill).toContain("rounded-full");
    expect(pill).not.toContain("mb-3");
    expect(renderText(<AdminAuditSlaOrderBanner variant="pill" createdUnixSec={created} windowMs={24 * 3600_000} />)).toMatch(/^24 h termiņš: atlikušas/);
    const block = renderHtml(<AdminAuditSlaOrderBanner createdUnixSec={created} windowMs={24 * 3600_000} />);
    expect(block).toContain("mb-3 rounded-lg px-3 py-2");
  });
  it("atmaksāts: statuss pill formā", () => {
    expect(renderText(<AdminAuditSlaOrderBanner variant="pill" createdUnixSec={created} inactiveLabel="Atmaksāts" />)).toBe("Atmaksāts");
  });
});
