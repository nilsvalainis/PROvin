import { describe, expect, it } from "vitest";
import { adminPushB2bWalletTopupMessage } from "@/lib/admin-push-shared";
import { formatAdminTelegramB2bTopupMessage } from "@/lib/notify";

describe("B2B top-up admin paziņojumi", () => {
  it("neizmanto «jauns pasūtījums» / VIN veidni", () => {
    const push = adminPushB2bWalletTopupMessage({
      sessionId: "cs_zz999topup",
      amountTotal: "100,00",
      currency: "EUR",
      companyName: "SIA Demo",
    });
    expect(push.title).toContain("papildināšana");
    expect(push.title).not.toContain("Jauns pasūtījums");
    expect(push.body).toContain("SIA Demo");
    expect(push.body).not.toMatch(/VIN/);
  });

  it("Telegram teksts norāda partneri un summu", () => {
    const text = formatAdminTelegramB2bTopupMessage(
      {
        sessionId: "cs_zz999topup",
        amountTotal: "50,00",
        currency: "EUR",
        companyName: "SIA Demo",
      },
      "https://www.provin.lv",
    );
    expect(text).toContain("B2B konta papildināšana");
    expect(text).toContain("SIA Demo");
    expect(text).not.toContain("Jauns PROVIN pasūtījums");
  });
});