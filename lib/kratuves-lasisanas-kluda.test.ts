import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * 23.12: lasīšanas kļūda (429, tīkls, bojāts JSON) agrāk kļuva par «tukšs dokuments», un nākamais raksts
 * izdzēsa visus ierakstus. Katrai naudas / klientu / pasūtījumu krātuvei: kļūda = nekas netiek rakstīts,
 * paralēls raksts = saglabājas abi ieraksti.
 */
vi.mock("@vercel/blob", async () => (await import("@/lib/test-fake-blob")).fakeBlobModule);
vi.mock("@/lib/admin-orders-flags-index-store", () => ({ invalidateOrderFlags: async () => undefined }));
vi.mock("@/lib/pdf-text-extract-server", () => ({ extractPdfTextOnServer: async () => "" }));
vi.mock("@/lib/iriss-pavadzimes-dropbox", () => ({
  isDropboxConfigured: () => false,
  listDropboxPavadzimes: async () => ({ ok: false, error: "off" }),
  downloadDropboxFile: async () => null,
}));

import { fakeBlob } from "@/lib/test-fake-blob";

const SID = "cs_test_a1B2c3";
const D = "admin-order-drafts/";
const PID = "11111111-1111-4111-8111-111111111111";
const HASH = "a".repeat(64);
const NOW = "2026-12-23T10:00:00.000Z";

const ENV = {
  VERCEL: "1",
  BLOB_READ_WRITE_TOKEN: "test-token",
  ADMIN_ORDER_DRAFT_BLOB_PREFIX: "admin-order-drafts",
};

// Moduļu ielāde uz lēna servera nedrīkst ieskaitīties testa laikā.
beforeAll(async () => {
  await import("@/lib/listing-peek-store");
  await import("@/lib/admin-manual-orders");
  await import("@/lib/order-upsell-store");
  await import("@/lib/invoice-counter");
  await import("@/lib/client-report-sends");
  await import("@/lib/admin-unpaid-reminder-store");
  await import("@/lib/quick-eval-service");
  await import("@/lib/iriss-pavadzimes-store");
  await import("@/lib/iriss-logistics-store");
  await import("@/lib/iriss-piedavajumi-store");
  await import("@/lib/client-link-store");
}, 120_000);

beforeEach(() => {
  fakeBlob.reset();
  for (const [k, v] of Object.entries(ENV)) vi.stubEnv(k, v);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const peek = (id: string, status = "new") => ({
  id,
  email: `${id}@example.test`,
  phone: "",
  listingUrl: "https://www.ss.lv/msg/lv/transport/cars/audi/a4/abcde.html",
  createdAt: "2026-12-20T10:00:00.000Z",
  status,
  source: "listing_peek",
});
const manual = (id: string, extra: object = {}) => ({ id, created: 1_760_000_000, amountTotal: 7999, currency: "EUR", updatedAt: NOW, ...extra });
const offer = (kind: string, status = "open") => ({
  token: "b".repeat(32),
  kind,
  chargeCents: 2000,
  priorCents: 0,
  targetCents: 9999,
  targetLine: "audit",
  createdAt: NOW,
  expiresAt: "2099-01-01T00:00:00.000Z",
  status,
});
const waybill = (id: string) => ({ id, number: id.toUpperCase(), plate: "B 193", source: "upload", fileName: `${id}.pdf`, vin: "", brandModel: "", updatedAt: NOW });
const car = (id: string) => ({ id, source: "auction", vin: "", notes: "", status: "organize_pickup", createdAt: NOW, updatedAt: NOW });
const send = (version: number) => ({ version, sentAt: NOW, to: "klients@example.test", filename: "a.pdf", lang: "lv", bytes: 1 });

type Case = {
  name: string;
  file: string;
  /** Dokuments ar esošiem datiem. */
  doc: unknown;
  /** Paralēla instance pa to laiku ieraksta vēl kaut ko. */
  concurrent: unknown;
  write: () => Promise<unknown>;
  /** Pēc raksta: esošais, paralēlais un jaunais. */
  expectAll: (doc: never) => void;
};

const cases: Case[] = [
  {
    name: "ātro vērtējumu pieteikumi",
    file: "listing-peeks/index.json",
    doc: { version: 1, updatedAt: NOW, entries: [peek("p1"), peek("p2")] },
    concurrent: { version: 1, updatedAt: NOW, entries: [peek("p3"), peek("p1"), peek("p2")] },
    write: async () => (await import("@/lib/listing-peek-store")).createListingPeek({
        email: "jauns@example.test",
        phone: "",
        listingUrl: "https://www.ss.lv/msg/lv/transport/cars/bmw/x5/abcde.html",
        vin: "WVWZZZ1JZ3W386752",
        heardAbout: "google",
      }),
    expectAll: (d: { entries: { email: string }[] }) =>
      expect(d.entries.map((e) => e.email.split("@")[0])).toEqual(["jauns", "p3", "p1", "p2"]),
  },
  {
    name: "manuālie pasūtījumi",
    file: `${D}manual_orders_index.json`,
    doc: { version: 1, updatedAt: NOW, orders: [manual("manual_order_1_a")] },
    concurrent: { version: 1, updatedAt: NOW, orders: [manual("manual_order_1_a"), manual("manual_order_2_b")] },
    write: async () => (await import("@/lib/admin-manual-orders")).createManualOrder({ amountTotal: 6999 }),
    expectAll: (d: { orders: { id: string; amountTotal: number }[] }) => {
      expect(d.orders.map((o) => o.amountTotal)).toEqual([6999, 7999, 7999]);
      expect(d.orders.slice(1).map((o) => o.id)).toEqual(["manual_order_1_a", "manual_order_2_b"]);
    },
  },
  {
    name: "piepirkumi",
    file: `${D}order_upsell/${SID}.json`,
    doc: { parentSessionId: SID, offers: { dealer_to_audit: offer("dealer_to_audit") } },
    concurrent: { parentSessionId: SID, offers: { dealer_to_audit: offer("dealer_to_audit"), mini_to_dealer: offer("mini_to_dealer", "paid") } },
    write: async () =>
      (await import("@/lib/order-upsell-store")).settleUpsellOffer({ sessionId: SID, kind: "dealer_to_audit", status: "paid", stripeSessionId: "cs_test_pay" }),
    expectAll: (d: { offers: Record<string, { status: string }> }) =>
      expect([d.offers.dealer_to_audit!.status, d.offers.mini_to_dealer!.status]).toEqual(["paid", "paid"]),
  },
  {
    name: "rēķinu skaitītājs",
    file: `${D}_meta/invoice-year-sequence.json`,
    doc: { "2025": 40, "2026": 318 },
    concurrent: { "2025": 40, "2026": 319 },
    write: async () => (await import("@/lib/invoice-counter")).nextInvoiceSequenceForYear(2026, "invoice-year-sequence.json"),
    expectAll: (d: Record<string, number>) => expect(d).toMatchObject({ "2025": 40, "2026": 320 }),
  },
  {
    name: "nosūtīto atskaišu žurnāls",
    file: `${D}client-report-sends/${SID}.json`,
    doc: [send(1)],
    concurrent: [send(1), send(2)],
    write: async () => {
      const { version: _v, ...entry } = send(0);
      return (await import("@/lib/client-report-sends")).recordClientReportSend(SID, entry as never, new Uint8Array([1]));
    },
    expectAll: (d: { version: number }[]) => expect(d.map((x) => x.version)).toEqual([1, 2, 3]),
  },
  {
    name: "neapmaksāto atgādinājumi",
    file: `${D}unpaid_reminders/v1.json`,
    doc: { version: 1, updatedAt: NOW, records: [{ sessionId: "cs_test_u1", email: "a@example.test", vin: "", createdAt: new Date().toISOString(), hidden: true }] },
    concurrent: {
      version: 1,
      updatedAt: NOW,
      records: ["cs_test_u1", "cs_test_u2"].map((sessionId) => ({ sessionId, email: "", vin: "", createdAt: new Date().toISOString(), hidden: true })),
    },
    write: async () =>
      (await import("@/lib/admin-unpaid-reminder-store")).hideUnpaidReminderGroup({ sessionId: "cs_test_u3", aliasSessionIds: [], email: "", vin: "" }),
    expectAll: (d: { records: { sessionId: string }[] }) =>
      expect(d.records.map((x) => x.sessionId)).toEqual(["cs_test_u1", "cs_test_u2", "cs_test_u3"]),
  },
  {
    name: "ātrā vērtējuma dokuments",
    file: "quick-evals/11111111-1111-4111-8111-111111111111.json",
    doc: { peekId: PID, vin: "WVWZZZ1JZ3W386752", createdAt: NOW, updatedAt: NOW, reusedFrom: [] },
    concurrent: { peekId: PID, vin: "WVWZZZ1JZ3W386752", ltab: { at: NOW, mark: "clean" }, createdAt: NOW, updatedAt: NOW },
    write: async () => (await import("@/lib/quick-eval-service")).setQuickEvalCcVin(PID, 4),
    expectAll: (d: { vin: string; ltab: { mark: string }; ccVin: { count: number } }) =>
      expect([d.vin, d.ltab.mark, d.ccVin.count]).toEqual(["WVWZZZ1JZ3W386752", "clean", 4]),
  },
  {
    name: "pavadzīmju indekss",
    file: "iriss-pavadzimes/index.json",
    doc: { version: 1, updatedAt: NOW, items: [waybill("p100001")], deleted: [{ id: "vecs", number: "VECS", plate: "", dropboxId: "", at: NOW, by: "x" }] },
    concurrent: { version: 1, updatedAt: NOW, items: [waybill("p100001"), waybill("p100002")] },
    write: async () => (await import("@/lib/iriss-pavadzimes-store")).uploadIrissPavadzime({ fileName: "jauna.pdf", bytes: Buffer.from("x"), plate: "B 762" }),
    expectAll: (d: { items: { id: string }[] }) => {
      expect(d.items).toHaveLength(3);
      expect(d.items.map((x) => x.id)).toEqual(expect.arrayContaining(["p100001", "p100002"]));
    },
  },
  {
    name: "loģistikas auto",
    file: "iriss-logistics/orders.json",
    doc: { version: 1, items: [car("o1")] },
    concurrent: { version: 1, items: [car("o1"), car("o2")] },
    write: async () => (await import("@/lib/iriss-logistics-store")).upsertLogisticsOrder({ id: "o1", notes: "zvanīt" }),
    expectAll: (d: { items: { id: string; notes: string }[] }) => expect(d.items.map((x) => `${x.id}:${x.notes}`)).toEqual(["o1:zvanīt", "o2:"]),
  },
  {
    name: "klienta maksājuma saite",
    file: `${D}client_links/${HASH}.json`,
    doc: { tokenHash: HASH, createdAt: NOW, expiresAt: "2099-01-01T00:00:00.000Z", status: "open", productName: "AUDITS", amountCents: 7999, recipientChannel: "email", recipient: "a@example.test", prefillVin: "", prefillListingUrl: "", require: {} },
    concurrent: null,
    write: async () => (await import("@/lib/client-link-store")).consumeClientLinkByHash(HASH, "cs_test_paid"),
    expectAll: (d: { status: string }) => expect(d.status).toBe("paid"),
  },
];

/** Salīdzināšanai: ierakstu skaits un skaitļi, bez laikiem un nejaušiem id. */
function shape(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(shape);
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shape(x)]));
  return typeof v === "number" ? v : typeof v;
}

describe.each(cases)("$name", ({ file, doc, concurrent, write, expectAll }) => {
  it("lasīšanas kļūda: esošie dati paliek neskarti", async () => {
    fakeBlob.set(file, doc);
    fakeBlob.failReads.add(file);
    await write().catch(() => undefined);
    expect(fakeBlob.json(file)).toEqual(JSON.parse(JSON.stringify(doc)));
  });

  it("bojāts JSON netiek pārrakstīts ar tukšu", async () => {
    const broken = JSON.stringify(doc).slice(0, -5);
    fakeBlob.set(file, broken);
    await write().catch(() => undefined);
    expect(fakeBlob.text(file)).toBe(broken);
  });

  it.skipIf(concurrent === null)("paralēls raksts nepazūd", async () => {
    fakeBlob.set(file, doc);
    fakeBlob.beforePut = { pathname: file, run: () => fakeBlob.set(file, concurrent) };
    await write();
    expectAll(fakeBlob.json(file) as never);
  });

  it("pazudusi atbilde (klients atkārto to pašu rakstu) neraksta otrreiz", async () => {
    fakeBlob.set(file, doc);
    await write();
    const once = shape(fakeBlob.json(file));
    fakeBlob.set(file, doc);
    fakeBlob.replayPut.add(file);
    await write();
    expect(shape(fakeBlob.json(file))).toEqual(once);
  });

  it("parasts raksts strādā", async () => {
    fakeBlob.set(file, doc);
    await write();
    expect(fakeBlob.json(file)).not.toEqual(JSON.parse(JSON.stringify(doc)));
  });
});

describe("rēķinu skaitītājs", () => {
  it("divas instances, kas vienlaikus ņem nākamo numuru, nesaņem vienu un to pašu", async () => {
    const { nextInvoiceSequenceForYear } = await import("@/lib/invoice-counter");
    fakeBlob.set(`${D}_meta/invoice-year-sequence.json`, { "2026": 318 });
    const got = await Promise.all([1, 2].map(() => nextInvoiceSequenceForYear(2026, "invoice-year-sequence.json")));
    expect(got.sort()).toEqual([319, 320]);
  });
});

describe("pasūtījuma melnraksts", () => {
  const file = `${D}${SID}.json`;
  const doc = { sessionId: SID, updatedAt: NOW, orderEdits: { vin: "WVWZZZ1JZ3W386752" }, workspace: null, workspaceRevision: 7 };

  it("rēķina numura raksts lasīšanas kļūdas brīdī neizdzēš darba zonu", async () => {
    const { upsertOrderDraftInvoiceFields } = await import("@/lib/admin-order-draft-store");
    fakeBlob.set(file, doc);
    fakeBlob.failReads.add(file);
    expect((await upsertOrderDraftInvoiceFields(SID, { invoiceNumber: "PRV-2026-0001" })).ok).toBe(false);
    expect(fakeBlob.json(file)).toEqual(doc);
  });

  it("lasīšanas kļūda nav «melnraksta nav» (citādi piešķirtu otru rēķina numuru)", async () => {
    const { readOrderDraftUncached } = await import("@/lib/admin-order-draft-store");
    expect(await readOrderDraftUncached(SID)).toBeNull();
    fakeBlob.set(file, doc);
    fakeBlob.failReads.add(file);
    await expect(readOrderDraftUncached(SID)).rejects.toThrow(/429/);
  });
});

describe("adminu lasīšana", () => {
  it("nenolasāmi pieteikumi nav «0 pieteikumu»", async () => {
    const { listListingPeeks } = await import("@/lib/listing-peek-store");
    fakeBlob.set("listing-peeks/index.json", { entries: [peek("p1")] });
    fakeBlob.failReads.add("listing-peeks/index.json");
    vi.useFakeTimers({ now: Date.now() + 60_000, toFake: ["Date"] });
    await expect(listListingPeeks()).rejects.toThrow();
    vi.useRealTimers();
  });
});
