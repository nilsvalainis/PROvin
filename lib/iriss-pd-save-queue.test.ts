import { describe, expect, it, vi } from "vitest";
import { clearIrissPdSaveQueue, enqueueIrissPdSave } from "@/lib/iriss-pd-save-queue";

describe("enqueueIrissPdSave (DND-009)", () => {
  it("izpilda secīgi, ne paralēli", async () => {
    const order: number[] = [];
    const mk = (n: number, delay: number) =>
      vi.fn(async () => {
        order.push(n);
        await new Promise((r) => setTimeout(r, delay));
        order.push(n + 10);
        return true;
      });

    const a = mk(1, 30);
    const b = mk(2, 5);
    const p1 = enqueueIrissPdSave("pd-test-1", a);
    const p2 = enqueueIrissPdSave("pd-test-1", b);
    await Promise.all([p1, p2]);
    expect(order).toEqual([1, 11, 2, 12]);
    expect(a).toHaveBeenCalledOnce();
    expect(b).toHaveBeenCalledOnce();
  });

  it("nešķērso secību starp atšķirīgiem ierakstiem", async () => {
    const a = vi.fn(async () => true);
    const b = vi.fn(async () => true);
    await Promise.all([
      enqueueIrissPdSave("id-a", a),
      enqueueIrissPdSave("id-b", b),
    ]);
    expect(a).toHaveBeenCalled();
    expect(b).toHaveBeenCalled();
    clearIrissPdSaveQueue("id-a");
    clearIrissPdSaveQueue("id-b");
  });
});