import { describe, expect, it, vi, afterEach } from "vitest";
import {
  attachWorkspaceFileDropGuard,
  shouldBlockWorkspaceFileDrop,
} from "@/lib/workspace-window-file-drop-guard";

describe("workspace file drop guard (DND-011)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("shouldBlockWorkspaceFileDrop atpazīst mērķi saknes iekšpusē", () => {
    const child = {};
    const root = { contains: (n: unknown) => n === child };
    expect(shouldBlockWorkspaceFileDrop(root, child)).toBe(true);
    expect(shouldBlockWorkspaceFileDrop(root, {})).toBe(false);
  });

  it("attachWorkspaceFileDropGuard izsauc preventDefault workspace iekšā", () => {
    const handlers: Partial<Record<string, (e: DragEvent) => void>> = {};
    const add = vi.fn((type: string, listener: EventListener) => {
      handlers[type] = listener as (e: DragEvent) => void;
    });
    const remove = vi.fn();
    vi.stubGlobal("window", { addEventListener: add, removeEventListener: remove });

    const target = {};
    const root = { contains: (n: unknown) => n === target } as unknown as HTMLElement;
    const detach = attachWorkspaceFileDropGuard(root);

    const evt = { target, preventDefault: vi.fn() } as unknown as DragEvent;
    handlers.dragover!(evt);
    expect(evt.preventDefault).toHaveBeenCalled();

    detach();
    expect(remove).toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});