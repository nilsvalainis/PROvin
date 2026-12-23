import "server-only";

import fs from "fs/promises";
import path from "path";
import { get, put } from "@vercel/blob";
import { parseVinCheckDay, type VinCheckDay } from "@/lib/vin-check-stats";

/**
 * Dienas skaitītāji: Blob `site-stats/<mape>/YYYY-MM-DD.json` (lokāli `.data/site-stats/<mape>/`).
 * Lasi-pieskaiti-raksti: pie vienlaicīgiem pieprasījumiem var pazust atsevišķs +1 (statistikai pieņemami).
 */
export type DayCountsDir = "vin-checks" | "order-steps";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function token(): string | null {
  return process.env.BLOB_READ_WRITE_TOKEN?.trim() || null;
}

function localPath(dir: DayCountsDir, date: string): string {
  return path.join(process.cwd(), ".data/site-stats", dir, `${date}.json`);
}

export async function readDayCounts(dir: DayCountsDir, date: string): Promise<VinCheckDay> {
  if (!DATE_RE.test(date)) return { date, counts: {} };
  const t = token();
  if (t) {
    try {
      const res = await get(`site-stats/${dir}/${date}.json`, { access: "private", token: t, useCache: false });
      if (res?.statusCode === 200 && res.stream) return parseVinCheckDay(JSON.parse(await new Response(res.stream).text()), date);
    } catch {
      /* nav vēl */
    }
    if (process.env.VERCEL === "1") return { date, counts: {} };
  }
  try {
    return parseVinCheckDay(JSON.parse(await fs.readFile(localPath(dir, date), "utf8")), date);
  } catch {
    return { date, counts: {} };
  }
}

export async function writeDayCounts(dir: DayCountsDir, day: VinCheckDay): Promise<void> {
  const body = JSON.stringify({ date: day.date, counts: day.counts });
  const t = token();
  if (t) {
    await put(`site-stats/${dir}/${day.date}.json`, body, {
      access: "private",
      token: t,
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: "application/json",
    });
    return;
  }
  if (process.env.VERCEL === "1") return;
  const fp = localPath(dir, day.date);
  await fs.mkdir(path.dirname(fp), { recursive: true });
  await fs.writeFile(fp, body, "utf8");
}
