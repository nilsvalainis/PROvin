/** Pasūtīšanas soļu skaitītājs: viens notikums apmeklējumā, bez personas datiem, šī un iepriekšējā nedēļa adminā. */
import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@vercel/blob", async () => (await import("@/lib/test-fake-blob")).fakeBlobModule);

import { POST } from "@/app/api/order-steps/route";
import { AdminOrderStepsCard } from "@/components/admin/AdminOrderStepsCard";
import { newOrderSteps, orderStepWeekDates, parseOrderSteps, stepShares } from "@/lib/order-steps";
import { readOrderStepWeeks } from "@/lib/order-steps-store";
import { fakeBlob } from "@/lib/test-fake-blob";
import { renderText } from "@/lib/test-render";

let ip = 0;
const post = (body: unknown, from = `198.51.100.${++ip}`) =>
  POST(
    new Request("http://localhost/api/order-steps", {
      method: "POST",
      headers: { "x-forwarded-for": from },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );

beforeEach(() => {
  fakeBlob.reset();
  vi.stubEnv("VERCEL", "1");
  vi.stubEnv("BLOB_READ_WRITE_TOKEN", "test-token");
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-23T10:00:00Z")); // trešdiena
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("soļi", () => {
  it("VIN vai «Pasūtīt» nozīmē arī atvērtu bloku; jau skaitītais neatkārtojas", () => {
    expect(newOrderSteps("submit", new Set())).toEqual(["open", "submit"]);
    expect(newOrderSteps("vin", new Set(["open"]))).toEqual(["vin"]);
    expect(newOrderSteps("open", new Set(["open"]))).toEqual([]);
    expect(newOrderSteps("thanks", new Set())).toEqual(["thanks"]);
  });

  it("no pieprasījuma ņem tikai zināmos soļus, katru vienreiz", () => {
    expect(parseOrderSteps({ steps: ["vin", "vin", "cits", 1, "open"], vin: "X" })).toEqual(["open", "vin"]);
    for (const bad of [null, "x", {}, { steps: "open" }]) expect(parseOrderSteps(bad)).toEqual([]);
  });

  it("daļa no iepriekšējā soļa: pirmajam solim un solim pēc tukša soļa nav; pēc 0 nav daļas", () => {
    expect(stepShares({ open: 200, vin: 50, submit: 25, thanks: 20 })).toEqual({ open: null, vin: 25, submit: 50, thanks: 80 });
    expect(stepShares({ open: 0, vin: 0, submit: 0, thanks: 0 })).toEqual({ open: null, vin: null, submit: null, thanks: null });
    expect(stepShares({ open: 3, vin: 0, submit: 0, thanks: 0 }).submit).toBeNull();
    expect(stepShares({ open: 3, vin: 2, submit: 0, thanks: 0 }).thanks).toBeNull();
  });

  it("nedēļa sākas pirmdien pēc Rīgas laika", () => {
    expect(orderStepWeekDates(new Date("2026-12-23T10:00:00Z")).current).toEqual(["2026-12-21", "2026-12-22", "2026-12-23"]);
    const monday = orderStepWeekDates(new Date("2026-12-20T22:30:00Z")); // Rīgā jau pirmdiena
    expect(monday.current).toEqual(["2026-12-21"]);
    expect([monday.previous[0], monday.previous[6], monday.previous.length]).toEqual(["2026-12-14", "2026-12-20", 7]);
  });
});

describe("/api/order-steps -> admins", () => {
  it("skaita pa dienām, saglabā tikai skaitļus; adminā abas nedēļas", async () => {
    fakeBlob.set("site-stats/order-steps/2026-12-16.json", { counts: { "step:open": 40, "step:vin": 22, "step:submit": 9, "step:thanks": 3 } });
    expect((await post({ steps: ["open", "vin"], vin: "WVWZZZ3CZJE123456", email: "a@example.test" })).status).toBe(204);
    await post({ steps: ["open", "submit"] });
    await post({ steps: ["thanks"] });
    expect(fakeBlob.json("site-stats/order-steps/2026-12-23.json")).toEqual({
      date: "2026-12-23",
      counts: { "step:open": 2, "step:vin": 1, "step:submit": 1, "step:thanks": 1 },
    });
    const text = renderText(createElement(AdminOrderStepsCard, await readOrderStepWeeks()));
    expect(text).toContain("Šonedēļ 21.12. - 23.12.");
    expect(text).toContain("Iepriekšējā 14.12. - 20.12.");
    // skaits un daļa no iepriekšējā soļa, šonedēļ un iepriekšējā nedēļā
    expect(text).toContain("Atvēra pasūtīšanas bloku 2 40");
    expect(text).toContain("Ievadīja derīgu VIN vai numuru 1 50 % 22 55 %");
    expect(text).toContain("Nospieda «Pasūtīt» 1 100 % 9 41 %");
    expect(text).toContain("Nonāca «Paldies» 1 100 % 3 33 %");
  });

  it("bojāts vai tukšs ķermenis, preview vide un pārsniegts limits neko neraksta", async () => {
    await post("{");
    await post({ steps: [] });
    vi.stubEnv("VERCEL_ENV", "preview");
    await post({ steps: ["open"] });
    expect(fakeBlob.paths()).toEqual([]);
    vi.stubEnv("VERCEL_ENV", "production");
    for (let i = 0; i < 35; i++) await post({ steps: ["open"] }, "203.0.113.9");
    expect(fakeBlob.json<{ counts: Record<string, number> }>("site-stats/order-steps/2026-12-23.json").counts["step:open"]).toBe(30);
  });
});

describe("pārlūks", () => {
  function stubBrowser(pathname: string, hostname = "www.provin.lv") {
    const listeners: Record<string, () => void> = {};
    const store = new Map<string, string>();
    const sent: Promise<string>[] = [];
    vi.stubGlobal("window", { location: { pathname, hostname }, addEventListener: (n: string, f: () => void) => (listeners[n] = f) });
    vi.stubGlobal("document", { visibilityState: "hidden", addEventListener: (n: string, f: () => void) => (listeners[n] = f) });
    vi.stubGlobal("sessionStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) });
    vi.stubGlobal("navigator", { sendBeacon: (_: string, b: Blob) => sent.push(b.text()) > 0 });
    return { leave: () => listeners.pagehide?.(), sent: () => Promise.all(sent) };
  }

  it("visi soļi vienā sūtījumā, pametot lapu; pēc pārlādes tajā pašā cilnē neatkārtojas", async () => {
    const b = stubBrowser("/lv");
    const first = await import("@/lib/order-steps-client");
    first.trackOrderStep("open");
    first.trackOrderStep("vin");
    first.trackOrderStep("submit");
    first.trackOrderStep("submit");
    expect(await b.sent()).toEqual([]);
    b.leave();
    b.leave();
    vi.resetModules();
    const reloaded = await import("@/lib/order-steps-client");
    reloaded.trackOrderStep("submit");
    b.leave();
    expect(await b.sent()).toEqual([JSON.stringify({ steps: ["open", "vin", "submit"] })]);
  });

  it("demo vietnē neskaita", async () => {
    const b = stubBrowser("/lv", "demo.provin.lv");
    (await import("@/lib/order-steps-client")).trackOrderStep("open");
    b.leave();
    expect(await b.sent()).toEqual([]);
  });
});
