import { afterEach, describe, expect, it, vi } from "vitest";
import { copyTextToClipboard } from "@/lib/copy-text-to-clipboard";

describe("copyTextToClipboard", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("returns true when navigator.clipboard.writeText succeeds", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    await expect(copyTextToClipboard("ZZZZZ99999ZZZZZZ9")).resolves.toBe(true);
    expect(writeText).toHaveBeenCalledWith("ZZZZZ99999ZZZZZZ9");
  });

  it("falls back to execCommand when writeText throws", async () => {
    vi.stubGlobal("navigator", {
      clipboard: { writeText: vi.fn().mockRejectedValue(new Error("denied")) },
    });
    const execCommand = vi.fn().mockReturnValue(true);
    vi.stubGlobal("document", {
      body: { appendChild: vi.fn(), removeChild: vi.fn() },
      createElement: () => ({
        value: "",
        style: {},
        setAttribute: vi.fn(),
        select: vi.fn(),
      }),
      execCommand,
    });
    await expect(copyTextToClipboard("test@example.com")).resolves.toBe(true);
    expect(execCommand).toHaveBeenCalledWith("copy");
  });
});
