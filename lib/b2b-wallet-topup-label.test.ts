import { describe, expect, it } from "vitest";
import { b2bWalletTopupProductLabel } from "@/lib/b2b-wallet-topup-label";

describe("maka papildināšanas Stripe nosaukums", () => {
  it("partnera valodā ar zīmolu PROVIN, ne IRISS", () => {
    expect(b2bWalletTopupProductLabel("lv")).toBe("PROVIN konta papildināšana");
    expect(b2bWalletTopupProductLabel("en")).toBe("PROVIN account top-up");
    expect(b2bWalletTopupProductLabel("de")).toBe("PROVIN Kontoaufladung");
    expect(b2bWalletTopupProductLabel("ru")).toBe("Пополнение счёта PROVIN");
    expect(b2bWalletTopupProductLabel("xx")).toBe("PROVIN konta papildināšana");
    for (const l of ["lv", "en", "de", "ru", "xx"]) {
      expect(b2bWalletTopupProductLabel(l)).not.toMatch(/IRISS/i);
      expect(b2bWalletTopupProductLabel(l)).not.toContain("PROVIN.LV");
    }
  });
});