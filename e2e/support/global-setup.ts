import { request, type FullConfig } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { fake } from "./fixtures";
import { quickEvalOrder } from "./quick-evals";

/** Vienreiz piesakās adminā (izdomāti dati) un saglabā sesiju; pieteikšanās limits ir 5 mēģinājumi / 15 min. */
export default async function globalSetup(config: FullConfig) {
  const baseURL = config.projects[0].use.baseURL!;
  await fake.seedPaidSession(quickEvalOrder());
  const ctx = await request.newContext({ baseURL, extraHTTPHeaders: { origin: baseURL } });
  const res = await ctx.post("/api/admin/login", {
    data: { username: "e2e-admin", password: "e2e-fake-password-1" },
  });
  if (!res.ok()) throw new Error(`E2E admin pieteikšanās neizdevās: ${res.status()}`);
  const file = path.join(__dirname, "..", ".auth", "admin.json");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  await ctx.storageState({ path: file });
  await ctx.dispose();
}
