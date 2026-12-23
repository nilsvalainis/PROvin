"use client";

/**
 * Pasūtījumu saraksts telefonā (līdz 1023 px) iOS slānī: grupas Kavē / Šodien / Vēlāk, divu rindu ieraksts,
 * retākās darbības zem «···». Stāvokli (filtri, «Izpildīts», krāsa) tur AdminOrdersTable - te ir tikai skats.
 */

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AdminBusinessLinkButton } from "@/components/admin/AdminBusinessLinkButton";
import { copyTextToClipboard } from "@/components/admin/AdminClipboardButton";
import { AdminClientLinkButton } from "@/components/admin/AdminClientLinkButton";
import { AdminOrdersExportButton } from "@/components/admin/AdminOrdersExportButton";
import { AdminPartnerArchivePdfButton } from "@/components/admin/AdminPartnerArchivePdfButton";
import { AdminUrgentSettingsButton } from "@/components/admin/AdminUrgentSettingsButton";
import { AlertBox, Btn, Chips, Dot, Field, Gh, Grp, Icon, IconBtn, LargeTitle, Page, Row, SearchBox, Segments, Sheet, StateBox, Toast, cx, iosStyles as s, type IosTone } from "@/components/admin/ios/ui";
import { adminErrorLv } from "@/lib/admin-error-lv";
import { isReversedAndClosed } from "@/lib/admin-audit-deadline";
import { AUDIT_RESULT_COLORS, type AuditResultColor } from "@/lib/admin-audit-result-color";
import { paidProductLabel } from "@/lib/admin-customer-identity";
import { adminIngestSentLabel, adminIngestShadowLabel, type AdminIngestFilter } from "@/lib/admin-mobile-ingest";
import { adminMobileAuditFilterLabel, adminPhoneProductLabel, formatAdminMobileDeadlineTag, type AdminMobileDeadlineTag } from "@/lib/admin-mobile-ds";
import { isManualUnpaidAdminOrder, MANUAL_UNPAID_LABEL_LV } from "@/lib/admin-orders-manual-unpaid";
import { groupOrdersForPhone, ORDERS_PHONE_GROUP_LABEL } from "@/lib/admin-orders-phone-groups";
import {
  adminOrderCardTitle,
  orderRowView,
  parseAmountInputToCents,
  patchManualOrderRequest,
  phoneDeadlineText,
  phoneShortDate,
  rowDeadlineStartUnix,
  rowDeadlineWindowMs,
  unixToDatetimeLocalValue,
  type ClientOverride,
} from "@/lib/admin-orders-row-view";
import { PARTNER_VIN_AMOUNT_LABEL_LV } from "@/lib/b2b-partner-orders";
import { formatMoneyEur } from "@/lib/format-money";
import { isValidVin } from "@/lib/order-field-validation";
import type { SerializedAdminOrderTableRow } from "@/lib/serialize-admin-order-table";

type OrderRow = SerializedAdminOrderTableRow;
type ColorFilter = AuditResultColor | "all" | "none";

export type OrdersPhonePaging = { doneShown: number; doneTotal: number; moreHref: string; pageSize: number };
/** Saraksta papildu filtri («>10 €», izsoļu arhīva soļi) - datorā čipi rīkjoslā, telefonā rindas zem «···». */
export type OrdersPhoneExtraFilter = { id: string; label: string; href: string; on: boolean };

const INGEST_CHIPS: { id: Exclude<AdminIngestFilter, "all">; label: string }[] = [
  { id: "not_sent", label: "Nav nosūtīti" },
  { id: "errors", label: "Kļūdas" },
  { id: "running", label: "Ielasa" },
];

const DONE_OPEN_KEY = "provin-admin-orders-done-open";

export type OrdersPhoneListProps = {
  rows: OrderRow[];
  overrides: Record<string, ClientOverride>;
  detailBase: string;
  colorFilter: ColorFilter;
  onColorFilter: (c: ColorFilter) => void;
  ingestFilter: AdminIngestFilter;
  onIngestFilter: (f: AdminIngestFilter) => void;
  filterCounts: { all: number; green: number; orange: number; red: number; none: number };
  ingestCounts: Record<Exclude<AdminIngestFilter, "all">, number>;
  query: string;
  sort: "newest" | "oldest";
  onSearch: (q: string) => void;
  onSort: (next: "newest" | "oldest") => void;
  deadlineFilterLabel: string | null;
  onClearDeadlineFilter: () => void;
  dayLabel: (row: OrderRow, nowMs: number) => string;
  onToggleComplete: (row: OrderRow, title: string) => void;
  onColor: (id: string, c: AuditResultColor | null) => void;
  undo: { label: string; run: () => void } | null;
  reviewQueue?: ReactNode;
  paging?: OrdersPhonePaging;
  extraFilters?: OrdersPhoneExtraFilter[];
  stripeError?: string | null;
  /** Servera laiks pirmajam zīmējumam - rindas ir uzreiz, un pārlūks uzzīmē to pašu (nav React #418). */
  nowMs?: number;
};

export function deadlineOf(o: OrderRow, nowMs: number): AdminMobileDeadlineTag {
  if (isReversedAndClosed(o)) return { label: o.paymentAdjustmentLabel || "Atmaksāts", tone: "done" };
  return formatAdminMobileDeadlineTag(rowDeadlineStartUnix(o), { complete: Boolean(o.auditComplete), nowMs, windowMs: rowDeadlineWindowMs(o) });
}

function productOf(o: OrderRow): string {
  return adminPhoneProductLabel(paidProductLabel({ checkoutLine: o.checkoutLine, amountTotalCents: o.amountTotal }));
}

/** Izņēmumi, kas nav katrā rindā: tikai tad ir trešā rindiņa. */
export function orderExceptions(o: OrderRow, v: ReturnType<typeof orderRowView>): string[] {
  const out: string[] = [];
  if (o.urgentDeadlineIso) out.push(o.urgentRefunded ? "Steidzami, piemaksa atmaksāta" : "Steidzami");
  if (o.ctrTodo && !v.isPack) out.push("Jāpasūta CheckThisReg");
  if (o.dealerJobAlert) out.push(o.dealerJobAlert);
  if (o.archiveStatus) out.push(o.archiveStatus.label);
  if (isManualUnpaidAdminOrder(o)) out.push(MANUAL_UNPAID_LABEL_LV);
  if (o.paymentAdjustmentLabel) out.push(o.paymentAdjustmentLabel);
  if (!v.isPack && v.hasVin && v.vin.length !== 17) out.push(`VIN ${v.vin.length} zīmes`);
  if (v.partnerHighlight || v.isPack) out.push(v.primaryClient);
  if (o.adminNote) out.push("Piezīme");
  return out.filter((x, i, a) => x && x !== "-" && a.indexOf(x) === i);
}

export function AdminOrdersPhoneList(p: OrdersPhoneListProps) {
  const router = useRouter();
  const [q, setQ] = useState(p.query);
  const [nowMs, setNowMs] = useState<number | null>(p.nowMs ?? null);
  const [moreOpen, setMoreOpen] = useState(false);
  const [menuId, setMenuId] = useState<string | null>(null);
  const [demoOpen, setDemoOpen] = useState(false);
  const [doneOpen, setDoneOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const first = useRef(true);
  const swipe = useRef<{ id: string; x: number; dx: number } | null>(null);
  const lastDx = useRef(0);

  useEffect(() => {
    setNowMs(Date.now());
    const t = window.setInterval(() => setNowMs(Date.now()), 60_000);
    try {
      if (sessionStorage.getItem(DONE_OPEN_KEY) === "1") setDoneOpen(true);
    } catch {
      /* nav krātuves */
    }
    return () => window.clearInterval(t);
  }, []);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const t = window.setTimeout(() => p.onSearch(q), 300);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);
  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(t);
  }, [toast]);

  const at = nowMs ?? 0;
  const g = useMemo(
    () => groupOrdersForPhone(p.rows, at, (o) => ({ startUnix: rowDeadlineStartUnix(o), windowMs: rowDeadlineWindowMs(o) })),
    [p.rows, at],
  );
  const doneShown = doneOpen || Boolean(p.query.trim()) || (g.activeCount === 0 && g.demo.length === 0);
  const toggleDone = () => {
    setDoneOpen((v) => {
      try {
        sessionStorage.setItem(DONE_OPEN_KEY, v ? "0" : "1");
      } catch {
        /* nav krātuves */
      }
      return !v;
    });
  };

  const create = async () => {
    if (creating) return;
    setCreating(true);
    try {
      const res = await fetch("/api/admin/manual-orders", { method: "POST" });
      const data = (await res.json().catch(() => ({}))) as { error?: unknown; record?: { id?: unknown } };
      if (!res.ok) throw new Error(typeof data.error === "string" ? data.error : "Neizdevās izveidot pasūtījumu");
      if (typeof data.record?.id === "string" && data.record.id) router.push(`/admin/orders/${encodeURIComponent(data.record.id)}`);
      else router.refresh();
    } catch (e) {
      setToast(adminErrorLv(e, "Neizdevās izveidot pasūtījumu"));
    } finally {
      setCreating(false);
    }
  };

  const row = (o: OrderRow, done: boolean) => {
    const v = orderRowView(o, p.overrides[o.id], p.detailBase);
    const title = v.isPack ? v.packLabel : adminOrderCardTitle(o.makeModel, v);
    const tag = deadlineOf(o, at);
    const tone: IosTone = v.isPack ? "muted" : tag.tone === "done" ? "ok" : tag.tone === "overdue" ? "err" : tag.tone === "urgent" ? "warn" : "muted";
    const status = v.isPack ? "" : (adminIngestSentLabel(o.ingest) ?? o.ingest?.label ?? "");
    const sub = [status, v.isPack ? "Paka" : productOf(o), v.isPack ? "" : v.hasVin ? v.vin.slice(-6) : "Bez VIN"].filter(Boolean).join(" · ");
    const extra = orderExceptions(o, v);
    const open = () => {
      if (Math.abs(lastDx.current) > 12) {
        lastDx.current = 0;
        return;
      }
      if (!v.isPack) router.push(v.orderHref);
    };
    return (
      <li
        key={o.id}
        className={s.order}
        data-order-row={o.id}
        data-order-tone={tone}
        data-manual-unpaid={isManualUnpaidAdminOrder(o) ? "" : undefined}
        onPointerDown={(e) => {
          swipe.current = { id: o.id, x: e.clientX, dx: 0 };
        }}
        onPointerMove={(e) => {
          const w = swipe.current;
          if (!w || w.id !== o.id) return;
          // Pa kreisi: rēķina PDF (ja ir). Pa labi: «Izpildīts» (nav pakām).
          const raw = e.clientX - w.x;
          w.dx = raw < 0 ? (v.pdfHref ? Math.max(-120, raw) : 0) : v.isPack ? 0 : Math.min(120, raw);
          e.currentTarget.style.transform = Math.abs(w.dx) > 8 ? `translateX(${w.dx}px)` : "";
        }}
        onPointerUp={(e) => {
          const dx = swipe.current?.dx ?? 0;
          swipe.current = null;
          e.currentTarget.style.transform = "";
          lastDx.current = dx;
          if (dx < -72 && v.pdfHref) window.open(v.pdfHref, "_blank", "noopener,noreferrer");
          if (dx > 72 && !v.isPack) p.onToggleComplete(o, title);
        }}
        onPointerCancel={(e) => {
          e.currentTarget.style.transform = "";
          swipe.current = null;
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          setMenuId(o.id);
        }}
      >
        <a
          className={cx("admin-nav-link", s.orderMain)}
          href={v.isPack ? undefined : v.orderHref}
          draggable={false}
          onClick={(e) => {
            if (e.metaKey || e.ctrlKey) return;
            e.preventDefault();
            open();
          }}
        >
          <Dot tone={tone} />
          <span className={s.main}>
            <span className={cx(s.tt, s.strong)}>{title}</span>
            <span className={s.sb}>{sub}</span>
            {extra.length ? <span className={cx(s.sb, s.sbStrong)}>{extra.join(" · ")}</span> : null}
          </span>
          <span className={s.orderEnd}>{v.isPack ? formatMoneyEur(o.amountTotal, o.currency) : done && !isReversedAndClosed(o) ? phoneShortDate(o.created, nowMs).slice(0, 5) : nowMs == null ? "" : phoneDeadlineText(tag)}</span>
        </a>
        <button type="button" className={s.orderMore} aria-label={`Darbības: ${title}`} onClick={() => setMenuId(o.id)}>
          <Icon name="more" />
        </button>
      </li>
    );
  };

  const list = (rows: OrderRow[], done = false) => (
    <ul className={cx(s.grp, s.orders)} data-orders-group="">
      {rows.map((o) => row(o, done))}
    </ul>
  );

  /** Izpildītie pa dienām (Rīgas laikā). */
  const doneDays = useMemo(() => {
    const out: { label: string; rows: OrderRow[] }[] = [];
    for (const o of g.done) {
      const label = p.dayLabel(o, at);
      const last = out[out.length - 1];
      if (last?.label === label) last.rows.push(o);
      else out.push({ label, rows: [o] });
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g.done, at]);

  const menuRow = menuId ? (p.rows.find((x) => x.id === menuId) ?? null) : null;
  const chipValue = p.ingestFilter !== "all" ? `ing:${p.ingestFilter}` : p.colorFilter;

  return (
    <Page className={s.ordersPage}>
      <LargeTitle
        sub={g.activeCount > 0 ? `${g.activeCount} ${g.activeCount % 10 === 1 && g.activeCount % 100 !== 11 ? "aktīvs" : "aktīvi"} · ${formatMoneyEur(g.activeSumCents, "eur")}` : undefined}
        end={
          <>
            <IconBtn icon="more" label="Darbības" onClick={() => setMoreOpen(true)} />
            <IconBtn icon="plus" label="Jauns pasūtījums" primary disabled={creating} onClick={() => void create()} />
          </>
        }
      >
        Pasūtījumi
      </LargeTitle>
      <Segments
        label="Darba vide"
        items={[
          { id: "pro", label: "PRO" },
          { id: "iriss", label: "IRISS" },
        ]}
        value="pro"
        onChange={(id) => {
          if (id === "iriss") router.push("/admin/iriss");
        }}
      />
      <div role="search">
        <SearchBox value={q} onChange={setQ} placeholder="Meklēt VIN, klientu" />
      </div>
      <Chips
        label="Filtrs"
        value={chipValue}
        onChange={(id) => {
          if (id === "unpaid") router.push("/admin/dashboard?view=unpaid");
          else if (id.startsWith("ing:")) p.onIngestFilter(id.slice(4) as AdminIngestFilter);
          else p.onColorFilter(id as ColorFilter);
        }}
        items={[
          { id: "all", label: "Visi", count: p.filterCounts.all },
          ...INGEST_CHIPS.filter((c) => p.ingestCounts[c.id] > 0 || p.ingestFilter === c.id).map((c) => ({ id: `ing:${c.id}`, label: c.label, count: p.ingestCounts[c.id] })),
          { id: "orange", label: adminMobileAuditFilterLabel("orange"), count: p.filterCounts.orange },
          { id: "green", label: adminMobileAuditFilterLabel("green"), count: p.filterCounts.green },
          { id: "red", label: adminMobileAuditFilterLabel("red"), count: p.filterCounts.red },
          { id: "none", label: "Bez rezultāta", count: p.filterCounts.none },
          { id: "unpaid", label: "Neapmaksāti" },
        ]}
      />
      {p.stripeError ? (
        <Grp>
          <Row dot="warn" tt="Stripe nav pieejams" sb="Saraksts var būt nepilnīgs." />
          <Row act tt="Mēģināt vēlreiz" onClick={() => router.refresh()} />
        </Grp>
      ) : null}
      {p.deadlineFilterLabel ? (
        <Grp>
          <Row tt={`Rāda: ${p.deadlineFilterLabel}`} />
          <Row act tt="Rādīt visus" onClick={p.onClearDeadlineFilter} />
        </Grp>
      ) : null}
      {p.reviewQueue}

      {nowMs == null
        ? null
        : g.groups.map((grp) => (
            <section key={grp.id}>
              <Gh end={grp.rows.length}>{ORDERS_PHONE_GROUP_LABEL[grp.id]}</Gh>
              {list(grp.rows)}
            </section>
          ))}
      {nowMs != null && p.rows.length === 0 ? (
        <StateBox
          kind="empty"
          title={p.query ? "Nekas nav atrasts" : "Nav pasūtījumu"}
          text={p.query ? `Pēc «${p.query}» nav neviena pasūtījuma.` : "Ar šo filtru sarakstā nekā nav."}
          action={p.query ? { label: "Notīrīt meklēšanu", onClick: () => setQ("") } : undefined}
        />
      ) : null}

      {nowMs != null && (g.demo.length > 0 || g.done.length > 0) ? (
        <>
          <Grp>
            {g.done.length > 0 ? <Row tt="Izpildītie" val={p.paging ? p.paging.doneTotal : g.done.length} chv onClick={toggleDone} label={doneShown ? "Paslēpt izpildītos" : "Rādīt izpildītos"} data="done" /> : null}
            {g.demo.length > 0 ? <Row tt="Paraugu pasūtījumi" val={g.demo.length} chv onClick={() => setDemoOpen(true)} data="demo" /> : null}
          </Grp>
          {doneShown
            ? doneDays.map((d) => (
                <section key={d.label}>
                  <Gh end={d.rows.length}>{d.label}</Gh>
                  {list(d.rows, true)}
                </section>
              ))
            : null}
          {doneShown && p.paging && p.paging.doneShown < p.paging.doneTotal ? (
            <Btn sec onClick={() => router.push(p.paging!.moreHref, { scroll: false })}>
              Ielādēt vēl {Math.min(p.paging.pageSize, p.paging.doneTotal - p.paging.doneShown)}
            </Btn>
          ) : null}
        </>
      ) : null}

      <Sheet open={demoOpen} title="Paraugi" onClose={() => setDemoOpen(false)}>
        <p className={s.sheetNote}>Paraugi nav ieskaitīti kavējumos, summā un skaitītājos.</p>
        <Grp>
          {g.demo.map((o) => {
            const v = orderRowView(o, p.overrides[o.id], p.detailBase);
            return <Row key={o.id} tt={adminOrderCardTitle(o.makeModel, v)} sb={productOf(o)} chv onClick={() => router.push(v.orderHref)} />;
          })}
        </Grp>
      </Sheet>

      <Sheet open={moreOpen} title="Darbības" onClose={() => setMoreOpen(false)}>
        <Gh>Saraksts</Gh>
        <Grp>
          <Row tt="Jaunākie izpildītie augšā" ck={p.sort === "newest"} onClick={() => p.onSort("newest")} />
          <Row tt="Vecākie izpildītie augšā" ck={p.sort === "oldest"} onClick={() => p.onSort("oldest")} />
          {(p.extraFilters ?? []).map((f) => (
            <Row key={f.id} tt={f.label} ck={f.on} onClick={() => router.push(f.href)} />
          ))}
        </Grp>
        <Gh>Atvērt un izveidot</Gh>
        <div className={cx(s.grp, s.legacyRows)}>
          <Row tt="Rīta kopsavilkums" chv href="/admin/kopsavilkums" />
          <AdminClientLinkButton variant="sheet" />
          <AdminBusinessLinkButton variant="sheet" />
          <AdminUrgentSettingsButton variant="sheet" />
        </div>
        <Gh>Eksports</Gh>
        <div className={cx(s.grp, s.legacyRows)}>
          <AdminOrdersExportButton variant="sheet" />
        </div>
      </Sheet>

      {menuRow ? <OrderActionsSheet key={menuRow.id} o={menuRow} nowMs={at} props={p} onClose={() => setMenuId(null)} onToast={setToast} /> : null}

      {p.undo ? (
        <div className={cx("ios-t", s.undo)} role="status">
          <span>{p.undo.label}</span>
          <button type="button" onClick={p.undo.run}>
            Atsaukt
          </button>
        </div>
      ) : toast ? (
        <Toast text={toast} />
      ) : null}
    </Page>
  );
}

function OrderActionsSheet({ o, nowMs, props: p, onClose, onToast }: { o: OrderRow; nowMs: number; props: OrdersPhoneListProps; onClose: () => void; onToast: (t: string) => void }) {
  const router = useRouter();
  const ov = p.overrides[o.id];
  const v = orderRowView(o, ov, p.detailBase);
  const title = v.isPack ? v.packLabel : adminOrderCardTitle(o.makeModel, v);
  const phone = (ov?.customerPhone ?? o.customerPhone ?? "").trim();
  const email = (ov?.customerEmail ?? o.customerEmail ?? "").trim();
  const [amount, setAmount] = useState(() => (o.amountTotal == null ? "" : (o.amountTotal / 100).toFixed(2).replace(".", ",")));
  const [when, setWhen] = useState(() => unixToDatetimeLocalValue(o.created));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [ask, setAsk] = useState(false);
  const canEdit = Boolean(o.isManual) && !v.isPartnerVin;

  const saveManual = async () => {
    const cents = parseAmountInputToCents(amount);
    const ms = new Date(when).getTime();
    if (cents === undefined) return setErr("Nederīga summa, piemēram, 79,99");
    if (!Number.isFinite(ms)) return setErr("Nederīgs datums");
    const created = Math.floor(ms / 1000);
    const patch = {
      ...(cents !== o.amountTotal ? { amountTotal: cents } : {}),
      ...(unixToDatetimeLocalValue(o.created) !== when ? { created } : {}),
    };
    if (Object.keys(patch).length === 0) return onClose();
    setBusy(true);
    setErr(null);
    const res = await patchManualOrderRequest(o.id, patch);
    setBusy(false);
    if (!res.ok) return setErr(res.error);
    onClose();
    onToast("Saglabāts");
    router.refresh();
  };
  const remove = async () => {
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/manual-orders?id=${encodeURIComponent(o.id)}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Pasūtījumu neizdevās dzēst.");
      onClose();
      router.refresh();
    } catch (e) {
      setErr(adminErrorLv(e, "Pasūtījumu neizdevās dzēst."));
      setAsk(false);
    } finally {
      setBusy(false);
    }
  };
  const setColor = async (next: AuditResultColor | null) => {
    const prev = o.auditResultColor ?? null;
    p.onColor(o.id, next);
    try {
      const res = await fetch("/api/admin/audit-result-color", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: o.id, color: next }),
      });
      if (!res.ok) throw new Error("save");
    } catch {
      p.onColor(o.id, prev);
      setErr("Neizdevās saglabāt rezultātu.");
    }
  };
  const shadow = adminIngestShadowLabel(o.ingest);
  const facts: [string, ReactNode][] = [
    ["Klients", v.primaryClient !== "-" ? v.primaryClient : ""],
    ["Kontakti", v.secondaryClient],
    ["Veids", [o.isDemo ? "Paraugs" : "", v.isPack ? "Paka" : v.partnerHighlight ? "Partneris" : o.isManual ? "Manuāls" : "", v.partnerPurposeLabel, v.paidServiceLabel, v.reportLangLabel].filter(Boolean).join(" · ")],
    ["Statuss", [v.isPartnerVin || o.paymentStatus === "paid" ? "" : o.paymentStatus === "unpaid" ? "Pirms apmaksas" : "Bez maksas", ...orderExceptions(o, v).filter((x) => x !== v.primaryClient && x !== "Piezīme"), o.repeatVin ? "Atkārtots VIN" : "", o.upsellBadge ?? "", shadow ?? ""].filter(Boolean).join(" · ")],
    ["Piezīme", o.adminNote?.text ?? ""],
    ["Kur uzzināja", o.heardAbout ?? ""],
  ];

  return (
    <Sheet open title={title} onClose={onClose}>
      {err ? (
        <p className={s.sheetErr} role="alert">
          {err}
        </p>
      ) : null}
      <Grp>
        {v.isPack ? null : <Row tt="Atvērt pasūtījumu" act chv onClick={() => router.push(v.orderHref)} />}
        {v.isPack ? null : (
          <Row
            tt="Izpildīts"
            sb={nowMs ? `Termiņš: ${phoneDeadlineText(deadlineOf(o, nowMs))}` : undefined}
            ck={Boolean(o.auditComplete)}
            onClick={() => {
              onClose();
              p.onToggleComplete(o, title);
            }}
          />
        )}
        <Row tt="Summa" val={v.isPartnerVin ? PARTNER_VIN_AMOUNT_LABEL_LV : formatMoneyEur(o.amountTotal, o.currency)} />
        <Row tt="Pasūtīts" val={phoneShortDate(o.created, nowMs || null)} />
        {v.hasVin && !v.isPack ? (
          <Row
            tt="Kopēt VIN"
            sb={isValidVin(v.vin) ? v.vin : `${v.vin} (${v.vin.length} zīmes)`}
            onClick={() => void copyTextToClipboard(v.vin).then((ok) => onToast(ok ? "VIN nokopēts" : "Neizdevās nokopēt"))}
          />
        ) : null}
      </Grp>
      {v.isPack ? null : (
        <>
          <Gh>Rezultāts</Gh>
          <Segments
            label="Rezultāts"
            value={o.auditResultColor ?? "none"}
            onChange={(id) => void setColor(id === "none" ? null : id)}
            items={[...AUDIT_RESULT_COLORS.map((c) => ({ id: c as AuditResultColor | "none", label: adminMobileAuditFilterLabel(c) })), { id: "none" as const, label: "Bez" }]}
          />
        </>
      )}
      <Grp>
        {phone ? <Row tt="Zvanīt" val={phone} href={`tel:${phone.replace(/[^\d+]/g, "")}`} /> : null}
        {email ? <Row tt="E-pasts" sb={email} href={`mailto:${email}`} /> : null}
        {v.pdfHref ? <Row tt="Atvērt rēķina PDF" chv href={v.pdfHref} newTab /> : null}
        {v.isPartnerVin ? (
          <div className={s.legacyRow}>
            <AdminPartnerArchivePdfButton sessionId={o.id} />
          </div>
        ) : null}
      </Grp>
      <Grp>
        {facts.filter(([, x]) => x).map(([k, x]) => (
          <Row key={k} tt={<span className={s.sb}>{k}</span>} sb={<span className={s.fact}>{x}</span>} />
        ))}
      </Grp>
      {o.clientOrders?.length ? (
        <>
          <Gh>Klienta iepriekšējie pasūtījumi</Gh>
          <Grp>
            {o.clientOrders.map((c) => (
              <Row key={c.id} tt={c.vin || "Bez VIN"} sb={phoneShortDate(c.created, nowMs || null)} val={formatMoneyEur(c.amountTotal, c.currency)} chv onClick={() => router.push(`${p.detailBase}/${encodeURIComponent(c.id)}`)} />
            ))}
          </Grp>
        </>
      ) : null}
      {canEdit ? (
        <>
          <Gh>Labot</Gh>
          <Grp>
            <Field label="Summa, €" inputMode="decimal" value={amount} onChange={setAmount} disabled={busy} />
            <Field label="Datums un laiks" type="datetime-local" value={when} onChange={setWhen} disabled={busy} />
          </Grp>
          <Btn sec disabled={busy} onClick={() => void saveManual()}>
            Saglabāt izmaiņas
          </Btn>
          {v.isPack ? null : (
            <div style={{ marginTop: 20 }}>
              <Grp>
                <Row tt="Dzēst pasūtījumu" onClick={() => setAsk(true)} disabled={busy} />
              </Grp>
            </div>
          )}
        </>
      ) : null}
      {ask ? <AlertBox title="Dzēst šo pasūtījumu?" text={`${title}. Darbība nav atgriezeniska.`} yes="Dzēst" busy={busy} onYes={() => void remove()} onNo={() => setAsk(false)} /> : null}
    </Sheet>
  );
}
