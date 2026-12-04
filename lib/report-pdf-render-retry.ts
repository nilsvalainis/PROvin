import { logRouteError } from "@/lib/api-route-errors";
/**
 * Servera PDF renderēšanas noturība (Chromium vienā procesā: `@sparticuz/chromium` palaiž ar `--single-process`).
 * Ja lapa avarē vai Chromium nogalina atmiņas trūkums, aizveras viss pārlūks un Playwright met
 * "Target page, context or browser has been closed". Tāds mēģinājums ir jāatkārto ar pilnīgi jaunu pārlūku.
 */

const TRANSIENT_BROWSER_ERROR_RE =
  /target page, context or browser has been closed|browser has been closed|target closed|browser has disconnected|page crashed|target crashed|session closed|connection closed/i;

export function isTransientBrowserClosedError(e: unknown): boolean {
  const msg = e instanceof Error ? e.message : typeof e === "string" ? e : "";
  return TRANSIENT_BROWSER_ERROR_RE.test(msg);
}

export type ClosableBrowser = { close(): Promise<void> };

export type FreshBrowserRetryOptions<B extends ClosableBrowser> = {
  launch: () => Promise<B>;
  /** Kopējais mēģinājumu skaits (1 = bez atkārtojuma). */
  maxAttempts?: number;
  /** Atkārto tikai, ja kopš sākuma pagājis mazāk par šo laiku (lai paspētu zem funkcijas maxDuration). */
  retryBudgetMs?: number;
  /** Pauze pirms atkārtojuma, lai OS atbrīvo nogalinātā pārlūka atmiņu. */
  retryDelayMs?: number;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  onRetry?: (attempt: number, error: unknown) => void;
};

/**
 * Katrs mēģinājums: jauns pārlūks -> uzdevums -> pārlūks vienmēr aizvērts (arī kļūdas gadījumā),
 * lai neveiksme neatstātu dzīvus Chromium procesus un neradītu vēl lielāku atmiņas trūkumu.
 */
export async function runWithFreshBrowserRetry<B extends ClosableBrowser, T>(
  task: (browser: B, attempt: number) => Promise<T>,
  opts: FreshBrowserRetryOptions<B>,
): Promise<T> {
  const maxAttempts = Math.max(1, opts.maxAttempts ?? 2);
  const now = opts.now ?? Date.now;
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const started = now();
  for (let attempt = 1; ; attempt++) {
    let browser: B | null = null;
    try {
      browser = await opts.launch();
      return await task(browser, attempt);
    } catch (e) {      logRouteError("report-pdf-render-retry", e);

      const canRetry =
        attempt < maxAttempts &&
        isTransientBrowserClosedError(e) &&
        (opts.retryBudgetMs === undefined || now() - started < opts.retryBudgetMs);
      if (!canRetry) throw e;
      opts.onRetry?.(attempt, e);
    } finally {
      if (browser) await browser.close().catch(() => undefined);
    }
    if (opts.retryDelayMs) await sleep(opts.retryDelayMs);
  }
}

/**
 * Viens renderis vienā funkcijas instancē vienlaikus (Vercel Fluid compute vienā instancē apkalpo vairākus pieprasījumus;
 * divi Chromium vienlaikus 3 GB atmiņā ir galvenais OOM risks). Gaidīšana ir ierobežota: pēc `maxWaitMs`
 * renderis sākas tik un tā, lai pieprasījums neiestrēgtu līdz funkcijas taimautam.
 */
export function createBoundedSerialGate() {
  let tail: Promise<void> = Promise.resolve();
  return async function runExclusive<T>(fn: () => Promise<T>, maxWaitMs: number): Promise<T> {
    const prev = tail;
    let release!: () => void;
    const mine = new Promise<void>((r) => {
      release = r;
    });
    tail = prev.then(() => mine);
    let timer: ReturnType<typeof setTimeout> | undefined;
    await Promise.race([prev, new Promise<void>((r) => (timer = setTimeout(r, maxWaitMs)))]);
    clearTimeout(timer);
    try {
      return await fn();
    } finally {
      release();
    }
  };
}
