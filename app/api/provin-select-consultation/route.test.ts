import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/provin-select-flags", () => ({ isProvinSelectPublic: () => true }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: async () => ({ ok: true, retryAfterSec: 0 }) }));
vi.mock("@/lib/notify", () => ({ getAdminOrderNotifyEmail: () => "admin@example.lv" }));
vi.mock("@/lib/email/send-transactional", () => ({
  isSmtpConfigured: () => true,
  sendProvinSelectConsultationLeadEmail: async () => {
    throw new Error("Invalid login: 535 auth failed for smtp-user@mail.internal.example");
  },
}));

import { POST } from "./route";

describe("provin-select-consultation kļūdas atbilde", () => {
  it("neatdod klientam e-pasta servera kļūdas tekstu", async () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await POST(
      new Request("http://localhost/api/provin-select-consultation", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: "Jānis Bērziņš",
          email: "janis@example.lv",
          phone: "+37120000000",
          message: "Vēlos konsultāciju par auto izvēli un pārbaudi.",
        }),
      }),
    );
    expect(res.status).toBe(500);
    const text = await res.text();
    expect(JSON.parse(text)).toEqual({ error: "send_failed" });
    expect(text).not.toMatch(/smtp|535|internal/i);
    err.mockRestore();
  });
});
