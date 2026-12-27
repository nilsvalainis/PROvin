"use client";

import { ADMIN_SESSION_EXPIRED_TEXT } from "@/lib/admin-session-expired";
import { AdminDealerCoverageKbRow } from "@/components/admin/AdminDealerCoverageKbRow";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { Btn, Field, Gh, Grp, iosStyles, Segments, SwitchRow } from "@/components/admin/ios/ui";
import { useAdminIsPhone } from "@/lib/use-admin-is-phone";
import { openGeneratedHtmlDocument } from "@/lib/admin-open-window";
import {
  DEALER_CHECK_DEFAULT_SELECTED,
  DEALER_CHECK_DEFAULT_TEMPLATE,
  DEALER_CHECK_PAGE_PATH,
  DEALER_CHECK_SOURCES,
  DEALER_CHECK_TEMPLATE_LABEL,
  DEALER_CHECK_TEMPLATES,
  buildDealerCheckLvHtml,
  dealerCheckCanLoad,
  dealerCheckEmptyStateText,
  dealerCheckPageHref,
  dealerCheckHasResult,
  dealerCheckHttp206Warning,
  dealerCheckMileageHttp206Note,
  dealerCheckSelection,
  dealerCheckServiceHistoryHttp206,
  formatDealerCheckEur,
  formatDealerCheckLoadLog,
  type DealerCheckComments,
  type DealerCheckRecord,
  type DealerCheckTemplateId,
} from "@/lib/dealer-check";
import {
  DEALER_CHECK_CSDD_LOOKUP_PATH,
  DEALER_CHECK_CSDD_TITLE,
  applyDealerCheckCsddResult,
  dealerCheckCsddLookupQuery,
  dealerCheckCsddPreviewMatchesQuery,
  dealerCheckCsddPreviewRows,
  dealerCheckHasCsddPreview,
  parseDealerCheckCsddResponse,
} from "@/lib/dealer-check-csdd";
import {
  buildDealerCheckManualOrderBody,
  DEALER_CHECK_MANUAL_ORDER_LABEL,
  dealerCheckManualOrderCanCreate,
} from "@/lib/dealer-check-manual-order";
import { normalizeVin, sanitizeVinInput } from "@/lib/order-field-validation";
import type { CsddTechData } from "@/lib/csdd-tech-data";
import type { OneautoProductId } from "@/lib/oneauto-catalog";
import { AdminDealerCheckHistory } from "@/components/admin/AdminDealerCheckHistory";
import { AdminDealerCheckDelivery } from "@/components/admin/AdminDealerCheckDelivery";
import type { DealerMajorWorkOverride } from "@/lib/dealer-major-works-override-persist";
import {
  DEALER_CHECK_LIST_DEFAULT_FILTER,
  dealerCheckListToCsv,
  filterDealerCheckList,
  type DealerCheckHistoryEntry,
  type DealerCheckListFilter,
} from "@/lib/dealer-check-history";

const inp =
  "w-full min-w-0 rounded-[10px] border border-[#d1d1d6] bg-white px-3 py-[10px] font-mono text-[14px] text-[#111] placeholder:text-[#8e8e93] focus:border-[#2563EB] focus:outline-none focus:ring-1 focus:ring-[#2563EB]/25";

/** Stāvoklis, ko iegultā (Ātrā pārbaude) lapa nodod vecākam: kopsumma, manuālais pasūtījums, vēsture. */
export type DealerCheckEmbedState = {
  record: DealerCheckRecord | null;
  comments: DealerCheckComments | null;
  csdd: CsddTechData | null;
  busy: boolean;
  ledgerBar: string;
  entries: DealerCheckHistoryEntry[];
};

/**
 * «Ātrā pārbaude» (/admin/vin-scan): ievadi, šablonu un OneAuto ķekšus vada vecāks.
 * Šeit paliek rezultāts, Gemini komentāri, PDF, piegāde, Saglabāt/Dzēst un saraksts ar filtriem.
 */
export type DealerCheckEmbed = {
  vin: string;
  plate: string;
  template: DealerCheckTemplateId;
  selected: OneautoProductId[];
  csdd: CsddTechData | null;
  /** Katrs pieaugums = viena OneAuto ielāde (maksas) ar pašreizējiem ķekšiem. */
  loadNonce: number;
  onState?: (state: DealerCheckEmbedState) => void;
  /** Kur zīmēt «Saglabātās pārbaudes» sarakstu (lapas apakšā). */
  historyTarget?: HTMLElement | null;
};

function createOrderErrorLv(status: number, code: string): string {
  if (status === 401 || code === "unauthorized") return ADMIN_SESSION_EXPIRED_TEXT;
  if (code === "invalid_vin") return "Ievadi derīgu VIN.";
  if (code === "insufficient_data") return "Nepietiek datu pasūtījumam. Vajag VIN un CSDD vai dīlera ielādi.";
  return "Neizdevās izveidot pasūtījumu.";
}

function errorLv(code: string): string {
  switch (code) {
    case "unauthorized":
      return ADMIN_SESSION_EXPIRED_TEXT;
    case "missing_oneauto_credentials":
      return "Serverī nav ONEAUTO_API_KEY.";
    case "no_products_selected":
      return "Atzīmē vismaz vienu OneAuto avotu.";
    case "invalid_vin":
      return "Ievadi derīgu VIN vai numurzīmi.";
    case "not_found":
      return "Saglabātais pārskats nav atrasts.";
    default:
      return "Ielāde neizdevās. Mēģini vēlreiz.";
  }
}

export function AdminDealerCheckPage({
  initialVin,
  initialPlate = "",
  initialCsdd = null,
  initialCsddMessage = "",
  fromAutoparks = false,
  initialRecord = null,
  initialEntries = [],
  basePath = DEALER_CHECK_PAGE_PATH,
  embed,
  ios = false,
}: {
  initialVin: string;
  initialPlate?: string;
  initialCsdd?: CsddTechData | null;
  initialCsddMessage?: string;
  fromAutoparks?: boolean;
  initialRecord?: DealerCheckRecord | null;
  initialEntries?: DealerCheckHistoryEntry[];
  /** PRO: /admin/dilera-dati, IRISS: /admin/iriss/dilera-dati (tā pati lapa). */
  basePath?: string;
  embed?: DealerCheckEmbed;
  /** Telefona skats (iOS slānis): forma un saraksts rindās; dati un darbības tās pašas. */
  ios?: boolean;
}) {
  const [template, setTemplate] = useState<DealerCheckTemplateId>(initialRecord?.template ?? DEALER_CHECK_DEFAULT_TEMPLATE);
  const [vin, setVin] = useState(initialRecord?.vin || initialVin);
  const [plate, setPlate] = useState(initialRecord?.plate || initialPlate);
  const [selected, setSelected] = useState<OneautoProductId[]>(
    initialRecord?.selectedProducts?.length ? [...initialRecord.selectedProducts] : [...DEALER_CHECK_DEFAULT_SELECTED],
  );
  const [record, setRecord] = useState<DealerCheckRecord | null>(initialRecord);
  const [entries, setEntries] = useState<DealerCheckHistoryEntry[]>(initialEntries);
  const [filter, setFilter] = useState<DealerCheckListFilter>(DEALER_CHECK_LIST_DEFAULT_FILTER);
  const [csddPreview, setCsddPreview] = useState<CsddTechData | null>(initialRecord?.csddSnapshot ?? initialCsdd);
  const [csddBusy, setCsddBusy] = useState(false);
  const [csddError, setCsddError] = useState(initialCsddMessage);
  const [ledgerBar, setLedgerBar] = useState("");
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draftComments, setDraftComments] = useState<DealerCheckComments>(
    initialRecord?.comments ?? { serviceHistory: "", oilIntervals: "" },
  );
  const [error, setError] = useState("");
  const [notice, setNotice] = useState(
    initialRecord ? "" : fromAutoparks && initialVin ? "VIN iekopēts no Autoparks. Avoti paliek izslēgti." : "",
  );
  const [creatingOrder, setCreatingOrder] = useState(false);
  const [createOrderError, setCreateOrderError] = useState("");
  const router = useRouter();
  // 3. posms (22.11 makets v2): stikla stils tikai PRO telefonā; IRISS lapa nemainās.
  const glass = !ios && basePath === DEALER_CHECK_PAGE_PATH;
  const phone = useAdminIsPhone();
  const csddLookupSeq = useRef(0);
  const listSeq = useRef(0);
  const filteredEntries = useMemo(() => filterDealerCheckList(entries, filter), [entries, filter]);

  const pick = dealerCheckSelection(selected);
  const canLoad = dealerCheckCanLoad(selected) && !busy && (Boolean(normalizeVin(vin)) || Boolean(plate.trim()));
  const orderComments = editing ? draftComments : record?.comments;
  const canCreateOrder =
    !creatingOrder &&
    !busy &&
    dealerCheckManualOrderCanCreate({
      vin,
      plate,
      csdd: csddPreview,
      record,
      comments: orderComments,
    });

  const refreshList = useCallback(async () => {
    const seq = ++listSeq.current;
    try {
      const res = await fetch("/api/admin/dealer-check?list=1", { credentials: "include" });
      const body = (await res.json().catch(() => ({}))) as {
        bar?: string;
        entries?: DealerCheckHistoryEntry[];
      };
      if (seq !== listSeq.current) return;
      if (body.bar) setLedgerBar(body.bar);
      if (Array.isArray(body.entries)) setEntries(body.entries);
    } catch {
      /* saraksts paliek tāds, kādu to iedeva serveris */
    }
  }, []);

  useEffect(() => {
    void refreshList();
  }, [refreshList]);

  function rememberUrl(id: string | null) {
    const href = id ? dealerCheckPageHref({ id }).replace(DEALER_CHECK_PAGE_PATH, basePath) : basePath;
    window.history.replaceState(null, "", href);
  }

  function showRecord(next: DealerCheckRecord) {
    setRecord(next);
    setDraftComments(next.comments);
    setTemplate(next.template);
    setSelected(next.selectedProducts.length ? [...next.selectedProducts] : []);
    setVin(next.vin || "");
    setPlate(next.plate || "");
    setCsddPreview(next.csddSnapshot ?? null);
    setEditing(false);
  }

  const lookupCsdd = useCallback(async (query: string, current: { vin: string; plate: string }) => {
    const seq = ++csddLookupSeq.current;
    setCsddBusy(true);
    setCsddError("");
    try {
      const res = await fetch(DEALER_CHECK_CSDD_LOOKUP_PATH, {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ nr1: query }),
      });
      const parsed = parseDealerCheckCsddResponse(await res.json().catch(() => null));
      if (seq !== csddLookupSeq.current) return;
      if (!res.ok || !parsed) {
        setCsddPreview(null);
        setCsddError(
          res.status === 401
            ? ADMIN_SESSION_EXPIRED_TEXT
            : res.status === 400
              ? "Nav derīga VIN vai numurzīmes."
              : "Neizdevās ielādēt CSDD reģistra datus.",
        );
        return;
      }
      const applied = applyDealerCheckCsddResult(current, parsed);
      if (applied.vin && applied.vin !== current.vin) setVin(applied.vin);
      if (applied.plate && applied.plate !== current.plate) setPlate(applied.plate);
      setCsddPreview(applied.csdd);
      setCsddError(applied.found ? "" : applied.message);
    } catch {
      if (seq !== csddLookupSeq.current) return;
      setCsddPreview(null);
      setCsddError("Neizdevās savienoties ar CSDD releju.");
    } finally {
      if (seq === csddLookupSeq.current) setCsddBusy(false);
    }
  }, []);

  // Iegultā režīmā ievadi vada vecāks.
  const embedded = Boolean(embed);
  const embedVin = embed?.vin ?? "";
  const embedPlate = embed?.plate ?? "";
  const embedTemplate = embed?.template;
  const embedSelectedKey = embed ? embed.selected.join(",") : "";
  const embedCsdd = embed?.csdd ?? null;
  useEffect(() => {
    if (!embedded) return;
    if (embedVin) setVin(embedVin);
    if (embedPlate) setPlate(embedPlate);
  }, [embedded, embedVin, embedPlate]);
  useEffect(() => {
    if (embedded && embedTemplate) setTemplate(embedTemplate);
  }, [embedded, embedTemplate]);
  useEffect(() => {
    if (embedded) setSelected(embedSelectedKey ? (embedSelectedKey.split(",") as OneautoProductId[]) : []);
  }, [embedded, embedSelectedKey]);
  useEffect(() => {
    if (embedded && embedCsdd) setCsddPreview(embedCsdd);
  }, [embedded, embedCsdd]);

  useEffect(() => {
    if (embedded) return;
    const query = dealerCheckCsddLookupQuery(plate, vin);
    if (!query) {
      if (csddPreview) setCsddPreview(null);
      return;
    }
    if (dealerCheckCsddPreviewMatchesQuery(csddPreview, query)) return;
    const t = window.setTimeout(() => {
      void lookupCsdd(query, { vin, plate });
    }, 450);
    return () => window.clearTimeout(t);
  }, [embedded, plate, vin, csddPreview, lookupCsdd]);

  function toggle(id: OneautoProductId) {
    setSelected((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
  }

  async function onCreateManualOrder() {
    if (!canCreateOrder || creatingOrder) return;
    setCreatingOrder(true);
    setCreateOrderError("");
    try {
      const res = await fetch("/api/admin/manual-orders", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(
          buildDealerCheckManualOrderBody({
            vin,
            plate,
            csdd: csddPreview,
            record,
            comments: editing ? draftComments : record?.comments,
          }),
        ),
      });
      const data = (await res.json().catch(() => null)) as {
        orderId?: unknown;
        record?: { id?: unknown };
        error?: unknown;
      } | null;
      const orderId =
        (typeof data?.orderId === "string" && data.orderId) ||
        (typeof data?.record?.id === "string" && data.record.id) ||
        "";
      if (!res.ok || !orderId) {
        setCreateOrderError(createOrderErrorLv(res.status, typeof data?.error === "string" ? data.error : ""));
        return;
      }
      if (record?.id && normalizeVin(record.vin) === normalizeVin(vin) && record.status !== "converted") {
        listSeq.current += 1;
        setEntries((cur) =>
          cur.map((row) => (row.id === record.id ? { ...row, status: "converted", orderId } : row)),
        );
      }
      router.push(`/admin/orders/${encodeURIComponent(orderId)}`);
    } catch {
      setCreateOrderError(createOrderErrorLv(0, ""));
    } finally {
      setCreatingOrder(false);
    }
  }

  async function onLoad(
    over?: { vin: string; plate: string; template: DealerCheckTemplateId; selected: OneautoProductId[]; csdd: CsddTechData | null },
  ) {
    setError("");
    setNotice("");
    const args = over ?? { vin, plate, template, selected, csdd: csddPreview };
    const allowed = over
      ? dealerCheckCanLoad(args.selected) && !busy && (Boolean(normalizeVin(args.vin)) || Boolean(args.plate.trim()))
      : canLoad;
    if (!allowed) return;
    setBusy(true);
    try {
      const res = await fetch("/api/admin/dealer-check", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          vin: args.vin,
          plate: args.plate,
          template: args.template,
          products: args.selected,
          csdd: args.csdd,
        }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        error?: string;
        record?: DealerCheckRecord;
        bar?: string;
        stored?: boolean;
        durable?: boolean;
        entries?: DealerCheckHistoryEntry[];
      };
      if (!res.ok || !body.record) {
        setError(errorLv(body.error ?? "upstream_error"));
        return;
      }
      showRecord(body.record);
      if (body.bar) setLedgerBar(body.bar);
      if (Array.isArray(body.entries)) {
        listSeq.current += 1;
        setEntries(body.entries);
      }
      if (body.durable && body.stored) {
        setNotice("Pārbaude saglabāta sarakstā.");
        rememberUrl(body.record.id);
      } else if (body.durable) {
        setNotice("Pārbaude nav ierakstīta krātuvē. Mēģini vēlreiz.");
        rememberUrl(null);
      } else {
        setNotice("Ielāde nav saglabāta: OneAuto neatdeva datus (206, tukšs vai kļūda).");
        rememberUrl(null);
      }
    } catch {
      setError(errorLv("upstream_error"));
    } finally {
      setBusy(false);
    }
  }

  async function persist(patch: Record<string, unknown>) {
    if (!record) return null;
    const res = await fetch("/api/admin/dealer-check", {
      method: "PATCH",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id: record.id, ...patch }),
    });
    const body = (await res.json().catch(() => ({}))) as { record?: DealerCheckRecord; error?: string };
    if (!res.ok || !body.record) {
      setError(errorLv(body.error ?? "upstream_error"));
      return null;
    }
    setRecord(body.record);
    setDraftComments(body.record.comments);
    return body.record;
  }

  async function onSave() {
    if (!record) return;
    setBusy(true);
    try {
      const next = await persist({ comments: draftComments, saved: true });
      if (next) setNotice("Saglabāts. Piesaistīts VIN un Autoparks, ja auto ir parkā.");
    } finally {
      setBusy(false);
    }
  }

  async function onDelete(id = record?.id ?? "") {
    if (!id) return;
    if (!window.confirm("Dzēst šo dīlera datu pārbaudi? Ieraksts un saglabātie dati tiek izņemti. OneAuto maksa paliek uzskaitē.")) return;
    const persisted = entries.some((row) => row.id === id);
    if (!persisted) {
      if (record?.id === id) {
        setRecord(null);
        setDraftComments({ serviceHistory: "", oilIntervals: "" });
        setEditing(false);
        rememberUrl(null);
      }
      setNotice("Pārbaude nav bijusi sarakstā.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/dealer-check?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
        credentials: "include",
      });
      const body = (await res.json().catch(() => ({}))) as { bar?: string; error?: string };
      if (!res.ok) {
        setError(errorLv(body.error ?? "upstream_error"));
        return;
      }
      listSeq.current += 1;
      setEntries((cur) => cur.filter((row) => row.id !== id));
      if (record?.id === id) {
        setRecord(null);
        setDraftComments({ serviceHistory: "", oilIntervals: "" });
        setEditing(false);
        rememberUrl(null);
      }
      if (body.bar) setLedgerBar(body.bar);
      setNotice("Pārbaude dzēsta.");
    } finally {
      setBusy(false);
    }
  }

  async function onOpen(id: string) {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/admin/dealer-check?id=${encodeURIComponent(id)}`, { credentials: "include" });
      const body = (await res.json().catch(() => ({}))) as { record?: DealerCheckRecord | null; error?: string; bar?: string };
      if (!res.ok || !body.record) {
        setError(errorLv(body.error ?? "not_found"));
        return;
      }
      showRecord(body.record);
      if (body.bar) setLedgerBar(body.bar);
      rememberUrl(body.record.id);
      setNotice("");
    } finally {
      setBusy(false);
    }
  }

  function onExport() {
    const csv = dealerCheckListToCsv(filteredEntries);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "dilera-parbaudes.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function onGenerateComment() {
    if (!record) return;
    setBusy(true);
    try {
      const next = await persist({ generateComments: true });
      if (next) setEditing(false);
    } finally {
      setBusy(false);
    }
  }

  async function beforeServerPdf(): Promise<boolean> {
    if (!record) return false;
    if (!editing) return true;
    const next = await persist({ comments: draftComments });
    if (!next) return false;
    setEditing(false);
    return true;
  }

  async function onOverridesChange(next: DealerMajorWorkOverride[]) {
    await persist({ dealerMajorWorkOverrides: next });
  }

  async function openPdf(kind: "raw" | "lv") {
    if (!record) return;
    const fallback = kind === "lv" ? buildDealerCheckLvHtml({ ...record, comments: draftComments }) : "";
    const res = await fetch(`/api/admin/dealer-check/pdf?id=${encodeURIComponent(record.id)}&kind=${kind}`, {
      credentials: "include",
    });
    const body = (await res.json().catch(() => ({}))) as { html?: string };
    const html = body.html || fallback;
    if (html) openGeneratedHtmlDocument(html, `${record.vin}-${kind}.html`);
  }

  const embedNonce = embed?.loadNonce ?? 0;
  const lastNonce = useRef(embedNonce);
  useEffect(() => {
    if (!embed || embedNonce === lastNonce.current) return;
    lastNonce.current = embedNonce;
    void onLoad({
      vin: embed.vin,
      plate: embed.plate,
      template: embed.template,
      selected: [...embed.selected],
      csdd: embed.csdd ?? csddPreview,
    });
    // Tikai nonce palaiž maksas ielādi.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [embedNonce]);

  const onEmbedState = embed?.onState;
  useEffect(() => {
    onEmbedState?.({
      record,
      comments: record ? (editing ? draftComments : record.comments) : null,
      csdd: csddPreview,
      busy,
      ledgerBar,
      entries,
    });
  }, [onEmbedState, record, editing, draftComments, csddPreview, busy, ledgerBar, entries]);

  const http206 = record ? dealerCheckServiceHistoryHttp206(record.results) : false;
  const stored = Boolean(record && dealerCheckHasResult(record) && entries.some((row) => row.id === record.id));
  const log = useMemo(
    () =>
      record
        ? formatDealerCheckLoadLog({
            results: record.results,
            selected: record.selectedProducts,
            fetchedAt: record.fetchedAt,
            template: record.template,
            chargedCents: record.chargedCents,
            monthKey: record.monthKey,
          })
        : "",
    [record],
  );

  return (
    <div
      className={
        embedded || ios
          ? ""
          : `mx-auto max-w-[1180px] px-4 pb-16 pt-2 sm:px-7 sm:pt-4${glass ? " amx amx-pg amx-pg--dilera" : ""}`
      }
      data-amx-page={glass && !embedded ? "dilera-parbaude" : undefined}
      data-dealer-check-embedded={embedded || undefined}
    >
      {ios && !embedded ? (
        <div data-ios-keep="">
          <Segments
            label="Šablons"
            value={template}
            onChange={setTemplate}
            items={DEALER_CHECK_TEMPLATES.map((id) => ({ id, label: DEALER_CHECK_TEMPLATE_LABEL[id] }))}
          />
          <div className={iosStyles.fnBelow}>{ledgerBar || "Dzintarzeme · šis mēnesis 0,00 € · 0 ielādes | Cits · 0,00 € · 0"}</div>
          <Grp>
            <Field label="VIN" mono value={vin} onChange={(v) => setVin(sanitizeVinInput(v))} autoCapitalize="characters" autoComplete="off" spellCheck={false} {...{ "data-provin-handoff-vin": "" }} />
            <Field label="Valsts numurzīme" mono value={plate} onChange={(v) => setPlate(v.toUpperCase())} autoCapitalize="characters" autoComplete="off" spellCheck={false} />
          </Grp>
          {csddBusy || csddError ? (
            <p className={iosStyles.fn} role={csddError ? "alert" : "status"}>
              {csddError || "CSDD: meklē VIN pēc numurzīmes…"}
            </p>
          ) : null}
          <AdminDealerCoverageKbRow className={iosStyles.fnBelow} vin={vin} make={csddPreview?.make ?? null} year={csddPreview?.year || csddPreview?.firstRegistrationIso || null} />
          <Gh end={pick.count ? `${pick.count} · ${formatDealerCheckEur(pick.cents)}` : "visi izslēgti"}>OneAuto avoti</Gh>
          <Grp>
            {DEALER_CHECK_SOURCES.map((src) => (
              <SwitchRow
                key={src.id}
                label={src.label}
                sub={`${formatDealerCheckEur(src.priceCents)} · ${src.hint}`}
                checked={selected.includes(src.id)}
                onChange={() => toggle(src.id)}
              />
            ))}
          </Grp>
          <div className={iosStyles.mainBtn}>
            <Btn disabled={!canLoad} onClick={() => void onLoad()}>
              {busy ? "Ielādē…" : `Ielādēt · ${formatDealerCheckEur(pick.cents)}`}
            </Btn>
          </div>
        </div>
      ) : embedded ? null : (
      <>
      <h1 className="text-[23px] font-semibold tracking-tight text-[#111] sm:text-[26px]">Dīlera datu pārbaude</h1>
      <p className="mb-5 mt-1 text-[13.5px] text-[#6e6e73]" data-amx-hint>Iekšējā · bez klienta pasūtījuma · ADMIN</p>

      <section className="mb-3.5 rounded-2xl border border-[#e5e5ea] bg-white p-4 sm:p-5" data-amx-sec="sablons">
        <h2 className="mb-3 flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.5px] text-[#3a3a3c]" data-amx-hint>
          Šablons - kam paredzēts
        </h2>
        <div className="flex flex-wrap items-center gap-3">
          <div className="contents" data-amx-seg role={glass ? "tablist" : undefined}>
          {DEALER_CHECK_TEMPLATES.map((id) => (
            <button
              key={id}
              type="button"
              role={glass ? "tab" : undefined}
              aria-selected={glass ? template === id : undefined}
              onClick={() => setTemplate(id)}
              className={`rounded-full border px-3.5 py-2 text-[13.5px] font-semibold ${
                template === id ? "border-[#2563EB] bg-[#2563EB] text-white" : "border-[#d1d1d6] bg-white text-[#111]"
              }`}
            >
              {DEALER_CHECK_TEMPLATE_LABEL[id]}
            </button>
          ))}
          </div>
          <div data-amx-ledger className="w-full rounded-xl bg-[#f2f4f8] px-3.5 py-2.5 text-[13px] text-[#3a3a3c] sm:ml-auto sm:w-auto">
            {ledgerBar || "Dzintarzeme · šis mēnesis 0,00 € · 0 ielādes | Cits · 0,00 € · 0"}
          </div>
        </div>
      </section>

      <section className="mb-3.5 rounded-2xl border border-[#e5e5ea] bg-white p-4 sm:p-5">
        <h2 className="mb-3 text-[12px] font-semibold uppercase tracking-[0.5px] text-[#3a3a3c]" data-amx-hint>
          Meklēšana
        </h2>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <label className="block min-w-0 flex-[2]">
            <span className="mb-1.5 block text-[11.5px] font-semibold text-[#6e6e73]" data-amx-hint>
              VIN
            </span>
            <input
              className={inp}
              value={vin}
              onChange={(e) => setVin(sanitizeVinInput(e.target.value))}
              placeholder={glass && phone ? "VIN" : "17 simboli"}
              autoComplete="off"
              spellCheck={false}
              data-provin-handoff-vin
            />
          </label>
          <label className="block min-w-0 flex-1">
            <span className="mb-1.5 block text-[11.5px] font-semibold text-[#6e6e73]" data-amx-hint>
              Valsts numurzīme (v/n)
            </span>
            <input
              className={inp}
              value={plate}
              onChange={(e) => setPlate(e.target.value.toUpperCase())}
              placeholder={glass && phone ? "Valsts numurzīme" : "piem. AB-1234"}
              autoComplete="off"
              spellCheck={false}
              aria-label="Valsts numurzīme"
            />
          </label>
        </div>
        {csddBusy ? (
          <p className="mt-2 text-[12.5px] text-[#6e6e73]" role="status">
            CSDD: meklē VIN pēc numurzīmes…
          </p>
        ) : null}
        {csddError ? (
          <p className="mt-2 text-[12.5px] text-[#d70015]" role="alert">
            {csddError}
          </p>
        ) : null}
        <AdminDealerCoverageKbRow
          className="mt-2"
          vin={vin}
          make={csddPreview?.make ?? null}
          year={csddPreview?.year || csddPreview?.firstRegistrationIso || null}
        />

        <h2 className="mb-3 mt-[18px] flex flex-wrap items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.5px] text-[#3a3a3c]">
          OneAuto avoti
          <span className="rounded-full bg-[#f2f2f7] px-2 py-0.5 text-[10.5px] font-medium normal-case tracking-normal text-[#6e6e73]" data-amx-hint>
            noklusējumā visi izslēgti
          </span>
        </h2>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4" data-amx-sources>
          {DEALER_CHECK_SOURCES.map((src) => {
            const on = selected.includes(src.id);
            return (
              <button
                key={src.id}
                type="button"
                onClick={() => toggle(src.id)}
                data-amx-on={on || undefined}
                data-amx-keep
                className={`flex items-start gap-2.5 rounded-xl border p-3 text-left ${
                  on ? "border-[#2563EB] bg-[#f3f7ff]" : "border-[#e5e5ea] bg-white"
                }`}
              >
                <span
                  className={`mt-0.5 flex h-[18px] w-[18px] flex-none items-center justify-center rounded-[5px] border-[1.5px] text-[12px] text-white ${
                    on ? "border-[#2563EB] bg-[#2563EB]" : "border-[#c7c7cc] bg-white"
                  }`}
                >
                  {on ? "✓" : ""}
                </span>
                <span className="min-w-0 flex-1">
                  <b className="block text-[13px] font-semibold text-[#111]">{src.label}</b>
                  <span className="text-[12px] text-[#6e6e73]" data-amx-hint>
                    {src.hint} · {formatDealerCheckEur(src.priceCents)}
                  </span>
                </span>
                {/* Telefonā avota cena labajā pusē (22.11 makets v2). */}
                <span className="hidden" data-amx-price>
                  {formatDealerCheckEur(src.priceCents)}
                </span>
              </button>
            );
          })}
        </div>
        <div className="mt-3.5 flex flex-wrap items-center gap-3" data-amx-load>
          <span className="text-[13.5px] text-[#6e6e73]" data-amx-hint>
            Atzīmēti: {pick.count} · kopā <b className="text-[#111]">{formatDealerCheckEur(pick.cents)}</b>
          </span>
          <button
            type="button"
            disabled={!canLoad}
            onClick={() => void onLoad()}
            className="ml-auto rounded-[10px] bg-[#2563EB] px-4 py-2.5 text-[13.5px] font-semibold text-white disabled:opacity-45"
          >
            {busy ? "Ielādē…" : `Ielādēt · ${formatDealerCheckEur(pick.cents)}`}
          </button>
        </div>
      </section>
      </>
      )}
      {embedded && busy ? (
        <p className="mb-3.5 text-[13px] text-[#6e6e73]" role="status">
          Dīlera dati: ielādē OneAuto…
        </p>
      ) : null}

      {error ? (
        <p className="mb-3.5 rounded-xl border border-[#f3c2c7] bg-[#fff5f5] px-3.5 py-3 text-[13px] text-[#d70015]">{error}</p>
      ) : null}
      {notice ? (
        <p className="mb-3.5 rounded-xl border border-[#bbf7d0] bg-[#f0fdf4] px-3.5 py-3 text-[13px] text-[#166534]">{notice}</p>
      ) : null}

      {!embedded && (canCreateOrder || creatingOrder) ? (
        <div className="mb-3.5 flex flex-col gap-2 sm:flex-row sm:items-center">
          <button
            type="button"
            data-dealer-check-create-order
            disabled={!canCreateOrder}
            onClick={() => void onCreateManualOrder()}
            className="rounded-[10px] bg-[#111] px-4 py-2.5 text-[13.5px] font-semibold text-white disabled:opacity-45"
          >
            {creatingOrder ? "Veido…" : DEALER_CHECK_MANUAL_ORDER_LABEL}
          </button>
          <span className="text-[12.5px] text-[#6e6e73]" data-amx-hint>
            Jauns manuāls pasūtījums ar šiem datiem. Klientu un apmaksu papildini pēc tam.
          </span>
        </div>
      ) : null}
      {createOrderError ? (
        <p className="mb-3.5 rounded-xl border border-[#f3c2c7] bg-[#fff5f5] px-3.5 py-3 text-[13px] text-[#d70015]" role="alert">
          {createOrderError}
        </p>
      ) : null}

      {dealerCheckHasCsddPreview(csddPreview) ? (
        embedded ? (
          <details className="mb-3.5">
            <summary className="cursor-pointer text-[12px] font-semibold uppercase tracking-[0.5px] text-[#3a3a3c]">
              {DEALER_CHECK_CSDD_TITLE}
            </summary>
            <div className="mt-2">
              <AdminDealerCheckCsddPreview data={csddPreview!} />
            </div>
          </details>
        ) : (
          <AdminDealerCheckCsddPreview data={csddPreview!} />
        )
      ) : null}

      {!dealerCheckHasResult(record) ? (
        // 24.12 (Nils): paskaidrojums telefonā nav vajadzīgs - poga «Ielādēt» ir redzama.
        embedded || ios ? null : (
        <div className="rounded-[14px] border-[1.5px] border-dashed border-[#d1d1d6] bg-white px-6 py-10 text-center text-[13.5px] leading-6 text-[#8e8e93] max-lg:hidden">
          {dealerCheckEmptyStateText()}
        </div>
        )
      ) : (
        <DealerCheckResult
          record={{ ...record!, comments: editing ? draftComments : record!.comments }}
          log={log}
          http206={http206}
          editing={editing}
          draftComments={draftComments}
          onDraft={setDraftComments}
          onEdit={() => setEditing(true)}
          onGenerate={() => void onGenerateComment()}
          onPdf={(k) => void openPdf(k)}
          onSave={() => void onSave()}
          onDelete={() => void onDelete(record?.id)}
          busy={busy}
          serverPdf={stored}
        />
      )}

      {record && stored ? (
        <AdminDealerCheckDelivery
          record={record}
          onOverridesChange={onOverridesChange}
          beforePdf={beforeServerPdf}
          busy={busy}
        />
      ) : null}

      {(() => {
        const history = (
          <AdminDealerCheckHistory
            entries={filteredEntries}
            total={entries.length}
            filter={filter}
            onFilter={setFilter}
            onOpen={(id) => void onOpen(id)}
            onDelete={(id) => void onDelete(id)}
            onExport={onExport}
            busy={busy}
            ios={ios}
          />
        );
        if (!embedded) return history;
        return embed?.historyTarget ? createPortal(history, embed.historyTarget) : null;
      })()}
    </div>
  );
}

function DealerCheckResult({
  record,
  log,
  http206,
  editing,
  draftComments,
  onDraft,
  onEdit,
  onGenerate,
  onPdf,
  onSave,
  onDelete,
  busy,
  serverPdf,
}: {
  record: DealerCheckRecord;
  log: string;
  http206: boolean;
  editing: boolean;
  draftComments: DealerCheckComments;
  onDraft: (c: DealerCheckComments) => void;
  onEdit: () => void;
  onGenerate: () => void;
  onPdf: (kind: "raw" | "lv") => void;
  onSave: () => void;
  onDelete: () => void;
  busy: boolean;
  /** Servera PDF ir piegādes blokā - šeit «Ģenerēt PDF» nedublē. */
  serverPdf: boolean;
}) {
  const v = record.vehicle;
  const warn = dealerCheckHttp206Warning();
  const kv: Array<[string, string, boolean?]> = [
    ["Marka", v.make],
    ["Modelis", v.model],
    ["Virsbūve", v.body],
    ["Dzinējs", v.engine],
    ["Pirmā reģ.", v.firstReg],
    ["Krāsa", v.color],
    ["Pārnesumkārba", v.gearbox],
    ["Ražotājs", v.manufacturer],
    ["VIN", v.vin, true],
  ];

  return (
    <>
      <div className="mb-3.5 whitespace-pre-line rounded-xl border border-[#bbf7d0] bg-[#f0fdf4] px-3.5 py-2.5 text-[12.5px] leading-[1.7] text-[#166534]">
        {log}
      </div>

      <section className="mb-3.5 rounded-2xl border border-[#e5e5ea] bg-white p-4 sm:p-5">
        <h2 className="mb-3 text-[12px] font-semibold uppercase tracking-[0.5px] text-[#3a3a3c]">
          Transporta informācija
        </h2>
        <div className="grid grid-cols-2 gap-x-[18px] gap-y-3 lg:grid-cols-4">
          {kv.map(([label, value, mono]) => (
            <div key={label}>
              <span className="block text-[11px] font-semibold text-[#8e8e93]">{label}</span>
              <b className={`font-medium text-[#111] ${mono ? "font-mono" : ""}`}>{value || "-"}</b>
            </div>
          ))}
        </div>
      </section>

      <div className="mb-3.5 grid grid-cols-1 gap-3.5 lg:grid-cols-2">
        <section className="rounded-2xl border border-[#e5e5ea] bg-white p-4 sm:p-5">
          <h2 className="mb-3 text-[12px] font-semibold uppercase tracking-[0.5px] text-[#3a3a3c]">
            Nobraukuma vēsture
          </h2>
          {http206 ? (
            <div className="rounded-xl border border-[#fcd34d] bg-[#fffbeb] px-4 py-3 text-[12.5px] leading-[1.55] text-[#92400e]">
              {dealerCheckMileageHttp206Note({ mentionCsdd: true })}
            </div>
          ) : (
            <table className="w-full border-collapse text-[12.5px]">
              <thead>
                <tr>
                  <th className="border-b border-[#e5e5ea] px-2 py-1.5 text-left text-[11px] font-semibold text-[#8e8e93]">Datums</th>
                  <th className="border-b border-[#e5e5ea] px-2 py-1.5 text-left text-[11px] font-semibold text-[#8e8e93]">Odometrs</th>
                  <th className="border-b border-[#e5e5ea] px-2 py-1.5 text-left text-[11px] font-semibold text-[#8e8e93]">Avots</th>
                </tr>
              </thead>
              <tbody>
                {record.mileageRows.map((row, i) => (
                  <tr key={`${row.date}-${i}`}>
                    <td className="border-b border-[#f2f2f7] px-2 py-2">{row.date}</td>
                    <td className="border-b border-[#f2f2f7] px-2 py-2 font-mono">{row.odometer}</td>
                    <td className="border-b border-[#f2f2f7] px-2 py-2">{row.source}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
        <section className="rounded-2xl border border-[#e5e5ea] bg-white p-4 sm:p-5">
          <h2 className="mb-3 text-[12px] font-semibold uppercase tracking-[0.5px] text-[#3a3a3c]">Servisa vēsture</h2>
          {http206 ? (
            <div className="rounded-xl border border-[#fcd34d] bg-[#fffbeb] px-4 py-3 text-[13px] leading-[1.55] text-[#92400e]">
              <b>{warn.title}</b>
              <br />
              {warn.body}
              <div className="mt-1 text-[12px] opacity-80">
                OE Service History · 3,00 € netika iekasēti
                {record.fetchedAt ? ` · ${record.fetchedAt.slice(11, 16)}` : ""}
              </div>
            </div>
          ) : (
            <table className="w-full border-collapse text-[12.5px]">
              <thead>
                <tr>
                  <th className="border-b border-[#e5e5ea] px-2 py-1.5 text-left text-[11px] font-semibold text-[#8e8e93]">Datums</th>
                  <th className="border-b border-[#e5e5ea] px-2 py-1.5 text-left text-[11px] font-semibold text-[#8e8e93]">Km</th>
                  <th className="border-b border-[#e5e5ea] px-2 py-1.5 text-left text-[11px] font-semibold text-[#8e8e93]">Darbi</th>
                  <th className="border-b border-[#e5e5ea] px-2 py-1.5 text-left text-[11px] font-semibold text-[#8e8e93]">Dīleris</th>
                </tr>
              </thead>
              <tbody>
                {record.serviceRows.map((row, i) => (
                  <tr key={`${row.date}-${i}`}>
                    <td className="border-b border-[#f2f2f7] px-2 py-2">{row.date}</td>
                    <td className="border-b border-[#f2f2f7] px-2 py-2 font-mono">{row.km}</td>
                    <td className="border-b border-[#f2f2f7] px-2 py-2">{row.works}</td>
                    <td className="border-b border-[#f2f2f7] px-2 py-2">{row.dealer}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>

      <section className="mb-3.5 rounded-2xl border border-[#e5e5ea] bg-white p-4 sm:p-5">
        <h2 className="mb-3 text-[12px] font-semibold uppercase tracking-[0.5px] text-[#3a3a3c]">Gemini komentāri</h2>
        {(["serviceHistory", "oilIntervals"] as const).map((key) => (
          <div key={key} className="mt-2.5 rounded-xl border border-[#e5e5ea] bg-[#fafafa] px-3.5 py-3">
            <b className="text-[12px] text-[#111]">
              {key === "serviceHistory" ? "Gemini: Servisa vēsture" : "Gemini: Apkopes intervāli"}
            </b>
            {editing ? (
              <textarea
                className="mt-2 min-h-[72px] w-full rounded-lg border border-[#d1d1d6] bg-white px-2 py-1.5 text-[13px] text-[#3a3a3c]"
                value={draftComments[key]}
                onChange={(e) => onDraft({ ...draftComments, [key]: e.target.value })}
              />
            ) : (
              <p className="mt-1.5 text-[13.5px] leading-[1.55] text-[#3a3a3c]">{record.comments[key]}</p>
            )}
          </div>
        ))}
        <div className="mt-2.5 flex flex-wrap gap-2">
          <button type="button" onClick={onGenerate} disabled={busy} className="flex-1 rounded-[10px] bg-[#f2f2f7] px-4 py-2.5 text-[13.5px] font-semibold text-[#111] sm:flex-none">
            Ģenerēt komentāru
          </button>
          <button type="button" onClick={onEdit} className="flex-1 rounded-[10px] bg-[#f2f2f7] px-4 py-2.5 text-[13.5px] font-semibold text-[#111] sm:flex-none">
            Rediģēt
          </button>
        </div>
      </section>

      <section className="mb-3.5 rounded-2xl border border-dashed border-[#e5e5ea] bg-white p-4 sm:p-5">
        <h2 className="mb-3 flex flex-wrap items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.5px] text-[#3a3a3c]">
          CSDD salīdzinājums
          <span className="rounded-full bg-[#fef2f2] px-2 py-0.5 text-[10.5px] font-bold normal-case tracking-normal text-[#b91c1c]">
            Tikai iekšēji · nav PDF
          </span>
        </h2>
        <div className="grid grid-cols-2 gap-x-[18px] gap-y-3 lg:grid-cols-4">
          <CsddKv label="CSDD reģ. LV" value={record.csdd?.firstRegLv ?? ""} />
          <CsddKv label="CSDD odometrs" value={record.csdd?.odometer ?? ""} mono />
          <CsddKv label="TA derīga līdz" value={record.csdd?.inspectionUntil ?? ""} />
          <CsddKv
            label="Atbilstība"
            value={record.csdd?.matchLabel ?? "nav ar ko salīdzināt"}
            ok={record.csdd?.match === "match"}
          />
        </div>
      </section>

      <section className="rounded-2xl border border-[#e5e5ea] bg-white p-4 sm:p-5">
        <div className="flex flex-wrap gap-2">
          {serverPdf ? null : (
            <button type="button" onClick={() => onPdf("lv")} className="flex-1 rounded-[10px] bg-[#2563EB] px-4 py-2.5 text-[13.5px] font-semibold text-white sm:flex-none">
              Ģenerēt PDF
            </button>
          )}
          <button type="button" onClick={() => onPdf("raw")} className="flex-1 rounded-[10px] bg-[#f2f2f7] px-4 py-2.5 text-[13.5px] font-semibold text-[#111] sm:flex-none">
            Atvērt RAW
          </button>
          <button type="button" onClick={() => onPdf("lv")} className="flex-1 rounded-[10px] bg-[#f2f2f7] px-4 py-2.5 text-[13.5px] font-semibold text-[#111] sm:flex-none">
            Atvērt LV
          </button>
          <span className="hidden flex-1 sm:block" />
          <button type="button" onClick={onSave} disabled={busy} className="flex-1 rounded-[10px] bg-[#16a34a] px-4 py-2.5 text-[13.5px] font-semibold text-white sm:flex-none">
            Saglabāt
          </button>
          <button
            type="button"
            onClick={onDelete}
            disabled={busy}
            className="flex-1 rounded-[10px] border border-[#f3c2c7] bg-white px-4 py-2.5 text-[13.5px] font-semibold text-[#d70015] sm:flex-none"
          >
            Dzēst
          </button>
        </div>
      </section>
    </>
  );
}

function CsddKv({
  label,
  value,
  mono,
  ok,
}: {
  label: string;
  value: string;
  mono?: boolean;
  ok?: boolean;
}) {
  return (
    <div>
      <span className="block text-[11px] font-semibold text-[#8e8e93]">{label}</span>
      <b className={`font-medium ${ok ? "text-[#16a34a]" : "text-[#111]"} ${mono ? "font-mono" : ""}`}>{value || "-"}</b>
    </div>
  );
}

export function AdminDealerCheckCsddPreview({ data }: { data: CsddTechData }) {
  const rows = dealerCheckCsddPreviewRows(data);
  if (rows.length === 0) return null;
  return (
    <section className="mb-3.5 rounded-2xl border border-[#e5e5ea] bg-white p-4 sm:p-5" data-dealer-check-csdd-preview>
      <h2 className="mb-1.5 flex flex-wrap items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.5px] text-[#3a3a3c]">
        {DEALER_CHECK_CSDD_TITLE}
        <span className="rounded-full bg-[#eef4ff] px-2 py-0.5 text-[10.5px] font-bold normal-case tracking-normal text-[#2563EB]">
          Pirms OneAuto · iekšēji
        </span>
      </h2>
      <p className="mb-3 text-[12.5px] text-[#6e6e73]" data-amx-hint>
        Pilni CSDD reģistra tehniskie dati. OneAuto avoti paliek izslēgti, līdz nospied Ielādēt.
      </p>
      <div className="grid grid-cols-2 gap-x-[18px] gap-y-3 lg:grid-cols-4">
        {rows.map((row) => (
          <div key={row.key}>
            <span className="block text-[11px] font-semibold text-[#8e8e93]">{row.label}</span>
            <b className={`font-medium text-[#111] ${row.key === "vin" || row.key === "registrationNumber" ? "font-mono" : ""}`}>
              {row.value}
            </b>
          </div>
        ))}
      </div>
    </section>
  );
}
