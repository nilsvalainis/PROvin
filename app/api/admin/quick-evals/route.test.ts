import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
// Šie testi fiksē garos (pašreizējos) klienta tekstus arī pēc saīsināto ieslēgšanas.
vi.mock("@/lib/listing-peek-short-texts", async (orig) => ({ ...(await orig<typeof import("@/lib/listing-peek-short-texts")>()), LISTING_PEEK_SHORT_TEXTS_ON: false }));

const h = vi.hoisted(() => ({ mail: [] as { to: string; subject: string; text: string; html: string }[], session: true }));
vi.mock("nodemailer", () => ({ default: { createTransport: () => ({ sendMail: async (m: (typeof h.mail)[number]) => void h.mail.push(m) }) } }));
// `after` ārpus pieprasījuma nestrādā; fona pārlasīšana testā nav vajadzīga.
vi.mock("next/server", async (orig) => ({ ...(await orig<typeof import("next/server")>()), after: () => undefined }));
vi.mock("@/lib/admin-auth", () => ({ getAdminSession: async () => (h.session ? { ok: true } : null) }));

const COMMENT = "Pārdevējs ir auto tirgotājs. Bildēs redzams maz.\n\nŠis ir noslēgums.";
const URL_LV = "https://www.ss.lv/msg/lv/transport/cars/skoda/octavia/paraugs.html";
const cwd = process.cwd();
let dir = "";
let peekId = "";

/** Pilns klienta e-pasts, kāds tas bija pirms jaunās lapas. */
const EMAIL = (cta: string[]) => ["Sveiki!", "", "", URL_LV, "", "", COMMENT, "", ...cta, "Ar cieņu,", "PROVIN.LV"].join("\n");
const AUDIT_CTA = ["", "Pirms pirkuma pārbaudiet pilnu auto vēsturi ar PROVIN AUDITU: https://provin.lv/?plan=audits#home-hero", ""];

beforeAll(async () => {
  dir = mkdtempSync(path.join(os.tmpdir(), "qe-api-"));
  vi.spyOn(process, "cwd").mockReturnValue(dir);
  vi.stubEnv("ADMIN_ORDER_DRAFT_DIR", path.join(dir, "drafts"));
  vi.stubEnv("SMTP_HOST", "smtp.example.test");
  vi.stubEnv("SMTP_USER", "x");
  vi.stubEnv("SMTP_PASS", "x");
  vi.stubEnv("SMTP_FROM", "PROVIN.LV <x@example.test>");
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://provin.lv");
  const { createListingPeek } = await import("@/lib/listing-peek-store");
  const r = await createListingPeek({ email: "klients@example.test", phone: "+37120000001", listingUrl: URL_LV, vin: "TMBPARAUGS0000001", heardAbout: "google" });
  if (!r.ok) throw new Error("seed");
  peekId = r.entry.id;
  // Smagie importi šeit, nevis pirmā testa laikā.
  await import("@/app/api/admin/quick-evals/route");
  await import("@/app/api/admin/listing-peek-comment/route");
}, 60_000);
afterAll(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  rmSync(dir, { recursive: true, force: true });
  expect(process.cwd()).toBe(cwd);
});
beforeEach(() => {
  h.mail.length = 0;
  h.session = true;
});

async function post(body: Record<string, unknown>) {
  const { POST } = await import("@/app/api/admin/quick-evals/route");
  const res = await POST(new Request("http://x/api/admin/quick-evals", { method: "POST", body: JSON.stringify({ peekId, ...body }) }));
  return { status: res.status, j: (await res.json()) as { email: { subject: string; text: string }; whatsapp: string } };
}
async function sendMail(body: Record<string, unknown>) {
  const { POST } = await import("@/app/api/admin/listing-peek-comment/route");
  return POST(new Request("http://x/api/admin/listing-peek-comment", { method: "POST", body: JSON.stringify({ id: peekId, ...body }) }));
}
const entry = async () => (await import("@/lib/listing-peek-store")).getListingPeekById(peekId);

describe("sūtīšanas priekšskats", () => {
  it("e-pasts: priekšskats, nosūtītais un līdzšinējais teksts ir viens un tas pats", async () => {
    for (const [offer, cta] of [["audits", AUDIT_CTA], ["none", [""]]] as const) {
      const { j } = await post({ action: "send_preview", comment: COMMENT, offer });
      expect(j.email.text).toBe(EMAIL([...cta]));
      expect(h.mail).toHaveLength(0);
      expect((await sendMail({ comment: COMMENT, offer })).status).toBe(200);
      expect(h.mail).toHaveLength(1);
      expect(h.mail[0]).toMatchObject({ to: "klients@example.test", subject: j.email.subject, text: j.email.text });
      expect(j.email.subject).toBe("PROVIN · Īss komentārs par sludinājumu");
      h.mail.length = 0;
    }
  });

  it("WhatsApp: esošais šablons ar atbildi iekšā", async () => {
    const { j } = await post({ action: "send_preview", comment: COMMENT, offer: "audits" });
    const { previewMessage } = await import("@/lib/messages/resolve-message");
    const questions = "Jautājumi: rakstiet šeit vai info@provin.lv.";
    expect(j.whatsapp).toBe(previewMessage("wa.listing_peek", { komentars: COMMENT, jautajumu_rinda: questions })!.text);
    expect(j.whatsapp.startsWith("Sveiki!\n\nPārdevējs")).toBe(true);
    expect(j.whatsapp.endsWith("Ar cieņu,\nPROVIN.LV")).toBe(true);
  });

  it("priekšskats neko nemaina un nesūta", async () => {
    const before = JSON.stringify(await entry());
    await post({ action: "send_preview", comment: COMMENT, offer: "dealer" });
    expect(JSON.stringify(await entry())).toBe(before);
    expect(h.mail).toHaveLength(0);
  });
});

describe("atbildēts", () => {
  it("WhatsApp atzīme saglabā tekstu un kanālu bez e-pasta; vēlāks e-pasts kanālu nomaina", async () => {
    expect((await post({ action: "mark_sent", comment: COMMENT })).status).toBe(200);
    expect(await entry()).toMatchObject({ status: "completed", comment: COMMENT, commentVia: "whatsapp" });
    expect(h.mail).toHaveLength(0);
    await sendMail({ comment: COMMENT, offer: "none" });
    expect((await entry())?.commentVia).toBeUndefined();
  });

  it("tukšu atbildi neatzīmē; bez admina neko nedara", async () => {
    expect((await post({ action: "mark_sent", comment: "īss" })).status).toBe(400);
    h.session = false;
    expect((await post({ action: "send_preview", comment: COMMENT })).status).toBe(401);
    expect((await post({ action: "mark_sent", comment: COMMENT })).status).toBe(401);
  });
});

describe("statuss un kontakti", () => {
  it("maina tikai uz zināmu statusu; nederīgu e-pastu nesaglabā", async () => {
    expect((await post({ action: "set_status", status: "rejected" })).status).toBe(200);
    expect((await entry())?.status).toBe("rejected");
    expect((await post({ action: "set_status", status: "cits" })).status).toBe(400);
    expect((await post({ action: "save_contact", email: "nav-epasts", phone: "" })).status).toBe(400);
    expect((await post({ action: "save_contact", email: "Jauns@example.test", phone: "+37120000009" })).status).toBe(200);
    expect(await entry()).toMatchObject({ email: "jauns@example.test", phone: "+37120000009", status: "rejected" });
    h.session = false;
    expect((await post({ action: "set_status", status: "completed" })).status).toBe(401);
  });
});

describe("pabeigts tikai ar atbildi vai iemeslu", () => {
  it("bez atbildes un bez iemesla nepabeidz; ar iemeslu pabeidz, atjaunojot iemesls pazūd", async () => {
    const { createListingPeek } = await import("@/lib/listing-peek-store");
    const r = await createListingPeek({ email: "cits-klients@example.test", phone: "", listingUrl: `${URL_LV}?b=1`, vin: "TMBPARAUGS0000002", heardAbout: "google" });
    if (!r.ok) throw new Error("seed");
    const id = r.entry.id;
    const call = async (body: Record<string, unknown>) => {
      const { POST } = await import("@/app/api/admin/quick-evals/route");
      return (await POST(new Request("http://x/api/admin/quick-evals", { method: "POST", body: JSON.stringify({ peekId: id, ...body }) }))).status;
    };
    const get = async () => (await import("@/lib/listing-peek-store")).getListingPeekById(id);
    expect(await call({ action: "set_status", status: "completed" })).toBe(400);
    expect(await call({ action: "set_status", status: "completed", reason: "izdomats" })).toBe(400);
    expect((await get())?.status).not.toBe("completed");
    expect(await call({ action: "set_status", status: "completed", reason: "duplicate" })).toBe(200);
    expect(await get()).toMatchObject({ status: "completed", closedReason: "duplicate" });
    // Atjaunots un atkal pabeigts («Atsaukt») - iemesls nepazūd.
    expect(await call({ action: "set_status", status: "in_progress" })).toBe(200);
    expect(await call({ action: "set_status", status: "completed" })).toBe(200);
    expect((await get())?.closedReason).toBe("duplicate");
  });
});

describe("melnraksts", () => {
  const summary = async () => (await (await import("@/lib/quick-eval-store")).readQuickEval(peekId))?.summary;
  it("saglabā, vai tekstu rakstījis cilvēks; pārējie lauki paliek", async () => {
    await post({ action: "summary_save", comment: "Mans teksts.", offer: "dealer" });
    expect(await summary()).toMatchObject({ comment: { text: "Mans teksts.", source: "manual" }, offer: "dealer" });
    await post({ action: "summary_save", listingRemoved: true });
    expect(await summary()).toMatchObject({ comment: { text: "Mans teksts." }, offer: "dealer", listingRemoved: true });
    await post({ action: "summary_save", listingRemoved: false });
    expect((await summary())?.listingRemoved).toBeUndefined();
    await post({ action: "summary_save", comment: "No signāliem.", source: "template" });
    expect((await summary())?.comment?.source).toBe("template");
  });
});

describe("teikumi kopējā šablonu krātuvē", () => {
  const api = async (method: "POST" | "PUT" | "DELETE", id: string | null, body?: unknown) => {
    const req = new Request("http://x", { method, ...(body ? { body: JSON.stringify(body) } : {}) });
    if (!id) return (await import("@/app/api/admin/message-templates/route")).POST(req);
    const m = await import("@/app/api/admin/message-templates/[id]/route");
    return (method === "PUT" ? m.PUT : m.DELETE)(req, { params: Promise.resolve({ id }) });
  };
  const library = async () => {
    const { buildListingPeekLibrary } = await import("@/lib/listing-peek-library");
    return buildListingPeekLibrary(await (await import("@/lib/messages/message-templates-store")).readMessageTemplatesDoc());
  };
  const seller = async () => (await library()).topics.find((t) => t.id === "seller")!.phrases;

  it("savs teikums: pielikt, labot, dzēst; citi šabloni paliek", async () => {
    expect((await api("PUT", "peek.closer", { body: "Mans noslēgums klientam." })).status).toBe(200);
    const made = (await (await api("POST", null, { topic: "seller", label: "Tirgotājs", body: "Pārdevējs ir tirgotājs." })).json()) as { id: string };
    expect((await seller()).at(-1)).toMatchObject({ label: "Tirgotājs", text: "Pārdevējs ir tirgotājs." });
    expect((await api("PUT", made.id, { body: "Pārdevējs ir liels tirgotājs." })).status).toBe(200);
    expect((await seller()).at(-1)).toMatchObject({ label: "Tirgotājs", text: "Pārdevējs ir liels tirgotājs." });
    expect((await api("PUT", made.id, { body: "Cena ir 5000 €." })).status).toBe(400);
    expect((await api("DELETE", made.id)).status).toBe(200);
    expect((await seller()).some((p) => p.custom)).toBe(false);
    expect((await library()).closer).toBe("Mans noslēgums klientam.");
    expect((await api("DELETE", "peek.closer")).status).toBe(404);
  });

  it("koda teikumu labo un atjauno; aizliegto nesaglabā", async () => {
    const id = "peek.phrase.seller-labs";
    expect((await api("PUT", id, { body: "Atbildēsim 2 stundu laikā." })).status).toBe(400);
    expect((await api("PUT", id, { body: "Pārdevējam ir labas atsauksmes." })).status).toBe(200);
    expect((await seller())[0]).toMatchObject({ text: "Pārdevējam ir labas atsauksmes.", edited: true });
    const reset = await import("@/app/api/admin/message-templates/[id]/reset/route");
    await reset.POST(new Request("http://x", { method: "POST" }), { params: Promise.resolve({ id }) });
    expect((await seller())[0]!.edited).toBeUndefined();
  });
});

describe("atgādinājums klientam", () => {
  it("tikai pēc 3 dienām, tikai ar tekstu un tikai vienreiz; satura brīdinājums neaptur (31.12)", async () => {
    const { createListingPeek, markListingPeekCommentSent, getListingPeekById } = await import("@/lib/listing-peek-store");
    const r = await createListingPeek({ email: "atgadinat@example.test", phone: "", listingUrl: `${URL_LV}?c=1`, vin: "TMBPARAUGS0000003", heardAbout: "google" });
    if (!r.ok) throw new Error("seed");
    const id = r.entry.id;
    const call = async (body: Record<string, unknown>) => {
      const { POST } = await import("@/app/api/admin/quick-evals/route");
      const res = await POST(new Request("http://x/api/admin/quick-evals", { method: "POST", body: JSON.stringify({ peekId: id, ...body }) }));
      return { status: res.status, j: (await res.json()) as Record<string, unknown> };
    };
    const TEXT = "Atgādinām par iepriekš nosūtīto komentāru. Ja ir jautājumi, atbildiet uz šo e-pastu.";
    expect((await call({ action: "reminder_send", comment: TEXT })).status).toBe(409); // atbilde vēl nav nosūtīta
    await markListingPeekCommentSent(id, "Pārdevējs ir auto tirgotājs. Bildēs redzams maz.");
    expect((await call({ action: "reminder_send", comment: TEXT })).status).toBe(409); // vēl nav 3 dienu
    // Atbilde nosūtīta pirms 4 dienām.
    const { updateListingPeekStatus } = await import("@/lib/listing-peek-store");
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.now() + 4 * 24 * 3600_000);
    try {
      expect((await call({ action: "reminder_send", comment: "" })).status).toBe(400);
      expect((await call({ action: "reminder_preview", comment: "Atbildēsim 24 h laikā." })).status).toBe(200);
      h.mail.length = 0;
      expect((await call({ action: "reminder_send", comment: TEXT })).status).toBe(200);
      expect(h.mail).toHaveLength(1);
      expect(h.mail[0]!.to).toBe("atgadinat@example.test");
      expect((await call({ action: "reminder_send", comment: TEXT })).status).toBe(409); // vienreiz
      expect(h.mail).toHaveLength(1);
      expect((await getListingPeekById(id))?.reminderSentAt).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
    void updateListingPeekStatus;
  });
});

describe("sludinājuma saites maiņa", () => {
  it("jaunā saite kļūst aktīva, vecā paliek vēsturē; nederīgu nesaglabā", async () => {
    const { createListingPeek, getListingPeekById } = await import("@/lib/listing-peek-store");
    const r = await createListingPeek({ email: "jauna-saite@example.test", phone: "", listingUrl: `${URL_LV}?d=1`, vin: "TMBPARAUGS0000004", heardAbout: "google" });
    if (!r.ok) throw new Error("seed");
    const id = r.entry.id;
    const old = r.entry.listingUrl;
    const call = async (url: string) => {
      const { POST } = await import("@/app/api/admin/quick-evals/route");
      return (await POST(new Request("http://x/api/admin/quick-evals", { method: "POST", body: JSON.stringify({ peekId: id, action: "change_listing", url }) }))).status;
    };
    expect(await call("nav-saite")).toBe(400);
    expect((await getListingPeekById(id))?.listingUrl).toBe(old);
    const fresh = "https://www.ss.lv/msg/lv/transport/cars/skoda/octavia/jauns.html";
    expect(await call(fresh)).toBe(200);
    const after = await getListingPeekById(id);
    expect(after?.listingUrl).toBe(fresh);
    expect(after?.previousListingUrls).toEqual([old]);
  });
});
