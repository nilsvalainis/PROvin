"use client";

import { AdminResponsiveModal } from "@/components/admin/AdminResponsiveModal";
import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { IrissCabinetAccessPanel } from "@/components/admin/IrissCabinetAccessPanel";
import { IrissDisclosure } from "@/components/admin/iriss-ui/IrissUi";
import { auditTime, groupAuditByDay } from "@/lib/iriss-staff-audit-days";
import {
  staffDeleteUserConfirm,
  staffResetPasswordConfirm,
  staffResetPasswordLabel,
  staffUserAdminActions,
  type StaffAdminActionId,
} from "@/lib/staff-admin-actions";
import {
  AUTOPARKS_V2_SECTION_SHORT_LABELS,
  IRISS_SECTION_CATALOG,
  IRISS_SECTION_LABELS,
  isAutoparksV2Section,
  type IrissSection,
} from "@/lib/staff-roles";
import type { EnvAdminPublic, StaffAuditEntry, StaffStatus, StaffUserPublic } from "@/lib/staff-types";

/** Autoparka apakštiesības: ar atkāpi zem virsraksta "Autoparks" (virsraksts pirms pirmās). */
function sectionRowLabel(id: IrissSection, label: string): string {
  return isAutoparksV2Section(id) ? AUTOPARKS_V2_SECTION_SHORT_LABELS[id] : label;
}

function AutoparksGroupHeader({ id, className }: { id: IrissSection; className: string }) {
  if (id !== "ap_pamatdati") return null;
  return <li className={className}>Autoparks</li>;
}

function uniqueSectionLabels(ids: readonly IrissSection[]): string[] {
  return [...new Set(ids.map((id) => IRISS_SECTION_LABELS[id]))];
}

/** Zem `xl` (1280 px) sānu kartītes nav - tiesības atveras logā. */
const DETAIL_SHEET_MEDIA = "(max-width: 1279.98px)";

type SessionRow = { id: string; createdAt: string; lastSeenAt: string; ip: string; device: string };
type DirectoryUser = (StaffUserPublic & { envAdmin?: false }) | (EnvAdminPublic & { envAdmin: true });

const AUDIT_LABEL: Record<StaffAuditEntry["action"], string> = {
  login_success: "pieteicās",
  login_failure: "neveiksmīgs pieteikšanās mēģinājums",
  login_lock: "pieteikšanās bloķēta",
  invite_created: "uzaicināja",
  invite_accepted: "pieņēma uzaicinājumu",
  access_revoked: "atsauca pieeju",
  access_restored: "atjaunoja pieeju",
  password_reset: "atiestatīja paroli",
  user_deleted: "izdzēsa lietotāju",
  sessions_revoked: "beidza sesijas",
  totp_enabled: "ieslēdza 2FA",
  totp_disabled: "izslēdza 2FA",
  sections_updated: "mainīja sadaļas",
  waybill_requested: "nosūtīja pavadzīmes pieprasījumu",
  waybill_retry: "atkārtoja pavadzīmes pieprasījumu",
  waybill_claimed: "Aivars paņēma pieprasījumu",
  waybill_cancelled: "atcēla pavadzīmes pieprasījumu",
  waybill_result: "Aivars atgrieza rezultātu",
  waybill_handoff_aivars: "automātika nodeva pavadzīmi Aivaram",
  point_viewed: "skatīja punktus",
  point_edited: "laboja punktu",
  print: "drukāja karti",
  route_export: "sastādīja maršrutu",
  dealer_refund: "veica dīlera atmaksu",
  client_link_email: "nosūtīja klienta saites e-pastu",
  report_ready_sent: "nosūtīja gatavo atskaiti",
  unpaid_reminder_sent: "nosūtīja neapmaksāta pasūtījuma atgādinājumu",
  partner_wallet_admin: "laboja partnera maku (admins)",
  partner_wallet_purchase: "partneris iegādājās no maka",
  partner_password_changed: "partneris mainīja paroli",
  iriss_order_deleted: "dzēsa IRISS pasūtījumu",
  iriss_offer_deleted: "dzēsa IRISS piedāvājumu",
  iriss_scan_deleted: "dzēsa Radāra auto",
  iriss_waybill_deleted: "dzēsa pavadzīmi sarakstā",
  iriss_logistics_deleted: "dzēsa Loģistikas ierakstu",
  order_draft_photo_deleted: "dzēsa pasūtījuma foto",
  listing_peek_photo_deleted: "dzēsa sludinājuma foto",
  manual_order_deleted: "dzēsa manuālo pasūtījumu",
  manual_order_checkout_created: "izveidoja manuālā pasūtījuma apmaksas saiti",
  partner_account_deleted: "dzēsa B2B partnera kontu",
  unpaid_order_hidden: "paslēpa neapmaksāto pasūtījumu",
  dealer_client_email_sent: "nosūtīja dīlera klienta e-pastu",
  order_upsell_email_sent: "nosūtīja papildpiedāvājuma e-pastu",
  order_upsell_opened: "atvēra papildpiedāvājumu",
  order_upsell_manual_settled: "atzīmēja papildpiedāvājumu kā manuāli apmaksātu",
  order_draft_revision_restored: "atjaunoja pasūtījuma melnraksta versiju",
  order_draft_seeded: "aizpildīja melnrakstu no Stripe",
  notify_portfolio_blob_uploaded: "augšupielādēja paziņojuma portfeļa failu",
  iriss_listing_mutated: "laboja IRISS sludinājumu",
  iriss_pasutijumi_mutated: "laboja IRISS pasūtījumu",
  iriss_pd_created: "izveidoja IRISS piedāvājumu (PD)",
  iriss_pd_mutated: "laboja IRISS piedāvājumu (PD)",
  partner_profile_updated: "partneris atjaunināja profilu",
  partner_order_placed: "partneris izveidoja VIN pasūtījumu",
  partner_wallet_bulk_purchase: "partneris masveidā nopirka no maka",
  b2b_demo_login_success: "B2B demo lietotājs pieteicās",
  b2b_demo_bootstrap: "B2B demo inicializēja tenant",
  b2b_demo_order_created: "B2B demo izveidoja pasūtījumu",
  iriss_order_restored: "atjaunoja IRISS pasūtījumu",
  partner_login_success: "partneris pieteicās",
  partner_email_change_requested: "partneris pieprasīja e-pasta maiņu",
  partner_session_ended: "partneris izgāja no sesijas",
  b2b_demo_tenant_deleted: "dzēsa B2B demo tenant",
  b2b_demo_order_deleted: "dzēsa B2B demo pasūtījumu",
  admin_resource_deleted: "dzēsa admin resursu",
  dealer_data_mutated: "laboja dīlera datus",
  manual_order_email_sent: "nosūtīja manuālā pasūtījuma e-pastu",
  partner_registered: "reģistrēja B2B partneri",
  partner_email_verified: "partneris apstiprināja e-pastu",
  partner_verify_resent: "atkārtoti nosūtīja partnera verifikāciju",
  admin_cost_updated: "atjaunināja izmaksu ierakstu",
  iriss_logistics_mutated: "laboja loģistikas pasūtījumu",
  partner_invite_created: "izveidoja partnera ielūgumu",
  admin_session_ended: "beidza admin sesiju",
  b2b_demo_session_ended: "beidza B2B demo sesiju",
  b2b_demo_auction_session_saved: "saglabāja B2B demo izsoles sesiju",
  order_client_marks_mutated: "laboja klienta saziņas atzīmes",
  order_workspace_mutated: "laboja pasūtījuma workspace",
  iriss_relay_mutated: "IRISS releja darbība",
  waybill_event: "pavadzīmes pieprasījuma notikums",
};

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = (parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "");
  return letters.toUpperCase() || "?";
}

function formatWhen(iso: string | null): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "-";
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const mi = String(d.getMinutes()).padStart(2, "0");
  const today = new Date();
  const sameDay =
    d.getFullYear() === today.getFullYear() && d.getMonth() === today.getMonth() && d.getDate() === today.getDate();
  if (sameDay) return `šodien ${hh}:${mi}`;
  return `${hh}:${mi} · ${dd}.${mm}.${d.getFullYear()}`;
}

function statusLabel(status: DirectoryUser["status"]): { text: string; className: string } {
  if (status === "active") return { text: "Aktīvs", className: "bg-[#ECFDF3] text-[var(--iriss-ok)]" };
  if (status === "invited") return { text: "Uzaicināts", className: "bg-[#EEF2FF] text-[var(--iriss-info)]" };
  return { text: "Atsaukts", className: "bg-[#FEF3F2] text-[#B42318]" };
}

function userSections(user: DirectoryUser): IrissSection[] | "admin" {
  if ("envAdmin" in user && user.envAdmin) return "admin";
  return Array.isArray(user.sections) && user.sections.length ? user.sections : ["logistika"];
}

export function IrissStaffUsersClient() {
  const [admin, setAdmin] = useState<EnvAdminPublic | null>(null);
  const [users, setUsers] = useState<StaffUserPublic[]>([]);
  const [listState, setListState] = useState<"loading" | "ready" | "error">("loading");
  const [audit, setAudit] = useState<StaffAuditEntry[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [modal, setModal] = useState(false);
  const [detailSheet, setDetailSheet] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [inviteSections, setInviteSections] = useState<IrissSection[]>(["logistika"]);
  const [draftSections, setDraftSections] = useState<IrissSection[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [totp, setTotp] = useState<{ secret: string; otpauth: string } | null>(null);
  const [totpCode, setTotpCode] = useState("");
  const [resetLink, setResetLink] = useState<{ email: string; url: string; emailed: boolean } | null>(null);

  const directory = useMemo<DirectoryUser[]>(() => {
    const rows: DirectoryUser[] = [];
    if (admin) rows.push(admin);
    for (const u of users) rows.push(u);
    return rows;
  }, [admin, users]);

  const selected = directory.find((u) => u.id === selectedId) ?? directory[0] ?? null;

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/staff/users", { credentials: "include", cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      const data = (await res.json()) as { admin?: EnvAdminPublic; users?: StaffUserPublic[]; audit?: StaffAuditEntry[] };
      if (data.admin) setAdmin(data.admin);
      setUsers(data.users ?? []);
      setAudit(data.audit ?? []);
      setListState("ready");
    } catch {
      setListState((prev) => (prev === "ready" ? "ready" : "error"));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    setResetLink(null);
    setError(null);
  }, [selectedId]);

  useEffect(() => {
    if (!selected || selected.envAdmin) {
      setSessions([]);
      setDraftSections([]);
      return;
    }
    const next = userSections(selected);
    setDraftSections(next === "admin" ? [] : [...next]);
    void fetch(`/api/admin/staff/users/${encodeURIComponent(selected.id)}`, { credentials: "include", cache: "no-store" })
      .then((r) => r.json())
      .then((data: { sessions?: SessionRow[] }) => setSessions(data.sessions ?? []));
  }, [selected]);

  function toggleDraft(id: IrissSection) {
    setDraftSections((prev) => (prev.includes(id) ? prev.filter((s) => s !== id) : [...prev, id]));
  }

  function toggleInvite(id: IrissSection) {
    setInviteSections((prev) => (prev.includes(id) ? prev.filter((s) => s !== id) : [...prev, id]));
  }

  async function invite() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/staff/users", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, sections: inviteSections }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Neizdevās uzaicināt.");
        return;
      }
      setModal(false);
      setName("");
      setEmail("");
      setInviteSections(["logistika"]);
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function act(action: string, extra?: Record<string, unknown>) {
    if (!selected || selected.envAdmin) return;
    if (action === "reset_password") {
      if (!window.confirm(staffResetPasswordConfirm(selected.name, selected.email, selected.status))) return;
    }
    if (action === "delete") {
      if (!window.confirm(staffDeleteUserConfirm(selected.name, selected.email))) return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/staff/users/${encodeURIComponent(selected.id)}`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, ...extra }),
      });
      const data = (await res.json()) as {
        secret?: string;
        otpauth?: string;
        error?: string;
        inviteUrl?: string;
        emailed?: boolean;
      };
      if (!res.ok) {
        setError(data.error ?? "Neizdevās izpildīt darbību.");
        return;
      }
      if (action === "totp_start" && data.secret) {
        setTotp({ secret: data.secret, otpauth: data.otpauth ?? "" });
      }
      if (action === "reset_password" && data.inviteUrl) {
        setResetLink({ email: selected.email, url: data.inviteUrl, emailed: Boolean(data.emailed) });
      }
      if (action === "delete") {
        setDetailSheet(false);
        setSelectedId(null);
        setResetLink(null);
      }
      await load();
    } finally {
      setBusy(false);
    }
  }

  const current = selected ? userSections(selected) : [];
  const dirty =
    selected && !selected.envAdmin && current !== "admin"
      ? draftSections.join(",") !== current.join(",")
      : false;

  return (
    <div className="relative min-h-full w-full px-3 pb-24 pt-3 sm:px-4 sm:pb-8">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-[1.35rem] font-semibold tracking-tight text-[var(--iriss-ink)] sm:text-[1.5rem]">
              Lietotāji un pieeja
            </h1>
            <span className="rounded-full bg-[#EEF2FF] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--iriss-info)]">
              IRISS
            </span>
          </div>
          <p className="mt-1.5 max-w-xl text-[13px] text-[var(--iriss-ink-2)]">
            Katrai personai var atzīmēt vairākas sadaļas. Navigācijā redzamas tikai atļautās, sākuma lapa - pirmā
            atzīmētā. Pārbaude notiek serverī.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModal(true)}
          className="rounded-full bg-[var(--iriss-graphite)] px-4 py-2 text-[13px] font-medium text-white"
        >
          + Pievienot personu
        </button>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-3 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-3">
          <section className="overflow-hidden rounded-[22px] border border-[var(--iriss-line)] bg-white shadow-sm">
            <div className="hidden grid-cols-[1fr_minmax(0,220px)_88px_140px] gap-2 px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--iriss-ink-3)] sm:grid">
              <span>Persona</span>
              <span>Sadaļas</span>
              <span>Statuss</span>
              <span>Pēdējā pieteikšanās</span>
            </div>
            <ul>
              {directory.map((user) => {
                const st = statusLabel(user.status);
                const active = selected?.id === user.id;
                const secs = userSections(user);
                return (
                  <li key={user.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedId(user.id);
                        if (window.matchMedia(DETAIL_SHEET_MEDIA).matches) setDetailSheet(true);
                      }}
                      className={`flex w-full items-center gap-3 border-l-2 px-4 py-3 text-left ${
                        active ? "border-[var(--iriss-info)] bg-[#F8FAFF]" : "border-transparent"
                      }`}
                    >
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#EEF2FF] text-[12px] font-semibold text-[var(--iriss-info)]">
                        {initials(user.name)}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[14px] font-medium text-[var(--iriss-ink)]">{user.name}</span>
                        <span className="block truncate text-[12px] text-[var(--iriss-ink-2)]">
                          {user.email || "env administrators"}
                        </span>
                      </span>
                      <span className="hidden min-w-0 flex-wrap justify-end gap-1 sm:flex">
                        {secs === "admin" ? (
                          <span className="rounded-full bg-[#EEF2FF] px-2 py-0.5 text-[11px] font-medium text-[var(--iriss-info)]">
                            Visas (administrators)
                          </span>
                        ) : (
                          uniqueSectionLabels(secs).map((label) => (
                            <span
                              key={label}
                              className="rounded-full bg-[#EEF2FF] px-2 py-0.5 text-[11px] font-medium text-[var(--iriss-info)]"
                            >
                              {label}
                            </span>
                          ))
                        )}
                      </span>
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${st.className}`}>{st.text}</span>
                      <span className="hidden w-[140px] shrink-0 text-right text-[11px] text-[var(--iriss-ink-3)] lg:block">
                        {formatWhen(user.lastLoginAt)}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            {directory.length === 0 || (listState === "ready" && users.length === 0) ? (
              <StaffListPlaceholder
                state={listState}
                empty={users.length === 0}
                onRetry={() => {
                  setListState("loading");
                  void load();
                }}
              />
            ) : null}
          </section>

          <IrissDisclosure title="Darbību žurnāls" count={`${audit.length} ieraksti`}>
            {audit.length === 0 ? <p className="text-[13px] text-[var(--iriss-ink-2)]">Vēl nav ierakstu.</p> : null}
            {groupAuditByDay(audit).map((day) => (
              <div key={day.key} className="mt-3 first:mt-0">
                <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--iriss-ink-3)]">{day.label}</p>
                <ul className="mt-1.5 space-y-2">
                {day.rows.map((row) => (
                  <li key={row.id} className="flex gap-2 text-[13px]">
                    <span className="w-12 shrink-0 tabular-nums text-[var(--iriss-ink-3)]">{auditTime(row.createdAt)}</span>
                    <span className="min-w-0 text-[var(--iriss-ink)] [overflow-wrap:anywhere]">
                      {row.userId === "env-admin"
                        ? admin?.name || "Administrators"
                        : users.find((u) => u.id === row.userId)?.name || row.userId}{" "}
                      {AUDIT_LABEL[row.action]}
                      {typeof row.meta.email === "string" ? ` ${row.meta.email}` : ""}
                    </span>
                  </li>
                ))}
                </ul>
              </div>
            ))}
          </IrissDisclosure>
        </div>

        <aside className="hidden space-y-3 xl:block">
          {selected ? (
            <UserDetailCard
              selected={selected}
              draftSections={draftSections}
              sessions={sessions}
              totp={totp}
              totpCode={totpCode}
              setTotpCode={setTotpCode}
              busy={busy}
              dirty={Boolean(dirty)}
              error={error}
              resetLink={resetLink}
              onToggle={toggleDraft}
              onSave={() => void act("set_sections", { sections: draftSections })}
              onAct={act}
            />
          ) : null}
          <IrissCabinetAccessPanel users={users} />
        </aside>
      </div>

      {/* Telefonā/planšetē tiesību kartīte atveras logā - citādi tā ir zem visa saraksta (prod 213 rindas, ~13 000 px). */}
      <AdminResponsiveModal
        open={detailSheet && Boolean(selected)}
        onClose={() => setDetailSheet(false)}
        title={selected?.name ?? ""}
        footer={
          selected && !selected.envAdmin ? (
            <>
              <button
                type="button"
                onClick={() => setDetailSheet(false)}
                className="min-h-11 rounded-full px-4 py-2 text-[14px]"
              >
                Aizvērt
              </button>
              <button
                type="button"
                disabled={busy || !dirty || draftSections.length === 0}
                onClick={() => void act("set_sections", { sections: draftSections })}
                className="min-h-11 rounded-full bg-[var(--iriss-graphite)] px-5 py-2 text-[14px] font-medium text-white disabled:opacity-40"
              >
                {busy ? "Saglabā…" : "Saglabāt"}
              </button>
            </>
          ) : undefined
        }
      >
        {selected ? (
          <UserDetailCard
            bare
            selected={selected}
            draftSections={draftSections}
            sessions={sessions}
            totp={totp}
            totpCode={totpCode}
            setTotpCode={setTotpCode}
            busy={busy}
            dirty={Boolean(dirty)}
            error={error}
            resetLink={resetLink}
            onToggle={toggleDraft}
            onSave={() => void act("set_sections", { sections: draftSections })}
            onAct={act}
          />
        ) : null}
      </AdminResponsiveModal>

      <AdminResponsiveModal
        open={modal}
        title="Pievienot personu"
        onClose={() => setModal(false)}
        footer={
          <>
            <button type="button" onClick={() => setModal(false)} className="min-h-11 rounded-full px-4 py-2 text-[14px]">
              Atcelt
            </button>
            <button
              type="button"
              disabled={busy || inviteSections.length === 0}
              onClick={() => void invite()}
              className="min-h-11 rounded-full bg-[var(--iriss-graphite)] px-4 py-2 text-[14px] font-medium text-white disabled:opacity-50"
            >
              Izveidot uzaicinājumu
            </button>
          </>
        }
      >
        <label className="mb-3 block text-[13px]">
          Vārds, uzvārds
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoComplete="name"
            className="mt-1 w-full rounded-xl border border-[var(--iriss-line)] px-3 py-2.5 text-[16px]"
          />
        </label>
        <label className="mb-3 block text-[13px]">
          E-pasts
          <input
            type="email"
            inputMode="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1 w-full rounded-xl border border-[var(--iriss-line)] px-3 py-2.5 text-[16px]"
          />
        </label>
        <p className="mb-2 text-[13px] font-medium">Sadaļas</p>
        <ul className="mb-3 divide-y divide-[#F3F4F6] rounded-2xl border border-[var(--iriss-line)]">
          {IRISS_SECTION_CATALOG.map((row) => {
            const on = inviteSections.includes(row.id);
            return (
              <Fragment key={row.id}>
                <AutoparksGroupHeader id={row.id} className="px-3 py-2.5 text-[14px] font-medium" />
                <li className={`flex items-center justify-between pr-3 ${isAutoparksV2Section(row.id) ? "pl-8" : "pl-3"}`}>
                  <label className="flex min-h-11 flex-1 items-center gap-3 py-2 text-[14px]">
                    <input type="checkbox" className="h-5 w-5 shrink-0" checked={on} onChange={() => toggleInvite(row.id)} />
                    {sectionRowLabel(row.id, row.label)}
                  </label>
                  {on && inviteSections[0] === row.id ? (
                    <span className="text-[12px] text-[var(--iriss-info)]">sākuma lapa</span>
                  ) : null}
                </li>
              </Fragment>
            );
          })}
        </ul>
        <p className="text-[12px] leading-relaxed text-[var(--iriss-ink-2)]">
          Persona saņem vienreizēju uzaicinājuma saiti (derīga 24 h), pēc tam iestata paroli un 2FA. Uzaicinājums tiek
          nosūtīts tikai pēc šīs apstiprināšanas.
        </p>
        {error ? <p className="mt-2 text-[13px] text-[#B42318]">{error}</p> : null}
      </AdminResponsiveModal>
    </div>
  );
}

export function StaffUserAdminActions({
  status,
  busy,
  onAct,
}: {
  status: StaffStatus;
  busy: boolean;
  onAct: (action: StaffAdminActionId) => void;
}) {
  const actions = staffUserAdminActions(status);
  return (
    <div className="mt-4 flex flex-wrap gap-2">
      {actions.includes("revoke_sessions") ? (
        <button
          type="button"
          disabled={busy}
          onClick={() => onAct("revoke_sessions")}
          className="rounded-full border border-[var(--iriss-line)] px-3 py-1.5 text-[12px]"
        >
          Beigt sesijas
        </button>
      ) : null}
      {actions.includes("reset_password") ? (
        <button
          type="button"
          disabled={busy}
          onClick={() => onAct("reset_password")}
          className="rounded-full border border-[var(--iriss-line)] px-3 py-1.5 text-[12px]"
        >
          {staffResetPasswordLabel(status)}
        </button>
      ) : null}
      {actions.includes("restore") ? (
        <button
          type="button"
          disabled={busy}
          onClick={() => onAct("restore")}
          className="rounded-full bg-[var(--iriss-graphite)] px-3 py-1.5 text-[12px] text-white"
        >
          Atjaunot pieeju
        </button>
      ) : null}
      {actions.includes("revoke") ? (
        <button
          type="button"
          disabled={busy}
          onClick={() => onAct("revoke")}
          className="rounded-full px-3 py-1.5 text-[12px] text-[#B42318]"
        >
          Atsaukt pieeju
        </button>
      ) : null}
      {actions.includes("delete") ? (
        <button
          type="button"
          disabled={busy}
          onClick={() => onAct("delete")}
          className="rounded-full px-3 py-1.5 text-[12px] text-[#B42318]"
        >
          Dzēst lietotāju
        </button>
      ) : null}
    </div>
  );
}

function UserDetailCard({
  selected,
  draftSections,
  sessions,
  totp,
  totpCode,
  setTotpCode,
  busy,
  dirty,
  error,
  resetLink,
  onToggle,
  onSave,
  onAct,
  bare = false,
}: {
  /** Logā: bez kartītes rāmja un galvenes (vārds un Saglabāt ir loga galvenē/kājenē). */
  bare?: boolean;
  selected: DirectoryUser;
  draftSections: IrissSection[];
  sessions: SessionRow[];
  totp: { secret: string; otpauth: string } | null;
  totpCode: string;
  setTotpCode: (v: string) => void;
  busy: boolean;
  dirty: boolean;
  error: string | null;
  resetLink: { email: string; url: string; emailed: boolean } | null;
  onToggle: (id: IrissSection) => void;
  onSave: () => void;
  onAct: (action: string, extra?: Record<string, unknown>) => void;
}) {
  const Wrapper = bare ? "div" : "section";
  return (
    <Wrapper className={bare ? "" : "rounded-[22px] border border-[var(--iriss-line)] bg-white p-4 shadow-sm"}>
      {bare ? (
        <p className="-mt-1 text-[12px] text-[var(--iriss-ink-2)]">{selected.email || "env administrators"}</p>
      ) : (
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-full bg-[#EEF2FF] text-[13px] font-semibold text-[var(--iriss-info)]">
            {initials(selected.name)}
          </span>
          <div>
            <p className="text-[15px] font-semibold">{selected.name}</p>
            <p className="text-[12px] text-[var(--iriss-ink-2)]">{selected.email || "env administrators"}</p>
          </div>
        </div>
        {!selected.envAdmin ? (
          <button
            type="button"
            disabled={busy || !dirty || draftSections.length === 0}
            onClick={onSave}
            className="min-h-11 rounded-full bg-[#EEF2FF] px-3 py-1.5 text-[12px] font-medium text-[var(--iriss-info)] disabled:opacity-40 sm:min-h-0"
          >
            Saglabāt
          </button>
        ) : null}
      </div>
      )}

      {selected.envAdmin ? (
        <p className="mt-4 text-[13px] text-[var(--iriss-ink-2)]">Visas sadaļas (administrators). Nila env pieteikšanās paliek nemainīta.</p>
      ) : (
        <>
          <p className="mt-4 text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--iriss-ink-3)]">Pieejamās sadaļas</p>
          <ul className="mt-2 divide-y divide-[#F3F4F6]">
            {IRISS_SECTION_CATALOG.map((row) => {
              const on = draftSections.includes(row.id);
              const pos = draftSections.indexOf(row.id);
              const home = pos === 0;
              return (
                <Fragment key={row.id}>
                  <AutoparksGroupHeader id={row.id} className="py-2 text-[14px] font-medium" />
                  <li className={`flex items-center justify-between ${isAutoparksV2Section(row.id) ? "pl-5" : ""}`}>
                    <label className="flex min-h-11 flex-1 items-center gap-3 py-2 text-[14px]">
                      <input type="checkbox" className="h-5 w-5 shrink-0" checked={on} onChange={() => onToggle(row.id)} />
                      {sectionRowLabel(row.id, row.label)}
                    </label>
                    {home ? (
                      <span className="text-[12px] text-[var(--iriss-info)]">sākuma lapa</span>
                    ) : on ? (
                      <span className="text-[12px] text-[var(--iriss-ink-3)]">{pos + 1}.</span>
                    ) : null}
                  </li>
                </Fragment>
              );
            })}
          </ul>
          <p className="mt-2 text-[12px] leading-relaxed text-[var(--iriss-ink-2)]">
            Sākuma lapa - pirmā atzīmētā ({draftSections[0] ? IRISS_SECTION_LABELS[draftSections[0]] : "-"}). Cenas, klientu
            dati un šofera personas dati šīm sadaļām netiek rādīti, ja tas nav atļauts. Izmaiņas stājas spēkā nākamajā
            pieprasījumā; atvērtās sesijas redz jauno sarakstu.
          </p>
          {dirty && !bare ? (
            <div className="sticky bottom-[calc(var(--admin-tabbar-h,0px)+max(0.75rem,env(safe-area-inset-bottom)))] z-10 mt-3 xl:hidden">
              <button
                type="button"
                disabled={busy || draftSections.length === 0}
                onClick={onSave}
                className="min-h-11 w-full rounded-full bg-[var(--iriss-graphite)] px-4 py-2.5 text-[14px] font-medium text-white shadow-lg disabled:opacity-50"
              >
                {busy ? "Saglabā…" : "Saglabāt izmaiņas"}
              </button>
            </div>
          ) : null}
        </>
      )}

      {!selected.envAdmin ? (
        <StaffUserAdminActions status={selected.status} busy={busy} onAct={(action) => void onAct(action)} />
      ) : null}
      {!selected.envAdmin && error ? <p className="mt-2 text-[13px] text-[#B42318]">{error}</p> : null}
      {!selected.envAdmin && resetLink ? (
        <div className="mt-3 space-y-2 rounded-xl bg-[#F8FAFC] p-3">
          <p className="text-[13px] text-[var(--iriss-ink)]">
            {resetLink.emailed
              ? `Saite nosūtīta uz ${resetLink.email}. Derīga 24 h, vienu reizi.`
              : `E-pasts nav nosūtīts. Nokopē saiti un nosūti ${resetLink.email}.`}
          </p>
          <p className="break-all font-mono text-[11px] text-[var(--iriss-ink-2)]">{resetLink.url}</p>
        </div>
      ) : null}
      {sessions[0] ? <p className="mt-3 text-[12px] text-[var(--iriss-ink-2)]">Ierīce: {sessions[0].device}</p> : null}
      {totp && !selected.envAdmin ? (
        <div className="mt-3 space-y-2 rounded-xl bg-[#F8FAFC] p-3">
          <p className="break-all font-mono text-[11px]">{totp.secret}</p>
          <input
            value={totpCode}
            onChange={(e) => setTotpCode(e.target.value)}
            className="w-full rounded-xl border border-[var(--iriss-line)] px-3 py-2 text-[16px]"
            placeholder="6 ciparu kods"
            inputMode="numeric"
          />
          <button
            type="button"
            className="rounded-full bg-[var(--iriss-graphite)] px-3 py-1.5 text-[12px] text-white"
            onClick={() => void onAct("totp_confirm", { code: totpCode })}
          >
            Apstiprināt 2FA
          </button>
        </div>
      ) : null}
    </Wrapper>
  );
}

/** Tukša saraksta vieta: ielādes rindas, kļūda ar «Mēģināt vēlreiz» vai «Nav lietotāju» (nevis tukšs saraksts). */
export function StaffListPlaceholder({
  state,
  empty = false,
  onRetry,
}: {
  state: "loading" | "ready" | "error";
  empty?: boolean;
  onRetry: () => void;
}) {
  if (state === "loading") {
    return (
      <ul aria-busy="true" aria-label="Ielādē personas" data-testid="staff-list-loading">
        {[0, 1, 2, 3].map((i) => (
          <li key={i} className="flex items-center gap-3 px-4 py-3">
            <span className="h-9 w-9 shrink-0 animate-pulse rounded-full bg-[#EEF2FF]" />
            <span className="min-w-0 flex-1 space-y-1.5">
              <span className="block h-3.5 w-2/5 animate-pulse rounded bg-[#F3F4F6]" />
              <span className="block h-3 w-3/5 animate-pulse rounded bg-[#F3F4F6]" />
            </span>
          </li>
        ))}
      </ul>
    );
  }
  if (state === "error") {
    return (
      <div className="flex flex-wrap items-center gap-3 px-4 py-4 text-[13px] text-[var(--iriss-ink-2)]" role="alert">
        <span>Neizdevās ielādēt personu sarakstu.</span>
        <button
          type="button"
          onClick={onRetry}
          className="min-h-[44px] rounded-full border border-[var(--iriss-line)] px-4 text-[13px] font-medium text-[var(--iriss-ink)]"
        >
          Mēģināt vēlreiz
        </button>
      </div>
    );
  }
  if (empty) {
    return (
      <p className="px-4 py-4 text-[13px] text-[var(--iriss-ink-2)]" data-testid="staff-list-empty">
        Nav lietotāju
      </p>
    );
  }
  return null;
}
