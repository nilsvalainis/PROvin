import type { SyntheticEvent } from "react";
import { describe, expect, it, vi } from "vitest";
import { onceImgOnError } from "@/lib/img-on-error-once";

describe("onceImgOnError", () => {
  it("sets failed once and clears onerror (no loop)", () => {
    const setFailed = vi.fn();
    const handler = onceImgOnError(setFailed);
    const img = { onerror: vi.fn() } as unknown as HTMLImageElement;
    const event = { currentTarget: img } as SyntheticEvent<HTMLImageElement>;

    handler(event);
    expect(setFailed).toHaveBeenCalledWith(true);
    expect(img.onerror).toBeNull();

    handler(event);
    expect(setFailed).toHaveBeenCalledTimes(1);
  });
});