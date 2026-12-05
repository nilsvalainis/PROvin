import { describe, expect, it, vi } from "vitest";
import { trapTabKeyInContainer } from "@/lib/dialog-focus-trap";

function focusable() {
  return {
    focus: vi.fn(),
    hasAttribute: () => false,
    tabIndex: 0,
  } as unknown as HTMLElement;
}

describe("trapTabKeyInContainer (MOD-001 daļa)", () => {
  it("Tab no pēdējā elementa pārlec uz pirmo", () => {
    const first = focusable();
    const last = focusable();
    const container = {
      contains: (node: unknown) => node === last,
      querySelectorAll: () => [first, last],
    } as unknown as HTMLElement;
    const event = { key: "Tab", shiftKey: false, preventDefault: vi.fn() } as unknown as KeyboardEvent;
    vi.stubGlobal("document", { activeElement: last });
    trapTabKeyInContainer(event, container);
    expect(event.preventDefault).toHaveBeenCalled();
    expect(first.focus).toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("Shift+Tab no pirmā pārlec uz pēdējo", () => {
    const first = focusable();
    const last = focusable();
    const container = {
      contains: (node: unknown) => node === first,
      querySelectorAll: () => [first, last],
    } as unknown as HTMLElement;
    const event = { key: "Tab", shiftKey: true, preventDefault: vi.fn() } as unknown as KeyboardEvent;
    vi.stubGlobal("document", { activeElement: first });
    trapTabKeyInContainer(event, container);
    expect(event.preventDefault).toHaveBeenCalled();
    expect(last.focus).toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});