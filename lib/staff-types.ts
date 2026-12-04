import {
  isStaffRole,
  normalizeStaffEmail,
  normalizeStaffSections,
  type IrissSection,
  type StaffRole,
} from "@/lib/staff-roles";

export type StaffStatus = "invited" | "active" | "revoked";

export type StaffUser = {
  id: string;
  name: string;
  email: string;
  role: StaffRole;
  /** Piešķirtās IRISS sadaļas secībā; pirmā = sākuma lapa. */
  sections: IrissSection[];
  status: StaffStatus;
  passwordHash: string | null;
  totpEnabled: boolean;
  totpSecret: string | null;
  lastLoginAt: string | null;
  lastLoginIp: string | null;
  createdBy: string;
  createdAt: string;
  revokedAt: string | null;
  failedLoginCount: number;
  lockedUntil: string | null;
};

export type StaffUserPublic = Omit<StaffUser, "passwordHash" | "totpSecret"> & {
  sessionCount: number;
};

export type StaffSession = {
  id: string;
  userId: string;
  createdAt: string;
  expiresAt: string;
  lastSeenAt: string;
  ip: string;
  userAgent: string;
  revokedAt: string | null;
};

export type StaffSessionPublic = Omit<StaffSession, never>;

export type StaffInvite = {
  tokenHash: string;
  userId: string;
  expiresAt: string;
  usedAt: string | null;
};

export type StaffAuditAction =
  | "login_success"
  | "login_failure"
  | "login_lock"
  | "invite_created"
  | "invite_accepted"
  | "access_revoked"
  | "access_restored"
  | "password_reset"
  | "user_deleted"
  | "sessions_revoked"
  | "totp_enabled"
  | "totp_disabled"
  | "sections_updated"
  | "waybill_requested"
  | "waybill_retry"
  | "waybill_claimed"
  | "waybill_cancelled"
  | "waybill_result"
  | "waybill_handoff_aivars"
  | "point_viewed"
  | "point_edited"
  | "print"
  | "route_export"
  | "dealer_refund"
  | "client_link_email"
  | "report_ready_sent"
  | "unpaid_reminder_sent"
  | "partner_wallet_admin"
  | "partner_wallet_purchase"
  | "partner_password_changed"
  | "iriss_order_deleted"
  | "iriss_offer_deleted"
  | "iriss_scan_deleted"
  | "iriss_waybill_deleted"
  | "iriss_logistics_deleted"
  | "order_draft_photo_deleted"
  | "listing_peek_photo_deleted"
  | "manual_order_deleted"
  | "manual_order_checkout_created"
  | "partner_account_deleted"
  | "unpaid_order_hidden"
  | "dealer_client_email_sent"
  | "order_upsell_email_sent"
  | "order_upsell_opened"
  | "order_upsell_manual_settled"
  | "order_draft_revision_restored"
  | "order_draft_seeded"
  | "notify_portfolio_blob_uploaded"
  | "iriss_listing_mutated"
  | "iriss_pasutijumi_mutated"
  | "iriss_pd_created"
  | "iriss_pd_mutated"
  | "partner_profile_updated"
  | "partner_order_placed"
  | "partner_wallet_bulk_purchase"
  | "b2b_demo_login_success"
  | "b2b_demo_bootstrap"
  | "b2b_demo_order_created"
  | "iriss_order_restored"
  | "partner_login_success"
  | "partner_email_change_requested"
  | "partner_session_ended"
  | "b2b_demo_tenant_deleted"
  | "b2b_demo_order_deleted"
  | "admin_resource_deleted"
  | "dealer_data_mutated"
  | "manual_order_email_sent"
  | "partner_registered"
  | "partner_email_verified"
  | "partner_verify_resent"
  | "admin_cost_updated"
  | "iriss_logistics_mutated"
  | "partner_invite_created"
  | "admin_session_ended"
  | "b2b_demo_session_ended"
  | "b2b_demo_auction_session_saved"
  | "order_client_marks_mutated"
  | "order_workspace_mutated"
  | "iriss_relay_mutated"
  | "waybill_event";

export type StaffAuditEntry = {
  id: string;
  userId: string;
  action: StaffAuditAction;
  target: string;
  meta: Record<string, unknown>;
  ip: string;
  userAgent: string;
  createdAt: string;
};

export type EnvAdminPublic = {
  id: string;
  name: string;
  email: string;
  role: "admin";
  status: "active";
  totpEnabled: boolean;
  lastLoginAt: string | null;
  lastLoginIp: string | null;
  createdBy: string;
  createdAt: string;
  revokedAt: null;
  sessionCount: number;
  envAdmin: true;
};

const ID_RE = /^[a-z0-9_-]{8,64}$/i;

export function isStaffUserId(value: string): boolean {
  return ID_RE.test(value);
}

export function isStaffStatus(value: unknown): value is StaffStatus {
  return value === "invited" || value === "active" || value === "revoked";
}

export function isStaffAuditAction(value: unknown): value is StaffAuditAction {
  return (
    value === "login_success" ||
    value === "login_failure" ||
    value === "login_lock" ||
    value === "invite_created" ||
    value === "invite_accepted" ||
    value === "access_revoked" ||
    value === "access_restored" ||
    value === "password_reset" ||
    value === "user_deleted" ||
    value === "sessions_revoked" ||
    value === "totp_enabled" ||
    value === "totp_disabled" ||
    value === "sections_updated" ||
    value === "waybill_requested" ||
    value === "waybill_retry" ||
    value === "waybill_claimed" ||
    value === "waybill_cancelled" ||
    value === "waybill_result" ||
    value === "waybill_handoff_aivars" ||
    value === "point_viewed" ||
    value === "point_edited" ||
    value === "print" ||
    value === "route_export" ||
    value === "dealer_refund" ||
    value === "client_link_email" ||
    value === "report_ready_sent" ||
    value === "unpaid_reminder_sent" ||
    value === "partner_wallet_admin" ||
    value === "partner_wallet_purchase" ||
    value === "partner_password_changed" ||
    value === "iriss_order_deleted" ||
    value === "iriss_offer_deleted" ||
    value === "iriss_scan_deleted" ||
    value === "iriss_waybill_deleted" ||
    value === "iriss_logistics_deleted" ||
    value === "order_draft_photo_deleted" ||
    value === "listing_peek_photo_deleted" ||
    value === "manual_order_deleted" ||
    value === "manual_order_checkout_created" ||
    value === "partner_account_deleted" ||
    value === "unpaid_order_hidden" ||
    value === "dealer_client_email_sent" ||
    value === "order_upsell_email_sent" ||
    value === "order_upsell_opened" ||
    value === "order_upsell_manual_settled" ||
    value === "order_draft_revision_restored" ||
    value === "order_draft_seeded" ||
    value === "notify_portfolio_blob_uploaded" ||
    value === "iriss_listing_mutated" ||
    value === "iriss_pasutijumi_mutated" ||
    value === "iriss_pd_created" ||
    value === "iriss_pd_mutated" ||
    value === "partner_profile_updated" ||
    value === "partner_order_placed" ||
    value === "partner_wallet_bulk_purchase" ||
    value === "b2b_demo_login_success" ||
    value === "b2b_demo_bootstrap" ||
    value === "b2b_demo_order_created" ||
    value === "iriss_order_restored" ||
    value === "partner_login_success" ||
    value === "partner_email_change_requested" ||
    value === "partner_session_ended" ||
    value === "b2b_demo_tenant_deleted" ||
    value === "b2b_demo_order_deleted" ||
    value === "admin_resource_deleted" ||
    value === "dealer_data_mutated" ||
    value === "manual_order_email_sent" ||
    value === "partner_registered" ||
    value === "partner_email_verified" ||
    value === "partner_verify_resent" ||
    value === "admin_cost_updated" ||
    value === "iriss_logistics_mutated" ||
    value === "partner_invite_created" ||
    value === "admin_session_ended" ||
    value === "b2b_demo_session_ended" ||
    value === "b2b_demo_auction_session_saved" ||
    value === "order_client_marks_mutated" ||
    value === "order_workspace_mutated" ||
    value === "iriss_relay_mutated" ||
    value === "waybill_event"
  );
}

function str(v: unknown): string | null {
  return typeof v === "string" && v.trim() ? v.trim() : null;
}

export function parseStaffUser(raw: unknown): StaffUser | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const id = str(o.id) ?? "";
  const name = str(o.name) ?? "";
  const email = typeof o.email === "string" ? normalizeStaffEmail(o.email) : "";
  const sections = normalizeStaffSections(o.sections, o.role);
  const roleOk = isStaffRole(o.role) || sections.length > 0;
  if (!isStaffUserId(id) || !name || !email || !roleOk || !isStaffStatus(o.status)) return null;
  if (sections.length === 0) return null;
  const createdAt = str(o.createdAt);
  if (!createdAt) return null;
  const passwordHash = typeof o.passwordHash === "string" && o.passwordHash.startsWith("scrypt$") ? o.passwordHash : null;
  return {
    id,
    name: name.slice(0, 120),
    email,
    role: isStaffRole(o.role) ? o.role : "logistics",
    sections,
    status: o.status,
    passwordHash,
    totpEnabled: o.totpEnabled === true,
    totpSecret: typeof o.totpSecret === "string" && o.totpSecret.trim() ? o.totpSecret.trim() : null,
    lastLoginAt: str(o.lastLoginAt),
    lastLoginIp: str(o.lastLoginIp),
    createdBy: str(o.createdBy) ?? "env-admin",
    createdAt,
    revokedAt: str(o.revokedAt),
    failedLoginCount: typeof o.failedLoginCount === "number" && o.failedLoginCount >= 0 ? o.failedLoginCount : 0,
    lockedUntil: str(o.lockedUntil),
  };
}

export function parseStaffSession(raw: unknown): StaffSession | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const id = str(o.id) ?? "";
  const userId = str(o.userId) ?? "";
  const createdAt = str(o.createdAt);
  const expiresAt = str(o.expiresAt);
  const lastSeenAt = str(o.lastSeenAt) ?? createdAt;
  if (!isStaffUserId(id) || !isStaffUserId(userId) || !createdAt || !expiresAt || !lastSeenAt) return null;
  return {
    id,
    userId,
    createdAt,
    expiresAt,
    lastSeenAt,
    ip: str(o.ip) ?? "unknown",
    userAgent: str(o.userAgent) ?? "",
    revokedAt: str(o.revokedAt),
  };
}

export function parseStaffInvite(raw: unknown): StaffInvite | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const tokenHash = str(o.tokenHash) ?? "";
  const userId = str(o.userId) ?? "";
  const expiresAt = str(o.expiresAt);
  if (!/^[a-f0-9]{64}$/i.test(tokenHash) || !isStaffUserId(userId) || !expiresAt) return null;
  return {
    tokenHash: tokenHash.toLowerCase(),
    userId,
    expiresAt,
    usedAt: str(o.usedAt),
  };
}

export function parseStaffAuditEntry(raw: unknown): StaffAuditEntry | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const id = str(o.id) ?? "";
  const userId = str(o.userId) ?? "";
  const createdAt = str(o.createdAt);
  if (!isStaffUserId(id) || !userId || !isStaffAuditAction(o.action) || !createdAt) return null;
  const meta = o.meta && typeof o.meta === "object" && !Array.isArray(o.meta) ? (o.meta as Record<string, unknown>) : {};
  return {
    id,
    userId,
    action: o.action,
    target: str(o.target) ?? "",
    meta,
    ip: str(o.ip) ?? "unknown",
    userAgent: str(o.userAgent) ?? "",
    createdAt,
  };
}

export function toPublicStaffUser(user: StaffUser, sessionCount = 0): StaffUserPublic {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    sections: user.sections,
    status: user.status,
    totpEnabled: user.totpEnabled,
    lastLoginAt: user.lastLoginAt,
    lastLoginIp: user.lastLoginIp,
    createdBy: user.createdBy,
    createdAt: user.createdAt,
    revokedAt: user.revokedAt,
    failedLoginCount: user.failedLoginCount,
    lockedUntil: user.lockedUntil,
    sessionCount,
  };
}

export function deviceLabelFromUserAgent(ua: string): string {
  const t = ua.trim();
  if (!t) return "Nezināma ierīce";
  const browser = /Edg\//.test(t)
    ? "Edge"
    : /Chrome\//.test(t)
      ? "Chrome"
      : /Firefox\//.test(t)
        ? "Firefox"
        : /Safari\//.test(t)
          ? "Safari"
          : "Pārlūks";
  const os = /Windows/i.test(t)
    ? "Windows"
    : /Mac OS X|Macintosh/i.test(t)
      ? "macOS"
      : /Android/i.test(t)
        ? "Android"
        : /iPhone|iPad|iOS/i.test(t)
          ? "iOS"
          : /Linux/i.test(t)
            ? "Linux"
            : "ierīce";
  return `${browser}, ${os}`;
}
