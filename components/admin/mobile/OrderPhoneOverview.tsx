"use client";

/** Pasūtījuma lapas sākums telefonā: tikai rindas. Katra rinda atver savu apakšlapu (components/admin/ios/subpages). */

import { useState, type ReactNode } from "react";
import { Gh, Grp, LargeTitle, Row, Sheet, TopRow, IconBtn, iosStyles as s, type IosTone } from "@/components/admin/ios/ui";
import { IOS_OVERVIEW, IosSub, useIosSubpages } from "@/components/admin/ios/subpages";
import type { CompactWarning } from "@/components/admin/AdminProvinAlertBanners";
import { AUDIT_RESULT_COLORS, type AuditResultColor } from "@/lib/admin-audit-result-color";
import { postAuditResultColor } from "@/lib/admin-audit-result-color-client";
import { useAdminAuditDeadlineTick } from "@/components/admin/AdminAuditDeadlineTickProvider";
import { auditDeadlineMs } from "@/lib/admin-audit-deadline";
import { adminMobileAuditFilterLabel, formatAdminMobileDeadlineTag } from "@/lib/admin-mobile-ds";
import { phoneDeadlineText, phoneShortDate } from "@/lib/admin-orders-row-view";
import { ORDER_SUB_TITLE, type OrderSourceRow } from "@/lib/admin-order-phone-overview";

export type OrderPhoneItem = { sub: string; title: string; sb?: string; val?: ReactNode; dot?: IosTone; hidden?: boolean };

/** Termiņš: atlikušais laiks (vai atmaksas statuss) un līdz kuram brīdim. */
export function OrderDeadlineRow({ createdUnix, windowMs, urgentDeadlineIso, inactiveLabel }: { createdUnix: number; windowMs: number; urgentDeadlineIso?: string; inactiveLabel?: string }) {
  const now = useAdminAuditDeadlineTick();
  if (inactiveLabel) return <Row tt="Termiņš" val={inactiveLabel} />;
  const urgent = urgentDeadlineIso ? Date.parse(urgentDeadlineIso) : NaN;
  const [start, win] = Number.isFinite(urgent) ? [Math.floor(urgent / 1000), 0] : [createdUnix, windowMs];
  const tag = formatAdminMobileDeadlineTag(start, { windowMs: win, nowMs: now });
  return (
    <Row
      dot={tag.tone === "overdue" ? "err" : tag.tone === "urgent" ? "warn" : undefined}
      tt="Termiņš"
      sb={`${Number.isFinite(urgent) ? "Steidzami, līdz" : "Līdz"} ${phoneShortDate(Math.floor(auditDeadlineMs(start, win) / 1000), null)}`}
      val={phoneDeadlineText(tag)}
      data="termins"
    />
  );
}

/** Rezultāta rinda ar izvēli lapā no apakšas (Labi / Jāpēta / Riski / Bez). */
export function OrderResultRow({ sessionId, color, onColor }: { sessionId: string; color: AuditResultColor | null; onColor: (c: AuditResultColor | null) => void }) {
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState(false);
  const pick = async (next: AuditResultColor | null) => {
    const prev = color;
    onColor(next);
    setErr(false);
    if (await postAuditResultColor(sessionId, next)) setOpen(false);
    else {
      onColor(prev);
      setErr(true);
    }
  };
  return (
    <>
      <Row tt="Rezultāts" val={color ? adminMobileAuditFilterLabel(color) : "Nav norādīts"} dot={color === "green" ? "ok" : color === "orange" ? "warn" : color === "red" ? "err" : undefined} chv onClick={() => setOpen(true)} data="rezultats" />
      <Sheet open={open} title="Rezultāts" onClose={() => setOpen(false)}>
        {err ? (
          <p className={s.sheetErr} role="alert">
            Neizdevās saglabāt. Mēģini vēlreiz.
          </p>
        ) : null}
        <Grp>
          {AUDIT_RESULT_COLORS.map((c) => (
            <Row key={c} dot={c === "green" ? "ok" : c === "orange" ? "warn" : "err"} tt={adminMobileAuditFilterLabel(c)} ck={color === c} onClick={() => void pick(c)} />
          ))}
          <Row dot="muted" tt="Nav norādīts" ck={!color} onClick={() => void pick(null)} />
        </Grp>
      </Sheet>
    </>
  );
}

/** Augša pārskatam un apakšlapām. «Atpakaļ» ved vienu soli atpakaļ, stāvoklis («Saglabāts») redzams visur. */
export function OrderPhoneHead({ title, sub, status, onMore, subTitles }: { title: string; sub?: string; status: ReactNode; onMore: () => void; subTitles?: Record<string, string> }) {
  const { active, parent, back } = useIosSubpages();
  const name = (id: string) => subTitles?.[id] ?? ORDER_SUB_TITLE[id] ?? "";
  if (active === null) {
    return (
      <>
        <TopRow back="Pasūtījumi" backHref="/admin/dashboard" status={status} end={<IconBtn icon="more" label="Vairāk" onClick={onMore} />} />
        <LargeTitle sub={sub}>{title}</LargeTitle>
      </>
    );
  }
  return (
    <>
      <TopRow back={parent ? name(parent) : title} onBack={back} status={status} />
      <div className={s.subHead}>
        <h1 data-ios-subtitle="">{name(active)}</h1>
      </div>
    </>
  );
}

export function OrderSubRows({ items, group }: { items: readonly OrderPhoneItem[]; group: string }) {
  const { open } = useIosSubpages();
  const shown = items.filter((i) => !i.hidden);
  if (!shown.length) return null;
  return (
    <div className={s.grp} data-ios-list={group}>
      {shown.map((i) => (
        <Row key={i.sub} dot={i.dot} tt={i.title} sb={i.sb} val={i.val} chv onClick={() => open(i.sub)} data={i.sub} />
      ))}
    </div>
  );
}

/** Vienas rindas ieraksts: ielasītam - pēdējais odometrs, citādi statusa vārds. */
const sourceItem = (r: OrderSourceRow): OrderPhoneItem => ({ sub: r.sub, title: r.label, val: r.tone === "ok" ? r.km || r.status : r.status || undefined, dot: r.tone });

/** «NOBRAUKUMA VĒSTURES KOMENTĀRS» -> «Nobraukuma vēstures komentārs». */
export const sentenceCase = (raw: string) => {
  const words = raw.split(" ").map((w) => (/^[A-ZĀČĒĢĪĶĻŅŠŪŽ]{4,}$/.test(w) ? w.toLocaleLowerCase("lv") : w));
  const out = words.join(" ");
  return out.charAt(0).toLocaleUpperCase("lv") + out.slice(1);
};

export function OrderPhoneOverview({
  top,
  warnings,
  sources,
  comments,
  summaries,
  order,
  dealer,
}: {
  top: ReactNode;
  warnings: readonly CompactWarning[];
  sources: { filled: readonly OrderSourceRow[]; empty: readonly OrderSourceRow[] };
  comments: { filled: number; total: number };
  summaries: readonly OrderPhoneItem[];
  order: readonly OrderPhoneItem[];
  dealer: boolean;
}) {
  const { open } = useIosSubpages();
  const total = sources.filled.length + sources.empty.length;
  return (
    <>
      <IosSub sub={IOS_OVERVIEW} data-order-overview="">
        <div className={s.grp} data-ios-list="top">
          {dealer ? <Row tt="Dīlera atskaite" sb="Sūtīšana, signāli, atmaksa" strong chv onClick={() => open("dileris")} data="dileris" /> : null}
          {top}
        </div>
        <Gh end={warnings.length || undefined}>Uzmanību</Gh>
        <div className={s.grp} data-ios-list="warnings">
          {warnings.slice(0, 3).map((w) => {
            const cut = w.label.indexOf(": ");
            return (
              <Row
                key={w.key}
                dot={w.severity === "red" ? "err" : "warn"}
                tt={<span className={s.clamp1}>{cut > 0 ? w.label.slice(cut + 2) : w.label}</span>}
                sb={cut > 0 ? w.label.slice(0, cut) : undefined}
                chv
                onClick={() => open("bridinajumi")}
                data="bridinajumi"
              />
            );
          })}
          {warnings.length === 0 || warnings.length > 3 ? <Row tt={warnings.length ? `Visi brīdinājumi (${warnings.length})` : "Brīdinājumu nav"} chv onClick={() => open("bridinajumi")} data="bridinajumi" /> : null}
        </div>
        <Gh end={`${sources.filled.length} no ${total}`}>Avoti</Gh>
        <div className={s.grp} data-ios-list="sources">
          {sources.filled.map((r) => {
            const i = sourceItem(r);
            return <Row key={i.sub} dot={i.dot} tt={i.title} val={i.val} label={[r.label, r.status, r.note].filter(Boolean).join(", ")} chv onClick={() => open(i.sub)} data={i.sub} />;
          })}
          {sources.empty.length ? <Row dot="muted" tt="Bez datiem" val={sources.empty.length} chv onClick={() => open("bez-datiem")} data="bez-datiem" /> : null}
          <Row tt="VIN SCAN" chv onClick={() => open("vinscan")} data="vinscan" />
          <Row tt="Laika josla" chv onClick={() => open("laika-josla")} data="laika-josla" />
        </div>
        <Gh>Teksti klientam</Gh>
        <div className={s.grp} data-ios-list="texts">
          <Row tt="Avotu komentāri" val={`${comments.filled} no ${comments.total}`} chv onClick={() => open("komentari")} data="komentari" />
          <Row tt="Kopsavilkumi" val={`${summaries.filter((i) => i.val === "Ir").length} no ${summaries.length}`} chv onClick={() => open("kopsavilkumi")} data="kopsavilkumi" />
        </div>
        <Gh>Pasūtījums</Gh>
        <OrderSubRows group="order" items={order} />
      </IosSub>
      <IosSub sub="kopsavilkumi">
        <OrderSubRows group="summaries" items={summaries} />
      </IosSub>
      <IosSub sub="bez-datiem">
        <OrderSubRows group="empty-sources" items={sources.empty.map((r) => ({ ...sourceItem(r), dot: undefined }))} />
      </IosSub>
    </>
  );
}

/** «Sūtīt»: viena poga, abas darbības ar skaidriem nosaukumiem. */
export function OrderSendSheet({ open, onClose, actions }: { open: boolean; onClose: () => void; actions: readonly { id: string; label: string; sub?: string; onClick: () => void; disabled?: boolean }[] }) {
  return (
    <Sheet open={open} title="Sūtīt" onClose={onClose}>
      <Grp>
        {actions.map((a, i) => (
          <Row
            key={a.id}
            tt={a.label}
            sb={a.sub}
            strong={i === 0}
            chv
            disabled={a.disabled}
            data={a.id}
            onClick={() => {
              onClose();
              a.onClick();
            }}
          />
        ))}
      </Grp>
    </Sheet>
  );
}

