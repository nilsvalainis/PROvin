import { afterEach, describe, expect, it, vi } from "vitest";
import {
  dialogA11yStackDepth,
  dialogA11yStackTopId,
  handleDialogA11yEscapeKey,
  popDialogA11yStack,
  pushDialogA11yStack,
  resetDialogA11yStackForTests,
} from "@/lib/dialog-a11y-stack";

afterEach(() => {
  resetDialogA11yStackForTests();
});

describe("dialogA11yStack (MOD-012)", () => {
  it("Esc apstrādā tikai augšējo dialogu", () => {
    const bottom = vi.fn(() => true);
    const top = vi.fn(() => true);
    const a = Symbol("a");
    const b = Symbol("b");
    pushDialogA11yStack(a, bottom);
    pushDialogA11yStack(b, top);
    expect(dialogA11yStackDepth()).toBe(2);
    expect(handleDialogA11yEscapeKey()).toBe(true);
    expect(top).toHaveBeenCalledTimes(1);
    expect(bottom).not.toHaveBeenCalled();
  });

  it("pop noņem ierakstu bez ietekmes uz pārējiem", () => {
    const a = Symbol("a");
    const b = Symbol("b");
    pushDialogA11yStack(a, () => true);
    pushDialogA11yStack(b, () => true);
    popDialogA11yStack(b);
    expect(dialogA11yStackDepth()).toBe(1);
    expect(dialogA11yStackTopId()).toBe(a);
  });

  it("disabled escape atgriež false un neaizver", () => {
    const tryEscape = vi.fn(() => false);
    pushDialogA11yStack(Symbol("x"), tryEscape);
    expect(handleDialogA11yEscapeKey()).toBe(false);
    expect(tryEscape).toHaveBeenCalled();
  });
});