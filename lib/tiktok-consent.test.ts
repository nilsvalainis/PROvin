import { afterEach, describe, expect, it, vi } from "vitest";
import { applyTikTokConsent } from "@/lib/tiktok-consent";

describe("applyTikTokConsent", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("calls grantConsent and revokeConsent when ttq exists", () => {
    const grantConsent = vi.fn();
    const revokeConsent = vi.fn();
    vi.stubGlobal("window", { ttq: { grantConsent, revokeConsent } });
    applyTikTokConsent(true);
    expect(grantConsent).toHaveBeenCalledTimes(1);
    applyTikTokConsent(false);
    expect(revokeConsent).toHaveBeenCalledTimes(1);
  });

  it("no-ops without ttq", () => {
    vi.stubGlobal("window", {});
    expect(() => applyTikTokConsent(true)).not.toThrow();
  });
});