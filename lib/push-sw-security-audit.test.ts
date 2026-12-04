import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import {
  PUSH_SW_KNOWN_DEBT_COUNT,
  adminSwMinimalPushOnly,
  isAllowlistedPushEndpoint,
  pushSubscriptionPassesCurrentApiRules,
  sourceReferencesVapidPrivateKey,
  swPushHandlerAvoidsOffOriginUrls,
} from "@/lib/push-sw-security-audit";

vi.mock("server-only", () => ({}));

const sendNotification = vi.fn();
vi.mock("web-push", () => ({ default: { setVapidDetails: vi.fn(), sendNotification } }));

const getAdminOrStaffActor = vi.fn();
vi.mock("@/lib/staff-auth", () => ({ getAdminOrStaffActor }));

const saveAdminPushSubscription = vi.fn(async () => undefined);
const removeAdminPushSubscriptions = vi.fn(async () => undefined);
const listAdminPushSubscriptions = vi.fn(async () => [
  {
    endpoint: "https://fcm.googleapis.com/fcm/send/mock",
    keys: { p256dh: "k", auth: "a" },
    userKey: "admin",
    createdAt: "x",
  },
]);
vi.mock("@/lib/admin-push-store", () => ({
  adminPushUserKey: (actor: { kind: string; user?: { id: string } }) =>
    actor.kind === "admin" ? "admin" : `staff:${actor.user?.id ?? "x"}`,
  isAdminPushStoreEnabled: () => true,
  saveAdminPushSubscription,
  removeAdminPushSubscriptions,
  listAdminPushSubscriptions,
}));

vi.mock("@/lib/admin-push", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/admin-push")>();
  return {
    ...actual,
    isAdminPushConfigured: () => true,
    adminPushPublicKey: () => "dGVzdC1wdWJsaWMtaw",
  };
});

const THIS_FILE = fileURLToPath(import.meta.url);
const repoRoot = new URL("../", import.meta.url);

function readPublic(rel: string): string {
  return readFileSync(new URL(rel, repoRoot), "utf8");
}

describe("web push un service worker drošība", () => {
  it("PUSH_SW_KNOWN_DEBT_COUNT atbilst it.todo skaitam šajā failā", () => {
    const src = readFileSync(THIS_FILE, "utf8");
    const todos = [...src.matchAll(/^\s*it\.todo\(/gm)];
    expect(todos.length).toBe(PUSH_SW_KNOWN_DEBT_COUNT);
  });

  it("/api/admin/push prasa autentificētu staff/admin aktoru", async () => {
    getAdminOrStaffActor.mockResolvedValueOnce(null);
    const { GET } = await import("@/app/api/admin/push/route");
    const res = await GET();
    expect(res.status).toBe(401);
  });

  it("abonements saglabājas ar aktora userKey, DELETE neņem svešu endpoint", async () => {
    getAdminOrStaffActor.mockResolvedValue({
      kind: "staff",
      user: { id: "staff-1", email: "staff@example.com", name: "Staff" },
    });
    const evilEndpoint = "https://evil.example/push/ZZ999-9";
    const keys = { p256dh: "p", auth: "a" };
    const { POST, DELETE } = await import("@/app/api/admin/push/route");

    saveAdminPushSubscription.mockClear();
    const postRes = await POST(
      new Request("https://www.provin.lv/api/admin/push", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ subscription: { endpoint: evilEndpoint, keys } }),
      }),
    );
    expect(postRes.status).toBe(200);
    expect(saveAdminPushSubscription).toHaveBeenCalledWith(
      expect.objectContaining({ endpoint: evilEndpoint, userKey: "staff:staff-1" }),
    );

    removeAdminPushSubscriptions.mockClear();
    await DELETE(
      new Request("https://www.provin.lv/api/admin/push", {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ endpoint: "https://fcm.googleapis.com/fcm/send/victim-device" }),
      }),
    );
    expect(removeAdminPushSubscriptions).toHaveBeenCalledWith(
      ["https://fcm.googleapis.com/fcm/send/victim-device"],
      "staff:staff-1",
    );
  });

  it("pārbaudes push izsauc sendAdminPush tikai ar aktora userKey", async () => {
    const push = await import("@/lib/admin-push");
    const spy = vi.spyOn(push, "sendAdminPush").mockResolvedValue({ sent: 1, removed: 0 });
    getAdminOrStaffActor.mockResolvedValue({ kind: "admin" });
    const { POST } = await import("@/app/api/admin/push/route");
    await POST(
      new Request("https://www.provin.lv/api/admin/push", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ test: true }),
      }),
    );
    expect(spy).toHaveBeenCalledWith(expect.objectContaining({ tag: "test" }), "admin");
    spy.mockRestore();
  });

  it("zināms push serviss atšķiras no pašreizējās API validācijas (evil https tiek pieņemts)", () => {
    const keys = { p256dh: "k", auth: "a" };
    const evil = "https://evil.example/collect";
    expect(isAllowlistedPushEndpoint(evil)).toBe(false);
    expect(pushSubscriptionPassesCurrentApiRules(evil, keys)).toBe(true);
    expect(isAllowlistedPushEndpoint("https://fcm.googleapis.com/fcm/send/dGV2aWNl")).toBe(true);
  });

  it("VAPID privātā atslēga tikai servera modulī, ne klienta komponentēs", () => {
    const adminPush = readFileSync(new URL("./admin-push.ts", import.meta.url), "utf8");
    expect(sourceReferencesVapidPrivateKey(adminPush)).toBe(true);
    const toggle = readPublic("components/admin/AdminPushToggle.tsx");
    expect(sourceReferencesVapidPrivateKey(toggle)).toBe(false);
    const bundledPublic = readPublic("components/admin/AdminPushToggle.tsx");
    expect(bundledPublic).not.toMatch(/VAPID_PRIVATE/);
    expect(bundledPublic).toMatch(/data\.publicKey/);
  });

  it("/admin/sw.js ir minimāls (push, bez fetch keša)", () => {
    const sw = readPublic("public/admin/sw.js");
    expect(adminSwMinimalPushOnly(sw)).toBe(true);
    expect(swPushHandlerAvoidsOffOriginUrls(sw)).toBe(true);
    expect(sw).toMatch(/bez kešošanas/i);
  });

  it("IRISS sw-core nekešo API, auth un JSON", async () => {
    const { classifyIrissSwRequest, irissSwResponseCacheable } = await import("../public/admin/iriss/sw-core.js");
    expect(classifyIrissSwRequest({ method: "GET", url: "https://provin.lv/api/admin/orders" })).toBe("network-only");
    expect(
      irissSwResponseCacheable(
        { get: (n: string) => (n === "content-type" ? "application/json" : null) },
        "cache-first-static",
      ),
    ).toBe(false);
  });

  it("push ziņu veidotāji neizdod e-pastu vai pilnu VIN", async () => {
    const { adminPushNewOrderMessage } = await import("@/lib/admin-push-shared");
    const m = adminPushNewOrderMessage({
      sessionId: "cs_test",
      vin: "ZZ999ZZ999ZZZZZ99",
      amountTotal: "39,99",
      currency: "EUR",
    });
    expect(m.body).not.toMatch(/@/);
    expect(m.body).toMatch(/…ZZZZ99/);
    expect(m.body).not.toMatch(/^ZZ999/);
  });

  it.todo("P1: /api/admin/push pieņem jebkuru https:// endpoint — web-push var radīt SSRF uz uzbrucēja URL");
  it.todo("P2: IRISS service worker offline kešā var palikt novecojusi admin lapa ar pasūtījumu datiem");
});

describe("web-push sūtīšanas mock", () => {
  it("setVapidDetails izmanto env, payloads nesatur privāto atslēgu", async () => {
    vi.stubEnv("VAPID_PUBLIC_KEY", "pub");
    vi.stubEnv("VAPID_PRIVATE_KEY", "priv");
    const webpush = (await import("web-push")).default;
    const { sendAdminPush } = await import("@/lib/admin-push");
    sendNotification.mockClear();
    sendNotification.mockResolvedValueOnce(undefined);
    await sendAdminPush({ title: "T", body: "B", url: "/admin", tag: "t", audience: "pro" });
    vi.unstubAllEnvs();
    expect(webpush.setVapidDetails).toHaveBeenCalled();
    const payload = String(sendNotification.mock.calls[0]?.[1] ?? "");
    expect(payload).not.toMatch(/priv/);
    expect(JSON.parse(payload)).toEqual(expect.objectContaining({ url: "/admin" }));
  });
});