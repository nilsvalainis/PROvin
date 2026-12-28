import { describe, expect, it } from "vitest";

import { adminNewOrderHtml } from "@/lib/email/html-templates";
import { waybillNeedsHumanEmailLines } from "@/lib/iriss-waybill-push";

const req = { kind: "create", stopWaybillNo: "", createdByName: "Toms", vehicle: { brandModel: "Audi Q5", vin: "", plate: "B7627", orderId: "" } } as never;
const val = (reason: string, label: string) => waybillNeedsHumanEmailLines(req, reason).find((l) => l.label === label)?.value ?? "";

describe("brīdinājuma e-pasts saprotams (Nils 28.12.2026)", () => {
  it("komentārs: kas pieprasīja, kāpēc un vienkāršākais ceļš", () => {
    expect(val("komentārs", "Pieprasīja")).toBe("Toms");
    expect(val("komentārs", "Kāpēc")).toContain("brīvs komentārs");
    expect(val("komentārs", "Ko darīt")).toMatch(/bez komentāra.*nekas nav jādara/);
    expect(val("B192 - tikai ar roku", "Kāpēc")).toContain("Dzintarzeme Auto");
    expect(val("automātika nestrādā", "Ko darīt")).toMatch(/^Pavadzīmi izraksti CSDD ar roku/);
  });

  it("virsraksts «Jauns apmaksāts pasūtījums» tikai īstam pasūtījumam", () => {
    expect(adminNewOrderHtml([])).toContain("Jauns apmaksāts pasūtījums");
    const h = adminNewOrderHtml([], { title: "Pavadzīme jāizraksta ar roku", lead: "IRISS sistēmas ziņa" });
    expect(h).toContain("Pavadzīme jāizraksta ar roku");
    expect(h).not.toMatch(/apmaksāts|Stripe/);
  });
});
