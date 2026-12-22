import { describe, expect, it, vi } from "vitest";
import { APP_LOCALES } from "@/i18n/locales";
import {
  MAKETS_ALL_NEW,
  MAKETS_AS_NOW,
  isMaketsAvailable,
  maketsQuery,
  maketsSectionOrder,
  parseMaketsFlags,
} from "./makets-sakums";
import { getMaketsCopy } from "./makets-sakums-copy";
import { installMaketsGuard, maketsGuardSnippet } from "./makets-sakums-guard";
import { buildPublicSitemap } from "./seo-sitemap";

const URGENT = { audits: { phase: "late", priceCents: 1 }, dealer: { phase: "late", priceCents: 2 } };

function fakeWindow(respond: () => Response = () => new Response("{}")) {
  const real = vi.fn(async () => respond());
  const notices: string[] = [];
  const beacon = vi.fn();
  const w = {
    fetch: real,
    Response,
    URL,
    CustomEvent,
    location: { href: "https://x.test/lv/makets-sakums" },
    navigator: { sendBeacon: beacon },
    dispatchEvent: (e: CustomEvent<string>) => notices.push(e.detail),
  } as unknown as Window & typeof globalThis;
  return { w, real, notices, beacon };
}

describe("makets-sakums slēdži", () => {
  it("noklusēti viss jaunais; saite atjauno to pašu stāvokli", () => {
    expect(parseMaketsFlags({})).toEqual(MAKETS_ALL_NEW);
    for (const f of [MAKETS_ALL_NEW, MAKETS_AS_NOW, { ...MAKETS_ALL_NEW, sakums: "b" as const, bloks: false }]) {
      expect(parseMaketsFlags(Object.fromEntries(new URLSearchParams(maketsQuery(f))))).toEqual(f);
    }
    expect(parseMaketsFlags({ sakums: "zzz" }).sakums).toBe("a");
  });

  it("abas secības satur tās pašas sadaļas", () => {
    const now = maketsSectionOrder({ seciba: false });
    const next = maketsSectionOrder({ seciba: true });
    expect([...now].sort()).toEqual([...next].sort());
    expect(next.slice(0, 3)).toEqual(["avoti", "vertiba", "atsauksmes"]);
  });

  it("ražošanā nav pieejams un nav vietnes kartē", async () => {
    expect(isMaketsAvailable({ VERCEL_ENV: "production" })).toBe(false);
    expect(isMaketsAvailable({ VERCEL_ENV: "preview" })).toBe(true);
    expect(JSON.stringify(await buildPublicSitemap())).not.toContain("makets");
  });

  it("jaunajos tekstos nav avotu nosaukumu, skaita un slēdziena", () => {
    for (const locale of APP_LOCALES) {
      const text = JSON.stringify(getMaketsCopy(locale).value);
      expect(text).not.toMatch(/carvertical|autodna|carfax|cebia|csdd|\d/i);
      expect(text).not.toMatch(/nepirkt|atteikties|walk away|отказаться|verzichten/i);
      expect(text).not.toMatch(/[\u2013\u2014]/);
    }
  });
});

describe("makets-sakums drošinātājs", () => {
  it("nelaiž cauri nevienu rakstošu pieprasījumu", async () => {
    const { w, real, notices, beacon } = fakeWindow();
    installMaketsGuard(w, URGENT);
    for (const path of ["/api/checkout/test-pricing", "/api/checkout/mini-csdd", "/api/listing-peek", "/api/ad-visit", "https://cits.test/x"]) {
      expect((await w.fetch(path, { method: "POST" })).ok).toBe(true);
    }
    await w.fetch(new Request("https://x.test/api/checkout", { method: "POST" }));
    expect(w.navigator.sendBeacon("/api/ad-visit")).toBe(true);
    expect(real).not.toHaveBeenCalled();
    expect(beacon).not.toHaveBeenCalled();
    expect(notices).toEqual(["apmaksa", "forma", "apmaksa"]);
  });

  it("numurzīmi neatšifrē, VIN un parastie GET iet cauri", async () => {
    const { w, real } = fakeWindow();
    installMaketsGuard(w, URGENT);
    expect((await w.fetch("/api/vin-dekoders?q=AB1234")).status).toBe(503);
    expect(real).not.toHaveBeenCalled();
    await w.fetch("/api/vin-dekoders?q=WVWZZZ3CZJE123456");
    await w.fetch("/lv/blogs");
    expect(real).toHaveBeenCalledTimes(2);
  });

  it("«Steidzami» redzams arī tad, ja serveris cenu nedod", async () => {
    const { w } = fakeWindow(() => Response.json({ audits: null, dealer: { phase: "early", priceCents: 9 } }));
    installMaketsGuard(w, URGENT);
    expect(await (await w.fetch("/api/urgent")).json()).toEqual({ audits: URGENT.audits, dealer: { phase: "early", priceCents: 9 } });
  });

  it("lapā ieliktais teksts strādā pats, bez moduļa apkārtnes", async () => {
    const { w, real } = fakeWindow();
    new Function("window", maketsGuardSnippet(URGENT))(w);
    await w.fetch("/api/checkout/test-pricing", { method: "POST" });
    expect(real).not.toHaveBeenCalled();
  });
});
