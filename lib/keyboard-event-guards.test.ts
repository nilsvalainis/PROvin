import { describe, expect, it } from "vitest";
import { isKeyboardEventComposing, isKeyboardShortcutRepeat } from "@/lib/keyboard-event-guards";

describe("keyboard-event-guards", () => {
  it("isKeyboardEventComposing: isComposing un keyCode 229", () => {
    expect(isKeyboardEventComposing({ isComposing: true })).toBe(true);
    expect(isKeyboardEventComposing({ keyCode: 229 })).toBe(true);
    expect(isKeyboardEventComposing({ isComposing: false, keyCode: 13 })).toBe(false);
  });

  it("isKeyboardShortcutRepeat", () => {
    expect(isKeyboardShortcutRepeat({ repeat: true })).toBe(true);
    expect(isKeyboardShortcutRepeat({ repeat: false })).toBe(false);
  });
});