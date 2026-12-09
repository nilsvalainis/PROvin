import { describe, expect, it } from "vitest";
import {
  getTp5MiniConfirmCopy,
  miniConfirmBody,
  miniConfirmTitle,
} from "@/lib/test-pricing-5-mini-confirm";

describe("test pricing 5 MINI confirm copy", () => {
  it("returns locale copy", () => {
    expect(getTp5MiniConfirmCopy("en").continueMini).toMatch(/MINI/i);
    expect(getTp5MiniConfirmCopy("de").switchAudits).toMatch(/AUDITS/);
    expect(getTp5MiniConfirmCopy(undefined).title).toMatch(/MINI/);
  });

  it("switches title and body for warning variant", () => {
    const lv = getTp5MiniConfirmCopy("lv");
    expect(miniConfirmTitle(lv, "normal")).toBe(lv.title);
    expect(miniConfirmTitle(lv, "warning")).toBe(lv.warnTitle);
    expect(miniConfirmBody(lv, "warning")).toBe(lv.warnBody);
    expect(miniConfirmBody(lv, "normal")).toBe(lv.body);
  });
});