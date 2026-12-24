"use client";

/** IRISS pasūtījuma pārskats (makets 23.12.2026): galva, kartītes ar vērtībām, rindas. Bez sava stāvokļa. */

import { Phone } from "lucide-react";
import type { ReactNode } from "react";
import { Dot, cx, iosStyles as s } from "@/components/admin/ios/ui";
import type { IrissOrderTile } from "@/lib/iriss-order-tiles";
import type { IrissOrderSaveStatus } from "@/lib/iriss-order-save-status";
import o from "./order.module.css";

export function WhatsAppGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className ?? "h-4 w-4 fill-current"} aria-hidden>
      <path d="M12.04 2C6.55 2 2.1 6.45 2.1 11.94c0 1.93.55 3.81 1.59 5.43L2 22l4.8-1.61a9.9 9.9 0 0 0 5.24 1.5h.01c5.49 0 9.95-4.45 9.95-9.95A9.96 9.96 0 0 0 12.04 2Zm0 18.1h-.01a8.1 8.1 0 0 1-4.13-1.13l-.3-.18-2.85.95.95-2.78-.19-.29a8.1 8.1 0 0 1-1.25-4.33c0-4.49 3.65-8.14 8.14-8.14a8.1 8.1 0 0 1 5.76 2.38 8.08 8.08 0 0 1 2.38 5.76c0 4.48-3.65 8.13-8.14 8.13Zm4.46-6.06c-.24-.12-1.43-.7-1.65-.78-.22-.08-.38-.12-.54.12-.16.24-.62.78-.76.94-.14.16-.28.18-.52.06-.24-.12-1.02-.38-1.95-1.22a7.34 7.34 0 0 1-1.35-1.67c-.14-.24-.01-.37.11-.49.11-.11.24-.28.36-.42.12-.14.16-.24.24-.4.08-.16.04-.3-.02-.42-.06-.12-.54-1.3-.74-1.78-.2-.47-.4-.4-.54-.41h-.46c-.16 0-.42.06-.64.3-.22.24-.84.82-.84 2s.86 2.32.98 2.48c.12.16 1.69 2.58 4.1 3.62.57.25 1.02.4 1.37.51.58.18 1.11.15 1.53.09.47-.07 1.43-.58 1.63-1.13.2-.56.2-1.04.14-1.13-.06-.1-.22-.16-.46-.28Z" />
    </svg>
  );
}

export function OrderHead({ title, sub, canCall, onCall, onWhatsapp }: { title: string; sub: string; canCall: boolean; onCall: () => void; onWhatsapp: () => void }) {
  return (
    <div className={s.head}>
      <div className={s.headMain}>
        <h1 className={cx(s.lt, o.title, title.length > 18 && o.titleLong)}>{title}</h1>
        {sub ? <p className={s.ltSub}>{sub}</p> : null}
      </div>
      <div className={o.ct}>
        <button type="button" className={o.round} disabled={!canCall} onClick={onCall} aria-label="Zvanīt">
          <Phone size={20} aria-hidden />
        </button>
        <button type="button" className={o.round} disabled={!canCall} onClick={onWhatsapp} aria-label="WhatsApp">
          <WhatsAppGlyph className="h-5 w-5 fill-current" />
        </button>
      </div>
    </div>
  );
}

/** Īsais stāvoklis augšā. Kļūda un «nav interneta» - atsevišķā rindā ar pilnu tekstu (`SaveAlert`). */
export function SaveState({ status, onSave }: { status: IrissOrderSaveStatus; onSave: () => void }) {
  if (status.kind === "saved" || status.kind === "saving") {
    return (
      <span role="status" data-save-kind={status.kind}>
        {status.label.replace(/ \d.*$/, "")}
        <span className={o.time}>{status.label.match(/ \d.*$/)?.[0]}</span>
      </span>
    );
  }
  return (
    <button type="button" className={o.status} data-save-kind={status.kind} onClick={onSave}>
      Saglabāt
    </button>
  );
}

export function SaveAlert({ status, onSave }: { status: IrissOrderSaveStatus; onSave: () => void }) {
  if (status.kind !== "error" && status.kind !== "offline") return null;
  return (
    <Alert text={status.kind === "error" ? "Nav saglabāts" : status.label} tone="err">
      <button type="button" onClick={onSave}>
        Mēģināt vēlreiz
      </button>
    </Alert>
  );
}

/** Ziņa vai jautājums lapas augšā: punkts, teksts, darbības. */
export function Alert({ text, tone, children }: { text: ReactNode; tone?: "err" | "warn"; children?: ReactNode }) {
  return (
    <div className={o.alert} role={tone === "err" ? "alert" : "status"}>
      <span>
        {tone ? (
          <span style={{ display: "inline-flex", verticalAlign: "1px" }}>
            <Dot tone={tone} />
          </span>
        ) : null}
        {text}
      </span>
      {children}
    </div>
  );
}

function Tile({ tile, on, onOpen }: { tile: IrissOrderTile; on: boolean; onOpen: (tile: IrissOrderTile) => void }) {
  const lost = tile.missing.length > 0;
  return (
    <button type="button" className={cx(o.tile, tile.wide && o.wide, on && o.tileOn)} data-tile={tile.id} data-open={tile.section} aria-pressed={on || undefined} onClick={() => onOpen(tile)}>
      <span className={o.tl}>{tile.label}</span>
      {tile.main ? <span className={o.tv}>{tile.main}</span> : lost ? <span className={cx(o.tv, o.miss)}>Trūkst</span> : <span className={cx(o.tv, o.none)}>{tile.none}</span>}
      {tile.main && lost ? <span className={cx(o.ts, o.miss)}>Trūkst: {tile.missing.join(", ")}</span> : null}
      {tile.sub ? <span className={o.ts}>{tile.sub}</span> : null}
    </button>
  );
}

export function Tiles({ tiles, active, onOpen, label }: { tiles: readonly IrissOrderTile[]; active: string | null; onOpen: (tile: IrissOrderTile) => void; label: string }) {
  return (
    <div className={o.tiles} role="group" aria-label={label}>
      {tiles.map((t) => (
        <Tile key={t.id} tile={t} on={t.id === active} onOpen={onOpen} />
      ))}
    </div>
  );
}

