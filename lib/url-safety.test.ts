import { describe, expect, it } from "vitest";

import { isBlockedUrlHostname, isPublicHttpUrl } from "@/lib/url-safety";

describe("isBlockedUrlHostname", () => {
  it("noraida IP, localhost un hostus bez punkta", () => {
    const blocked = [
      "127.0.0.1",
      "10.0.0.1",
      "172.16.0.1",
      "192.168.1.1",
      "169.254.169.254",
      "0.0.0.0",
      "localhost",
      "[::1]",
      "::1",
      "fc00::1",
      "fe80::1",
      "internal",
      "machine.local",
      "svc.cluster.internal",
    ];
    for (const h of blocked) {
      expect(isBlockedUrlHostname(h), h).toBe(true);
    }
  });

  it("atļauj publiskus domēna vārdus", () => {
    expect(isBlockedUrlHostname("www.ss.lv")).toBe(false);
    expect(isBlockedUrlHostname("m.mobile.de")).toBe(false);
    expect(isBlockedUrlHostname("www.openlane.eu")).toBe(false);
    expect(isBlockedUrlHostname("cdn.autobid.de")).toBe(false);
    expect(isBlockedUrlHostname("img-pa.auto1.com")).toBe(false);
    expect(isBlockedUrlHostname("www.autoscout24.de")).toBe(false);
    expect(isBlockedUrlHostname("www.ecarstrade.com")).toBe(false);
  });
});

describe("isPublicHttpUrl", () => {
  it("pieņem likumīgus sludinājumu URL", () => {
    const ok = [
      "https://www.ss.lv/msg/lv/transport/cars/a/b.html",
      "https://www.openlane.eu/en/findcar?makes=volvo",
      "https://www.auto1.com/en/app/merchant/car/ZZ999",
      "https://autobid.de/en/car/1",
      "https://www.autoscout24.de/auto-inserat/example",
      "https://www.ecarstrade.com/vehicle/1",
      "http://www.ss.com/msg/lv/a/b.html",
    ];
    for (const url of ok) {
      expect(isPublicHttpUrl(url), url).toBe(true);
    }
  });

  it("noraida privātos un metadata mērķus", () => {
    const bad = [
      "http://169.254.169.254/latest/meta-data/",
      "http://127.0.0.1:3040/admin",
      "https://10.0.0.1/status",
      "http://2130706433/x",
      "http://0x7f000001/x",
      "http://0177.0.0.1/x",
      "http://[::1]/x",
      "javascript:alert(1)",
    ];
    for (const url of bad) {
      expect(isPublicHttpUrl(url), url).toBe(false);
    }
  });
});