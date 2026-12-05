import { afterEach, describe, expect, it, vi } from "vitest";
import {
  logSafeError,
  maskErrorMessageText,
  safeErrorStackLines,
  serializeSafeError,
} from "@/lib/safe-log-error";

describe("safe-log-error", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("maskē e-pastu un tālruni ziņojumā", () => {
    const out = maskErrorMessageText("RCPT TO:<janis@example.lv> tel +37129123456");
    expect(out).not.toContain("janis@example.lv");
    expect(out).not.toContain("29123456");
    expect(out).toContain("[e-pasts]");
    expect(out).toContain("[tālrunis]");
  });

  it("serializeSafeError neiekļauj cause/response", () => {
    const err = new Error("stripe fail klients@piemers.lv") as Error & {
      cause?: unknown;
      response?: { data: string };
    };
    err.cause = { secret: "x" };
    err.response = { data: "token abc" };
    const safe = serializeSafeError(err);
    expect(safe.message).not.toContain("klients@piemers.lv");
    expect(JSON.stringify(safe)).not.toContain("response");
    expect(JSON.stringify(safe)).not.toContain("cause");
  });

  it("stack bez pirmās rindas ar ziņojumu", () => {
    const err = new Error("slepenais@test.com");
    const stackOnly = safeErrorStackLines(err);
    expect(stackOnly).toBeDefined();
    expect(stackOnly).not.toContain("slepenais@test.com");
    expect(stackOnly).toMatch(/safe-log-error\.test\.ts/);
  });

  it("logSafeError logo strukturētu objektu, ne Error instanci", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const SENSITIVE = "test+checkout@example.com";
    logSafeError("[test]", new Error(`failed ${SENSITIVE}`));
    expect(spy).toHaveBeenCalledOnce();
    const payload = spy.mock.calls[0][1];
    expect(payload).not.toBeInstanceOf(Error);
    expect(JSON.stringify(payload)).not.toContain(SENSITIVE);
    expect(payload).toMatchObject({ name: "Error", message: expect.stringContaining("[e-pasts]") });
  });
});