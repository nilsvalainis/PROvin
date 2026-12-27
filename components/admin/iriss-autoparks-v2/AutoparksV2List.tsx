"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { AdminCollapsedMenuButton } from "@/components/admin/AdminCollapsedMenuButton";
import { Btn, Field, FilterChips, Gh, Grp, IconBtn, LargeTitle, Page, Row, SearchBox, Segments, Sheet, StateBox, SwitchRow, cx, iosStyles as ios } from "@/components/admin/ios/ui";
import l from "@/components/admin/iriss-order/list.module.css";
import { CopyVin, CopyVinRow, Facts, Line, Notice, PhotoRow, PhotoRows, photoRowStyles as pr } from "@/components/admin/iriss-ui/PhotoRow";
import { AUTOPARKS_STATUS_LV, type AutoparksOwner, type AutoparksStatus } from "@/lib/iriss-autoparks";
import { autoparksNewCarErrors } from "@/lib/iriss-autoparks-new-car";
import { AUTOPARKS_V2_STATUS_ORDER, V2_VAT_MODE_LV } from "@/lib/iriss-autoparks-v2";
import {
  AUTOPARKS_V2_DEFAULT_SORT,
  AUTOPARKS_V2_SORT_LV,
  AUTOPARKS_V2_SORTS,
  sortAutoparksV2Rows,
  type AutoparksV2Sort,
  autoparksV2OwnerCounts,
  autoparksV2StatusCounts,
  filterAutoparksV2Rows,
  flattenAutoparksV2Rows,
  type AutoparksV2ListRow,
  type AutoparksV2OwnerFilter,
} from "@/lib/iriss-autoparks-v2-list";
import { CarImg, yearColor } from "./ui";
import { RegistryStaleBanner } from "./AutoparksV2RegistryFresh";
import type { RegistryFreshness } from "@/lib/iriss-autoparks-registry-freshness";

/** Kārtošana pēc iegādes summas - izslēgta līdz izmaksu sadaļai (Nils 27.10). */
const SHOW_SUM_SORT = false;
const BASE = "/admin/iriss/autoparks-v2";
/** P2 (Nils 20.11): glabāts «Ceļā», bet aktīva Loģistikas ieraksta nav. */
export const NO_LOGISTICS_LV = "Ceļā bez Loģistikas";
/** «Ceļā» filtrs - tikai ar aktīvu Loģistikas ierakstu. */
function rowInStatus(r: AutoparksV2ListRow, s: AutoparksStatus): boolean {
  return r.status === s && !(s === "in_transit" && r.transitNoLogistics);
}
/** Statusu čipi: visi + statusi bez «Pārdots». */
const PIPE: readonly AutoparksStatus[] = AUTOPARKS_V2_STATUS_ORDER.filter((s) => s !== "sold");

export function AutoparksV2List({
  initialCars,
  canAddCar = true,
  logisticsCount = null,
  canSortBySum = false,
  canChangeStatus = false,
  showVat = false,
  registryFresh = null,
  transitFixHref = null,
}: {
  /** P2 (Nils 20.11): admina saraksts «Ceļā bez Loģistikas»; null - nerāda. */
  transitFixHref?: string | null;
  initialCars: AutoparksV2ListRow[];
  /** CSDD reģistra svaigums (serveris); null - krātuve nav pieslēgta, nerāda. */
  registryFresh?: RegistryFreshness | null;
  /** Statusa maiņa sarakstā (Nils 27.10) - tikai ar Pamatdatu tiesību (API to pārbauda arī pats). */
  canChangeStatus?: boolean;
  /** PVN kolonna (PVN / Margin / Neto) - ar tiesību «Iegāde». */
  showVat?: boolean;
  /** «Summa» kārtošana tikai ar tiesību «summas» (Nils 27.10). */
  canSortBySum?: boolean;
  /** Aktīvie Loģistikas auto (vēl nav Autoparkā); null - nav Loģistikas tiesību, flīzi nerāda. */
  logisticsCount?: number | null;
  /** "+ Auto" tikai ar Pamatdatu tiesību (API to pārbauda arī pats). */
  canAddCar?: boolean;
}) {
  const [cars, setCars] = useState(initialCars);
  const [statusErr, setStatusErr] = useState("");
  const [owner, setOwner] = useState<AutoparksV2OwnerFilter>("all");
  const [status, setStatus] = useState<AutoparksStatus | null>(null);
  const [query, setQuery] = useState("");
  // Nils 27.10: rādīt tikai tirdzniecībā pieņemtos (CSDD akts).
  const [inTradeOnly, setInTradeOnly] = useState(false);
  const [adding, setAdding] = useState(false);
  const [sheet, setSheet] = useState<"" | "filter">("");
  const [menuId, setMenuId] = useState("");
  const menuCar = cars.find((c) => c.id === menuId) ?? null;
  // Nils 27.10: noklusējumā visiem profiliem «Iegāde: jaunākie».
  const [sort, setSort] = useState<AutoparksV2Sort>(AUTOPARKS_V2_DEFAULT_SORT);
  // Nils 27.10: cenas Autoparkā pagaidām nerāda - arī kārtošanas pēc summas nav (vēlāk izmaksu sadaļa).
  const sortOptions = AUTOPARKS_V2_SORTS.filter((s) => !s.startsWith("sum_") || (canSortBySum && SHOW_SUM_SORT));

  const ownerCounts = useMemo(() => autoparksV2OwnerCounts(cars), [cars]);
  const ownerRows = useMemo(() => filterAutoparksV2Rows(cars, { owner, query }), [cars, owner, query]);
  const inTradeCount = useMemo(() => ownerRows.filter((r) => r.inTrade).length, [ownerRows]);
  const base = useMemo(() => (inTradeOnly ? ownerRows.filter((r) => r.inTrade) : ownerRows), [ownerRows, inTradeOnly]);

  /** Statusa maiņa no saraksta: uzreiz sarakstā, kļūdas gadījumā atpakaļ (tā pati API kā kabinetā). */
  async function changeStatus(id: string, next: AutoparksStatus) {
    const prev = cars.find((c) => c.id === id);
    if (!prev || prev.status === next) return;
    setStatusErr("");
    const at = new Date().toISOString();
    // Nils 20.11: «Pārdots» -> arhīvā (pazūd no saraksta); no «Pārdots» uz citu -> atpakaļ sarakstā (tā pati loģika kā serverī).
    const archived = next === "sold" ? true : prev.status === "sold" ? false : prev.archived;
    setCars((cs) => cs.map((c) => (c.id === id ? { ...c, status: next, statusChangedAt: at, archived } : c)));
    const res = await fetch(`/api/admin/iriss-autoparks-v2/pamatdati/${encodeURIComponent(id)}/statuss`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: next }),
    }).catch(() => null);
    if (!res?.ok) {
      setCars((cs) => cs.map((c) => (c.id === id ? prev : c)));
      setStatusErr(`Statusu neizdevās mainīt (${prev.title})`);
    }
  }
  const statusCounts = useMemo(() => autoparksV2StatusCounts(base), [base]);
  const rows = useMemo(
    () => sortAutoparksV2Rows(flattenAutoparksV2Rows(status ? base.filter((r) => rowInStatus(r, status)) : base), sort),
    [base, status, sort],
  );
  const shown: "date" | "sum" | null = sort.startsWith("date_") ? "date" : sort.startsWith("sum_") ? "sum" : null;

  const owners: { id: AutoparksV2OwnerFilter; label: string; count?: number }[] = [
    { id: "all", label: "Visi", count: ownerCounts.all },
    { id: "IRISS", label: "ĪRISS", count: ownerCounts.IRISS },
    { id: "DZA", label: "Dzintarzeme", count: ownerCounts.DZA },
    { id: "archive", label: "Arhīvs" },
  ];
  const filtered = owner !== "all" || inTradeOnly;
  const noLogistics = cars.filter((c) => c.transitNoLogistics && !c.archived).length;
  const sub = [
    owner === "all" ? "" : owners.find((o) => o.id === owner)?.label,
    `${base.length} auto`,
    inTradeOnly ? "tirdzniecībā" : "",
    registryFresh ? `CSDD ${registryFresh.label}` : "",
  ].filter(Boolean);

  return (
    <Page className={cx(ios.ordersPage, l.page)} bar={false}>
      <div className={l.in}>
        <LargeTitle
          sub={sub.join(" · ")}
          end={
            <>
              <AdminCollapsedMenuButton />
              <IconBtn icon="filter" label="Filtri un kārtošana" primary={filtered} onClick={() => setSheet("filter")} />
              {canAddCar ? <IconBtn icon="plus" label="Jauns auto" primary onClick={() => setAdding(true)} /> : null}
            </>
          }
        >
          Autoparks
        </LargeTitle>
        <div className={l.tools}>
          <SearchBox value={query} onChange={setQuery} placeholder="Marka, VIN, numurs" />
          <FilterChips
            label="Statusi"
            items={[
              { id: "all", label: "Visi", count: base.length, on: status === null, onClick: () => setStatus(null) },
              ...PIPE.map((s) => ({ id: s, label: AUTOPARKS_STATUS_LV[s], count: statusCounts[s], on: status === s, onClick: () => setStatus((cur) => (cur === s ? null : s)) })),
            ]}
          />
        </div>
        {registryFresh ? <RegistryStaleBanner fresh={registryFresh} /> : null}
        {transitFixHref ? (
          <Grp>
            <Row dot="warn" tt={NO_LOGISTICS_LV} val={noLogistics} chv href={transitFixHref} data="bez-logistikas" />
          </Grp>
        ) : null}

        <AutoparksV2ListBody
          rows={rows}
          shown={shown}
          showVat={showVat}
          onStatus={canChangeStatus ? (id, s) => void changeStatus(id, s) : undefined}
          onMenu={setMenuId}
          onReset={query || filtered || status ? () => { setQuery(""); setOwner("all"); setInTradeOnly(false); setStatus(null); } : undefined}
        />
      </div>

      <Sheet open={sheet === "filter"} title="Filtri un kārtošana" onClose={() => setSheet("")}>
        <AutoparksV2Filters
          owners={owners}
          owner={owner}
          onOwner={setOwner}
          inTradeOnly={inTradeOnly}
          inTradeCount={inTradeCount}
          onInTrade={setInTradeOnly}
          sorts={sortOptions}
          sort={sort}
          onSort={setSort}
          logisticsCount={logisticsCount}
          registryLabel={registryFresh?.label ?? ""}
        />
      </Sheet>
      <Sheet open={Boolean(menuCar)} title={menuCar?.title ?? ""} onClose={() => setMenuId("")}>
        {menuCar ? <AutoparksV2RowMenu r={menuCar} showVat={showVat} showSum={canSortBySum && SHOW_SUM_SORT} onStatus={canChangeStatus ? (s) => void changeStatus(menuCar.id, s) : undefined} /> : null}
      </Sheet>
      {adding && canAddCar ? <AddCarSheet onClose={() => setAdding(false)} /> : null}
      {statusErr ? <Notice error text={statusErr} onClose={() => setStatusErr("")} /> : null}
    </Page>
  );
}

/** Filtru lapa: īpašnieks, tirdzniecībā, kārtošana, pāreja uz Loģistiku. */
export function AutoparksV2Filters({
  owners,
  owner,
  onOwner,
  inTradeOnly,
  inTradeCount,
  onInTrade,
  sorts,
  sort,
  onSort,
  logisticsCount,
  registryLabel,
}: {
  owners: readonly { id: AutoparksV2OwnerFilter; label: string; count?: number }[];
  owner: AutoparksV2OwnerFilter;
  onOwner: (o: AutoparksV2OwnerFilter) => void;
  inTradeOnly: boolean;
  inTradeCount: number;
  onInTrade: (on: boolean) => void;
  sorts: readonly AutoparksV2Sort[];
  sort: AutoparksV2Sort;
  onSort: (s: AutoparksV2Sort) => void;
  logisticsCount: number | null;
  registryLabel: string;
}) {
  return (
    <>
      <Gh>Īpašnieks</Gh>
      <Grp>
        {owners.map((o) => (
          <Row key={o.id} tt={o.label} val={o.count} ck={owner === o.id} onClick={() => onOwner(o.id)} data={`ipasnieks-${o.id}`} />
        ))}
      </Grp>
      <Grp>
        <SwitchRow label={`Tikai tirdzniecībā (${inTradeCount})`} checked={inTradeOnly} onChange={onInTrade} />
      </Grp>
      <Gh>Kārtot</Gh>
      <Grp>
        {sorts.map((s) => (
          <Row key={s} tt={AUTOPARKS_V2_SORT_LV[s]} ck={sort === s} onClick={() => onSort(s)} data={`kartot-${s}`} />
        ))}
      </Grp>
      {logisticsCount != null || registryLabel ? (
        <Grp>
          {logisticsCount != null ? <Row tt="Loģistika" val={logisticsCount} chv href="/admin/iriss/logistika?view=map" data="logistika" /> : null}
          {registryLabel ? <Row tt="CSDD reģistrs" val={registryLabel} /> : null}
        </Grp>
      ) : null}
    </>
  );
}

/** «Iegāde 12.10.2026» / «12 300 €» - rāda tikai, kārtojot pēc datuma vai summas. */
function sortValueLabel(r: AutoparksV2ListRow, shown: "date" | "sum" | null): string {
  if (shown === "date") {
    const m = r.purchaseDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return m ? `Iegāde ${m[3]}.${m[2]}.${m[1]}` : "Iegāde: nav datuma";
  }
  if (shown === "sum") {
    return r.purchasePriceEur == null ? "Summa: nav" : `${Math.round(r.purchasePriceEur).toLocaleString("lv-LV").replace(/\s/g, "\u00a0")}\u00a0€`;
  }
  return "";
}

function purchaseDateLv(iso: string): string {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[3]}.${m[2]}.${m[1]}` : "-";
}

/** Atzīmes rindā: klienta pasūtījums, cenu lapas stāvoklis (Nils 20.11; «Rezervēts» nedublē statusu). */
function tagsOf(r: AutoparksV2ListRow): string[] {
  const sheet = r.priceSheetState === "soon" ? "Drīzumā" : r.priceSheetState === "reserved" && r.status !== "reserved" ? "Rezervēts" : "";
  return [r.clientOrder ? "Pasūtījums" : "", sheet].filter(Boolean);
}
const statusOf = (r: AutoparksV2ListRow) => (r.transitNoLogistics ? NO_LOGISTICS_LV : AUTOPARKS_STATUS_LV[r.status]);

export function AutoparksV2ListBody({
  rows,
  shown = null,
  showVat = false,
  onStatus,
  onMenu = () => undefined,
  onReset,
}: {
  rows: readonly AutoparksV2ListRow[];
  shown?: "date" | "sum" | null;
  showVat?: boolean;
  onStatus?: (id: string, status: AutoparksStatus) => void;
  onMenu?: (id: string) => void;
  onReset?: () => void;
}) {
  if (rows.length === 0) return <StateBox kind="empty" title="Nav auto" action={onReset ? { label: "Notīrīt filtrus", onClick: onReset } : undefined} />;
  return (
    <PhotoRows cols={`minmax(0, 1fr) ${showVat ? "64px " : ""}96px`} side="190px 150px">
      {rows.map((r) => {
        const meta = yearColor(r.year, r.color);
        const tags = tagsOf(r);
        const warn = r.transitNoLogistics ? ("warn" as const) : undefined;
        return (
          <PhotoRow
            key={r.id}
            id={r.id}
            href={`${BASE}/${encodeURIComponent(r.id)}`}
            photo={<CarImg carId={r.id} className="" />}
            title={r.title}
            sub={[meta, ...tags, shown === "sum" ? sortValueLabel(r, shown) : "", r.transitNoLogistics ? NO_LOGISTICS_LV : ""].filter(Boolean).join(" · ")}
            lines={[
              { text: [statusOf(r), ...tags].join(" · "), dot: warn },
              { text: [shown ? sortValueLabel(r, shown) : "", meta].filter(Boolean).join(" · ") },
            ]}
            cells={[...(showVat ? [V2_VAT_MODE_LV[r.vatMode] || "-"] : []), purchaseDateLv(r.purchaseDate)]}
            side={
              <>
                <CopyVin vin={r.vin} />
                {onStatus ? (
                  <select className={pr.pick} value={r.status} aria-label={`Mainīt statusu: ${r.title}`} onChange={(e) => onStatus(r.id, e.target.value as AutoparksStatus)}>
                    {AUTOPARKS_V2_STATUS_ORDER.map((s) => (
                      <option key={s} value={s}>
                        {AUTOPARKS_STATUS_LV[s]}
                      </option>
                    ))}
                  </select>
                ) : (
                  <Line text={AUTOPARKS_STATUS_LV[r.status]} />
                )}
              </>
            }
            onMenu={() => onMenu(r.id)}
            menuOnDesktop={false}
            titleOneLine
          />
        );
      })}
    </PhotoRows>
  );
}

/** «···»: atvērt, VIN, dati un statusa maiņa (tā pati, kas datora kolonnā). */
export function AutoparksV2RowMenu({ r, showVat, showSum, onStatus }: { r: AutoparksV2ListRow; showVat: boolean; showSum: boolean; onStatus?: (status: AutoparksStatus) => void }) {
  return (
    <>
      <Grp>
        <Row tt="Atvērt auto" act chv href={`${BASE}/${encodeURIComponent(r.id)}`} data="atvert" />
        <CopyVinRow vin={r.vin} />
      </Grp>
      <Facts
        rows={[
          ["Gads, krāsa", yearColor(r.year, r.color)],
          ["Iegāde", r.purchaseDate ? purchaseDateLv(r.purchaseDate) : ""],
          ["PVN", showVat ? V2_VAT_MODE_LV[r.vatMode] || "" : ""],
          ["Summa", showSum && r.purchasePriceEur != null ? sortValueLabel(r, "sum") : ""],
          ["Atzīmes", [...tagsOf(r), r.inTrade ? "Tirdzniecībā" : ""].filter(Boolean).join(", ")],
          ["Statuss", onStatus && !r.transitNoLogistics ? "" : statusOf(r)],
        ]}
      />
      {onStatus ? (
        <>
          <Gh>Statuss</Gh>
          <Grp>
            {AUTOPARKS_V2_STATUS_ORDER.map((s) => (
              <Row key={s} tt={AUTOPARKS_STATUS_LV[s]} ck={r.status === s} onClick={() => onStatus(s)} data={`statuss-${s}`} />
            ))}
          </Grp>
        </>
      ) : null}
    </>
  );
}

const ADD_CAR_STATUSES = ["prep_waiting", "in_transit"] as const;
type AddCarStatus = (typeof ADD_CAR_STATUSES)[number];

function AddCarSheet({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  // P2 (Nils 20.11): noklusējums «Noliktavā»; «Ceļā» serveris pieņem tikai ar aktīvu Loģistikas ierakstu (VIN).
  const [form, setForm] = useState({
    make: "",
    model: "",
    vin: "",
    year: "",
    color: "",
    owner: "IRISS" as AutoparksOwner,
    status: "prep_waiting" as AddCarStatus,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fieldErr, setFieldErr] = useState<{ vin?: string; year?: string }>({});
  const set = (k: "make" | "model" | "vin" | "year" | "color") => (v: string) => {
    setForm((f) => ({ ...f, [k]: v }));
    setFieldErr((e) => ({ ...e, [k]: undefined }));
  };

  async function save() {
    if (busy) return;
    const wrong = autoparksNewCarErrors(form);
    setFieldErr(wrong);
    if (wrong.vin || wrong.year) return;
    setBusy(true);
    setError("");
    const res = await fetch("/api/admin/iriss-autoparks-v2/pamatdati", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    }).catch(() => null);
    const data = (await res?.json().catch(() => null)) as { id?: string } | null;
    if (!res?.ok || !data?.id) {
      setBusy(false);
      setError(res?.status === 400 ? "Ievadi marku, modeli vai VIN" : res?.status === 409 ? "Ceļā tikai ar Loģistikas ierakstu (VIN)" : "Neizdevās saglabāt");
      return;
    }
    // Poga paliek bloķēta, līdz atveras kabinets - citādi otrs pieskāriens izveido to pašu auto vēlreiz.
    router.push(`${BASE}/${encodeURIComponent(data.id)}`);
  }

  return (
    <Sheet
      open
      title="Jauns auto"
      left="Atcelt"
      onClose={onClose}
      footer={
        <Btn onClick={() => void save()} disabled={busy}>
          {busy ? "Saglabā…" : "Saglabāt"}
        </Btn>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        {error ? (
          <div role="alert">
            <Grp>
              <Row dot="err" tt={error} />
            </Grp>
          </div>
        ) : null}
        <Grp>
          <Field label="Marka" value={form.make} onChange={set("make")} autoFocus />
          <Field label="Modelis" value={form.model} onChange={set("model")} />
          <Field label="VIN" value={form.vin} onChange={set("vin")} autoCapitalize="characters" spellCheck={false} mono error={fieldErr.vin} />
          <Field label="Gads" value={form.year} onChange={set("year")} inputMode="numeric" error={fieldErr.year} />
          <Field label="Krāsa" value={form.color} onChange={set("color")} />
        </Grp>
        <Segments
          label="Īpašnieks"
          items={[
            { id: "IRISS", label: "ĪRISS" },
            { id: "DZA", label: "Dzintarzeme" },
          ]}
          value={form.owner}
          onChange={(owner) => setForm((f) => ({ ...f, owner }))}
        />
        <Segments label="Statuss" items={ADD_CAR_STATUSES.map((id) => ({ id, label: AUTOPARKS_STATUS_LV[id] }))} value={form.status} onChange={(status) => setForm((f) => ({ ...f, status }))} />
        <button type="submit" hidden />
      </form>
    </Sheet>
  );
}
