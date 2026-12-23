import { test as base, expect, type Page } from "@playwright/test";

const FAKE = `http://127.0.0.1:${process.env.E2E_FAKE_HTTP_PORT || 4510}`;

export type FakeSession = { id: string; params: Record<string, string> };
export type FakeMail = { from: string; to: string[]; subject: string; raw: string };

/** Viltoto pakalpojumu kontrole (Stripe sesijas, SMTP pasts). */
export const fake = {
  async reset() {
    await fetch(`${FAKE}/__control/reset`, { method: "POST" });
  },
  async sessions(): Promise<FakeSession[]> {
    return (await fetch(`${FAKE}/__control/sessions`)).json();
  },
  async mails(): Promise<FakeMail[]> {
    return (await fetch(`${FAKE}/__control/mails`)).json();
  },
  /** Ieliek Stripe pabeigtu (apmaksātu) Checkout sesiju, ko admin redz sarakstā. */
  async seedPaidSession(s: Record<string, unknown> & { id: string }) {
    await fetch(`${FAKE}/__control/seed`, { method: "POST", body: JSON.stringify(s) });
  },
};

/** Vienkāršo MIME e-pastu: atkodē quoted-printable / base64 daļas un atgriež tekstu pārbaudei. */
export function mailText(mail: FakeMail): string {
  let raw = mail.raw;
  raw = raw.replace(/=\r?\n/g, "").replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
  const b64 = [...mail.raw.matchAll(/Content-Transfer-Encoding: base64\r?\n\r?\n([A-Za-z0-9+/=\r\n]+)/gi)].map((m) =>
    Buffer.from(m[1].replace(/\s+/g, ""), "base64").toString("utf8"),
  );
  return [mail.subject, raw, ...b64].join("\n");
}

export const ADMIN_STATE = "e2e/.auth/admin.json";

/** Izdomāts apmaksāts audita pasūtījums (Stripe Checkout sesija) ar pārrakstāmiem laukiem. */
export function paidAuditSession(id: string, over: { email?: string; name?: string; vin?: string; locale?: string } = {}) {
  const email = over.email ?? "klients@example.test";
  return {
    id,
    amount_total: 9999,
    customer_email: email,
    customer_details: { email, name: over.name ?? "Janis Berzins", phone: "+37120000000" },
    locale: over.locale ?? "lv",
    metadata: {
      checkout_line: "premium",
      product_tier: "audits",
      vin: over.vin ?? "WVWZZZ3CZJE123456",
      listing_url: "https://www.ss.lv/msg/lv/transport/cars/vw/golf/abc.html",
      report_delivery: "email",
    },
  };
}

export const test = base.extend({
  // Pārlūks nekad neiet uz ārējiem hostiem (analītika, fonti, kartes) - tikai uz testa serveri.
  context: async ({ context }, use) => {
    await context.route((url) => !["127.0.0.1", "localhost"].includes(url.hostname), (route) => route.abort());
    await use(context);
  },
});

export { expect };

/** Sīkdatņu josla traucē klikšķiem; izvēlas «Tikai nepieciešamās», ja tā redzama. */
export async function dismissCookies(page: Page) {
  const btn = page.getByRole("button", { name: /Tikai nepieciešamās|Only necessary|Nur notwendige|Только необходимые/ });
  await btn.click({ timeout: 4000 }).catch(() => {});
}
