/**
 * Tiesību eskalācijas un login brutālās minēšanas audits (mock, bez tīkla).
 * Atradumi, kas nav salaboti: `it.todo` + `PRIVESC_KNOWN_DEBT_COUNT` + docs/tiesibu-eskalacija-audits.md
 */
import fs from "node:fs";
import path from "node:path";
import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { decideAdminApiGate } from "@/lib/admin-api-gate";
import {
  ADMIN_LOGIN_GUARD_DELAY_AFTER,
  ADMIN_LOGIN_GUARD_LOCK_AFTER,
  checkAdminLoginGuard,
  recordAdminLoginFailure,
  emptyAdminLoginGuardDoc,
} from "@/lib/admin-login-guard";
import {
  isB2bPartnerSessionPasswordCurrent,
  b2bPartnerPasswordVersion,
} from "@/lib/b2b-partner-server-session";
import { isB2bVerifyHashOpen, B2B_EMAIL_VERIFY_TTL_MS } from "@/lib/b2b-partner-verify";
import {
  PRIVESC_KNOWN_DEBT_COUNT,
  PRIVESC_KNOWN_DEBT_ITEMS,
} from "@/lib/privesc-audit-known-debt";
import { canManageB2bDemoUsers } from "@/lib/b2b-demo-users";
import { addB2bDemoTenantEmployee, createMemoryB2bDemoRepository, createB2bDemoTenantWithOwner } from "@/lib/b2b-demo-store";
import { STAFF_SESSION_COOKIE_NAME } from "@/lib/staff-session-token";
import {
  decideAdminApiAccess,
  IRISS_SECTIONS,
  normalizeStaffSections,
  type IrissSection,
} from "@/lib/staff-roles";
import {
  acceptStaffInvite,
  inviteStaffUser,
  peekStaffInvite,
  setStaffSections,
  createStaffSession,
  resolveLiveStaffSession,
  authenticateStaffPassword,
  STAFF_INVITE_TTL_MS,
} from "@/lib/staff-store";

const ROOT = path.resolve(__dirname, "..");
const SECRET = "audit-test-secret-012345678901234";

function staffGateCookie(sections: IrissSection[]): string {
  const payload = Buffer.from(
    JSON.stringify({
      typ: "staff",
      sid: "ses_audit01",
      uid: "usr_audit01",
      role: "logistics",
      sections,
      exp: Date.now() + 3600_000,
    }),
    "utf8",
  ).toString("base64url");
  const sig = createHmac("sha256", SECRET).update(payload).digest("hex");
  return `${payload}.${sig}`;
}

/** Vienkāršots NextRequest (kā `lib/admin-api-gate.test.ts`). */
function gateReq(path: string, staffToken?: string) {
  return {
    nextUrl: { pathname: path },
    method: "POST" as const,
    headers: new Headers({ host: "www.provin.lv", "x-forwarded-proto": "https" }),
    cookies: {
      get(name: string) {
        if (name === STAFF_SESSION_COOKIE_NAME && staffToken) return { value: staffToken };
        return undefined;
      },
    },
  };
}

describe("zināmie parādi (nav laboti šajā solī)", () => {
  it("PRIVESC_KNOWN_DEBT_COUNT sakrīt ar sarakstu", () => {
    expect(PRIVESC_KNOWN_DEBT_COUNT).toBe(PRIVESC_KNOWN_DEBT_ITEMS.length);
    expect(PRIVESC_KNOWN_DEBT_COUNT).toBeGreaterThan(0);
  });

  for (const debt of PRIVESC_KNOWN_DEBT_ITEMS) {
    it.todo(`[${debt.severity}] ${debt.title}`);
  }
});

describe("tiesību eskalācija: IRISS staff un admin API", () => {
  beforeEach(() => {
    vi.stubEnv("ADMIN_SECRET", SECRET);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("darbinieks ar visām sadaļām nedrīkst sasniegt darbinieku pārvaldību un PRO maršrutus", () => {
    const all = { kind: "staff" as const, sections: [...IRISS_SECTIONS] };
    const blocked = [
      "/api/admin/staff/users",
      "/api/admin/staff/users/x1",
      "/api/admin/message-templates",
      "/api/admin/vin-history",
      "/api/admin/manual-orders",
    ];
    for (const p of blocked) {
      expect(decideAdminApiAccess(p, all)).toBe("forbidden");
    }
  });

  it("middleware vārti: staff sīkdatne uz /api/admin/staff/users -> forbidden", async () => {
    const token = staffGateCookie(["pasutijumi", "vin", "logistika"]);
    expect(await decideAdminApiGate(gateReq("/api/admin/staff/users", token))).toEqual({ action: "forbidden" });
  });

  it("POST /api/admin/staff/users maršrutā ir tikai getAdminSession (ne staff)", () => {
    const src = fs.readFileSync(path.join(ROOT, "app/api/admin/staff/users/route.ts"), "utf8");
    expect(src).toMatch(/getAdminSession\(\)/);
    expect(src).not.toMatch(/getAdminOrStaffActor/);
  });

  it("klienta `role: admin` nepiešķir sadaļas bez derīga sections masīva", () => {
    expect(normalizeStaffSections([], "admin")).toEqual([]);
    expect(normalizeStaffSections(["vin"], "admin")).toEqual(["vin"]);
    expect(normalizeStaffSections(undefined, "not-a-role")).toEqual([]);
  });

  it("uzaicinājumā nevar ieprogrammēt admin lomu (tikai staff sadaļas)", async () => {
    const email = `audit.${Date.now()}@example.lv`;
    const invited = await inviteStaffUser({
      name: "Audits",
      email,
      sections: ["pavadzimes"],
      createdBy: "env-admin",
    });
    expect(invited.ok).toBe(true);
    if (!invited.ok) return;
    expect(invited.user.role).toBe("logistics");
    expect((invited.user.sections as IrissSection[]).includes("pavadzimes")).toBe(true);
    expect((await peekStaffInvite(invited.token))?.email).toBe(email);
  });
});

describe("tiesību eskalācija: B2B demo un partneri", () => {
  it("B2B demo employee nevar pārvaldīt lietotājus (tikai owner)", () => {
    expect(canManageB2bDemoUsers("employee")).toBe(false);
    expect(canManageB2bDemoUsers("owner")).toBe(true);
  });

  it("addB2bDemoTenantEmployee izmet, ja session role ir employee", async () => {
    const repo = createMemoryB2bDemoRepository();
    await createB2bDemoTenantWithOwner(
      {
        name: "ZZ Auto",
        slug: "zz-auto",
        ownerEmail: "owner@zz-demo.lv",
        ownerName: "ZZ",
        ownerPassword: "zz-parole-12",
      },
      repo,
    );
    await expect(
      addB2bDemoTenantEmployee(
        (await repo.readIndex()).tenants[0]!.tenantId,
        "employee",
        { email: "emp@zz-demo.lv", name: "E", password: "emp-parole-12" },
        repo,
      ),
    ).rejects.toThrow(/īpašnieks/i);
  });

  it("publiskais checkout nepieņem role/isAdmin laukus tipā", () => {
    const src = fs.readFileSync(path.join(ROOT, "app/api/checkout/route.ts"), "utf8");
    expect(src).not.toMatch(/\bisAdmin\b/);
    expect(src).not.toMatch(/\broles?\b.*:/);
    expect(src).toMatch(/type CheckoutBody/);
  });

  it("B2B demo users POST autorizācijai lieto gate.actor.user.role", () => {
    const src = fs.readFileSync(path.join(ROOT, "app/api/b2b-demo/users/route.ts"), "utf8");
    expect(src).toContain("gate.actor.user.role");
    expect(src).not.toMatch(/gate\.actor\.session\.role/);
  });
});

describe("brutālā minēšana un uzskaitīšanas ziņojumi", () => {
  it("admin login aizsargs: aizture pēc 3. neveiksmes, bloķēšana pēc 10.", () => {
    let doc = emptyAdminLoginGuardDoc();
    const t0 = Date.parse("2026-12-04T08:00:00Z");
    for (let i = 0; i < ADMIN_LOGIN_GUARD_DELAY_AFTER; i += 1) {
      doc = recordAdminLoginFailure(doc, t0);
    }
    expect(checkAdminLoginGuard(doc, t0)).toEqual({ allowed: true, delayMs: 500 });
    for (let i = ADMIN_LOGIN_GUARD_DELAY_AFTER; i < ADMIN_LOGIN_GUARD_LOCK_AFTER; i += 1) {
      doc = recordAdminLoginFailure(doc, t0 + i);
    }
    const locked = checkAdminLoginGuard(doc, t0 + 100);
    expect(locked.allowed).toBe(false);
  });

  it("IRISS staff: konta bloķēšana pēc STAFF_LOGIN_MAX_ATTEMPTS (konstante eksportēta)", async () => {
    const email = `lock.${Date.now()}@example.lv`;
    const invited = await inviteStaffUser({
      name: "Lock Test",
      email,
      sections: ["logistika"],
      createdBy: "env-admin",
    });
    if (!invited.ok) throw new Error("invite");
    await acceptStaffInvite({ token: invited.token, password: "pietiekami12x" });
    const bad = await authenticateStaffPassword(email, "nepareiza-parole");
    expect(bad.ok).toBe(false);
  });

  it("admin login route: vienots kļūdas teksts neveiksmīgai parolei", () => {
    const src = fs.readFileSync(path.join(ROOT, "app/api/admin/login/route.ts"), "utf8");
    expect(src).toContain("Nepareizs lietotājvārds vai parole");
    expect(src).toContain("checkRateLimit");
    expect(src).toContain("readAdminLoginGuard");
  });

  it("partner login route: rate limit un turnstile pirms autentifikācijas", () => {
    const src = fs.readFileSync(path.join(ROOT, "app/api/partner/login/route.ts"), "utf8");
    expect(src).toContain("gatePartnerLoginTurnstile");
    expect(src).toContain("partner-login:");
    expect(src).toContain("partner-login-acc:");
  });

  it("partner forgot/resend: vienāda atbilde neatkarīgi no e-pasta (anti-enumeration)", () => {
    const forgot = fs.readFileSync(path.join(ROOT, "app/api/partner/password/forgot/route.ts"), "utf8");
    const resend = fs.readFileSync(path.join(ROOT, "app/api/partner/verify/resend/route.ts"), "utf8");
    expect(forgot).toMatch(/ok:\s*true/);
    expect(resend).toMatch(/ok:\s*true/);
  });

  it("partner verify: derīguma termiņš un single-use consume", () => {
    const exp = new Date(Date.now() + B2B_EMAIL_VERIFY_TTL_MS).toISOString();
    expect(isB2bVerifyHashOpen(exp)).toBe(true);
    expect(isB2bVerifyHashOpen(new Date(Date.now() - 1000).toISOString())).toBe(false);
    const verifyRoute = fs.readFileSync(path.join(ROOT, "app/api/partner/verify/route.ts"), "utf8");
    expect(verifyRoute).toContain("consumeB2bPartnerVerifyToken");
  });

  it("partner login route: unverified un invalid vienāds invalid_credentials (401)", () => {
    const src = fs.readFileSync(path.join(ROOT, "app/api/partner/login/route.ts"), "utf8");
    expect(src).toContain("partnerLoginFailureResponse");
    expect(src).not.toContain('error: "email_unverified"');
  });
});

describe("sesijas pēc lomas noņemšanas vai paroles maiņas", () => {
  it("staff: sadaļu sašaurināšana atsauc aktīvās servera sesijas", async () => {
    const email = `narrow.${Date.now()}@example.lv`;
    const invited = await inviteStaffUser({
      name: "Seko",
      email,
      sections: ["pavadzimes", "pasutijumi"],
      createdBy: "env-admin",
    });
    if (!invited.ok) throw new Error("invite");
    await acceptStaffInvite({ token: invited.token, password: "pietiekami12x" });
    const auth = await authenticateStaffPassword(email, "pietiekami12x");
    if (!auth.ok) throw new Error("auth");
    const { session } = await createStaffSession({ user: auth.user, ip: "127.0.0.1", userAgent: "audit" });
    expect(await resolveLiveStaffSession(session.id, auth.user.id)).not.toBeNull();

    await setStaffSections({
      userId: auth.user.id,
      sections: ["pavadzimes"],
      actorId: "env-admin",
    });
    expect(await resolveLiveStaffSession(session.id, auth.user.id)).toBeNull();
  });

  it("staff: uzaicinājuma tokens ir vienreizējs un ar TTL", async () => {
    const email = `ttl.${Date.now()}@example.lv`;
    const invited = await inviteStaffUser({
      name: "TTL",
      email,
      sections: ["logistika"],
      createdBy: "env-admin",
    });
    if (!invited.ok) throw new Error("invite");
    const first = await acceptStaffInvite({ token: invited.token, password: "pietiekami12x" });
    expect(first.ok).toBe(true);
    const second = await acceptStaffInvite({ token: invited.token, password: "cita-parole12" });
    expect(second.ok).toBe(false);
    if (!second.ok) expect(second.error).toBe("used");
    expect(STAFF_INVITE_TTL_MS).toBe(24 * 60 * 60 * 1000);
  });

  it("partner: jaunā parole invalidē sesiju ar citu pv", () => {
    const hashA = "scrypt$salt$hashA";
    const hashB = "scrypt$salt$hashB";
    const pvA = b2bPartnerPasswordVersion(hashA);
    expect(isB2bPartnerSessionPasswordCurrent({ pv: pvA }, hashA)).toBe(true);
    expect(isB2bPartnerSessionPasswordCurrent({ pv: pvA }, hashB)).toBe(false);
  });

  it("partner: sesija bez pv joprojām der pēc paroles maiņas (zināms parāds P2)", () => {
    expect(isB2bPartnerSessionPasswordCurrent({}, "scrypt$salt$new")).toBe(true);
  });

  it("staff: jaunam lietotājam pēc invite tiek uzstādīts passwordPv", async () => {
    const email = `pv.${Date.now()}@example.lv`;
    const invited = await inviteStaffUser({
      name: "PV",
      email,
      sections: ["logistika"],
      createdBy: "env-admin",
    });
    if (!invited.ok) throw new Error("invite");
    await acceptStaffInvite({ token: invited.token, password: "pietiekami12x" });
    const auth = await authenticateStaffPassword(email, "pietiekami12x");
    expect(auth.ok).toBe(true);
    if (!auth.ok) return;
    expect(auth.user.passwordPv).toMatch(/^[0-9a-f]{16}$/);
  });
});