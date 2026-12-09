import { describe, expect, it } from "vitest";
import {
  acquireBodyScrollLock,
  bodyScrollLockDepth,
  measureScrollbarWidth,
} from "@/lib/body-scroll-lock";

describe("body scroll lock", () => {
  it("aprēķina scrollbar platumu no viewport un clientWidth", () => {
    const doc = { documentElement: { clientWidth: 500 } } as unknown as Document;
    expect(measureScrollbarWidth(doc, 515)).toBe(15);
    expect(measureScrollbarWidth(doc, 500)).toBe(0);
    expect(measureScrollbarWidth({ documentElement: { clientWidth: 0 } } as unknown as Document, 800)).toBe(0);
  });

  it("saglabā overflow/padding un atjauno pēc atbrīvošanas", () => {
    const body = { style: { overflow: "auto", paddingRight: "2px" } };
    const doc = { documentElement: { clientWidth: 500 }, body } as unknown as Document;
    const release = acquireBodyScrollLock(doc, 515);
    expect(body.style.overflow).toBe("hidden");
    expect(body.style.paddingRight).toBe("15px");
    expect(bodyScrollLockDepth()).toBe(1);
    release();
    expect(body.style.overflow).toBe("auto");
    expect(body.style.paddingRight).toBe("2px");
    expect(bodyScrollLockDepth()).toBe(0);
  });
});