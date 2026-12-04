/**
 * ReDoS audita regex izpildes laiks (tikai testiem).
 */

import { Worker } from "node:worker_threads";

export const REGEX_PERF_BUDGET_MS = 200;
export const REGEX_EVIL_INPUT_LEN = 50_000;
/** GitHub Actions bieži pārsniedz 2,5 s workerā zem slodzes (sk. lib/regex-redos-audit.test.ts). */
export const REGEX_WORKER_HARD_TIMEOUT_MS =
  typeof process.env.CI === "string" && process.env.CI !== "false" ? 8_000 : 2_500;

export function evilInputForPattern(source: string): string {
  if (/svg|<!--|<\//i.test(source) || /\[\\s\\S\]/.test(source)) {
    return "<!--" + "a".repeat(REGEX_EVIL_INPUT_LEN) + "X";
  }
  if (/\\d\+\(\?:/.test(source) || /\\d\{1,3\}/.test(source)) {
    return "1" + ".".repeat(200) + "2".repeat(REGEX_EVIL_INPUT_LEN);
  }
  if (/EUR|€/i.test(source)) {
    const pad = "x".repeat(Math.max(0, REGEX_EVIL_INPUT_LEN - 40));
    return `01.01.2020 ${pad} 12 345 EUR`;
  }
  if (/@|email/i.test(source)) {
    return `${"a".repeat(REGEX_EVIL_INPUT_LEN)}@${"b".repeat(80)}.com`;
  }
  if (/vin|plate|[A-Z]\{2\}/i.test(source)) {
    return "W0VZCYHZXN6843259" + "0".repeat(REGEX_EVIL_INPUT_LEN);
  }
  return "a".repeat(REGEX_EVIL_INPUT_LEN);
}

export function measureRegexSync(source: string, flags: string, input: string): number {
  const re = new RegExp(source, flags.includes("g") ? flags : `${flags}g`);
  const t0 = performance.now();
  re.test(input);
  if (flags.includes("g")) {
    const reGlobal = new RegExp(source, flags);
    const cap = 500;
    let n = 0;
    while (reGlobal.exec(input) !== null && n++ < cap) {
      /* bounded global passes */
    }
  }
  return performance.now() - t0;
}

export function measureRegexInWorker(
  source: string,
  flags: string,
  input: string,
  hardTimeoutMs: number,
): Promise<{ ms: number; timedOut: boolean; error?: string }> {
  const workerSrc = `
    const { parentPort, workerData } = require('node:worker_threads');
    const { source, flags, input } = workerData;
    const t0 = performance.now();
    try {
      const re = new RegExp(source, flags);
      if (flags.includes('g')) {
        let m; let n = 0;
        while ((m = re.exec(input)) !== null && n++ < 500) {}
      } else {
        re.test(input);
      }
      parentPort.postMessage({ ms: performance.now() - t0, timedOut: false });
    } catch (e) {
      parentPort.postMessage({ ms: performance.now() - t0, timedOut: false, error: String(e) });
    }
  `;
  return new Promise((resolve) => {
    const worker = new Worker(workerSrc, {
      eval: true,
      workerData: { source, flags, input },
    });
    const timer = setTimeout(() => {
      worker.terminate();
      resolve({ ms: hardTimeoutMs, timedOut: true });
    }, hardTimeoutMs);
    worker.on("message", (msg: { ms: number; timedOut: boolean; error?: string }) => {
      clearTimeout(timer);
      worker.terminate();
      resolve(msg);
    });
    worker.on("error", (err) => {
      clearTimeout(timer);
      worker.terminate();
      resolve({ ms: hardTimeoutMs, timedOut: true, error: String(err) });
    });
  });
}

export async function benchmarkRegexPattern(
  source: string,
  flags: string,
  opts?: { input?: string; useWorker?: boolean },
): Promise<{ ms: number; timedOut: boolean; inputLen: number }> {
  const input = opts?.input ?? evilInputForPattern(source);
  const useWorker = opts?.useWorker ?? input.length >= 20_000;
  if (useWorker) {
    const r = await measureRegexInWorker(source, flags, input, REGEX_WORKER_HARD_TIMEOUT_MS);
    return { ms: r.ms, timedOut: r.timedOut, inputLen: input.length };
  }
  const ms = measureRegexSync(source, flags, input);
  return { ms, timedOut: false, inputLen: input.length };
}