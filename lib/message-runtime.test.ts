import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const readDoc = vi.fn<() => Promise<{ version: 1; overrides: Record<string, { body: string; updatedAt: string; updatedBy: string }> }>>(
  async () => ({ version: 1, overrides: { a: { body: "v1", updatedAt: "t", updatedBy: "x" } } }),
);

vi.mock("@/lib/messages/message-templates-store", () => ({
  readMessageTemplatesDoc: () => readDoc(),
  invalidateMessageTemplatesCache: vi.fn(),
}));

describe("message-runtime cache (SD-001)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-04T12:00:00.000Z"));
    readDoc.mockClear();
  });

  afterEach(async () => {
    const { resetMessageTemplatesCacheForTests } = await import("@/lib/messages/message-runtime");
    resetMessageTemplatesCacheForTests();
    vi.useRealTimers();
  });

  it("refetches after TTL expires", async () => {
    const { warmMessageTemplatesCache, MESSAGE_TEMPLATES_RUNTIME_TTL_MS } = await import(
      "@/lib/messages/message-runtime"
    );
    await warmMessageTemplatesCache();
    await warmMessageTemplatesCache();
    expect(readDoc).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(MESSAGE_TEMPLATES_RUNTIME_TTL_MS + 1);
    readDoc.mockResolvedValueOnce({ version: 1, overrides: { a: { body: "v2", updatedAt: "t", updatedBy: "x" } } });
    const doc = await warmMessageTemplatesCache();
    expect(doc.overrides.a?.body).toBe("v2");
    expect(readDoc).toHaveBeenCalledTimes(2);
  });

  it("invalidate clears warmed doc immediately", async () => {
    const { warmMessageTemplatesCache, invalidateMessageTemplatesRuntimeCache, getCachedMessageTemplatesDoc } =
      await import("@/lib/messages/message-runtime");
    await warmMessageTemplatesCache();
    invalidateMessageTemplatesRuntimeCache();
    expect(getCachedMessageTemplatesDoc().overrides).toEqual({});
    readDoc.mockResolvedValueOnce({ version: 1, overrides: { b: { body: "fresh", updatedAt: "t", updatedBy: "x" } } });
    await warmMessageTemplatesCache();
    expect(readDoc).toHaveBeenCalledTimes(2);
  });
});