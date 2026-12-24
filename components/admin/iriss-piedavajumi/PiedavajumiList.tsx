"use client";

import { irissErrorLv } from "@/lib/iriss-error-lv";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { AdminCollapsedMenuButton } from "@/components/admin/AdminCollapsedMenuButton";
import { Btn, FilterChips, Gh, Grp, IconBtn, LargeTitle, Page, Row, SearchBox, Segments, Sheet, StateBox, cx, iosStyles as ios } from "@/components/admin/ios/ui";
import l from "@/components/admin/iriss-order/list.module.css";
import { CopyVin, CopyVinRow, Facts, Notice, PhotoRow, PhotoRows, Two, photoRowStyles as r } from "@/components/admin/iriss-ui/PhotoRow";
import { CarPlaceholder } from "@/components/admin/iriss-autoparks-v2/ui";
import { deleteIrissPdRequest, usePdCopyLink, usePdRebase } from "@/components/admin/iriss-piedavajumi/pd-actions";
import {
  countIrissPdByStatus,
  filterIrissPdRows,
  formatIrissPdPrice,
  irissPdDeleteConfirm,
  irissPdRowEffectiveStatus,
  sortIrissPdRows,
  type IrissPdListFilter,
} from "@/lib/iriss-piedavajumi";
import {
  IRISS_PD_SOURCE_LV,
  IRISS_PD_SOURCES,
  IRISS_PD_STATUS_FILTER_LV,
  IRISS_PD_STATUS_LV,
  IRISS_PD_STATUSES,
  irissPdNumberLabel,
  irissPdSourceChipLabel,
  type IrissPdListRow,
  type IrissPdSource,
  type IrissPdStatus,
} from "@/lib/iriss-piedavajumi-types";
import { formatOfferValidUntilLv } from "@/lib/iriss-offer-valid-until";
import { irissPdRowsInScope, type IrissPdListScope } from "@/lib/iriss-piedavajumi-staff";

/** P4: kas skatās sarakstu (darbiniekam «Mani» / «Visi», «Veidoja» kolonna, citu PD tikai «Atvērt»). */
export type PdListViewer = { kind: "admin" | "staff"; id: string };

export function irissPdCountLabel(n: number): string {
  const one = n % 10 === 1 && n % 100 !== 11;
  return `${n} ${one ? "piedāvājums" : "piedāvājumi"}`;
}

const HREF = "/admin/iriss/piedavajumi";

/** Viena galvenā darbība pēc statusa - datorā poga rindā, telefonā pirmā rinda zem «···». */
type PdAction = { label: string; href?: string; run?: "copy" | "rebase" };

function primaryAction(row: IrissPdListRow, status: IrissPdStatus, readOnly: boolean): PdAction | null {
  const href = `${HREF}/${row.id}`;
  if (readOnly) return { label: "Atvērt", href };
  if (status === "requested") return { label: "Aizpildīt", href };
  if (status === "draft") return { label: "Turpināt", href };
  if (status === "sent") return { label: "Kopēt saiti", run: "copy" };
  if (status === "approved") return row.approvedOrderId ? { label: "Pasūtījums", href: `/admin/iriss/pasutijumi/${row.approvedOrderId}` } : { label: "Izveidot pasūtījumu", href };
  return status === "declined" ? null : { label: "Jauns uz šī bāzes", run: "rebase" };
}

/** Kas prasa uzmanību: neatbildēts jautājums, aizņemts auto. */
function alertsOf(row: IrissPdListRow): string[] {
  return [row.openQuestions > 1 ? `Jautājumi: ${row.openQuestions}` : row.openQuestions === 1 ? "Jautājums" : "", row.carConflict ? "Auto aizņemts" : ""].filter(Boolean);
}

function dotOf(row: IrissPdListRow, status: IrissPdStatus) {
  if (alertsOf(row).length > 0 || status === "requested") return "warn" as const;
  return status === "approved" ? ("ok" as const) : ("muted" as const);
}

const untilOf = (row: IrissPdListRow) => (row.validUntil ? formatOfferValidUntilLv(row.validUntil) : "");
/** Auto vēl nav izvēlēts: pasūtījumā meklētais auto; bez pasūtījuma - numurs. */
const wantedOf = (row: IrissPdListRow, wanted: Record<string, string>) => (row.title ? "" : (wanted[row.clientOrderId] ?? ""));
function titleOf(row: IrissPdListRow, wanted: Record<string, string>): string {
  const w = wantedOf(row, wanted);
  return row.title || (w ? `Meklē: ${w}` : irissPdNumberLabel(row.number));
}
/** «līdz 06.01.»: telefona rindā bez gada, lai datums nekad nav aprauts; pilns ir zem «···» un datorā. */
const shortDate = (d: string) => d.replace(/^(\d{2}\.\d{2}\.)\d{4}\.?$/, "$1");

type MenuProps = {
  row: IrissPdListRow;
  status: IrissPdStatus;
  staff: boolean;
  action: PdAction | null;
  busy: boolean;
  copied: boolean;
  canDelete: boolean;
  onRun: (run: "copy" | "rebase") => void;
  onDelete: () => void;
};

/** «···» saturs: galvenā darbība, visi rindas dati, dzēšana. */
export function PiedavajumiRowMenu({ row, status, staff, action, busy, copied, canDelete, onRun, onDelete }: MenuProps) {
  const href = `${HREF}/${row.id}`;
  return (
    <>
      <Grp>
        {action && action.href !== href ? (
          <Row
            tt={copied && action.run === "copy" ? "Saite nokopēta" : action.label}
            val={action.label === "Pasūtījums" ? "Rezervēts" : undefined}
            act
            chv={Boolean(action.href)}
            href={action.href}
            disabled={busy}
            onClick={action.run ? () => onRun(action.run!) : undefined}
            data="galvena"
          />
        ) : null}
        <Row tt={action?.href === href ? action.label : "Atvērt"} act={action?.href === href} chv href={href} data="atvert" />
      </Grp>
      <Facts
        rows={[
          ["Statuss", IRISS_PD_STATUS_LV[status]],
          ["Uzmanību", alertsOf(row).join(", ")],
          ["Klients", row.clientName],
          [staff ? "Cena klientam" : "Cena", formatIrissPdPrice(row.price)],
          ["Termiņš", untilOf(row)],
          staff ? ["Veidoja", row.createdByName || "Administrators"] : ["Avots", irissPdSourceChipLabel(row.source, row.hasAuto1)],
          ["Numurs", irissPdNumberLabel(row.number)],
        ]}
      />
      {row.vin ? (
        <Grp>
          <CopyVinRow vin={row.vin} />
        </Grp>
      ) : null}
      {canDelete ? (
        <Grp>
          <Row tt="Dzēst" disabled={busy} onClick={onDelete} data="dzest" />
        </Grp>
      ) : null}
    </>
  );
}

export function PiedavajumiList({
  rows: allRows,
  nowMs,
  storeEnabled,
  loadError,
  viewer = { kind: "admin", id: "env-admin" },
  wantedByOrder = {},
}: {
  rows: IrissPdListRow[];
  nowMs: number;
  storeEnabled: boolean;
  loadError: string;
  viewer?: PdListViewer;
  /** Pasūtījuma id -> meklētais auto (tikai rindām bez auto). */
  wantedByOrder?: Record<string, string>;
}) {
  const router = useRouter();
  // Dzēstais pazūd uzreiz, negaidot atsvaidzināšanu.
  const [gone, setGone] = useState<readonly string[]>([]);
  const rows = useMemo(() => allRows.filter((x) => !gone.includes(x.id)), [allRows, gone]);
  const staff = viewer.kind === "staff";
  // 2A (Nils 20.11): darbiniekam pēc noklusējuma «Mani», slēdzis «Visi» (citu PD tikai atvērt).
  const [scope, setScope] = useState<IrissPdListScope>(staff ? "mine" : "all");
  const scoped = useMemo(() => (staff ? irissPdRowsInScope(rows, viewer.id, scope) : rows), [rows, staff, viewer.id, scope]);
  const own = (row: IrissPdListRow) => !staff || (Boolean(row.createdById) && row.createdById === viewer.id);
  const [filter, setFilter] = useState<IrissPdListFilter>({ status: "all", source: "all", query: "" });
  const { copy, copiedId, copyError } = usePdCopyLink();
  const { rebase, rebaseBusy, rebaseError } = usePdRebase();
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const counts = useMemo(() => countIrissPdByStatus(scoped, nowMs), [scoped, nowMs]);
  const shown = useMemo(() => sortIrissPdRows(filterIrissPdRows(scoped, filter, nowMs)), [scoped, filter, nowMs]);
  const [seenError, setSeenError] = useState("");
  const err = copyError || rebaseError || deleteError;
  const busy = rebaseBusy || deleteBusy;

  const [sheet, setSheet] = useState<"" | "filter">("");
  const [menuId, setMenuId] = useState("");
  const [deleteId, setDeleteId] = useState("");
  const menuRow = rows.find((x) => x.id === menuId) ?? null;
  const deleteRow = rows.find((x) => x.id === deleteId) ?? null;
  const add = `${HREF}/jauns`;

  async function remove(row: IrissPdListRow) {
    setDeleteBusy(true);
    setDeleteError("");
    setSeenError("");
    try {
      await deleteIrissPdRequest(row.id);
      setGone((g) => [...g, row.id]);
      // Pēc lapas aizvēršanas: tās vēstures «atpakaļ» citādi atceļ atsvaidzināšanu, un kešā paliek dzēstais.
      window.setTimeout(() => router.refresh(), 200);
    } catch (e) {
      setDeleteError(irissErrorLv(e, "Neizdevās dzēst."));
    } finally {
      setDeleteBusy(false);
      setDeleteId("");
    }
  }
  function run(row: IrissPdListRow, what: "copy" | "rebase") {
    setSeenError("");
    void (what === "copy" ? copy(row.id) : rebase(row.id, router));
  }
  const canDelete = (row: IrissPdListRow, status: IrissPdStatus) => own(row) && (!staff || status !== "approved");

  const usable = storeEnabled && !loadError;
  return (
    <Page className={cx(ios.ordersPage, l.page)} bar={false}>
      <div className={l.in}>
        <LargeTitle
          sub={irissPdCountLabel(scoped.length)}
          end={
            <>
              <AdminCollapsedMenuButton />
              {usable && !staff ? <IconBtn icon="filter" label="Filtri" primary={filter.source !== "all"} onClick={() => setSheet("filter")} /> : null}
              <IconBtn icon="plus" label="Jauns piedāvājums" primary onClick={() => router.push(add)} />
            </>
          }
        >
          Piedāvājumi
        </LargeTitle>
        {usable ? (
          <>
            {staff ? (
              <Segments
                label="Kuri piedāvājumi"
                items={[
                  { id: "mine", label: "Mani" },
                  { id: "all", label: "Visi" },
                ]}
                value={scope}
                onChange={setScope}
              />
            ) : null}
            <div className={l.tools}>
              <SearchBox value={filter.query} onChange={(query) => setFilter((f) => ({ ...f, query }))} placeholder="Modelis, VIN, klients" />
              <FilterChips
                label="Statuss"
                items={(["all", ...IRISS_PD_STATUSES] as const).map((id) => ({
                  id,
                  label: id === "all" ? "Visi" : IRISS_PD_STATUS_FILTER_LV[id],
                  count: counts[id] || undefined,
                  on: filter.status === id,
                  onClick: () => setFilter((f) => ({ ...f, status: id })),
                }))}
              />
            </div>
            {shown.length === 0 ? (
              <StateBox
                kind="empty"
                title={scoped.length === 0 ? (staff && scope === "mine" ? "Tev vēl nav piedāvājumu." : "Vēl nav neviena piedāvājuma.") : "Pēc šiem filtriem nekas nav atrasts."}
                action={scoped.length === 0 ? { label: "Jauns piedāvājums", onClick: () => router.push(add) } : { label: "Notīrīt filtrus", onClick: () => setFilter({ status: "all", source: "all", query: "" }) }}
              />
            ) : (
              <PhotoRows cols="minmax(0, 1fr) 112px 124px" side="176px 146px">
                {shown.map((row) => {
                  const status = irissPdRowEffectiveStatus(row, nowMs);
                  const action = primaryAction(row, status, !own(row));
                  const until = untilOf(row);
                  const alerts = alertsOf(row);
                  const dot = dotOf(row, status);
                  const price = formatIrissPdPrice(row.price);
                  const label = action?.run === "copy" && copiedId === row.id ? "Saite nokopēta" : action?.label;
                  return (
                    <PhotoRow
                      key={row.id}
                      id={row.id}
                      href={`${HREF}/${row.id}`}
                      photo={
                        row.cover ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={`/api/admin/iriss-piedavajumi/${row.id}/foto/0?v=${encodeURIComponent(row.updatedAt)}`} alt="" loading="lazy" />
                        ) : (
                          <CarPlaceholder />
                        )
                      }
                      title={titleOf(row, wantedByOrder)}
                      sub={[wantedOf(row, wantedByOrder) ? irissPdNumberLabel(row.number) : "", row.clientName, staff ? (scope === "all" ? row.createdByName || "Administrators" : "") : irissPdSourceChipLabel(row.source, row.hasAuto1)].filter(Boolean).join(" · ")}
                      lines={[
                        { text: [wantedOf(row, wantedByOrder) ? irissPdNumberLabel(row.number) : "", price, row.clientName, staff && scope === "all" ? row.createdByName || "Administrators" : ""].filter(Boolean).join(" · ") },
                        { text: [IRISS_PD_STATUS_LV[status], ...alerts, until && (status === "draft" || status === "sent") ? `līdz ${shortDate(until)}` : ""].filter(Boolean).join(" · "), dot },
                      ]}
                      cells={[
                        <Two key="c" top={price} sub={until ? `līdz ${until}` : ""} />,
                        <Two key="s" top={IRISS_PD_STATUS_LV[status]} sub={alerts.join(" · ")} dot={dot} />,
                      ]}
                      side={
                        <>
                          <CopyVin vin={row.vin} />
                          {!action ? (
                            <span />
                          ) : action.href ? (
                            <Link className={cx("admin-nav-link", r.act)} href={action.href} prefetch={false}>
                              {label}
                            </Link>
                          ) : (
                            <button type="button" className={r.act} disabled={busy} onClick={() => run(row, action.run!)}>
                              {label}
                            </button>
                          )}
                        </>
                      }
                      onMenu={() => setMenuId(row.id)}
                    />
                  );
                })}
              </PhotoRows>
            )}
          </>
        ) : (
          <StateBox kind="error" title={loadError || "IRISS krātuve nav pieslēgta (tā pati, kas Pasūtījumiem)."} />
        )}
      </div>

      <Sheet open={sheet === "filter"} title="Filtri" onClose={() => setSheet("")}>
        <Gh>Avots</Gh>
        <Grp>
          {(["all", ...IRISS_PD_SOURCES] as const).map((id: IrissPdSource | "all") => (
            <Row
              key={id}
              tt={id === "all" ? "Visi" : IRISS_PD_SOURCE_LV[id]}
              ck={filter.source === id}
              onClick={() => {
                setFilter((f) => ({ ...f, source: id }));
                setSheet("");
              }}
            />
          ))}
        </Grp>
      </Sheet>
      <Sheet open={Boolean(menuRow)} title={menuRow ? titleOf(menuRow, wantedByOrder) : ""} onClose={() => setMenuId("")}>
        {menuRow
          ? (() => {
              const status = irissPdRowEffectiveStatus(menuRow, nowMs);
              return (
                <PiedavajumiRowMenu
                  row={menuRow}
                  status={status}
                  staff={staff}
                  action={primaryAction(menuRow, status, !own(menuRow))}
                  busy={busy}
                  copied={copiedId === menuRow.id}
                  canDelete={canDelete(menuRow, status)}
                  onRun={(what) => run(menuRow, what)}
                  onDelete={() => {
                    setMenuId("");
                    setDeleteId(menuRow.id);
                  }}
                />
              );
            })()
          : null}
      </Sheet>
      <Sheet
        open={Boolean(deleteRow)}
        title="Dzēst piedāvājumu?"
        left="Atcelt"
        onClose={() => setDeleteId("")}
        footer={
          <Btn onClick={() => deleteRow && void remove(deleteRow)} disabled={busy}>
            {deleteBusy ? "Dzēš…" : "Dzēst"}
          </Btn>
        }
      >
        <Grp>
          <Row tt={deleteRow ? titleOf(deleteRow, wantedByOrder) : ""} sb={deleteRow ? irissPdDeleteConfirm(irissPdNumberLabel(deleteRow.number)) : ""} />
        </Grp>
      </Sheet>
      {err && err !== seenError ? <Notice error text={err} onClose={() => setSeenError(err)} /> : null}
    </Page>
  );
}
