import { describe, expect, it } from "vitest";
import {
  formatLogLine,
  logSafeError,
  maskEmailForLog,
  maskNr1ForLog,
  maskTokenForLog,
  maskVinForLog,
  redactLogText,
  sanitizeForLog,
} from "@/lib/log-redact";

describe("maskEmailForLog", () => {
  it("maskē lokālo un domēna daļu", () => {
    expect(maskEmailForLog("janis.krumins@example.com")).toBe("j***@e***.com");
    expect(maskEmailForLog("a@b.lv")).toBe("a***@b***.lv");
  });
});

describe("maskVinForLog", () => {
  it("atstāj pirmās 3 un pēdējās 4", () => {
    expect(maskVinForLog("TMBJG7NE1J0123456")).toBe("TMB***3456");
  });
});

describe("maskNr1ForLog", () => {
  it("atšķir VIN un numurzīmi", () => {
    expect(maskNr1ForLog("TMBJG7NE1J0123456")).toBe("TMB***3456");
    expect(maskNr1ForLog("AB1234")).toBe("AB***4");
  });
});

describe("maskTokenForLog", () => {
  it("rāda tikai garumu", () => {
    expect(maskTokenForLog("secret-token-abc")).toBe("len:16");
  });
});

describe("redactLogText", () => {
  it("atrod e-pastu un VIN tekstā", () => {
    const raw = "Kļūda klientam klients@example.com ar VIN TMBJG7NE1J0123456";
    expect(redactLogText(raw)).toContain("k***@e***.com");
    expect(redactLogText(raw)).toContain("TMB***3456");
  });

  it("maskē Bearer", () => {
    expect(redactLogText("Auth Bearer abcdefghijklmnop")).toMatch(/Bearer len:\d+/);
  });
});

describe("sanitizeForLog", () => {
  it("saglabā sessionId un maskē PII laukus", () => {
    const out = sanitizeForLog({
      sessionId: "cs_test_abc",
      customerEmail: "janis@example.com",
      vin: "TMBJG7NE1J0123456",
      plate: "AB1234",
      error: "upstream_down",
    }) as Record<string, unknown>;
    expect(out.sessionId).toBe("cs_test_abc");
    expect(out.error).toBe("upstream_down");
    expect(out.customerEmail).toBe("j***@e***.com");
    expect(out.vin).toBe("TMB***3456");
    expect(out.plate).toBe("AB***4");
  });

  it("effectiveVin un resolution tiek maskēti", () => {
    const out = sanitizeForLog({
      ok: true,
      effectiveVin: "WBAZZZ8R3DA016565",
      resolution: { plate: "LR9999", status: "resolved", updatedAt: "2026-01-01T00:00:00Z" },
    }) as Record<string, unknown>;
    expect(out.effectiveVin).toBe("WBA***6565");
    expect((out.resolution as Record<string, string>).plate).toBe("LR***9");
  });
});

describe("logSafeError", () => {
  it("izvada tikai nosaukumu un maskētu ziņu", () => {
    const e = new Error("Failed for user kl@ex.lv VIN TMBJG7NE1J0123456");
    const out = logSafeError(e) as { message: string };
    expect(out.message).toContain("k***@e***.lv");
    expect(out.message).toContain("TMB***3456");
  });
});

describe("formatLogLine", () => {
  it("apvieno daļas ar maskēšanu", () => {
    expect(formatLogLine(["lookup", "TMBJG7NE1J0123456", "ok"])).toContain("TMB***3456");
  });
});