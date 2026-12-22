import { describe, expect, it } from "vitest";
import { b2bDemoOrderIsDirty, b2bDemoOrderPayload } from "./b2b-demo-order-payload";
import { applyB2bDemoOrderPatch, b2bDemoOrderInputFromBody, emptyB2bDemoOffer, emptyB2bDemoOrder } from "./b2b-demo-orders";

const TENANT = "tnt_0123456789abcdef";
const order = emptyB2bDemoOrder(TENANT, "ord_0123456789abcdef", "2026-12-22T10:00:00.000Z");

describe("B2B demo: nesaglabātas izmaiņas", () => {
  it("tikko atvērts pasūtījums nav mainīts; lauks, statuss vai jauns piedāvājums - ir", () => {
    expect(b2bDemoOrderIsDirty({ ...order }, order)).toBe(false);
    expect(b2bDemoOrderIsDirty({ ...order, note: "x" }, order)).toBe(true);
    expect(b2bDemoOrderIsDirty({ ...order, status: "reserved" }, order)).toBe(true);
    expect(b2bDemoOrderIsDirty({ ...order, offers: [emptyB2bDemoOffer("off_0123456789abcdef", "2026-12-22T10:00:00.000Z")] }, order)).toBe(true);
  });

  it("pēc saglabāšanas servera ieraksts sakrīt ar formu - brīdinājums pazūd", () => {
    const form = { ...order, clientFirstName: "Testa", clientLastName: "Persona", brandModel: "Audi A6", totalBudget: "25000" };
    const saved = applyB2bDemoOrderPatch(order, TENANT, b2bDemoOrderInputFromBody(b2bDemoOrderPayload(form)));
    expect(b2bDemoOrderIsDirty(saved, saved)).toBe(false);
    expect(saved).toMatchObject({ clientName: "Testa Persona", brandModel: "Audi A6", totalBudget: "25000" });
  });
});
