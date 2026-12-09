import { describe, expect, it } from "vitest";
import { nextStableRowKeys } from "@/lib/iriss-stable-row-keys";

describe("admin stable row keys (dzēšana)", () => {
  it("noņem vidējo atslēgu, saglabā pirmās un pēdējās identitāti", () => {
    const a = "key-a";
    const b = "key-b";
    const c = "key-c";
    const after = nextStableRowKeys([a, b, c], 2, 1);
    expect(after).toEqual([a, c]);
  });

  it("pievieno jaunu atslēgu, kad rindu skaits pieaug", () => {
    const prev = ["k0"];
    const next = nextStableRowKeys(prev, 2);
    expect(next[0]).toBe("k0");
    expect(next[1]).toBeTruthy();
    expect(next[1]).not.toBe("k0");
  });
});