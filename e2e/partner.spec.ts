import { request } from "@playwright/test";
import { test, expect, ADMIN_STATE } from "./support/fixtures";

const BASE = `http://localhost:${process.env.E2E_APP_PORT || 4600}`;

test("partneris: pirkums pie dubultklikšķa noraksta atlikumu tikai vienu reizi", async ({ page }) => {
  // Partneris un atlikums 100,00 € - caur admin API (izdomāti dati).
  const admin = await request.newContext({ baseURL: BASE, storageState: ADMIN_STATE, extraHTTPHeaders: { origin: BASE } });
  const created = await admin.post("/api/admin/partners", {
    data: {
      companyName: "E2E Partner SIA",
      companyReg: "40000000001",
      companyAddress: "Testa iela 2, Riga",
      contactName: "Partneris Testers",
      email: "partner@example.test",
      phone: "+37120000001",
      password: "E2e-partner-pass-1",
    },
  });
  expect(created.status()).toBe(201);
  const partnerId = (await created.json()).partner.id as string;
  const topup = await admin.post(`/api/admin/partners/${partnerId}/wallet`, {
    data: { amount: "100", note: "e2e sākuma atlikums", key: "e2e_topup_0001" },
  });
  expect(topup.ok()).toBe(true);

  await page.goto("/lv/partneriem");
  await page.getByRole("button", { name: "Tikai nepieciešamās" }).click({ timeout: 4000 }).catch(() => {});
  await page.locator("input[type=email]").first().fill("partner@example.test");
  await page.locator("input[type=password]").fill("E2e-partner-pass-1");
  await page.getByRole("button", { name: "IEIET" }).click();
  await page.waitForURL(/\/partneriem\/konts/);
  await expect(page.getByText("Atlikums 100,00 €")).toBeVisible();

  // Dīlera dati (PRO) 24,99 €: valoda, PIRKT, VIN, divreiz uzreiz uz apstiprinājuma.
  await page.getByLabel("Atskaites valoda").last().selectOption("lv");
  await page.getByRole("button", { name: "PIRKT" }).last().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByPlaceholder("17 RAKSTZĪMES").fill("WVWZZZ3CZJE123456");
  const purchases: string[] = [];
  page.on("request", (r) => r.method() === "POST" && /\/api\/partner\/wallet\/purchase/.test(r.url()) && purchases.push(r.url()));
  await dialog.getByRole("button", { name: "PIRKT 24,99 €" }).dblclick();

  await expect(page.getByText("Atlikums 75,01 €")).toBeVisible();
  const wallet = await (await admin.get(`/api/admin/partners/${partnerId}/wallet`)).json();
  expect(wallet.wallet.balanceCents, "noraksta 24,99 € vienreiz, nevis divreiz").toBe(7501);
  expect(wallet.wallet.spentTotalCents).toBe(2499);
  expect(purchases.length, "pirkuma pieprasījums nosūtīts").toBeGreaterThan(0);

  await admin.dispose();
});
