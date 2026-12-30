/**
 * 30.12: skripts 1.29.0 no jebkuras checkcar.vin lapas (arī /google-callback) bezgalīgi pāradresēja uz saglabāto VIN,
 * un Cloudflare bloķēja kontu. Pāradresācija drīkst notikt tikai vienreiz, uzreiz pēc darbības PROVIN adminā.
 */
import { describe, expect, it } from "vitest";

import { FakeElement, runUserscriptAt } from "@/lib/vin-scan/test-helpers/userscript-vm";

const VIN = "WBA5R1C0XLFH42873";
const NOW = Date.parse("2026-11-17T10:00:00.000Z");
const REPORT = `https://checkcar.vin/report/check/${VIN}`;
const probe = (at: number) => ({ provin_cc_photo_probe: JSON.stringify({ vin: VIN, at }) });
const job = (startedAt: number) => ({
  provin_scan_job: JSON.stringify({ vin: VIN, sources: ["checkcar_vin"], index: 0, startedAt }),
});

function open(href: string, gm: Record<string, unknown>, extra: { bodyText?: string; elements?: FakeElement[] } = {}) {
  const run = runUserscriptAt(href, { gm, bodyText: "Check any VIN", ...extra });
  for (let i = 0; i < 5; i += 1) run.tickIntervals();
  expect(run.errors).toEqual([]);
  return run;
}

describe("checkcar.vin pāradresācija", () => {
  it.each([
    ["foto poga", probe(NOW - 5000)],
    ["avotu rinda", job(NOW - 5000)],
  ])("%s: svaiga admin darbība atver atskaiti vienreiz, otrā lapā vairs ne", (_n, gm) => {
    const first = open("https://checkcar.vin/", gm);
    expect(first.assigned).toEqual([REPORT]);
    expect(open("https://checkcar.vin/", Object.fromEntries(first.gm.set)).assigned).toEqual([]);
  });

  it.each([
    ["veca foto darbība", probe(NOW - 10 * 60_000)],
    ["veca avotu rinda", job(NOW - 60 * 60_000)],
    ["1.29.0 atstāts VIN bez laika", { provin_cc_photo_probe: VIN, provin_pending_vin: VIN }],
    ["svaigs VIN no cita avota", { provin_pending_vin: VIN, provin_pending_vin_at: NOW }],
    ["pēc bloķējuma", { ...probe(NOW), provin_cc_blocked_at: NOW - 60_000 }],
  ])("%s nepāradresē", (_n, gm) => {
    expect(open("https://checkcar.vin/", gm).assigned).toEqual([]);
  });

  it.each(["https://checkcar.vin/google-callback?code=abc", "https://checkcar.vin/login", "https://checkcar.vin/en/sign-in"])(
    "pieslēgšanās %s netiek traucēta ne tagad, ne pēc tam",
    (href) => {
      for (const gm of [probe(NOW), job(NOW)]) {
        const login = open(href, gm);
        expect(login.assigned).toEqual([]);
        expect(open("https://checkcar.vin/", Object.fromEntries(login.gm.set)).assigned).toEqual([]);
      }
    },
  );

  it("paroles lauks lapā arī nozīmē pieslēgšanos", () => {
    const elements = [new FakeElement("input", { attrs: { type: "password" } })];
    expect(open("https://checkcar.vin/", probe(NOW), { elements }).assigned).toEqual([]);
  });

  it("bloķēta lapa: atdod statusu, iegaumē bloķējumu un neko nepārlādē", () => {
    const run = open(REPORT, job(NOW), { bodyText: "Sorry, you have been blocked. Cloudflare Ray ID: 1" });
    expect(run.assigned).toEqual([]);
    expect(run.gm.set.get("provin_cc_blocked_at")).toBe(NOW);
    expect(JSON.parse(String(run.gm.set.get("provin_scan_result")))).toMatchObject({
      status: "unknown",
      summary: "checkcar.vin bloķē pieprasījumus",
    });
  });
});

describe("checkcar.vin fona pieprasījums no admina", () => {
  const ADMIN = "https://www.provin.lv/admin/vin-scan";

  it("403 netiek atkārtots, un nākamais VIN pieprasījumu vairs nesūta", () => {
    const run = runUserscriptAt(ADMIN);
    run.fire("provin-browser-fetch", { vin: VIN, at: "1", ids: ["checkcar_vin"] });
    expect(run.gm.xhr).toHaveLength(1);
    run.gm.xhr[0]!.onload!({ status: 403, responseText: "Sorry, you have been blocked" });
    run.flushTimeouts();
    run.fire("provin-browser-fetch", { vin: VIN, at: "2", ids: ["checkcar_vin"] });
    run.flushTimeouts();
    expect(run.gm.xhr).toHaveLength(1);
  });

  it("citiem avotiem atkārtojums pēc pārbaudes lapas paliek", () => {
    const run = runUserscriptAt(ADMIN);
    run.fire("provin-browser-fetch", { vin: VIN, at: "1", ids: ["bidfax"] });
    run.gm.xhr[0]!.onload!({ status: 403, responseText: "Just a moment" });
    run.flushTimeouts();
    expect(run.gm.xhr).toHaveLength(2);
  });
});
