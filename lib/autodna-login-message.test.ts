import { describe, expect, it } from "vitest";
import { autodnaLoginMessage } from "@/lib/autodna-auto-logic";

describe("autodnaLoginMessage", () => {
  it("jau pieslēgts - neitrāli, ne kļūda", () => {
    expect(autodnaLoginMessage({ ok: true, session: "active" })).toEqual({ text: "Pieslēgts", isError: false });
    expect(autodnaLoginMessage({ ok: false, error: "busy", session: "active" }).isError).toBe(false);
  });
  it("busy ar neaktīvu sesiju", () => {
    expect(autodnaLoginMessage({ ok: false, error: "busy", session: "unknown" }).text).toContain("aizņemts");
  });
  it("nav sasniedzams / nav iestatīts", () => {
    expect(autodnaLoginMessage({ ok: false, error: "relay_unreachable", session: "unknown" }).text).toContain("nav sasniedzams");
    expect(autodnaLoginMessage(null).text).toContain("nav sasniedzams");
    expect(autodnaLoginMessage({ ok: false, error: "not_configured", session: "unknown" }).text).toContain("nav pieslēgts");
  });
  it("vajag cilvēku", () => {
    expect(autodnaLoginMessage({ ok: false, session: "needs_human", code: "turnstile" }).text).toContain("2FA");
  });
});
