"use client";

/** IRISS saraksta rinda ar foto: telefonā nosaukums un divas rindiņas, datorā tie paši dati kolonnās. Darbības zem «···». */

import Link from "next/link";
import { useState, type CSSProperties, type ReactNode } from "react";
import { Dot, Grp, Icon, Row, cx, iosStyles as s, type IosTone } from "@/components/admin/ios/ui";
import r from "./photo-row.module.css";

export { r as photoRowStyles };

export type PhotoRowLine = { text: string; dot?: IosTone };

export function Line({ text, dot }: PhotoRowLine) {
  return (
    <span className={r.line}>
      {dot ? <Dot tone={dot} /> : null}
      <span>{text}</span>
    </span>
  );
}

/** Datora kolonna divās rindiņās: vērtība un zem tās pelēks papildinājums. */
export function Two({ top, sub, dot }: { top: string; sub?: string; dot?: IosTone }) {
  return (
    <span className={r.two}>
      <Line text={top} dot={dot} />
      {sub ? <span className={r.one}>{sub}</span> : null}
    </span>
  );
}

/** `cols` / `side` - datora kolonnu platumi (grid-template-columns); tie paši visām rindām. */
export function PhotoRows({ cols, side, children }: { cols: string; side: string; children: ReactNode }) {
  return (
    <ul className={cx(s.grp, s.orders)} style={{ "--cols": cols, "--side": side } as CSSProperties}>
      {children}
    </ul>
  );
}

export function PhotoRow({
  id,
  href,
  photo,
  title,
  sub,
  lines,
  cells,
  side,
  onMenu,
  menuOnDesktop = true,
  titleOneLine = false,
}: {
  id: string;
  href: string;
  photo: ReactNode;
  title: string;
  /** Datorā zem nosaukuma. */
  sub?: string;
  /** Telefona rindiņas zem nosaukuma. */
  lines: readonly PhotoRowLine[];
  /** Datora kolonnas aiz nosaukuma. */
  cells: readonly ReactNode[];
  /** Datora pogas ārpus rindas saites. */
  side?: ReactNode;
  onMenu: () => void;
  menuOnDesktop?: boolean;
  /** Telefonā nosaukums vienā rindiņā (citādi līdz divām). */
  titleOneLine?: boolean;
}) {
  return (
    <li
      className={r.item}
      data-photo-row={id}
      onContextMenu={(e) => {
        e.preventDefault();
        onMenu();
      }}
    >
      {/* Bez priekšielādes, kā pasūtījumu rindā: ar to produkcijas būvē pirmais klikšķis mēdza nenostrādāt. */}
      <Link href={href} prefetch={false} className={cx("admin-nav-link", r.open)}>
        <span className={r.photo}>{photo}</span>
        <span className={r.text}>
          <span>
            <span className={cx(r.title, titleOneLine && r.titleOne)}>{title}</span>
            <span className={r.phone}>
              {lines.filter((x) => x.text).map((x) => (
                <Line key={x.text} {...x} />
              ))}
            </span>
            {sub ? (
              <span className={r.wide}>
                <Line text={sub} />
              </span>
            ) : null}
          </span>
          {cells.map((c, i) => (
            <span key={i} className={r.cell}>
              {c}
            </span>
          ))}
        </span>
      </Link>
      {side ? <div className={r.side}>{side}</div> : null}
      <button type="button" className={cx(s.orderMore, !menuOnDesktop && r.menuPhone)} aria-label={`Darbības: ${title}`} aria-haspopup="dialog" onClick={onMenu}>
        <Icon name="more" />
      </button>
    </li>
  );
}

function useCopied(text: string) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      /* pārlūks neatļauj - nekas */
    }
  }
  return { copied, copy };
}

/** VIN datora kolonnā: pieskāriens kopē pilnu VIN. */
export function CopyVin({ vin }: { vin: string }) {
  const { copied, copy } = useCopied(vin);
  if (!vin) return <span />;
  return (
    <button type="button" className={r.copy} onClick={() => void copy()} aria-label={`${vin} - kopēt VIN`}>
      <span className={r.one}>{vin}</span>
      <Icon name={copied ? "check" : "copy"} size={16} />
    </button>
  );
}

/** Tas pats darbību lapā. */
export function CopyVinRow({ vin }: { vin: string }) {
  const { copied, copy } = useCopied(vin);
  if (!vin) return null;
  return <Row tt="VIN" sb={vin} val={copied ? "Nokopēts" : "Kopēt"} onClick={() => void copy()} data="vin" />;
}

/** Paziņojums virs apakšējās izvēlnes. */
export function Notice({ text, onClose, error }: { text: string; onClose: () => void; error?: boolean }) {
  return (
    <div className={cx("ios-t", s.undo)} role={error ? "alert" : "status"}>
      <span>{text}</span>
      <button type="button" onClick={onClose}>
        Aizvērt
      </button>
    </div>
  );
}

/** Vērtību rindas (tukšās izlaiž). */
export function Facts({ rows }: { rows: readonly (readonly [string, string])[] }) {
  const shown = rows.filter(([, v]) => v);
  return shown.length ? (
    <Grp>
      {shown.map(([k, v]) => (
        <Row key={k} tt={k} val={v} />
      ))}
    </Grp>
  ) : null;
}
