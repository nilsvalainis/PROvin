import { beforeEach, describe, expect, it, vi } from "vitest";

const afterMock = vi.fn((fn: () => unknown) => {
  void fn();
});

vi.mock("next/server", () => ({
  after: (fn: () => unknown) => afterMock(fn),
}));

const { runInServerlessAfter } = await import("@/lib/serverless-run-after");

beforeEach(() => {
  afterMock.mockClear();
});

describe("runInServerlessAfter", () => {
  it("reģistrē darbu next/server after()", async () => {
    const task = vi.fn(async () => undefined);
    runInServerlessAfter(task, "[test]");
    await new Promise((r) => setTimeout(r, 0));
    expect(afterMock).toHaveBeenCalledTimes(1);
    expect(task).toHaveBeenCalledTimes(1);
  });

  it("neizmest kļūdu, ja task krīt", async () => {
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const task = vi.fn(async () => {
      throw new Error("fail");
    });
    runInServerlessAfter(task, "[test-tag]");
    await new Promise((r) => setTimeout(r, 0));
    expect(errSpy).toHaveBeenCalled();
    errSpy.mockRestore();
  });
});