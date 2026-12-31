import { test, expect, fake, paidAuditSession, ADMIN_STATE } from "./support/fixtures";

const VIN = "WVWZZZ3CZJE123456";

test.describe("Admin: pieteikšanās un pasūtījuma atvēršana", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("nepareiza parole noraida, pareiza ielaiž; sarakstā ir pasūtījums un to var atvērt", async ({ page }) => {
    await fake.seedPaidSession(paidAuditSession("cs_test_e2e_list"));
    await page.goto("/admin/login");
    await page.locator("input[name=username]").fill("e2e-admin");
    await page.locator("input[name=password]").fill("nepareiza-parole");
    await page.getByRole("button", { name: "Pieteikties" }).click();
    await expect(page.getByText("Nepareizs lietotājvārds vai parole")).toBeVisible();
    expect(new URL(page.url()).pathname).toBe("/admin/login");

    await page.locator("input[name=password]").fill("e2e-fake-password-1");
    await page.getByRole("button", { name: "Pieteikties" }).click();
    await page.waitForURL((u) => u.pathname === "/admin");

    await page.getByRole("link", { name: /Pasūtījumi/ }).first().click();
    await expect(page.getByText(VIN).locator("visible=true").first()).toBeVisible();
    await expect(page.getByText("99,99 €").locator("visible=true").first()).toBeVisible();
    await page.getByRole("link", { name: "klients@example.test" }).click();
    await page.waitForURL(/\/admin\/orders\/cs_test_e2e_list/);
    await expect(page.getByText("PROVIN AUDITS").locator("visible=true").first()).toBeVisible();
    await expect(page.getByText(VIN).locator("visible=true").first()).toBeVisible();
  });
});

test.describe("Admin: pasūtījums", () => {
  test.use({ storageState: ADMIN_STATE });

  test("lauka labojums saglabājas pēc pārlādes; PDF priekšskats rāda atskaiti", async ({ page }) => {
    await fake.seedPaidSession(paidAuditSession("cs_test_e2e_edit"));
    await page.goto("/admin/orders/cs_test_e2e_edit");
    const name = page.getByPlaceholder("Klienta vārds");
    await expect(name).toHaveValue("Janis Berzins");

    await name.fill("Pēteris Ozols");
    const saved = page.waitForResponse(
      (r) => r.url().includes("/api/admin/order-draft") && r.request().method() === "PATCH" && r.ok(),
    );
    await page.getByRole("button", { name: "Saglabāt", exact: true }).click();
    await saved;

    await page.reload();
    await expect(page.getByPlaceholder("Klienta vārds")).toHaveValue("Pēteris Ozols");

    await page.getByRole("button", { name: "Priekšskats" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText("Priekšskats")).toBeVisible();
    const report = dialog.frameLocator("iframe");
    await expect(report.getByText(VIN).first()).toBeVisible();
    await expect(report.getByText("Transportlīdzekļa audits")).toBeVisible();
  });
  test("otra cilne ar vecākiem datiem nepārraksta jaunāko; sūtīšanas logā ir pareizs adresāts un valoda", async ({
    page,
    context,
  }) => {
    await fake.reset();
    await fake.seedPaidSession(
      paidAuditSession("cs_test_e2e_send", { email: "buyer@example.test", name: "John Smith", locale: "en", vin: "WAUZZZ8K9BA123456" }),
    );
    const saveAndWait = async (p: typeof page) => {
      const saved = p.waitForResponse((r) => r.url().includes("/api/admin/order-draft") && r.request().method() === "PATCH");
      await p.getByRole("button", { name: "Saglabāt", exact: true }).click();
      return saved;
    };

    // A cilne ielādē pasūtījumu; B cilne ielādē to pašu (abas redz vienu un to pašu versiju).
    await page.goto("/admin/orders/cs_test_e2e_send");
    const stale = await context.newPage();
    await stale.goto("/admin/orders/cs_test_e2e_send");
    await expect(stale.getByPlaceholder("Klienta vārds")).toHaveValue("John Smith");

    // A saglabā jaunāku versiju (maina vārdu).
    await page.getByPlaceholder("Klienta vārds").fill("John A. Smith");
    expect((await saveAndWait(page)).ok()).toBe(true);

    // B (vecāki dati, vārds vēl «John Smith») maina TĀLRUNI un saglabā - A labojums nedrīkst pazust.
    await stale.getByPlaceholder("+371...").fill("+37129999999");
    await saveAndWait(stale);

    await page.reload();
    await expect(page.getByPlaceholder("Klienta vārds")).toHaveValue("John A. Smith");
    await expect(page.getByPlaceholder("+371...")).toHaveValue("+37129999999");

    // Sūtīšanas logs (vecajā cilnē): adresāts un valoda no pasūtījuma, nekas netiek nosūtīts.
    await stale.getByRole("button", { name: "Sūtīt atskaiti" }).click();
    const dialog = stale.getByRole("dialog");
    await expect(dialog.getByText("Kam: buyer@example.test")).toBeVisible();
    await expect(dialog.getByRole("tab", { name: "EN" })).toHaveAttribute("aria-selected", "true");
    // 31.12 (Nils): brīdinājumi un neatzīmēti ķekši sūtīšanu neaptur; e-pasts aiziet tikai pēc klikšķa.
    await expect(dialog.getByRole("button", { name: "Sūtīt e-pastu" })).toBeEnabled();
    expect(await fake.mails(), "sūtīšanas loga atvēršana nenosūta e-pastu").toHaveLength(0);
  });
});
