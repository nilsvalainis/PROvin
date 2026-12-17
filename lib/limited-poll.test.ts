import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startLimitedPoll } from "./limited-poll";
import { readFileSync } from "node:fs";

describe("startLimitedPoll (servisa F10 pārlasīšana)", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("apstājas pēc 15 reizēm", () => {
    const c = { n: 0 };
    const tick = vi.fn();
    startLimitedPoll(c, tick, 4000, 15);
    vi.advanceTimersByTime(4000 * 60);
    expect(tick).toHaveBeenCalledTimes(15);
  });

  it("pārstartēts intervāls (renderis) skaitītāju neatiestata", () => {
    const c = { n: 0 };
    const tick = vi.fn();
    for (let i = 0; i < 40; i += 1) {
      const stop = startLimitedPoll(c, tick, 4000, 15);
      vi.advanceTimersByTime(3000);
      stop();
    }
    vi.advanceTimersByTime(4000 * 60 * 0);
    const stop = startLimitedPoll(c, tick, 4000, 15);
    vi.advanceTimersByTime(4000 * 60);
    stop();
    expect(tick.mock.calls.length).toBeLessThanOrEqual(15);
  });
});

describe("servisa skata cilpas aizsardzība", () => {
  it("useScanQueue effect nav atkarīgs no vecāka inline callback; Serviss nodod stabilu onReload ref", () => {
    const hook = readFileSync("components/admin/iriss-autoparks-v2/useScanQueue.ts", "utf8");
    expect(hook).toContain("onUploadedRef");
    expect(hook).not.toMatch(/\[onUploaded,/);
    const serviss = readFileSync("components/admin/iriss-autoparks-v2/AutoparksV2Serviss.tsx", "utf8");
    expect(serviss).toContain("onReloadRef");
    expect(serviss).not.toMatch(/\[waiting, onReload\]/);
  });
});
