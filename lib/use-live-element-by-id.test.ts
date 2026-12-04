import { describe, expect, it } from "vitest";
import { ADMIN_MAIN_SCROLL_ID } from "@/lib/admin-scroll-lock";
import { mutationObserveRootForElementId, nextLiveElement } from "@/lib/use-live-element-by-id";

const node = (isConnected: boolean) => ({ isConnected });

describe("mutationObserveRootForElementId", () => {
  it("izmanto admin scroll konteineri, ja mērķis tajā", () => {
    const inner = { id: "provin-portfolio-portal" };
    const scroll = {
      id: ADMIN_MAIN_SCROLL_ID,
      contains: (node: unknown) => node === inner,
    };
    const body = { id: "body" };
    const doc = {
      getElementById: (id: string) => {
        if (id === ADMIN_MAIN_SCROLL_ID) return scroll;
        if (id === "provin-portfolio-portal") return inner;
        return null;
      },
      body,
    } as unknown as Document;
    expect(mutationObserveRootForElementId("provin-portfolio-portal", doc)).toBe(scroll);
    expect(mutationObserveRootForElementId("nav", doc)).toBe(body);
  });
});

describe("portāla mērķis seko līdzi lapai", () => {
  it("pirmajā reizē ņem atrasto mezglu", () => {
    const a = node(true);
    expect(nextLiveElement(null, () => a)).toBe(a);
  });
  it("ja mērķis izveidots no jauna (vecais atvienots) - pāriet uz jauno", () => {
    const old = node(false);
    const fresh = node(true);
    expect(nextLiveElement(old, () => fresh)).toBe(fresh);
  });
  it("ja mērķa uz brīdi nav (sakļauts bloks) - null, lai saturs rādās iekļauts lapā, nevis pazūd", () => {
    expect(nextLiveElement(node(false), () => null)).toBeNull();
  });
  it("nemainīgs mērķis paliek tas pats (nav liekas pārzīmēšanas)", () => {
    const a = node(true);
    expect(nextLiveElement(a, () => a)).toBe(a);
  });
});
