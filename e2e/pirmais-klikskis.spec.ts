// Pirmais klikšķis admina sarakstā uzreiz pēc ielādes (24.12): servera HTML nedrīkst tikt pārzīmēts tūlīt pēc hidratācijas.
// Abi testi krīt uz vecā koda. Next/React pārejas sacensību (sk. components/admin/AdminLink.tsx) stabili notestēt nevar.
import { test, expect, fake, paidAuditSession, ADMIN_STATE } from "./support/fixtures";

test.use({ storageState: ADMIN_STATE });

const ROW = 'a[href^="/admin/iriss/pasutijumi/"]:not([href$="/new"])';

test("IRISS pasūtījumi 390 px: rinda pēc hidratācijas ir tas pats elements (pieskāriens netiek pazaudēts)", async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const r = await page.request.post("/api/admin/iriss-pasutijumi", {
    data: { brandModel: "Testauto Pirmais", clientFirstName: "Tests", phone: "+37120000000" },
    headers: { origin: baseURL! },
  });
  expect(r.ok()).toBeTruthy();
  // Lietotājs adminu jau ir atvēris (pārlūks pierakstījis loga platumu); mēra nākamo ielādi.
  await page.goto("/admin/iriss/pasutijumi");
  await expect(page.locator(ROW).locator("visible=true").first()).toBeVisible();

  // Servera HTML rindas saiti atzīmē, kamēr to ievieto parsētājs (pirms React).
  await page.addInitScript((sel) => {
    const w = window as unknown as { __ssrRow?: Element };
    new MutationObserver((_, obs) => {
      const el = document.querySelector(sel);
      if (el) {
        w.__ssrRow = el;
        obs.disconnect();
      }
    }).observe(document, { childList: true, subtree: true });
  }, ROW);
  await page.goto("/admin/iriss/pasutijumi");
  await page.waitForLoadState("load");
  await page.waitForTimeout(1500); // hidratācija un efekti beigušies
  const same = await page.evaluate((sel) => {
    const w = window as unknown as { __ssrRow?: Element };
    return Boolean(w.__ssrRow?.isConnected) && w.__ssrRow === document.querySelector(sel);
  }, ROW);
  // Vecajā kodā telefona rinda pēc hidratācijas tika uzzīmēta no jauna, un šajā brīdī pieskāriens palika bez klikšķa.
  expect(same).toBe(true);
});

test("termiņa teksts sakrīt serverī un pārlūkā arī ar nobīdītu pulksteni (bez React #418)", async ({ page }) => {
  await fake.seedPaidSession(paidAuditSession("cs_test_e2e_klikskis_laiks", { email: "laiks@example.test" }));
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  // Pārlūka pulkstenis diennakti un 95 s priekšā serverim: mainās gan «47 h 59 min», gan «214 d» teksts.
  await page.clock.install({ time: Date.now() + 86_400_000 + 95_000 });
  await page.clock.resume();
  await page.goto("/admin/dashboard");
  // Termiņa poga sarakstā (paraugu vai apmaksātam pasūtījumam): «Nokavēts 214 d», «47 h 2 min» u.tml.
  await expect(page.getByRole("button", { name: /\d+ (d|h)\b/ }).locator("visible=true").first()).toBeVisible();
  await page.waitForTimeout(1000);
  expect(errors.filter((m) => /#418|#423|#425|Hydration/i.test(m))).toEqual([]);
});
