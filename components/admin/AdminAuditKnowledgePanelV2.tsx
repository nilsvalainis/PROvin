"use client";

/**
 * AI apmācība (TRAINING_V2), telefonam: Gaida -> Zina / Neraksta. Tas pats izskats kā pavadzīmju lapai.
 * AI lieto tikai to, ko cilvēks apstiprinājis; katru lēmumu var atsaukt.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { adminErrorLv } from "@/lib/admin-error-lv";
import type { KnowledgeItem } from "@/lib/admin-audit-knowledge-items-types";
import { Btn, cx, Gh, Grp, Nav, Row, SheetLayer, styles as s, Toast } from "@/components/admin/waybill-ios/ui";
import t from "./ai-training-panel.module.css";

export type KnowledgeRow = KnowledgeItem & { conflict?: string | null; codeOwned?: boolean; inactive?: string | null };
type Tab = "candidate" | "approved" | "rejected";
type Action = "approve" | "reject" | "delete" | "restore" | "edit";

async function post(action: string, extra?: Record<string, unknown>): Promise<Record<string, unknown>> {
  const res = await fetch("/api/admin/audit-knowledge", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, ...extra }),
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) throw new Error(typeof data.error === "string" ? data.error : `HTTP ${res.status}`);
  return data;
}

function dateLv(iso: string | undefined): string {
  const t = Date.parse(iso ?? "");
  return t > 0 ? new Date(t).toLocaleDateString("lv-LV", { timeZone: "Europe/Riga", day: "2-digit", month: "2-digit", year: "numeric" }) : "";
}

export function originLabel(i: KnowledgeRow): string {
  if (i.codeOwned) return "Rakstīts kodā";
  if (i.origin === "removed") return "Tu izdzēsi AI teikumu";
  if (i.origin === "correction") return i.before ? "Tu izlaboji AI teikumu" : "Tu pierakstīji klāt";
  return "Nosūtīta atskaite";
}

const TAB_TITLE: Record<Tab, string> = {
  candidate: "Gaida apstiprinājumu",
  approved: "Ko AI zina",
  rejected: "Nepareizi apgalvojumi",
};
const TAB_EMPTY: Record<Tab, string> = {
  candidate: "Nekas negaida",
  approved: "Vēl nekas nav apstiprināts",
  rejected: "Nav aizliegtu apgalvojumu",
};

export function KnowledgeHome({
  items,
  tab,
  paused,
  busy,
  loadError,
  onTab,
  onOpen,
  onPause,
  onReadOld,
}: {
  items: KnowledgeRow[] | null;
  tab: Tab;
  paused: boolean;
  busy: string;
  loadError: string;
  onTab: (t: Tab) => void;
  onOpen: (id: string) => void;
  onPause: () => void;
  onReadOld: () => void;
}) {
  const count = (id: Tab) => (items ?? []).filter((i) => i.status === id).length;
  const shown = (items ?? []).filter((i) => i.status === tab);
  const dropped = tab === "rejected" ? (items ?? []).filter((i) => i.status === "deleted") : [];
  const row = (i: KnowledgeRow) => (
    <Row
      key={i.id}
      tt={i.claim}
      sb={[i.aggregate, originLabel(i), i.inactive ? "AI nelieto - kodā ir cits likums" : i.conflict ? "Nesakrīt ar jau apstiprinātu" : ""].filter(Boolean).join(" · ")}
      chv
      onClick={() => onOpen(i.id)}
    />
  );
  return (
    <div className={cx(s.root, t.flat)} data-ai-training="">
      <div className={s.titleRow}>
        <h1 className={s.lt}>AI apmācība</h1>
      </div>
      <div className={s.seg} role="tablist" aria-label="Zināšanas">
        {(["candidate", "approved", "rejected"] as const).map((id) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} className={cx(tab === id && s.on)} onClick={() => onTab(id)}>
            {{ candidate: "Gaida", approved: "Zina", rejected: "Neraksta" }[id]}
            {items ? ` ${count(id)}` : ""}
          </button>
        ))}
      </div>
      {loadError ? (
        <Grp>
          <Row tt="Neizdevās ielādēt" sb={loadError} />
        </Grp>
      ) : (
        <>
          <Gh>{TAB_TITLE[tab]}</Gh>
          <Grp>{!items ? <Row tt="Ielādē" /> : shown.length ? shown.map(row) : <Row tt={TAB_EMPTY[tab]} />}</Grp>
          {dropped.length ? (
            <>
              <Gh>Izmests - AI par to neko neuzzina</Gh>
              <Grp>{dropped.map(row)}</Grp>
            </>
          ) : null}
        </>
      )}
      <Grp>
        <Row
          tt="AI lieto iemācīto"
          val={paused ? "Nē" : "Jā"}
          end={paused ? "Ieslēgt" : "Apturēt"}
          onClick={onPause}
          disabled={!items || busy !== ""}
        />
        <Row
          tt={busy === "read" ? "Nolasa vecās atskaites" : "Nolasīt vecās atskaites"}
          sb="Ieteikumi nonāk pie «Gaida»"
          chv
          onClick={onReadOld}
          disabled={!items || busy !== ""}
        />
      </Grp>
    </div>
  );
}

export function KnowledgeSheet({
  item,
  busy,
  error,
  onClose,
  onClearError,
  onAct,
}: {
  item: KnowledgeRow;
  busy: boolean;
  error: string;
  onClose: () => void;
  onClearError: () => void;
  onAct: (a: Action, extra?: { claim?: string; reason?: string }) => void;
}) {
  const [mode, setModeRaw] = useState<"view" | "edit" | "reject">("view");
  const setMode = (m: typeof mode) => {
    onClearError();
    setModeRaw(m);
  };
  const [text, setText] = useState(item.claim);
  const [reason, setReason] = useState("");
  const order = item.fromOrders.at(-1);
  const area = (value: string, set: (v: string) => void, label: string, rows: number) => (
    <Grp>
      <textarea
        aria-label={label}
        placeholder={label}
        rows={rows}
        value={value}
        onChange={(e) => set(e.target.value)}
        style={{ display: "block", width: "100%", padding: "12px 16px", font: "inherit", color: "inherit", background: "transparent", border: 0, resize: "vertical" }}
      />
    </Grp>
  );
  return (
    <>
      <Nav title={item.aggregate} left={mode === "view" ? "Aizvērt" : "Atpakaļ"} onLeft={mode === "view" ? onClose : () => setMode("view")} />
      <div className={s.scroll}>
        {mode === "edit" ? area(text, setText, "Teikums", 5) : <div className={s.quote}>{item.claim}</div>}
        {mode === "reject" ? (
          <>
            <Gh>Kā ir pareizi (nav obligāti)</Gh>
            {area(reason, setReason, "Iemesls", 3)}
          </>
        ) : null}
        {mode === "view" ? (
          <>
            {item.before ? (
              <>
                <Gh>AI rakstīja</Gh>
                <div className={s.quote}>{item.before}</div>
              </>
            ) : null}
            {item.inactive || item.conflict ? (
              <Grp>
                <Row tt={item.inactive ? "AI to nelieto" : "Pārbaudi"} sb={item.inactive || item.conflict} />
              </Grp>
            ) : null}
            <Grp>
              <Row tt="Avots" val={originLabel(item)} />
              {order ? <Row tt="Atskaite" val="Atvērt" chv href={`/admin/orders/${encodeURIComponent(order)}`} newTab /> : null}
              <Row tt="Datums" val={dateLv(item.createdAt)} />
              {item.seenCount > 1 ? <Row tt="Atskaitēs" val={String(item.seenCount)} /> : null}
              {item.reviewedAt && !item.codeOwned && item.status !== "candidate" ? <Row tt="Izlemts" val={dateLv(item.reviewedAt)} /> : null}
              {item.rejectReason ? <Row tt="Iemesls" sb={item.rejectReason} /> : null}
            </Grp>
          </>
        ) : null}
        {error ? (
          <div role="alert">
            <Grp>
              <Row tt={error} />
            </Grp>
          </div>
        ) : null}
      </div>
      {item.codeOwned ? null : (
        <div className={s.footer}>
          {mode === "edit" ? (
            <Btn disabled={busy || !text.trim()} onClick={() => onAct(item.status === "candidate" ? "approve" : "edit", { claim: text.trim() })}>
              {item.status === "candidate" ? "Saglabāt un apstiprināt" : "Saglabāt"}
            </Btn>
          ) : mode === "reject" ? (
            <>
              <Btn disabled={busy} onClick={() => onAct("reject", { reason: reason.trim() })}>
                Nav taisnība - lai AI to neraksta
              </Btn>
              <Btn sec disabled={busy} onClick={() => onAct("delete")}>
                Vienkārši nevajag
              </Btn>
            </>
          ) : item.status === "candidate" ? (
            <>
              <Btn disabled={busy} onClick={() => onAct("approve")}>
                Apstiprināt
              </Btn>
              <Btn sec disabled={busy} onClick={() => setMode("edit")}>
                Labot
              </Btn>
              <Btn sec disabled={busy} onClick={() => setMode("reject")}>
                Noraidīt
              </Btn>
            </>
          ) : (
            <>
              <Btn disabled={busy} onClick={() => onAct("restore")}>
                Atsaukt
              </Btn>
              {item.status === "approved" ? (
                <Btn sec disabled={busy} onClick={() => setMode("edit")}>
                  Labot
                </Btn>
              ) : null}
            </>
          )}
        </div>
      )}
    </>
  );
}

const DONE_LV: Record<Action, string> = {
  approve: "Apstiprināts",
  reject: "AI to vairs neraksta",
  delete: "Izmests",
  restore: "Atsaukts - atkal pie «Gaida»",
  edit: "Saglabāts",
};

export function AdminAuditKnowledgePanelV2() {
  const [items, setItems] = useState<KnowledgeRow[] | null>(null);
  const [paused, setPaused] = useState(false);
  const [tab, setTab] = useState<Tab>("candidate");
  const [openId, setOpenId] = useState<string | null>(null);
  const [busy, setBusy] = useState("");
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");

  const load = useCallback(async () => {
    try {
      const [live, gone] = await Promise.all([post("list", { status: "all" }), post("list", { status: "deleted" })]);
      setItems([...((live.items as KnowledgeRow[]) ?? []), ...((gone.items as KnowledgeRow[]) ?? [])]);
      setPaused(live.paused === true);
      setLoadError("");
    } catch (e) {
      setLoadError(adminErrorLv(e, "Mēģini vēlreiz."));
    }
  }, []);
  useEffect(() => void load(), [load]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  const run = async (key: string, fn: () => Promise<string>) => {
    setBusy(key);
    setError("");
    try {
      const done = await fn();
      setOpenId(null);
      setToast(done);
      await load();
    } catch (e) {
      const msg = adminErrorLv(e, "Neizdevās. Mēģini vēlreiz.");
      setError(msg);
      if (!openId) setToast(msg);
    } finally {
      setBusy("");
    }
  };

  const open = useMemo(() => items?.find((i) => i.id === openId) ?? null, [items, openId]);
  const close = useCallback(() => {
    setOpenId(null);
    setError("");
  }, []);

  return (
    <>
      <KnowledgeHome
        items={items}
        tab={tab}
        paused={paused}
        busy={busy}
        loadError={loadError}
        onTab={setTab}
        onOpen={(id) => {
          setError("");
          setOpenId(id);
        }}
        onPause={() =>
          void run("pause", async () => {
            await post("pause", { paused: !paused });
            return paused ? "AI atkal lieto iemācīto" : "AI iemācīto vairs nelieto";
          })
        }
        onReadOld={() =>
          void run("read", async () => {
            const r = await post("backfill");
            setTab("candidate");
            if (Number(r.scanned) === 0 && Number(r.remaining) > 0) return "Vispirms izskati tos, kas gaida";
            return Number(r.remaining) > 0 ? "Nolasīta daļa. Izskati un nospied vēlreiz" : "Vecās atskaites nolasītas";
          })
        }
      />
      {open ? (
        <SheetLayer onClose={close} locked={busy !== ""} label="Zināšana">
          <KnowledgeSheet
            key={open.id}
            item={open}
            busy={busy !== ""}
            error={error}
            onClose={close}
            onClearError={() => setError("")}
            onAct={(a, extra) => void run(a, async () => (await post(a, { id: open.id, ...extra }), DONE_LV[a]))}
          />
        </SheetLayer>
      ) : null}
      {toast ? <Toast text={toast} /> : null}
    </>
  );
}
