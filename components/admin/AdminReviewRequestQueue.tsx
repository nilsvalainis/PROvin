"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { loadAdminMessageTemplatesDoc } from "@/components/admin/AdminDealerSendDialog";
import { paidProductLabel } from "@/lib/admin-customer-identity";
import { normalizeWhatsAppPhoneDigits } from "@/lib/admin-whatsapp-phone";
import { isPartnerHighlightAdminOrder } from "@/lib/b2b-partner-orders";
import { dealerSendWhatsappUrl } from "@/lib/dealer-send-message";
import { renderTemplateById } from "@/lib/messages/render-template-id";
import { GOOGLE_REVIEW_URL } from "@/lib/messages/shared-blocks";
import { reportReadyVinVar } from "@/lib/messages/template-vars";
import { buildReviewRepeatWhatsappText, reviewCarLabel, reviewCarObject } from "@/lib/review-ask";
import { daysAgoLabel, formatRigaDayTime, isAwaitingReviewRequest } from "@/lib/order-client-marks";
import { compareReviewQueueItems, REVIEW_REPEAT_PRIORITY_MIN, reviewQueueCandidateRows } from "@/lib/review-queue";
import type { ClientReportLang } from "@/lib/client-report-i18n";
import type { SerializedAdminOrderTableRow } from "@/lib/serialize-admin-order-table";

type QueueState =
  | { kind: "first" }
  | { kind: "repeat"; askedAt: string }
  | { kind: "hidden"; reason: string };

type QueueItem = {
  id: string;
  completedAt: string | null;
  reviewRequestedAt: string | null;
  reviewRequestChannel?: "email" | "whatsapp" | null;
  state?: QueueState;
};

type ScoreInfo = { score: number | null; records: number | null; excluded: boolean; lang?: ClientReportLang; car?: string | null };

const SCORE_CHUNK = 60;

/** Datorā kolonnas; telefonā rinda plūst (flex-wrap). */
/** QA 03.12: katra rinda ir savs režģis - pogu kolonnai fiksēts platums, citādi «Lūgt vēlreiz» / «Lūgt atsauksmi» nobīda kolonnas. */
const GRID = "md:grid md:grid-cols-[minmax(0,1.6fr)_minmax(0,0.9fr)_minmax(0,1.3fr)_minmax(0,1.4fr)_3.5rem_3.5rem_10rem]";

const btn =
  "min-h-8 rounded-md border border-slate-300 bg-white px-2.5 text-[12px] font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50";
const menuItem = "px-3 py-1.5 text-left text-[12px] hover:bg-slate-50";

/** Vecs serveris (bez `state`) - kā līdz šim: tikai nelūgtie. */
function itemState(i: QueueItem, nowMs: number): QueueState {
  if (i.state) return i.state;
  return isAwaitingReviewRequest({ completedAt: i.completedAt, reviewRequestedAt: i.reviewRequestedAt, nowMs })
    ? { kind: "first" }
    : { kind: "hidden", reason: "old" };
}

/**
 * «Gaida atsauksmes lūgumu» (Nils 02.12): visi izpildītie pirms 2-30 dienām (no visiem pasūtījumiem, ne tikai
 * redzamās lapas), arī tie, kam lūgums aizgāja kopā ar atskaiti («jau lūgts DD.MM» + «Lūgt vēlreiz»).
 * Kolonnas «Ieraksti» un «Reitings» (labas atsauksmes iespējamība 0-100, `lib/review-queue.ts`), kārtots pēc reitinga.
 * Nerāda: atsauksme saņemta, sūdzība, atmaksa, «Nelūgt», atkārtots lūgums pēdējās 14 dienās.
 * Sūta tikai admins ar pogu (E-pasts - serveris, WhatsApp - atver ziņu).
 */
export function AdminReviewRequestQueue({
  orders,
  orderDetailHrefBase = "/admin/orders",
  variant,
  layout = "block",
}: {
  /** 03.12: «toolbar» - poga ir pasūtījumu rīkjoslas rindas elements, saraksts atveras zem rindas pilnā platumā. */
  layout?: "block" | "toolbar";
  orders: SerializedAdminOrderTableRow[];
  orderDetailHrefBase?: string;
  /** Saraksts ir divās vietās (dators / telefons) - dati tiek ielasīti tikai redzamajā. */
  variant: "desktop" | "mobile";
}) {
  const [active, setActive] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    const sync = () => setActive(variant === "desktop" ? mq.matches : !mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, [variant]);
  const [items, setItems] = useState<QueueItem[]>([]);
  const [scores, setScores] = useState<Record<string, ScoreInfo>>({});
  const [nowMs, setNowMs] = useState<number | null>(null);
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const scoreRequested = useRef<Set<string>>(new Set());

  const candidates = useMemo(
    () =>
      reviewQueueCandidateRows(orders, Date.now(), (o) =>
        isPartnerHighlightAdminOrder({ partnerId: o.partnerId, partnerCompanyName: o.partnerCompanyName, notes: o.notes }),
      ).slice(0, 300),
    [orders],
  );
  const idsKey = candidates.map((o) => o.id).join(",");

  useEffect(() => {
    setNowMs(Date.now());
    if (!active) return;
    if (!idsKey) {
      setItems([]);
      return;
    }
    let cancelled = false;
    void fetch("/api/admin/order-client-marks", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "review_queue", ids: idsKey.split(",") }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { items?: QueueItem[] } | null) => {
        if (!cancelled) setItems(d?.items ?? []);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [idsKey, active]);

  const awaiting = useMemo(() => {
    if (nowMs == null) return [];
    const byId = new Map(candidates.map((o) => [o.id, o]));
    return items
      .map((i) => ({ item: i, state: itemState(i, nowMs), order: byId.get(i.id)!, info: scores[i.id] }))
      .filter((x) => Boolean(x.order) && x.state.kind !== "hidden" && !x.info?.excluded)
      .sort((a, b) =>
        compareReviewQueueItems(
          { score: a.info?.score ?? null, completedAt: a.item.completedAt },
          { score: b.info?.score ?? null, completedAt: b.item.completedAt },
        ),
      );
  }, [items, candidates, nowMs, scores]);

  // Reitingi - tikai atvērtam sarakstam (lasa melnrakstus), pa daļām.
  const pendingScoreKey = awaiting
    .filter((x) => !scoreRequested.current.has(x.order.id))
    .map((x) => `${x.order.id}|${x.order.checkoutLine ?? ""}`)
    .join(",");
  useEffect(() => {
    if (!open || !active || !pendingScoreKey) return;
    const list = pendingScoreKey.split(",").map((s) => {
      const [id, line] = s.split("|");
      return { id: id!, line: line ?? "" };
    });
    for (const o of list) scoreRequested.current.add(o.id);
    let cancelled = false;
    void (async () => {
      for (let k = 0; k < list.length; k += SCORE_CHUNK) {
        const res = await fetch("/api/admin/order-client-marks", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "review_scores", orders: list.slice(k, k + SCORE_CHUNK) }),
        }).catch(() => null);
        const d = (res?.ok ? await res.json().catch(() => null) : null) as { scores?: (ScoreInfo & { id: string })[] } | null;
        if (cancelled) return;
        const got = d?.scores ?? [];
        setScores((cur) => {
          const next = { ...cur };
          for (const s of got) next[s.id] = s;
          return next;
        });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, active, pendingScoreKey]);

  if (!active || (awaiting.length === 0 && !open)) return null;

  const patchItem = (id: string, patch: Partial<QueueItem>) =>
    setItems((cur) => cur.map((i) => (i.id === id ? { ...i, ...patch } : i)));

  const post = async (payload: Record<string, unknown>) => {
    const res = await fetch("/api/admin/order-client-marks", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = (await res.json().catch(() => ({}))) as { marks?: { reviewRequestedAt?: string }; error?: string };
    return { ok: res.ok, data };
  };

  const request = async (order: SerializedAdminOrderTableRow, state: QueueState, channel: "email" | "whatsapp") => {
    setMenu(null);
    setNotice(null);
    const repeat = state.kind === "repeat";
    if (channel === "whatsapp") {
      const vin = reportReadyVinVar(order.vin);
      const info = scores[order.id];
      const car = info?.car || reviewCarLabel(order.makeModel, null);
      let text = "";
      if (repeat) {
        text = buildReviewRepeatWhatsappText({ lang: info?.lang ?? "lv", car, vin: order.vin });
      } else {
        const doc = await loadAdminMessageTemplatesDoc();
        text =
          renderTemplateById(
            "wa.review_request",
            { vin, auto: reviewCarObject("lv", car, vin), atsauksmes_saite: GOOGLE_REVIEW_URL },
            doc,
          )?.text ?? "";
      }
      window.open(
        dealerSendWhatsappUrl(normalizeWhatsAppPhoneDigits(order.customerPhone), text),
        "_blank",
        "noopener,noreferrer",
      );
    }
    setBusy(order.id);
    try {
      const { ok, data } = await post({ action: repeat ? "review_repeat" : "review_request", sessionId: order.id, channel });
      if (ok || data.error === "already_requested" || data.error === "repeat_recent") {
        const at = new Date().toISOString();
        patchItem(
          order.id,
          repeat
            ? { state: { kind: "hidden", reason: "repeat_recent" } }
            : { reviewRequestedAt: data.marks?.reviewRequestedAt ?? at, state: { kind: "hidden", reason: "asked_recently" } },
        );
        setNotice(channel === "email" ? "Atsauksmes lūgums nosūtīts." : "WhatsApp atvērts.");
      } else {
        setNotice(data.error === "no_customer_email" ? "Nav klienta e-pasta." : "Neizdevās nosūtīt.");
      }
    } catch {
      setNotice("Tīkla kļūda.");
    } finally {
      setBusy(null);
    }
  };

  const react = async (order: SerializedAdminOrderTableRow, reaction: "complaint" | "positive" | "review_received") => {
    setMenu(null);
    setNotice(null);
    setBusy(order.id);
    try {
      const { ok } = await post({ action: "client_reaction", sessionId: order.id, reaction, on: true });
      if (!ok) {
        setNotice("Neizdevās saglabāt.");
      } else if (reaction === "positive") {
        scoreRequested.current.delete(order.id);
        setScores((cur) => {
          const { [order.id]: _drop, ...rest } = cur;
          void _drop;
          return rest;
        });
      } else {
        patchItem(order.id, { state: { kind: "hidden", reason: reaction } });
      }
    } catch {
      setNotice("Tīkla kļūda.");
    } finally {
      setBusy(null);
    }
  };

  const base = orderDetailHrefBase.replace(/\/$/, "");

  return (
    <div className={layout === "toolbar" ? "contents" : "min-w-0"}>
      <button
        type="button"
        aria-pressed={open}
        onClick={() => setOpen((v) => !v)}
        className={`inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[9px] px-3 text-[12.5px] font-medium ${
          open ? "bg-[#1d1d1f] text-white" : "bg-[#e9e9ee] text-[#3a3a3c]"
        }`}
      >
        Gaida atsauksmes lūgumu
        <span className="tabular-nums font-semibold">{awaiting.length}</span>
      </button>
      {open ? (
        <div className={`rounded-xl border border-slate-200 bg-white p-2 ${layout === "toolbar" ? "order-[99] w-full basis-full" : "mt-2"}`}>
          {awaiting.length === 0 ? (
            <p className="px-1 py-2 text-[12px] text-slate-500">Visiem atsauksmes lūgums nosūtīts</p>
          ) : (
            <>
              <div className={`${GRID} hidden px-1 pb-1 text-[11px] font-medium text-slate-500 md:grid`}>
                <span>Klients</span>
                <span>Produkts</span>
                <span>VIN</span>
                <span>Izpildīts</span>
                <span className="text-right">Ieraksti</span>
                <span className="text-right">Reitings</span>
                <span />
              </div>
              <ul className="divide-y divide-slate-100">
                {awaiting.map(({ item, order, state, info }) => {
                  const score = info?.score ?? null;
                  const records = info?.records ?? null;
                  const repeat = state.kind === "repeat";
                  return (
                    <li
                      key={order.id}
                      className={`${GRID} flex flex-wrap items-center gap-x-3 gap-y-1 px-1 py-1.5 text-[12px] md:gap-y-0`}
                    >
                      <Link
                        href={`${base}/${encodeURIComponent(order.id)}`}
                        className="min-w-0 truncate font-medium text-slate-900 hover:underline max-md:basis-full md:flex-1"
                      >
                        {order.customerName || order.makeModel || order.customerEmail || order.id}
                      </Link>
                      <span className="text-slate-600">
                        {paidProductLabel({ checkoutLine: order.checkoutLine, amountTotalCents: order.amountTotal })}
                      </span>
                      <span className="font-mono text-[11px] text-slate-500">{order.vin ?? ""}</span>
                      <span className="text-slate-500">
                        {formatRigaDayTime(item.completedAt ?? "").split(" ")[0]} · {nowMs != null ? daysAgoLabel(item.completedAt ?? "", nowMs) : ""}
                        {repeat ? <span className="ml-1 text-slate-400">· jau lūgts {formatRigaDayTime(state.askedAt).split(" ")[0]?.slice(0, 5)}</span> : null}
                      </span>
                      <span className="tabular-nums text-slate-700 md:text-right">
                        <span className="text-slate-400 md:hidden">Ieraksti </span>
                        {records ?? "…"}
                      </span>
                      <span
                        className={`tabular-nums md:text-right ${
                          score != null && score > REVIEW_REPEAT_PRIORITY_MIN ? "font-semibold text-emerald-700" : "text-slate-700"
                        }`}
                      >
                        <span className="font-normal text-slate-400 md:hidden">Reitings </span>
                        {score ?? "…"}
                      </span>
                      <span className="relative flex justify-end gap-1 max-md:ml-auto">
                        <button
                          type="button"
                          className={btn}
                          disabled={busy !== null}
                          onClick={() => setMenu(menu === order.id ? null : order.id)}
                        >
                          {busy === order.id ? "Sūta…" : repeat ? "Lūgt vēlreiz" : "Lūgt atsauksmi"}
                        </button>
                        <button
                          type="button"
                          className={btn}
                          disabled={busy !== null}
                          aria-label="Klienta reakcija"
                          onClick={() => setMenu(menu === `r:${order.id}` ? null : `r:${order.id}`)}
                        >
                          ⋯
                        </button>
                        {menu === order.id ? (
                          <span className="absolute right-0 top-full z-20 mt-1 flex flex-col overflow-hidden rounded-md border border-slate-200 bg-white shadow-lg">
                            <button type="button" className={menuItem} onClick={() => void request(order, state, "email")}>
                              E-pasts
                            </button>
                            <button type="button" className={menuItem} onClick={() => void request(order, state, "whatsapp")}>
                              WhatsApp
                            </button>
                          </span>
                        ) : null}
                        {menu === `r:${order.id}` ? (
                          <span className="absolute right-0 top-full z-20 mt-1 flex flex-col overflow-hidden rounded-md border border-slate-200 bg-white shadow-lg">
                            <button type="button" className={menuItem} onClick={() => void react(order, "review_received")}>
                              Atsauksme saņemta
                            </button>
                            <button type="button" className={menuItem} onClick={() => void react(order, "positive")}>
                              Atbildēja pozitīvi
                            </button>
                            <button type="button" className={`${menuItem} text-red-700`} onClick={() => void react(order, "complaint")}>
                              Sūdzējās
                            </button>
                          </span>
                        ) : null}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
          {notice ? <p className="mt-1 px-1 text-[11px] text-slate-500">{notice}</p> : null}
        </div>
      ) : null}
    </div>
  );
}
