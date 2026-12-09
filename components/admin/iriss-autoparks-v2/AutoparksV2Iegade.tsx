"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { V2_VAT_MODE_LV, type V2VatMode } from "@/lib/iriss-autoparks-v2";
import {
  fmtDateLv,
  fmtDayMonth,
  fmtEur,
  rekiniLv,
} from "@/lib/iriss-autoparks-v2-format";
import type { V2IegadeView } from "@/lib/iriss-autoparks-v2-iegade";
import { groupIegadeFiles, IEGADE_DOC_GROUP_LV, IEGADE_DOC_TYPE_OPTIONS, type V2IegadeFile } from "@/lib/iriss-autoparks-v2-iegade-files";
import { CABINET_DOC_TYPE_LABEL, type CabinetDocType } from "@/lib/iriss-logistics-cabinet";
import type { CabinetPaneProps } from "./AutoparksV2Cabinet";
import { ap2PatchJson } from "./ap2-save";
import { clientFetchWithTimeout } from "@/lib/client-fetch-timeout";
import { DocThumb } from "./DocThumb";
import { FileModal, LinkIcon, PdfIcon } from "./FileModal";

function PlusIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <path d="M8 3v10M3 8h10" />
    </svg>
  );
}

function PencilIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M11 2l3 3-8 8-3.5.5.5-3.5z" />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M3 4h10M6 4V3a1 1 0 011-1h2a1 1 0 011 1v1M4.5 4l.6 9a1 1 0 001 .9h3.8a1 1 0 001-.9l.6-9" />
    </svg>
  );
}

function WarnIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M8 1.5l7 12.2H1z" />
      <path d="M8 6v3.2M8 11.3h.01" />
    </svg>
  );
}

type Key =
  | "auction"
  | "auctionNo"
  | "purchaseDate"
  | "vatMode"
  | "purchasePriceEur"
  | "transportEur";

/** Izmaksu bloks (Pašizmaksa) - izslēgts līdz atsevišķai izmaksu sadaļai (Nils 27.10). */
const SHOW_COSTS = false;

export const CSDD_DOC_BADGE_SRC = "/brand/csdd-logo.png";
export const CSDD_DOC_BADGE_TITLE = "Paredzēts CSDD darbībām";

/** Oriģinālais CSDD logo pie Car Invoice nosaukuma (Nils 27.10, t341u). */
export function AutoparksV2CsddDocBadge() {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img className="ap2-csdd-badge" src={CSDD_DOC_BADGE_SRC} alt="CSDD" title={CSDD_DOC_BADGE_TITLE} />
  );
}

/**
 * «Iepirkuma cena» Iegādē: tikai ar summu tiesību (ap_summas); bez tās šūnas nav vispār
 * (serveris tāpat atdod null un PATCH ir 403).
 */
export function iegadePurchasePriceCell(view: Pick<V2IegadeView, "canSums" | "purchasePriceEur">): { shown: string; raw: string } | null {
  if (!view.canSums) return null;
  if (view.purchasePriceEur == null) return { shown: "", raw: "" };
  return { shown: fmtEur(view.purchasePriceEur), raw: String(view.purchasePriceEur) };
}

/** Iegādes failu režģis/saraksts - prezentācija, lai var testēt CSDD nozīmi. */
export function AutoparksV2IegadeFiles({
  files,
  busy,
  onOpen,
  onEdit,
  onDelete,
  urlFor,
}: {
  files: readonly V2IegadeFile[];
  busy?: boolean;
  onOpen: (index: number) => void;
  onEdit?: (file: V2IegadeFile) => void;
  onDelete?: (file: V2IegadeFile) => void;
  /** Ar adresi - pirmās lapas priekšskats (Nils 27.10); bez tās - PDF ikona. */
  urlFor?: (f: V2IegadeFile) => string;
}) {
  // Nils 27.10: dokumenti grupās (Pirkums, Transports, CSDD un serviss, Citi) ar priekšskatu.
  return (
    <div className="ap2-docgroups">
      {groupIegadeFiles(files).map((g) => (
        <section key={g.group} className="ap2-docgroup" aria-label={IEGADE_DOC_GROUP_LV[g.group]}>
          <h4>
            {IEGADE_DOC_GROUP_LV[g.group]} <span>· {g.files.length}</span>
          </h4>
          <div className="ap2-files">
            {g.files.map(({ file: f, index: i }) => (
        <div key={f.id} className="ap2-fl">
          <button type="button" className="ap2-fl-open" onClick={() => onOpen(i)}>
            <span className="pv">
              {urlFor ? <DocThumb url={urlFor(f)} contentType={f.contentType} title={f.title} /> : null}
              <span className="ap2-tag">{f.tag}</span>
              {f.link ? (
                <span className="ap2-lnk">
                  <LinkIcon />
                </span>
              ) : null}
              {urlFor ? null : <PdfIcon />}
            </span>
            <span className="m">
              <span className="ap2-fl-title">
                <b>{f.title}</b>
                {f.csddBadge ? <AutoparksV2CsddDocBadge /> : null}
              </span>
              <span className="ap2-fl-date">{fmtDayMonth(f.date)}</span>
            </span>
          </button>
          {f.editable ? (
            <span className="ap2-fl-actions">
              <button
                type="button"
                title="Pārdēvēt / mainīt tipu"
                disabled={busy}
                onClick={(e) => {
                  e.stopPropagation();
                  onEdit?.(f);
                }}
              >
                <PencilIcon />
              </button>
              <button
                type="button"
                className="danger"
                title="Dzēst"
                disabled={busy}
                onClick={(e) => {
                  e.stopPropagation();
                  onDelete?.(f);
                }}
              >
                <TrashIcon />
              </button>
            </span>
          ) : null}
        </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

/** Iegādes dokumenti (D2, D3). Ar roku pievienotiem dokumentiem - augšupielāde/pārdēvēšana/dzēšana ar Dropbox /STOCK sinhronizāciju (J30 F1). */
export function AutoparksV2Iegade({ carId }: CabinetPaneProps) {
  const [view, setView] = useState<V2IegadeView | null>(null);
  const [editing, setEditing] = useState<Key | null>(null);
  const [costOpen, setCostOpen] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState<(() => void) | null>(null);
  const [busy, setBusy] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<V2IegadeFile | null>(null);
  const [editTarget, setEditTarget] = useState<V2IegadeFile | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editType, setEditType] = useState<CabinetDocType>("other");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const api = `/api/admin/iriss-autoparks-v2/iegade/${encodeURIComponent(carId)}`;

  useEffect(() => {
    let live = true;
    void clientFetchWithTimeout(api).then(async (fetched) => {
      if (!live) return;
      if (!fetched.ok) {
        setError("Neizdevās ielādēt");
        return;
      }
      const r = fetched.response;
      const d = (await r.json().catch(() => null)) as { iegade?: V2IegadeView } | null;
      if (r.ok && d?.iegade) setView(d.iegade);
      else setError("Neizdevās ielādēt");
    });
    return () => {
      live = false;
    };
  }, [api]);

  async function applyResult(res: Response | null) {
    const d = (await res?.json().catch(() => null)) as { iegade?: V2IegadeView } | null;
    if (res?.ok && d?.iegade) {
      setView(d.iegade);
      setError("");
    } else {
      setError("Neizdevās saglabāt");
    }
  }

  async function uploadFile(file: File) {
    setBusy(true);
    const form = new FormData();
    form.append("file", file);
    const uploaded = await clientFetchWithTimeout(`${api}/faili`, { method: "POST", body: form });
    await applyResult(uploaded.ok ? uploaded.response : null);
    setBusy(false);
  }

  function openEdit(f: V2IegadeFile) {
    setEditTitle(f.title);
    setEditType(f.type || "other");
    setEditTarget(f);
  }

  async function confirmEdit() {
    const f = editTarget;
    if (!f) return;
    const title = editTitle.trim();
    const type = f.type && editType !== f.type ? editType : "";
    if (!title) return;
    setEditTarget(null);
    setBusy(true);
    const patched = await clientFetchWithTimeout(`${api}/faili/${encodeURIComponent(f.id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, ...(type ? { type } : {}) }),
    });
    await applyResult(patched.ok ? patched.response : null);
    setBusy(false);
  }

  async function confirmDelete() {
    const f = deleteTarget;
    if (!f) return;
    setDeleteTarget(null);
    setBusy(true);
    const deleted = await clientFetchWithTimeout(`${api}/faili/${encodeURIComponent(f.id)}`, { method: "DELETE" });
    await applyResult(deleted.ok ? deleted.response : null);
    setBusy(false);
  }

  async function save(key: Key, value: string) {
    setEditing(null);
    setError("");
    setRetry(null);
    const r = await ap2PatchJson<{ iegade?: V2IegadeView }>(api, { [key]: value });
    if (r.ok && r.data?.iegade) setView(r.data.iegade);
    else {
      setError(value.trim() ? `Neizdevās saglabāt «${value.trim()}»` : "Neizdevās saglabāt");
      setRetry(() => () => void save(key, value));
    }
  }

  const urlFor = useCallback(
    (f: { id: string }) => `${api}/faili/${encodeURIComponent(f.id)}`,
    [api],
  );
  if (!view) return error ? <p className="ap2-err">{error}</p> : null;

  const cell = (
    key: Key,
    label: string,
    shown: string,
    raw: string,
    type: "text" | "date" = "text",
  ) => (
    <div className="ap2-kvc">
      <span>{label}</span>
      {editing === key ? (
        <input
          type={type}
          defaultValue={raw}
          autoFocus
          onBlur={(e) => void save(key, e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") (e.target as HTMLInputElement).blur();
            if (e.key === "Escape") setEditing(null);
          }}
        />
      ) : (
        <button
          type="button"
          className={shown ? "" : "add"}
          onClick={() => setEditing(key)}
        >
          {shown || "+ Pievienot"}
        </button>
      )}
    </div>
  );

  const vatCell = (
    <div className="ap2-kvc">
      <span>PVN režīms</span>
      {editing === "vatMode" ? (
        <select
          autoFocus
          defaultValue={view.vatMode}
          onChange={(e) => void save("vatMode", e.target.value)}
          onBlur={() => setEditing(null)}
        >
          <option value="">-</option>
          {(["margin", "gross", "net"] as V2VatMode[]).map((m) => (
            <option key={m} value={m}>
              {V2_VAT_MODE_LV[m]}
            </option>
          ))}
        </select>
      ) : (
        <button
          type="button"
          className={view.vatLabel ? "" : "add"}
          onClick={() => setEditing("vatMode")}
        >
          {view.vatLabel || "+ Pievienot"}
        </button>
      )}
    </div>
  );

  // Nils 27.10: pašizmaksa, iepirkuma cena un transports pagaidām netiek rādīti (vēlāk atsevišķa izmaksu sadaļa).
  const c = SHOW_COSTS ? view.cost : null;
  return (
    <div className="ap2-pane wide">
      <div className="ap2-kvwrap">
        <div className={`ap2-kv ${c ? "with-cost" : ""}`}>
          {cell("auction", "Izsole", view.auction, view.auction)}
          {cell("auctionNo", "Izsoles nr.", view.auctionNo, view.auctionNo)}
          {cell(
            "purchaseDate",
            "Pirkuma datums",
            fmtDateLv(view.purchaseDate),
            view.purchaseDate,
            "date",
          )}
          {vatCell}
          {/* IRISS 18.11 (Nils 30.10 «pirkuma cena Dokumentos»): tikai ar summu tiesību (ap_summas); pašizmaksas bloks paliek izslēgts. */}
          {(() => {
            const price = iegadePurchasePriceCell(view);
            return price ? cell("purchasePriceEur", "Iepirkuma cena", price.shown, price.raw) : null;
          })()}
          {c ? (
            <button
              type="button"
              className="ap2-kvc ap2-cost"
              onClick={() => setCostOpen((o) => !o)}
              aria-expanded={costOpen}
            >
              <span>
                Pašizmaksa <em>▾</em>
              </span>
              <b>{fmtEur(c.totalEur)}</b>
            </button>
          ) : null}
        </div>

        {c && costOpen ? (
          <>
            <div className="ap2-popdim" onClick={() => setCostOpen(false)} />
            <div className="ap2-pop" role="dialog" aria-label="Pašizmaksa">
              <div className="ap2-grab" />
              <div className="pr">
                <span>Iepirkuma cena</span>
                {editing === "purchasePriceEur" ? (
                  <input
                    inputMode="decimal"
                    autoFocus
                    defaultValue={view.purchasePriceEur ?? ""}
                    onBlur={(e) =>
                      void save("purchasePriceEur", e.target.value)
                    }
                    onKeyDown={(e) =>
                      e.key === "Enter" && (e.target as HTMLInputElement).blur()
                    }
                  />
                ) : (
                  <button
                    type="button"
                    className={view.purchasePriceEur == null ? "add" : ""}
                    onClick={() => setEditing("purchasePriceEur")}
                  >
                    {view.purchasePriceEur == null
                      ? "+ Pievienot"
                      : fmtEur(view.purchasePriceEur)}
                  </button>
                )}
              </div>
              <div className="pr">
                <span>Transports</span>
                {editing === "transportEur" ? (
                  <input
                    inputMode="decimal"
                    autoFocus
                    defaultValue={view.transportEur ?? ""}
                    onBlur={(e) => void save("transportEur", e.target.value)}
                    onKeyDown={(e) =>
                      e.key === "Enter" && (e.target as HTMLInputElement).blur()
                    }
                  />
                ) : (
                  <button
                    type="button"
                    className={view.transportEur == null ? "add" : ""}
                    onClick={() => setEditing("transportEur")}
                  >
                    {view.transportEur == null
                      ? "+ Pievienot"
                      : fmtEur(view.transportEur)}
                  </button>
                )}
              </div>
              <div className="pr">
                <span>
                  Servisa rēķini
                  {c.service.count > 0 ? (
                    <small>
                      {rekiniLv(c.service.count)}
                      {c.service.withoutAmount > 0
                        ? ` · ${c.service.withoutAmount} bez summas`
                        : ""}
                    </small>
                  ) : null}
                </span>
                <b>{fmtEur(c.service.sumEur)}</b>
              </div>
              <div className="pr">
                <span>Citi izdevumi</span>
                <b>{fmtEur(c.otherEur)}</b>
              </div>
              <div className="pr tot">
                <span>Pašizmaksa</span>
                <b>{fmtEur(c.totalEur)}</b>
              </div>
            </div>
          </>
        ) : null}
      </div>

      <div className="ap2-files-head">
        <h3>Dokumenti</h3>
        <button
          type="button"
          className="ap2-add-doc"
          disabled={busy}
          onClick={() => fileInputRef.current?.click()}
        >
          <PlusIcon />
          Pievienot dokumentu
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="application/pdf"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void uploadFile(file);
          }}
        />
      </div>
      {view.missingAuto1Docs.length > 0 ? (
        <div className="ap2-warn">
          <WarnIcon />
          Trūkst dokumenta: {view.missingAuto1Docs.join(", ")} (Auto1 auto)
        </div>
      ) : null}

      <AutoparksV2IegadeFiles
        files={view.files}
        busy={busy}
        onOpen={setOpen}
        onEdit={openEdit}
        onDelete={setDeleteTarget}
        urlFor={urlFor}
      />
      {error ? (
        <p className="ap2-err" role="alert">
          {error}
          {retry ? (
            <>
              {" "}
              <button type="button" className="ap2-retry" onClick={() => { const r = retry; setRetry(null); r(); }}>
                Mēģināt vēlreiz
              </button>
            </>
          ) : null}
        </p>
      ) : null}
      {open != null ? (
        <FileModal
          files={view.files}
          index={open}
          urlFor={urlFor}
          onIndex={setOpen}
          onClose={() => setOpen(null)}
        />
      ) : null}
      {deleteTarget ? (
        <div className="ap2-modal" role="presentation" onClick={() => setDeleteTarget(null)}>
          <div className="ap2-del" role="dialog" aria-label="Dzēst dokumentu" onClick={(e) => e.stopPropagation()}>
            <b>Dzēst &quot;{deleteTarget.title}&quot;?</b>
            Dokuments tiks izdzēsts arī no Dropbox STOCK mapes. Šo darbību nevar atsaukt.
            <div className="row">
              <button type="button" className="cancel" onClick={() => setDeleteTarget(null)}>
                Atcelt
              </button>
              <button type="button" className="confirm" onClick={() => void confirmDelete()}>
                Dzēst
              </button>
            </div>
          </div>
        </div>
      ) : null}
      {editTarget ? (
        <div className="ap2-modal" role="presentation" onClick={() => setEditTarget(null)}>
          <div className="ap2-edit" role="dialog" aria-label="Pārdēvēt dokumentu" onClick={(e) => e.stopPropagation()}>
            <b>Dokuments</b>
            <label>
              Nosaukums
              <input
                type="text"
                value={editTitle}
                autoFocus
                onChange={(e) => setEditTitle(e.target.value)}
              />
            </label>
            {editTarget.type ? (
              <label>
                Tips
                <select value={editType} onChange={(e) => setEditType(e.target.value as CabinetDocType)}>
                  {IEGADE_DOC_TYPE_OPTIONS.map((t) => (
                    <option key={t} value={t}>
                      {CABINET_DOC_TYPE_LABEL[t]}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            <div className="row">
              <button type="button" className="cancel" onClick={() => setEditTarget(null)}>
                Atcelt
              </button>
              <button type="button" className="confirm" disabled={!editTitle.trim()} onClick={() => void confirmEdit()}>
                Saglabāt
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
