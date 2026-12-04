import { request } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { dirname } from "node:path";
import { resetResults } from "./results-store";

const HERE = dirname(fileURLToPath(import.meta.url));
const ADMIN_STATE = join(HERE, ".artifacts/admin-storage.json");

const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3040";

export default async function globalSetup(): Promise<void> {
  resetResults(baseURL);
  mkdirSync(join(HERE, ".artifacts"), { recursive: true });

  const deadline = Date.now() + 180_000;
  const ctx = await request.newContext();
  while (Date.now() < deadline) {
    try {
      const res = await ctx.get(`${baseURL}/lv`, { timeout: 5000 });
      if (res.ok()) break;
    } catch {
      // gaida dev serveri
    }
    await new Promise((r) => setTimeout(r, 2000));
  }

  const loginCtx = await request.newContext({ baseURL });
  const login = await loginCtx.post(`${baseURL}/api/admin/login`, {
    data: { username: "admin", password: "provin-local-dev" },
    headers: {
      Origin: baseURL,
      Referer: `${baseURL}/admin/login`,
    },
  });
  if (!login.ok()) {
    const body = await login.text();
    console.warn(
      `[ios-axe] Admin login global-setup izlaists (${login.status()}): ${body.slice(0, 120)}`,
    );
    await loginCtx.storageState({ path: ADMIN_STATE });
    await loginCtx.dispose();
    await ctx.dispose();
    return;
  }
  await loginCtx.storageState({ path: ADMIN_STATE });
  await loginCtx.dispose();
  await ctx.dispose();
}

export { ADMIN_STATE };