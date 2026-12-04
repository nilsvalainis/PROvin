import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { LOST_WORK_KNOWN_DEBT_COUNT } from "@/lib/lost-work-known-debt";

const ROOT = join(import.meta.dirname, "..");

function src(rel: string): string {
  return readFileSync(join(ROOT, rel), "utf8");
}

describe("lost-work P1 labojumi (statiska struktūra)", () => {
  it("Stripe webhook: Meta purchase un consultation seed izmanto after()", () => {
    const webhook = src("app/api/webhooks/stripe/route.ts");
    expect(webhook).not.toContain("void notifyMetaPurchaseFromStripeSession");
    expect(webhook).toContain("after(async () => {");
    expect(webhook).toContain("await notifyMetaPurchaseFromStripeSession(session)");
    expect(webhook).not.toContain("void ensureConsultationDraftSeed");
    expect(webhook).toContain("await ensureConsultationDraftSeed(session.id)");
    expect(webhook).toContain("upsertPaidCheckoutSessionFromStripeWithRetry");
    expect(webhook).toContain('console.error("[stripe webhook] paid index upsert failed"');
  });

  it("Copilot: appendCopilotChatMessages nav void", () => {
    const copilot = src("app/api/admin/copilot/route.ts");
    expect(copilot).not.toContain("void appendCopilotChatMessages");
    expect(copilot).toContain("await appendCopilotChatMessages");
  });

  it("admin-orders: ensurePaidIndexHasSession caur runInServerlessAfter", () => {
    const orders = src("lib/admin-orders.ts");
    expect(orders).not.toContain("void ensurePaidIndexHasSession");
    expect(orders).toContain("runInServerlessAfter");
    expect(orders).toContain("() => ensurePaidIndexHasSession(session)");
  });

  it("ecsdd pdf-inbox: sendAdminPush caur after()", () => {
    const inbox = src("app/api/ecsdd/pdf-inbox/route.ts");
    expect(inbox).toContain("await sendAdminPush");
    expect(inbox).not.toMatch(/Promise\.resolve\(\)\s*\.then\(\s*\(\)\s*=>\s*\n?\s*sendAdminPush/);
  });

  it("checkout maršruti: Meta InitiateCheckout caur runInServerlessAfter", () => {
    for (const rel of [
      "app/api/checkout/route.ts",
      "app/api/checkout/test-pricing/route.ts",
      "app/api/checkout/upsell/route.ts",
      "app/api/business-link/checkout/route.ts",
      "app/api/client-link/checkout/route.ts",
    ]) {
      const body = src(rel);
      expect(body, rel).not.toContain("void notifyMetaInitiateCheckout");
      expect(body, rel).toContain("runInServerlessAfter");
    }
  });

  it("parādu skaits samazināts pēc labojumiem", () => {
    expect(LOST_WORK_KNOWN_DEBT_COUNT).toBe(4);
  });

  it.todo("lēmums Claude: vai apturēt Stripe fulfillment, ja paid index upsert neizdodas pēc retry");
});