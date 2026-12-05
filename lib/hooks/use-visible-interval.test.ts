import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { attachVisibleInterval, isDocumentVisible } from "@/lib/hooks/use-visible-interval";

describe("attachVisibleInterval", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("hidden intervālā nesauc tick; visible izsauc un pēc visibilitychange", () => {
    const ticks: string[] = [];
    let visible = false;
    const listeners = new Map<string, () => void>();
    const doc = {
      get visibilityState() {
        return visible ? "visible" : "hidden";
      },
      addEventListener(type: string, cb: () => void) {
        listeners.set(type, cb);
      },
      removeEventListener(type: string, cb: () => void) {
        if (listeners.get(type) === cb) listeners.delete(type);
      },
    };
    const win = {
      setInterval: vi.fn((fn: () => void) => {
        return setInterval(() => {
          fn();
        }, 1000) as unknown as number;
      }),
      clearInterval: vi.fn((id: number) => clearInterval(id)),
    };

    const dispose = attachVisibleInterval(() => ticks.push("t"), 1000, win, doc as unknown as Document);
    expect(ticks).toEqual([]);

    visible = true;
    listeners.get("visibilitychange")?.();
    expect(ticks).toEqual(["t"]);

    vi.advanceTimersByTime(1000);
    expect(ticks).toEqual(["t", "t"]);

    visible = false;
    vi.advanceTimersByTime(2000);
    expect(ticks).toEqual(["t", "t"]);

    visible = true;
    listeners.get("visibilitychange")?.();
    expect(ticks).toEqual(["t", "t", "t"]);

    dispose();
    expect(win.clearInterval).toHaveBeenCalled();
    expect(listeners.has("visibilitychange")).toBe(false);
  });

  it("isDocumentVisible atspoguļo visibilityState", () => {
    expect(isDocumentVisible({ visibilityState: "visible" })).toBe(true);
    expect(isDocumentVisible({ visibilityState: "hidden" })).toBe(false);
  });
});