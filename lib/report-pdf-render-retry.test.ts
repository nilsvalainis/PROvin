import { describe, expect, it } from "vitest";

import { createBoundedSerialGate, isTransientBrowserClosedError, runWithFreshBrowserRetry } from "@/lib/report-pdf-render-retry";

const CLOSED_MSG =
  'page.setContent: Target page, context or browser has been closed\nCall log:\n  - setting frame content, waiting until "load"';

type FakeBrowser = { id: number; closed: boolean; close(): Promise<void> };

function fakeLauncher() {
  const browsers: FakeBrowser[] = [];
  const launch = async (): Promise<FakeBrowser> => {
    const b: FakeBrowser = {
      id: browsers.length + 1,
      closed: false,
      async close() {
        b.closed = true;
      },
    };
    browsers.push(b);
    return b;
  };
  return { browsers, launch };
}

describe("isTransientBrowserClosedError", () => {
  it("atpazīst produkcijas kļūdu un līdzīgas pārlūka avārijas", () => {
    expect(isTransientBrowserClosedError(new Error(CLOSED_MSG))).toBe(true);
    expect(isTransientBrowserClosedError(new Error("browser.newContext: Browser has been closed"))).toBe(true);
    expect(isTransientBrowserClosedError(new Error("page.pdf: Target crashed"))).toBe(true);
    expect(isTransientBrowserClosedError(new Error("Page crashed"))).toBe(true);
  });

  it("neatkārto taimautu un citas kļūdas", () => {
    expect(isTransientBrowserClosedError(new Error("page.setContent: Timeout 50000ms exceeded."))).toBe(false);
    expect(isTransientBrowserClosedError(new Error("ENOENT: no such file"))).toBe(false);
    expect(isTransientBrowserClosedError(undefined)).toBe(false);
  });
});

describe("runWithFreshBrowserRetry", () => {
  it("pārlūks aizveras setContent laikā -> otrs mēģinājums ar jaunu pārlūku izdodas", async () => {
    const { browsers, launch } = fakeLauncher();
    const retries: number[] = [];
    const out = await runWithFreshBrowserRetry(
      async (b, attempt) => {
        if (attempt === 1) throw new Error(CLOSED_MSG);
        return `pdf-from-browser-${b.id}`;
      },
      { launch, maxAttempts: 2, retryDelayMs: 0, onRetry: (a) => retries.push(a) },
    );
    expect(out).toBe("pdf-from-browser-2");
    expect(browsers).toHaveLength(2);
    expect(browsers.every((b) => b.closed)).toBe(true);
    expect(retries).toEqual([1]);
  });

  it("ja arī otrs mēģinājums avarē, kļūda nonāk līdz lietotājam un nav vairāk par 2 pārlūkiem", async () => {
    const { browsers, launch } = fakeLauncher();
    await expect(
      runWithFreshBrowserRetry(
        async () => {
          throw new Error(CLOSED_MSG);
        },
        { launch, maxAttempts: 2, retryDelayMs: 0 },
      ),
    ).rejects.toThrow("Target page, context or browser has been closed");
    expect(browsers).toHaveLength(2);
    expect(browsers.every((b) => b.closed)).toBe(true);
  });

  it("taimauts netiek atkārtots, pārlūks aizvērts", async () => {
    const { browsers, launch } = fakeLauncher();
    await expect(
      runWithFreshBrowserRetry(
        async () => {
          throw new Error("page.setContent: Timeout 50000ms exceeded.");
        },
        { launch, maxAttempts: 2, retryDelayMs: 0 },
      ),
    ).rejects.toThrow("Timeout");
    expect(browsers).toHaveLength(1);
    expect(browsers[0].closed).toBe(true);
  });

  it("neatkārto, ja laika budžets jau iztērēts (jāpaspēj zem maxDuration)", async () => {
    const { browsers, launch } = fakeLauncher();
    let t = 0;
    await expect(
      runWithFreshBrowserRetry(
        async () => {
          t += 60_000;
          throw new Error(CLOSED_MSG);
        },
        { launch, maxAttempts: 2, retryBudgetMs: 45_000, retryDelayMs: 0, now: () => t },
      ),
    ).rejects.toThrow("has been closed");
    expect(browsers).toHaveLength(1);
    expect(browsers[0].closed).toBe(true);
  });

  it("aizvēršanas kļūda neaizsedz rezultātu", async () => {
    const out = await runWithFreshBrowserRetry(async () => "ok", {
      launch: async () => ({
        close: async () => {
          throw new Error("already closed");
        },
      }),
    });
    expect(out).toBe("ok");
  });

  it("palaišanas avārija tiek atkārtota", async () => {
    let n = 0;
    const out = await runWithFreshBrowserRetry(async () => "ok", {
      launch: async () => {
        n += 1;
        if (n === 1) throw new Error("browserType.launch: Target page, context or browser has been closed");
        return { close: async () => undefined };
      },
      retryDelayMs: 0,
    });
    expect(out).toBe("ok");
    expect(n).toBe(2);
  });
});

describe("createBoundedSerialGate", () => {
  it("vienā instancē renderi neiet paralēli", async () => {
    const gate = createBoundedSerialGate();
    let active = 0;
    let maxActive = 0;
    const order: string[] = [];
    const job = (name: string) => async () => {
      active += 1;
      maxActive = Math.max(maxActive, active);
      order.push(`start-${name}`);
      await new Promise((r) => setTimeout(r, 10));
      order.push(`end-${name}`);
      active -= 1;
      return name;
    };
    const res = await Promise.all([gate(job("a"), 5_000), gate(job("b"), 5_000), gate(job("c"), 5_000)]);
    expect(res).toEqual(["a", "b", "c"]);
    expect(maxActive).toBe(1);
    expect(order).toEqual(["start-a", "end-a", "start-b", "end-b", "start-c", "end-c"]);
  });

  it("kļūda neiesaldē rindu", async () => {
    const gate = createBoundedSerialGate();
    await expect(
      gate(async () => {
        throw new Error("x");
      }, 5_000),
    ).rejects.toThrow("x");
    await expect(gate(async () => "next", 5_000)).resolves.toBe("next");
  });

  it("gaidīšana ir ierobežota: pēc maxWait sāk tik un tā", async () => {
    const gate = createBoundedSerialGate();
    let releaseFirst!: () => void;
    const first = gate(() => new Promise<string>((r) => (releaseFirst = () => r("first"))), 5_000);
    const second = await gate(async () => "second", 20);
    expect(second).toBe("second");
    releaseFirst();
    await expect(first).resolves.toBe("first");
  });
});
