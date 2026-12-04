/**
 * Admin / staff / IRISS / B2B mutējošu API maršrutu audita žurnāla pilnīgums.
 * Jauni sensitīvi maršruti bez kataloga ieraksta vai jauns parāds bez ADMIN_STAFF_AUDIT_KNOWN_DEBT_COUNT atjaunināšanas krīt CI.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  ADMIN_STAFF_AUDIT_CATALOG,
  ADMIN_STAFF_AUDIT_KNOWN_DEBT_COUNT,
  listCatalogDebtKeys,
} from "@/lib/admin-staff-audit-catalog";
import {
  classifyRouteSensitivity,
  detectHandlerAuditSignals,
  discoverMutatingApiHandlers,
  handlerCatalogKey,
} from "@/lib/admin-staff-audit-route-scan";
import { inviteStaffUser, listStaffAudit, recordStaffLoginFailure, acceptStaffInvite } from "@/lib/staff-store";
import { staffAuditEntryLooksSafe, staffAuditMetaLooksSafe } from "@/lib/staff-audit-entry-safety";

const ROOT = path.resolve(__dirname, "..");
const STAFF_STORE_SRC = fs.readFileSync(path.join(ROOT, "lib/staff-store.ts"), "utf8");

describe("admin staff audit katalogs", () => {
  const handlers = discoverMutatingApiHandlers(ROOT);

  it("atrod mutējošus maršrutus admin / iriss / partner / b2b-demo apgabalā", () => {
    expect(handlers.length).toBeGreaterThan(300);
  });

  it("katram atklātajam handlerim ir kataloga ieraksts", () => {
    const missing = handlers
      .map((h) => handlerCatalogKey(h.method, h.route))
      .filter((key) => !ADMIN_STAFF_AUDIT_CATALOG.entries[key]);
    expect(missing).toEqual([]);
  });

  it("katalogā nav novecojušu maršrutu", () => {
    const discovered = new Set(handlers.map((h) => handlerCatalogKey(h.method, h.route)));
    const stale = Object.keys(ADMIN_STAFF_AUDIT_CATALOG.entries).filter((k) => !discovered.has(k));
    expect(stale).toEqual([]);
  });

  it("fiksētais known-debt skaits sakrīt ar katalogu", () => {
    const debt = listCatalogDebtKeys();
    expect(debt.length).toBe(ADMIN_STAFF_AUDIT_KNOWN_DEBT_COUNT);
    expect(ADMIN_STAFF_AUDIT_KNOWN_DEBT_COUNT).toBe(12);
  });

  it("sensitīvi maršruti bez audita ir atzīmēti kā P1 vai P2 parāds", () => {
    const bad = Object.entries(ADMIN_STAFF_AUDIT_CATALOG.entries).filter(
      ([, e]) => e.sensitive && !e.audited && !e.debt,
    );
    expect(bad).toEqual([]);
  });

  it("jaunam sensitīvam maršrutam jābūt katalogā (heuristika)", () => {
    const surprises = handlers.filter((h) => {
      const key = handlerCatalogKey(h.method, h.route);
      const entry = ADMIN_STAFF_AUDIT_CATALOG.entries[key];
      const heuristic = classifyRouteSensitivity(h);
      return heuristic && (!entry || !entry.sensitive);
    });
    expect(surprises.map((h) => handlerCatalogKey(h.method, h.route))).toEqual([]);
  });

  it("audited=true maršruti atklāj audita signālu handlerī", () => {
    const byKey = new Map(handlers.map((h) => [handlerCatalogKey(h.method, h.route), h]));
    const liars = Object.entries(ADMIN_STAFF_AUDIT_CATALOG.entries).filter(([key, e]) => {
      if (!e.audited) return false;
      const h = byKey.get(key);
      return h ? !detectHandlerAuditSignals(h.handlerBody) : true;
    });
    expect(liars.map(([k]) => k)).toEqual([]);
  });
});

const P1_AUDITED_ROUTE_KEYS = [
  "POST /api/admin/client-links/send-email",
  "POST /api/admin/dealer-data/refund",
  "POST /api/admin/notify-report-ready",
  "POST /api/admin/unpaid-orders/:id/remind",
  "PATCH /api/admin/partners/:id/wallet",
  "POST /api/admin/partners/:id/wallet",
  "POST /api/partner/me/password",
  "POST /api/partner/wallet/purchase",
  "DELETE /api/admin/iriss-pasutijumi/:id",
  "DELETE /api/admin/iriss-logistics/orders/:id",
] as const;

describe("P1 maršruti ar staff auditu", () => {
  const handlers = discoverMutatingApiHandlers(ROOT);
  const byKey = new Map(handlers.map((h) => [handlerCatalogKey(h.method, h.route), h]));

  it.each(P1_AUDITED_ROUTE_KEYS)("%s ir katalogā kā audited ar signālu", (key) => {
    const entry = ADMIN_STAFF_AUDIT_CATALOG.entries[key];
    expect(entry?.sensitive).toBe(true);
    expect(entry?.audited).toBe(true);
    expect(entry?.debt).toBeUndefined();
    const h = byKey.get(key);
    expect(h && detectHandlerAuditSignals(h.handlerBody)).toBe(true);
  });

  it("refund preview nav sensitīvs (tikai renderē HTML)", () => {
    const entry = ADMIN_STAFF_AUDIT_CATALOG.entries["POST /api/admin/dealer-data/refund/preview"];
    expect(entry?.sensitive).toBe(false);
    expect(entry?.note).toMatch(/priekšskats/i);
  });
});

describe("audita parāds (atlikušie maršruti)", () => {
  for (const { key, entry } of listCatalogDebtKeys()) {
    it.todo(`[${entry.debt}] ${key} sensitīva darbība bez staff/change audita signāla`);
  }
});

describe("staff audita ierakstu drošība", () => {
  it("staff-store neeksportē audita dzēšanu vai tiešu doc mutāciju no API", () => {
    expect(STAFF_STORE_SRC).not.toMatch(/export async function.*delete.*[Aa]udit/);
    expect(STAFF_STORE_SRC).not.toMatch(/export async function mutateDoc/);
    expect(STAFF_STORE_SRC).toMatch(/function appendAudit\(/);
  });

  it("staff API maršrutos nav audita ierakstu rakstīšanas vai dzēšanas", () => {
    const staffApi = [
      "app/api/admin/staff/users/route.ts",
      "app/api/admin/staff/users/[id]/route.ts",
    ];
    for (const rel of staffApi) {
      const src = fs.readFileSync(path.join(ROOT, rel), "utf8");
      expect(src, rel).not.toMatch(/doc\.audit\s*=/);
      expect(src, rel).not.toMatch(/filter\(.*audit/);
    }
  });

  it("meta heuristika noraida paroles un hash atslēgas", () => {
    expect(staffAuditMetaLooksSafe({ email: "test@example.lv", role: "logistics" })).toBe(true);
    expect(staffAuditMetaLooksSafe({ password: "x" })).toBe(false);
    expect(staffAuditMetaLooksSafe({ note: "scrypt$1$abc$def" })).toBe(false);
    expect(staffAuditEntryLooksSafe({
      id: "aud_test12345678",
      userId: "usr_test12345678",
      action: "invite_created",
      target: "usr_other12345678",
      meta: { email: "anna@example.lv" },
      ip: "127.0.0.1",
      userAgent: "vitest",
      createdAt: new Date().toISOString(),
    })).toBe(true);
  });
});

describe("staff audita uzvedība (json store)", () => {
  const suffix = () => `${Date.now()}${Math.random().toString(16).slice(2)}`;

  it("ielūgums un pieņemšana atstāj who/when/what ar target id", async () => {
    const email = `audit.cat.${suffix()}@example.lv`;
    const invited = await inviteStaffUser({
      name: "Testa Lietotājs",
      email,
      role: "logistics",
      createdBy: "env-admin",
      ip: "10.0.0.1",
      userAgent: "vitest-agent",
    });
    expect(invited.ok).toBe(true);
    if (!invited.ok) return;

    const audit1 = await listStaffAudit(20);
    const created = audit1.find((r) => r.action === "invite_created" && r.target === invited.user.id);
    expect(created?.userId).toBe("env-admin");
    expect(created?.ip).toBe("10.0.0.1");
    expect(staffAuditEntryLooksSafe(created!)).toBe(true);
    expect(created?.meta).toMatchObject({ email });

    await acceptStaffInvite({ token: invited.token, password: "pietiekami12x" });
    const audit2 = await listStaffAudit(20);
    const accepted = audit2.find((r) => r.action === "invite_accepted" && r.target === invited.user.id);
    expect(accepted?.userId).toBe(invited.user.id);
    expect(staffAuditEntryLooksSafe(accepted!)).toBe(true);
  });

  it("neveiksmīga parole raksta login_failure ar skaitītāju, ne paroli", async () => {
    const email = `fail.${suffix()}@example.lv`;
    const invited = await inviteStaffUser({ name: "Fails", email, role: "logistics", createdBy: "env-admin" });
    if (!invited.ok) throw new Error("invite");
    await acceptStaffInvite({ token: invited.token, password: "pietiekami12x" });

    await recordStaffLoginFailure(invited.user.id, { ip: "10.0.0.2", userAgent: "vitest" });
    const row = (await listStaffAudit(30)).find((r) => r.action === "login_failure" && r.target === invited.user.id);
    expect(row?.meta.failedLoginCount).toBe(1);
    expect(JSON.stringify(row?.meta)).not.toMatch(/pietiekami12x/);
    expect(staffAuditEntryLooksSafe(row!)).toBe(true);
  });
});

describe("admin login route audita signāli", () => {
  it("rate limit, guard un veiksmīga pieslēgšanās izmanto appendStaffAudit", () => {
    const src = fs.readFileSync(path.join(ROOT, "app/api/admin/login/route.ts"), "utf8");
    expect(src).toMatch(/action:\s*"login_lock"/);
    expect(src).toMatch(/action:\s*"login_success"/);
    expect((src.match(/appendStaffAudit/g) ?? []).length).toBeGreaterThanOrEqual(3);
  });
});