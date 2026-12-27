import { beforeEach, describe, expect, it, vi } from "vitest";

const docs = new Map<string, unknown>();
vi.mock("@/lib/order-draft-json-doc", () => ({
  readOrderDraftJsonDoc: async (p: string) => docs.get(p) ?? null,
  updateOrderDraftJsonDoc: async (p: string, change: (raw: unknown) => { result: unknown; next?: unknown }) => {
    const r = change(docs.get(p) ?? null);
    if (r.next) docs.set(p, JSON.parse(JSON.stringify(r.next)));
    return r.result;
  },
}));

import {
  buildClientLinkCheckoutSessionParams,
  clientLinkPublicView,
  isClientLinkUsable,
  normalizeClientLinkAdminInput,
  type ClientLinkAdminInput,
} from "@/lib/client-link";
import { hashClientLinkToken, newClientLinkToken } from "@/lib/client-link-crypto";
import { closeClientLinkByHash, consumeClientLinkByHash, createClientLink, readClientLinkByToken } from "@/lib/client-link-store";

const NOW = Date.now();
const input = (raw: object) => normalizeClientLinkAdminInput({ recipient: "a@example.com", validityHours: 240, ...raw }) as ClientLinkAdminInput;

describe("klienta saites «viens vai otrs» (28.12.2026)", () => {
  beforeEach(() => docs.clear());

  it("10 dienas; apmaksājot vienu, otra vairs nav derīga; samaksātu neaizver", async () => {
    const [a, d] = [newClientLinkToken(), newClientLinkToken()];
    await createClientLink(a, input({ amountCents: 7999 }), NOW, hashClientLinkToken(d));
    await createClientLink(d, input({ amountCents: 1599, productName: "Oficiālā dīlera dati", product: "dealer" }), NOW, hashClientLinkToken(a));
    const dealer = (await readClientLinkByToken(d))!;
    expect(dealer.product).toBe("dealer");
    expect(clientLinkPublicView(dealer)).toMatchObject({ product: "dealer", amountCents: 1599 });
    expect(isClientLinkUsable(dealer, NOW + 239 * 3_600_000)).toBe(true);
    expect(isClientLinkUsable(dealer, NOW + 241 * 3_600_000)).toBe(false);

    const paid = await consumeClientLinkByHash(hashClientLinkToken(a), "cs_test_1");
    expect(paid.ok && paid.record.siblingHash).toBe(hashClientLinkToken(d));
    expect(await closeClientLinkByHash(hashClientLinkToken(d))).toEqual({ ok: true, openSessionId: null });
    expect(isClientLinkUsable((await readClientLinkByToken(d))!, Date.now() + 1)).toBe(false);
    expect(await closeClientLinkByHash(hashClientLinkToken(a))).toEqual({ ok: false, error: "already_paid" });
  });

  it("Stripe: dīlera saite ir dīlera pasūtījums ar piekrišanu; parastā paliek AUDITS", () => {
    const base = { origin: "https://example.com", token: "t".repeat(24), tokenHash: "a".repeat(64), productName: "X", amountCents: 1599, email: "", vin: "", listingUrl: "", phone: "" };
    const dealer = buildClientLinkCheckoutSessionParams({ ...base, product: "dealer" });
    expect(dealer.metadata).toMatchObject({ checkout_line: "dealer", fulfillment: "client_link", dealer_consent: "v1" });
    expect(dealer.line_items[0].price_data.unit_amount).toBe(1599);
    const audit = buildClientLinkCheckoutSessionParams(base);
    expect(audit.metadata.checkout_line).toBe("audit");
    expect(audit.metadata.dealer_consent).toBeUndefined();
  });
});
