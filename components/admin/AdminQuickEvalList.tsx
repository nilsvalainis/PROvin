"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { copyTextToClipboard } from "@/components/admin/AdminClipboardButton";
import { AdminOrdersViewSwitch } from "@/components/admin/AdminOrdersViewSwitch";
import { AdminProSegments } from "@/components/admin/AdminProSegments";
import { useQuickEvalToast } from "@/components/admin/AdminQuickEvalToast";
import { Chips, Dot, Gh, Grp, Icon, IconBtn, LargeTitle, Page, Row, SearchBox, Sheet, StateBox, cx, iosStyles as s } from "@/components/admin/ios/ui";
import { changeQuickEvalStatus, refreshAfterChange } from "@/components/admin/quick-eval-client";
import { normalizeWhatsAppPhoneDigits, whatsAppChatUrl } from "@/lib/admin-whatsapp-phone";
import type { ListingPeekStatus } from "@/lib/listing-peek-store";
import type { QuickEvalListRow } from "@/lib/quick-eval-view";
import q from "./quick-eval.module.css";

export type QuickEvalTab = "pending" | "completed" | "rejected" | "all";

const evalHref = (id: string) => `/admin/atras-vertesanas/${encodeURIComponent(id)}`;

const TABS: readonly { id: QuickEvalTab; label: string }[] = [
  { id: "pending", label: "Gaida" },
  { id: "completed", label: "Atbildēti" },
  { id: "rejected", label: "Noraidīti" },
  { id: "all", label: "Visi" },
];

const inTab = (status: ListingPeekStatus, tab: QuickEvalTab) => tab === "all" || (tab === "pending" ? status === "new" || status === "in_progress" : status === tab);

export function AdminQuickEvalList({
  rows: serverRows,
  total,
  tab: serverTab,
  query,
  counts,
  waiting,
  conversion,
}: {
  rows: readonly QuickEvalListRow[];
  /** Cik atbilst filtram kopā (rāda pirmos 80). */
  total: number;
  tab: QuickEvalTab;
  query: string;
  counts: Record<QuickEvalTab, number>;
  /** «5 gaida atbildi · visilgāk 31 h». */
  waiting: string;
  conversion: { value: string; sub: string } | null;
}) {
  const router = useRouter();
  const toast = useQuickEvalToast();
  const [text, setText] = useState(query);
  // Izvēlētais čips uzreiz: citādi, rakstot meklētājā, kamēr saraksts ielādējas, atgrieztos iepriekšējais.
  const [tab, setTab] = useState(serverTab);
  useEffect(() => setTab(serverTab), [serverTab]);
  const [pending, start] = useTransition();
  const [menuId, setMenuId] = useState<string | null>(null);
  const [more, setMore] = useState(false);
  // Rinda pārvietojas uzreiz; servera saraksts atnāk pēc brīža, un «Atsaukt» tad jau varētu būt pazudis.
  const [moved, setMoved] = useState<Record<string, ListingPeekStatus>>({});
  // Servera lasīšanas kešs ir 3 s, tāpēc aizmirst tikai to, ko serveris jau apstiprina.
  useEffect(() => {
    setMoved((m) => Object.fromEntries(Object.entries(m).filter(([id, st]) => serverRows.some((r) => r.id === id && r.status !== st))));
  }, [serverRows]);
  // Pēc «Atsaukt» rinda atgriežas savā vietā, negaidot serveri.
  const [undone, setUndone] = useState<readonly QuickEvalListRow[] | null>(null);
  useEffect(() => setUndone(null), [serverRows]);
  const rows = useMemo(() => (undone ?? serverRows).filter((r) => !moved[r.id] || inTab(moved[r.id]!, serverTab)), [undone, serverRows, moved, serverTab]);
  const menu = rows.find((r) => r.id === menuId) ?? null;

  const go = (next: { tab?: QuickEvalTab; q?: string }) => {
    const p = new URLSearchParams();
    const t = next.tab ?? tab;
    setTab(t);
    const nq = (next.q ?? text).trim();
    if (t !== "pending") p.set("tab", t);
    if (nq) p.set("q", nq);
    const qs = p.toString();
    start(() => router.replace(`/admin/atras-vertesanas${qs ? `?${qs}` : ""}`, { scroll: false }));
  };
  // Meklē serverī visos pieteikumos, ne tikai redzamajos 80.
  useEffect(() => {
    if (text.trim() === query) return;
    const t = window.setTimeout(() => go({ q: text }), 300);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  async function setStatus(row: QuickEvalListRow, status: ListingPeekStatus, msg: string) {
    setMenuId(null);
    setMoved((m) => ({ ...m, [row.id]: status }));
    const before = undone ?? serverRows;
    if (!(await changeQuickEvalStatus(row.id, status))) {
      setMoved((m) => ({ ...m, [row.id]: row.status }));
      return toast.show("Neizdevās saglabāt. Mēģini vēlreiz.");
    }
    toast.show(msg, {
      label: "Atsaukt",
      run: () => {
        setMoved((m) => ({ ...m, [row.id]: row.status }));
        setUndone(before);
        void changeQuickEvalStatus(row.id, row.status).then((ok) => (ok ? refreshAfterChange(router) : toast.show("Neizdevās atsaukt.")));
      },
    });
    refreshAfterChange(router);
  }

  const groups = useMemo(() => {
    if (serverTab !== "pending") return [{ label: "", rows }];
    return [
      { label: "Var atbildēt", rows: rows.filter((r) => r.group === "answer") },
      { label: "Dati ielasās", rows: rows.filter((r) => r.group === "loading") },
    ].filter((g) => g.rows.length);
  }, [rows, serverTab]);

  const digits = menu ? normalizeWhatsAppPhoneDigits(menu.phone) : null;
  return (
    <Page className={q.listPage}>
      <span data-ios-wide="" hidden />
      <div className={q.deskTabs}>
        <AdminOrdersViewSwitch fastActive />
      </div>
      <LargeTitle sub={waiting} end={<IconBtn icon="more" label="Vairāk" onClick={() => setMore(true)} />}>
        Ātrie
      </LargeTitle>
      <div className={q.phone}>
        <AdminProSegments value="fast" fast={counts.pending} />
      </div>
      <div className={q.tools}>
        <div role="search">
          <SearchBox value={text} onChange={setText} placeholder="Meklēt VIN, klientu" />
        </div>
        <Chips label="Statuss" value={tab} onChange={(id) => go({ tab: id })} items={TABS.map((t) => ({ ...t, count: counts[t.id] }))} />
      </div>
      <div style={pending ? { opacity: 0.6 } : undefined} aria-busy={pending}>
        {rows.length === 0 ? <StateBox kind="empty" title={query ? "Nekas nav atrasts" : "Nav ierakstu"} /> : null}
        {groups.map((g) => (
          <section key={g.label}>
            {g.label ? <Gh end={g.rows.length}>{g.label}</Gh> : null}
            <ul className={cx(s.grp, s.orders)} data-qe-group={g.label}>
              {g.rows.map((r) => (
                <li key={r.id} className={s.order} data-qe-row={r.id}>
                  <Link href={`/admin/atras-vertesanas/${encodeURIComponent(r.id)}`} className={cx("admin-nav-link", s.orderMain)}>
                    <Dot tone={r.dot} />
                    <span className={cx(s.main, q.rowMain)}>
                      <span className={cx(s.tt, s.strong, s.clamp1)}>
                        {r.title}
                        <span className={q.vin}>{r.vin}</span>
                      </span>
                      <span className={cx(s.sb, s.clamp1)}>{r.sub}</span>
                    </span>
                    <span className={s.orderEnd}>{r.end}</span>
                  </Link>
                  <button type="button" className={s.orderMore} aria-label={`Darbības: ${r.title}`} onClick={() => setMenuId(r.id)}>
                    <Icon name="more" />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
        {total > serverRows.length ? (
          <p className={s.fnBelow}>
            Rādīti {serverRows.length} no {total}
          </p>
        ) : null}
      </div>

      <Sheet open={more} title="Vairāk" onClose={() => setMore(false)}>
        <Grp>
          <Row tt="Konversija" sb={conversion?.sub} val={conversion?.value ?? "Nav datu"} data="konversija" />
          <Row tt="Pilna statistika" chv href="/admin/statistika" data="statistika" />
        </Grp>
      </Sheet>
      <Sheet open={Boolean(menu)} title={menu?.title ?? ""} onClose={() => setMenuId(null)}>
        {menu ? (
          <>
            <Grp>
              {menu.vin ? (
                <Row
                  tt="Kopēt VIN"
                  val={menu.vin}
                  data="kopet-vin"
                  onClick={() => {
                    setMenuId(null);
                    void copyTextToClipboard(menu.vin).then((ok) => toast.show(ok ? "VIN nokopēts" : "Neizdevās nokopēt"));
                  }}
                />
              ) : null}
              {menu.listingUrl ? <Row tt="Atvērt sludinājumu" chv href={menu.listingUrl} newTab data="sludinajums" /> : null}
              {digits ? <Row tt="Atvērt WhatsApp" chv href={whatsAppChatUrl(digits)} newTab data="whatsapp" /> : null}
            </Grp>
            <Grp>
              {menu.remind ? <Row tt="Atgādināt" chv href={`${evalHref(menu.id)}?atgadinat=1`} data="atgadinat" /> : null}
              {menu.status !== "completed" ? (
                menu.answered ? (
                  <Row tt="Pabeigt" onClick={() => void setStatus(menu, "completed", "Pabeigts")} data="pabeigt" />
                ) : (
                  <Row tt="Pabeigt bez atbildes" chv href={`${evalHref(menu.id)}?pabeigt=1`} data="pabeigt" />
                )
              ) : null}
              {menu.status !== "rejected" ? <Row tt="Noraidīt" onClick={() => void setStatus(menu, "rejected", "Noraidīts")} data="noraidit" /> : null}
              {menu.status === "rejected" || menu.status === "completed" ? <Row tt="Atjaunot" onClick={() => void setStatus(menu, "in_progress", "Atjaunots")} data="atjaunot" /> : null}
            </Grp>
          </>
        ) : null}
      </Sheet>
      {toast.node}
    </Page>
  );
}
