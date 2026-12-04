"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  closestCenter,
  pointerWithin,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { IrissAddressAutocomplete, type PickedAddress } from "@/components/admin/iriss-logistika/IrissAddressAutocomplete";
import { autoparksSaitesHref } from "@/lib/iriss-car-share";
import { isLogisticsOrderOtherCompany, LOGISTICS_OTHER_COMPANY_LV } from "@/lib/iriss-logistics-archive";
import { CARGO_EXIT_KINDS, CARGO_EXIT_LV, cargoExitConfirmText, type CargoExitKind } from "@/lib/iriss-logistics-cargo-exit";
import { IrissAuctionLogo } from "@/components/admin/iriss-logistika/IrissAuctionLogo";
import {
  addCargo,
  cargoBucketCssColor,
  cargoBucketLabel,
  cargoBuckets,
  cargoRoute,
  isExtraCargoBucket,
  removeCargo,
  renameCargo,
  type CargoRouteBucket,
  type ExtraCargoBucket,
  cargoRoutePoints,
  cargoRoutePointsKey,
  carsInCargoBucket,
  endpointFromTemplate,
  formatCargoDuration,
  formatCargoKm,
  formatLogisticsPostal,
  isCargoBucket,
  logisticsCarTitle,
  moveCargoCar,
  moveCargoCarBy,
  moveCargoCarsTo,
  ROUTE_TEMPLATE_TYPE_LV,
  ROUTE_TEMPLATE_TYPES,
  setCargoRouteEnabled,
  setCargoRouteEndpoint,
  setCargoShowOnMap,
  type CargoBucket,
  type CargoPlanState,
  type CargoRouteEndpoint,
  type CargoRouteTemplate,
  type RouteTemplateType,
} from "@/lib/iriss-logistics-cargo-plan";
import { logisticsGoogleMapsDirUrl } from "@/lib/iriss-logistics-maps-dir";
import { READINESS_COLOR, READINESS_LV, type ReadinessKind } from "@/lib/iriss-logistics-readiness";
import type { LogisticsOrder } from "@/lib/iriss-logistics-types";

type Props = {
  orders: LogisticsOrder[];
  plan: CargoPlanState;
  templates: CargoRouteTemplate[];
  bounceId: string | null;
  hoverId: string | null;
  onPlanChange: (plan: CargoPlanState) => void;
  onRowClick: (id: string) => void;
  onRowHover: (id: string | null) => void;
  /** Loģistikas ieraksts -> Autoparka auto id (saite "Kartīte"). */
  cardHrefByCarId?: Readonly<Record<string, string>>;
  /** Pickup posms rindā (Gaida / Ceļā / ...); klikšķis atver auto kabinetu (statuss, dokumenti, Uz Autoparku). */
  stageLabelByCarId?: Readonly<Record<string, string>>;
  onOpenCabinet?: (id: string) => void;
  /** `base`: tikko mainītais plāns, ko aprēķins izmanto (nevis veco stāvokli). */
  onRefreshDirections: (bucket: CargoRouteBucket, base?: CargoPlanState) => void;
  routeUi?: Partial<Record<CargoRouteBucket, { busy: boolean; notice: string }>>;
  /** Pēc šablona pievienošanas, labošanas vai dzēšanas pārlādē sarakstu. */
  onTemplatesChanged?: () => void;
  /** Citu klientu auto ar roku: marka, modelis, adrese no ģeokodētāja. */
  onAddManual?: (bucket: CargoBucket, input: ManualCarInput) => Promise<boolean>;
  /** Slēdzis «Gatavība» Nākošās kravas galvenē: ON = gatavības krāsas un čipi Nākošajā kravā. */
  readinessOn?: boolean;
  onToggleReadiness?: () => void;
  readinessByCarId?: ReadonlyMap<string, ReadinessKind>;
  /** «Uz ▾» apakšā: Uz Autoparku / Dzēst (cita SIA). Abi auto aizved uz Loģistikas arhīvu. */
  onExitCars?: (ids: string[], kind: CargoExitKind) => void;
};

export type ManualCarInput = {
  make: string;
  model: string;
  client: string;
  address: string;
  lat: number;
  lng: number;
};

type BucketLists = Record<string, string[]>;

function bucketListsFromPlan(plan: CargoPlanState, byId: Map<string, LogisticsOrder>): BucketLists {
  const out: BucketLists = {};
  for (const b of cargoBuckets(plan)) out[b] = carsInCargoBucket(plan, b).filter((c) => byId.has(c.carId)).map((c) => c.carId);
  return out;
}

/**
 * Nils 29.10 «kārtošana pa kravām nestrādā korekti»: closestCorners salīdzināja velkamās kartītes stūrus un
 * izvēlējās nākamo rindu (auto nonāca vienu vietu par tālu). Tagad noteicošā ir rinda zem peles/pirksta;
 * tukšā kravas laukā - pati krava (auto beigās); citādi tuvākā rinda pēc centra.
 */
export const cargoCollision: CollisionDetection = (args) => {
  const isBucket = (id: string | number) => String(id).startsWith("bucket:");
  const under = pointerWithin(args);
  const rowUnder = under.filter((c) => !isBucket(c.id));
  if (rowUnder.length) return rowUnder;
  const bucketUnder = under.filter((c) => isBucket(c.id));
  if (bucketUnder.length) return bucketUnder;
  return closestCenter({ ...args, droppableContainers: args.droppableContainers.filter((c) => !isBucket(c.id)) });
};

function bucketOfId(lists: BucketLists, id: string): CargoBucket | null {
  if (id.startsWith("bucket:")) {
    const b = id.slice("bucket:".length);
    return isCargoBucket(b) ? b : null;
  }
  for (const [bucket, ids] of Object.entries(lists)) if (ids.includes(id) && isCargoBucket(bucket)) return bucket;
  return null;
}

export function IrissLogistikaCargoPlan({
  orders,
  plan,
  templates,
  bounceId,
  hoverId,
  onPlanChange,
  onRowClick,
  onRowHover,
  cardHrefByCarId,
  stageLabelByCarId,
  onOpenCabinet,
  onRefreshDirections,
  routeUi,
  onTemplatesChanged,
  onAddManual,
  readinessOn = false,
  onToggleReadiness,
  readinessByCarId,
  onExitCars,
}: Props) {
  const byId = useMemo(() => new Map(orders.map((o) => [o.id, o])), [orders]);
  const planLists = useMemo(() => bucketListsFromPlan(plan, byId), [plan, byId]);
  /** Vilkšanas laikā saraksti mainās lokāli, plānu saglabā tikai pēc nomešanas. */
  const [dragLists, setDragLists] = useState<BucketLists | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [colorFor, setColorFor] = useState<string | null>(null);
  const [addressFor, setAddressFor] = useState<{ bucket: CargoRouteBucket; end: "start" | "end" } | null>(null);
  const moveOptions: MoveOption[] = cargoBuckets(plan).map((b) => ({
    bucket: b,
    label: cargoBucketLabel(plan, b),
    color: cargoBucketCssColor(plan, b),
  }));
  /** Nils 04.11 (makets LogKravas 4): papildu kravas nosaukuma labošana. */
  const [renaming, setRenaming] = useState<{ id: ExtraCargoBucket; name: string } | null>(null);
  const lists = dragLists ?? planLists;
  const [portalReady, setPortalReady] = useState(false);
  useEffect(() => setPortalReady(true), []);
  const carState = useMemo(() => new Map(plan.cars.map((c) => [c.carId, c])), [plan]);
  /** Nils 02.11 (makets LogKravas C): pēc katras pārvietošanas 8 s «Atsaukt». */
  const [undo, setUndo] = useState<{ prev: CargoPlanState; label: string } | null>(null);
  const undoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Nils 02.11 (makets LogKravas B): atzīmēt vairākus un pārvietot visus uzreiz. */
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [bulkMenu, setBulkMenu] = useState(false);
  /** Telefonā (bez peles) ↑ ↓ «Uz ▾» rāda tikai «Kārtot» režīmā, lai nosaukums paliek pilnā platumā. */
  const [sortMode, setSortMode] = useState(false);
  useEffect(() => () => {
    if (undoTimer.current) clearTimeout(undoTimer.current);
  }, []);
  /*
   * Telefonā atvērtā «Uz ▾» izvēlne pārsedz nākamās rindas «Uz ▾»: pieskāriens trāpīja «⤒ sākumā»
   * un nemanāmi pārvietoja auto. Pieskāriens ārpus izvēlnes (vai Esc) to aizver (Nils 17.11).
   */
  useCloseOnOutside(colorFor != null || bulkMenu, () => {
    setColorFor(null);
    setBulkMenu(false);
  });

  function carLabel(id: string): string {
    const o = byId.get(id);
    return o ? logisticsCarTitle(o) : "Auto";
  }

  /** Pārvietošana ar «Atsaukt» (8 s). Atsaucot serveris pārrēķina arī savākšanas posmu pēc plāna. */
  function change(next: CargoPlanState, label: string) {
    if (next === plan) return;
    if (undoTimer.current) clearTimeout(undoTimer.current);
    setUndo({ prev: plan, label });
    undoTimer.current = setTimeout(() => setUndo(null), 8000);
    onPlanChange(next);
  }

  function runUndo() {
    if (!undo) return;
    if (undoTimer.current) clearTimeout(undoTimer.current);
    onPlanChange(undo.prev);
    setUndo(null);
  }

  function moveTo(ids: string[], bucket: CargoBucket, where: "start" | "end") {
    const label =
      ids.length === 1
        ? `${carLabel(ids[0]!)} → ${cargoBucketLabel(plan, bucket)}${where === "start" ? " (sākumā)" : ""}`
        : `${ids.length} auto → ${cargoBucketLabel(plan, bucket)}`;
    change(moveCargoCarsTo(plan, ids, bucket, where), label);
  }

  function exitCars(ids: string[], kind: CargoExitKind) {
    if (!onExitCars || ids.length === 0) return;
    if (!window.confirm(cargoExitConfirmText(kind, ids.map(carLabel)))) return;
    onExitCars(ids, kind);
  }

  function toggleSelected(id: string) {
    setSelected((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
  }

  function endSelect() {
    setSelectMode(false);
    setSelected([]);
    setBulkMenu(false);
  }

  // Pele: vilkšana sākas pēc 5 px (klikšķis paliek klikšķis). Telefons: piespied un turi, tad velc.
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  function onDragStart(e: DragStartEvent) {
    setDragId(String(e.active.id));
    setDragLists(planLists);
    setColorFor(null);
    onRowHover(null);
  }

  function onDragOver(e: DragOverEvent) {
    const overId = e.over ? String(e.over.id) : null;
    if (!overId) return;
    const activeId = String(e.active.id);
    setDragLists((prev) => {
      const cur = prev ?? planLists;
      const from = bucketOfId(cur, activeId);
      const to = bucketOfId(cur, overId);
      if (!from || !to || from === to) return cur;
      const fromList = cur[from].filter((id) => id !== activeId);
      const toList = [...cur[to]];
      const overIndex = toList.indexOf(overId);
      const below =
        e.over && e.active.rect.current.translated
          ? e.active.rect.current.translated.top > e.over.rect.top + e.over.rect.height / 2
          : false;
      const at = overIndex < 0 ? toList.length : overIndex + (below ? 1 : 0);
      toList.splice(at, 0, activeId);
      return { ...cur, [from]: fromList, [to]: toList };
    });
  }

  function finishDrag(e: DragEndEvent | null) {
    const activeId = dragId;
    const cur = dragLists ?? planLists;
    setDragId(null);
    setDragLists(null);
    if (!e || !activeId || !e.over) return;
    const overId = String(e.over.id);
    const bucket = bucketOfId(cur, activeId);
    if (!bucket) return;
    let list = cur[bucket];
    const from = list.indexOf(activeId);
    const to = list.indexOf(overId);
    if (to >= 0 && from !== to) list = arrayMove(list, from, to);
    const index = list.indexOf(activeId);
    const before = planLists[bucket].indexOf(activeId);
    if (bucketOfId(planLists, activeId) === bucket && before === index) return;
    change(moveCargoCar(plan, activeId, bucket, index), `${carLabel(activeId)} → ${cargoBucketLabel(plan, bucket)}, ${index + 1}. vieta`);
  }

  const dragOrder = dragId ? byId.get(dragId) : null;
  const dragBucket = dragId ? bucketOfId(lists, dragId) : null;

  return (
    <aside className={`iriss-log-cargo-card ${sortMode ? "sorting" : ""}`}>
      <div className="flex items-center justify-between gap-2 px-3.5 pb-1 pt-3">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--iriss-ink-2)]">Kravu plāns</p>
        <p className="ml-auto text-[12px] text-[var(--iriss-ink-2)]">{orders.length} auto</p>
        <button
          type="button"
          className="iriss-log-cargo-pill iriss-log-cargo-sortbtn"
          aria-pressed={sortMode}
          onClick={() => setSortMode((v) => !v)}
        >
          {sortMode ? "Gatavs" : "Kārtot"}
        </button>
        <button
          type="button"
          className="iriss-log-cargo-pill"
          aria-pressed={selectMode}
          onClick={() => (selectMode ? endSelect() : setSelectMode(true))}
        >
          {selectMode ? "Gatavs" : "Atzīmēt"}
        </button>
      </div>
      {selectMode ? (
        <div className="iriss-log-cargo-bulk" role="toolbar" aria-label="Atzīmētie auto">
          <span className="text-[12.5px] font-semibold">{selected.length} auto</span>
          <span className="relative ml-auto">
            <button
              type="button"
              className="iriss-log-cargo-pill"
              data-move-toggle=""
              aria-expanded={bulkMenu}
              disabled={selected.length === 0}
              onClick={() => setBulkMenu((v) => !v)}
            >
              Uz ▾
            </button>
            {bulkMenu && selected.length > 0 ? (
              <MoveMenu
                options={moveOptions}
                className="right-0 top-9"
                onPick={(bucket, where) => {
                  moveTo(selected, bucket, where);
                  endSelect();
                }}
                onExit={
                  onExitCars
                    ? (kind) => {
                        setBulkMenu(false);
                        exitCars(selected, kind);
                        endSelect();
                      }
                    : undefined
                }
              />
            ) : null}
          </span>
          <button type="button" className="iriss-log-cargo-pill" onClick={endSelect}>
            Atcelt
          </button>
        </div>
      ) : null}
      {undo ? (
        <div className="iriss-log-cargo-undo" role="status">
          <span className="min-w-0 flex-1 truncate">{undo.label}</span>
          <button type="button" className="iriss-log-cargo-pill" onClick={runUndo}>
            Atsaukt
          </button>
        </div>
      ) : null}
      <DndContext
        sensors={sensors}
        collisionDetection={cargoCollision}
        onDragStart={onDragStart}
        onDragOver={onDragOver}
        onDragEnd={finishDrag}
        onDragCancel={() => finishDrag(null)}
      >
        {cargoBuckets(plan).map((bucket) => {
          const ids = lists[bucket] ?? [];
          const cargoBucket: CargoRouteBucket | null = bucket === "none" ? null : bucket;
          const route = cargoBucket ? cargoRoute(plan, cargoBucket) : null;
          const colorVar = cargoBucketCssColor(plan, bucket);
          const extra = isExtraCargoBucket(bucket) ? bucket : null;
          const rows = (
            <>
            <BucketList
              bucket={bucket}
              addLabel={`+ Pievienot: ${cargoBucketLabel(plan, bucket)}`}
              ids={ids}
              dragging={Boolean(dragId)}
              numbered={Boolean(route?.enabled)}
              renderRow={(id, i) => {
                const order = byId.get(id);
                if (!order) return null;
                const car = carState.get(id);
                const readiness = readinessOn && bucket === "next" ? readinessByCarId?.get(id) : undefined;
                return (
                  <SortableCargoRow
                    key={id}
                    id={id}
                    order={order}
                    number={route?.enabled ? i + 1 : undefined}
                    colorVar={readiness ? READINESS_COLOR[readiness] : colorVar}
                    readiness={readiness}
                    showOnMap={car?.showOnMap ?? true}
                    active={bounceId === id || hoverId === id}
                    colorOpen={colorFor === id}
                    onClick={() => onRowClick(id)}
                    onHover={onRowHover}
                    cardHref={cardHrefByCarId?.[id] ? autoparksSaitesHref(cardHrefByCarId[id]) : undefined}
                    stageLabel={stageLabelByCarId?.[id]}
                    onOpenCabinet={onOpenCabinet ? () => onOpenCabinet(id) : undefined}
                    onToggleMap={() => onPlanChange(setCargoShowOnMap(plan, id, !(car?.showOnMap ?? true)))}
                    onToggleColor={() => setColorFor((cur) => (cur === id ? null : id))}
                    moveOptions={moveOptions}
                    onPickColor={(next, where) => {
                      moveTo([id], next, where);
                      setColorFor(null);
                    }}
                    onExit={
                      onExitCars
                        ? (kind) => {
                            setColorFor(null);
                            exitCars([id], kind);
                          }
                        : undefined
                    }
                    onStep={(delta) => change(moveCargoCarBy(plan, id, delta), `${carLabel(id)} ${delta < 0 ? "↑" : "↓"}`)}
                    canUp={i > 0}
                    canDown={i < ids.length - 1}
                    selectMode={selectMode}
                    selected={selected.includes(id)}
                    onToggleSelected={() => toggleSelected(id)}
                  />
                );
              }}
            />
            {onAddManual && !dragId ? <ManualCarAdd bucket={bucket} onAdd={onAddManual} /> : null}
            </>
          );
          return (
            <section key={bucket} className="border-t border-[var(--iriss-log-line)] first:border-t-0">
              <div className="iriss-log-cargo-head">
                <span className="iriss-log-cargo-dot" style={{ background: colorVar }} />
                {extra && renaming?.id === extra ? (
                  <input
                    className="iriss-log-cargo-rename"
                    value={renaming.name}
                    autoFocus
                    maxLength={40}
                    aria-label="Kravas nosaukums"
                    onChange={(e) => setRenaming({ id: extra, name: e.target.value })}
                    onBlur={() => {
                      onPlanChange(renameCargo(plan, extra, renaming.name));
                      setRenaming(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                      if (e.key === "Escape") setRenaming(null);
                    }}
                  />
                ) : extra ? (
                  <button
                    type="button"
                    className="min-h-9 text-left text-[13px] font-semibold"
                    title="Mainīt nosaukumu"
                    onClick={() => setRenaming({ id: extra, name: cargoBucketLabel(plan, bucket) })}
                  >
                    {cargoBucketLabel(plan, bucket)}
                  </button>
                ) : (
                  <span className="text-[13px] font-semibold">{cargoBucketLabel(plan, bucket)}</span>
                )}
                <span className="text-[12px] text-[var(--iriss-ink-2)]">{ids.length}</span>
                {selectMode && ids.length > 0 ? (
                  <button
                    type="button"
                    className="iriss-log-cargo-pill"
                    onClick={() => {
                      const all = ids.every((x) => selected.includes(x));
                      setSelected((cur) => (all ? cur.filter((x) => !ids.includes(x)) : [...cur, ...ids.filter((x) => !cur.includes(x))]));
                    }}
                  >
                    {ids.every((x) => selected.includes(x)) ? "Noņemt visu" : "Atzīmēt visu"}
                  </button>
                ) : null}
                {extra && ids.length === 0 ? (
                  <button
                    type="button"
                    className="iriss-log-cargo-pill"
                    aria-label={`Dzēst kravu ${cargoBucketLabel(plan, bucket)}`}
                    onClick={() => change(removeCargo(plan, extra), `Dzēsta krava: ${cargoBucketLabel(plan, bucket)}`)}
                  >
                    Dzēst
                  </button>
                ) : null}
                {route ? (
                  <span className="ml-auto flex items-center gap-3">
                  <label className="flex items-center gap-2 text-[12px] font-medium">
                    Maršruts
                    <button
                      type="button"
                      aria-label="Maršruts"
                      aria-pressed={route.enabled}
                      className={`iriss-log-switch ${route.enabled ? "on" : ""}`}
                      style={route.enabled ? { background: colorVar } : undefined}
                      onClick={() => {
                        if (!cargoBucket) return;
                        // Līniju pārrēķina Loģistikas dzīvais maršruts, kad ir ko savienot.
                        onPlanChange(setCargoRouteEnabled(plan, cargoBucket, !route.enabled));
                      }}
                    />
                  </label>
                  {bucket === "next" && onToggleReadiness ? (
                    <label className="flex items-center gap-2 text-[12px] font-medium">
                      Gatavība
                      <button
                        type="button"
                        role="switch"
                        aria-label="Gatavība"
                        aria-checked={readinessOn}
                        data-testid="toggle-readiness-colors"
                        className={`iriss-log-switch ${readinessOn ? "on" : ""}`}
                        style={readinessOn ? { background: READINESS_COLOR.paid } : undefined}
                        onClick={onToggleReadiness}
                      />
                    </label>
                  ) : null}
                  </span>
                ) : null}
              </div>
              {route?.enabled && cargoBucket ? (
                <RouteBlock
                  bucket={cargoBucket}
                  plan={plan}
                  rows={ids.map((carId) => ({ carId }))}
                  byId={byId}
                  templates={templates}
                  addressFor={addressFor}
                  setAddressFor={setAddressFor}
                  onPlanChange={onPlanChange}
                  onRefreshDirections={(base) => onRefreshDirections(cargoBucket, base)}
                  busy={routeUi?.[cargoBucket]?.busy ?? false}
                  onTemplatesChanged={onTemplatesChanged ?? (() => undefined)}
                  error={routeUi?.[cargoBucket]?.notice ?? ""}
                >
                  {rows}
                </RouteBlock>
              ) : (
                rows
              )}
            </section>
          );
        })}
        {/* Nils 04.11 (makets LogKravas 4): kravas - cik vajag. */}
        <div className="px-3.5 py-2.5">
          <button
            type="button"
            className="iriss-log-cargo-pill"
            onClick={() => {
              const res = addCargo(plan);
              if (!res.id) return;
              onPlanChange(res.plan);
              setRenaming({ id: res.id, name: cargoBucketLabel(res.plan, res.id) });
            }}
          >
            + Jauna krava
          </button>
        </div>
        {/* Nils 29.10 «bloks seko peles kursoram»: kravu kolonnai ir backdrop-filter (stikla kartītes), kas
            salauž position:fixed - peldošā kartīte bija ārpus ekrāna. Tāpēc DragOverlay portālā uz <body>. */}
        {portalReady
          ? createPortal(
              <DragOverlay dropAnimation={{ duration: 160, easing: "ease-out" }} zIndex={1000}>
                {dragOrder && dragBucket ? (
                  // .iriss-log-screen - tikai Loģistikas krāsu mainīgie (portālā ārpus saknes tie citādi pazūd).
                  <div className="iriss-log-screen">
                    <div className="iriss-log-cargo-row overlay">
                      <span className="iriss-log-cargo-dot" style={{ background: cargoBucketCssColor(plan, dragBucket) }} />
                      <CargoRowText order={dragOrder} />
                    </div>
                  </div>
                ) : null}
              </DragOverlay>,
              document.body,
            )
          : null}
      </DndContext>
    </aside>
  );
}

function BucketList({
  bucket,
  addLabel,
  ids,
  dragging,
  numbered,
  renderRow,
}: {
  bucket: CargoBucket;
  addLabel: string;
  ids: string[];
  dragging: boolean;
  numbered: boolean;
  renderRow: (id: string, index: number) => ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: `bucket:${bucket}` });
  return (
    <SortableContext items={ids} strategy={verticalListSortingStrategy}>
      <ul ref={setNodeRef} className={`iriss-log-cargo-list ${numbered ? "numbered" : ""} ${dragging && isOver ? "over" : ""}`}>
        {ids.map((id, i) => renderRow(id, i))}
        {ids.length === 0 ? (
          <li className={`iriss-log-cargo-drop ${dragging ? "live" : ""}`}>
            {dragging ? addLabel : "Ievelc auto šeit"}
          </li>
        ) : null}
      </ul>
    </SortableContext>
  );
}

function CargoRowText({ order }: { order: LogisticsOrder }) {
  const place = [formatLogisticsPostal(order.pickupSnapshot), order.pickupSnapshot?.city].filter(Boolean).join(" ") || order.pickupAddress;
  return (
    <>
      <span className="min-w-0 flex-1">
        <span className="iriss-log-cargo-title block text-[14px] font-semibold leading-tight">{logisticsCarTitle(order)}</span>
        <span className="mt-0.5 block truncate text-[12px] leading-tight text-[var(--iriss-ink-2)]">{place || "Pickup vieta nav norādīta"}</span>
      </span>
      <span className="iriss-log-cargo-logo">
        {order.source === "manual" ? <span className="iriss-log-manual-chip">Cits klients</span> : order.auction ? <IrissAuctionLogo name={order.auction} /> : null}
      </span>
    </>
  );
}

/**
 * Telefona posma ikona (Nils 27.10, makets C1): pulkstenis = Gaida, kalendārs = Ieplānots,
 * kravas auto = Ceļā, māja ar ķeksi = Atvests. Bez teksta - posmus Nils zina no galvas.
 */
export function CargoStageIcon({ label }: { label: string }) {
  const common = { width: 22, height: 22, viewBox: "0 0 24 24", fill: "none", strokeWidth: 1.9, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  if (label === "Ieplānots") {
    return (
      <svg {...common} stroke="var(--iriss-info)" aria-hidden>
        <rect x="4" y="5" width="16" height="15" rx="2" />
        <path d="M4 10h16M8 3v4M16 3v4" />
      </svg>
    );
  }
  if (label === "Ceļā") {
    return (
      <svg {...common} stroke="var(--iriss-info)" aria-hidden>
        <path d="M3 7h11v9H3zM14 10h4l3 3v3h-7" />
        <circle cx="7" cy="17" r="1.6" />
        <circle cx="17" cy="17" r="1.6" />
      </svg>
    );
  }
  if (label === "Atvests") {
    return (
      <svg {...common} stroke="var(--iriss-ok)" aria-hidden>
        <path d="M4 11l8-6 8 6v9H4z" />
        <path d="M9 15l2 2 4-4" />
      </svg>
    );
  }
  return (
    <svg {...common} stroke="var(--iriss-ink-3)" aria-hidden>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </svg>
  );
}

/** Telefonā (≤767 px) rindas pieskāriens atver auto kabinetu; datorā - kā līdz šim (iezīmē kartē). */
function isPhoneViewport(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches;
}

/** Iekšējās pogas nesāk vilkšanu (pele, pieskāriens, tastatūra). */
const stopDragStart = {
  onMouseDown: (e: { stopPropagation: () => void }) => e.stopPropagation(),
  onTouchStart: (e: { stopPropagation: () => void }) => e.stopPropagation(),
  onKeyDown: (e: { stopPropagation: () => void }) => e.stopPropagation(),
};

function SortableCargoRow({
  id,
  order,
  number,
  colorVar,
  readiness,
  showOnMap,
  active,
  colorOpen,
  onClick,
  onHover,
  onToggleMap,
  onToggleColor,
  onPickColor,
  onExit,
  moveOptions,
  cardHref,
  stageLabel,
  onOpenCabinet,
  onStep,
  canUp,
  canDown,
  selectMode,
  selected,
  onToggleSelected,
}: {
  id: string;
  order: LogisticsOrder;
  number?: number;
  colorVar: string;
  readiness?: ReadinessKind;
  showOnMap: boolean;
  active: boolean;
  colorOpen: boolean;
  onClick: () => void;
  onHover: (id: string | null) => void;
  onToggleMap: () => void;
  onToggleColor: () => void;
  onPickColor: (bucket: CargoBucket, where: "start" | "end") => void;
  onExit?: (kind: CargoExitKind) => void;
  moveOptions: MoveOption[];
  onStep: (delta: -1 | 1) => void;
  canUp: boolean;
  canDown: boolean;
  selectMode: boolean;
  selected: boolean;
  onToggleSelected: () => void;
  /** Autoparka auto kartīte (posms "Ceļā" -> galvenā auto kartīte). */
  cardHref?: string;
  stageLabel?: string;
  onOpenCabinet?: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
  return (
    <li
      ref={setNodeRef}
      className="relative"
      style={{ transform: CSS.Transform.toString(transform), transition }}
    >
      <div
        className={`iriss-log-cargo-row ${active ? "active" : ""} ${isDragging ? "dragging" : ""} ${selected ? "selected" : ""}`}
        {...attributes}
        {...listeners}
        aria-roledescription="velkama kartīte"
        onClick={() => {
          if (selectMode) onToggleSelected();
          else if (onOpenCabinet && isPhoneViewport()) onOpenCabinet();
          else onClick();
        }}
        onMouseEnter={() => onHover(id)}
        onMouseLeave={() => onHover(null)}
      >
        {number != null ? <span className="iriss-log-cargo-num">{number}</span> : null}
        {selectMode ? (
          <input
            type="checkbox"
            className="iriss-log-cargo-check"
            checked={selected}
            aria-label={`Atzīmēt ${logisticsCarTitle(order)}`}
            {...stopDragStart}
            onClick={(e) => e.stopPropagation()}
            onChange={onToggleSelected}
          />
        ) : null}
        <button
          type="button"
          className="iriss-log-cargo-dot-btn"
          aria-label="Mainīt kravu"
          {...stopDragStart}
          onClick={(e) => {
            e.stopPropagation();
            onToggleColor();
          }}
        >
          <span className="iriss-log-cargo-dot" style={{ background: colorVar }} />
        </button>
        <CargoRowText order={order} />
        {isLogisticsOrderOtherCompany(order) ? <span className="iriss-log-cargo-archive-tag">{LOGISTICS_OTHER_COMPANY_LV}</span> : null}
        {/* Nils 02.11 (makets LogKravas): ↑ ↓ un «Uz ▾» bez vilkšanas (telefonā vilkšana nav ērta).
            Enkurs: ar peli panelis parādās pa kreisi no posma ikonas un acs, tās nepārsedz (Nils 17.11). */}
        <span className="iriss-log-cargo-move-anchor">
        <span className="iriss-log-cargo-move" {...stopDragStart}>
          <button
            type="button"
            aria-label="Vienu vietu uz augšu"
            disabled={!canUp}
            onClick={(e) => {
              e.stopPropagation();
              onStep(-1);
            }}
          >
            ↑
          </button>
          <button
            type="button"
            aria-label="Vienu vietu uz leju"
            disabled={!canDown}
            onClick={(e) => {
              e.stopPropagation();
              onStep(1);
            }}
          >
            ↓
          </button>
          <button
            type="button"
            className="uz"
            data-move-toggle=""
            aria-label="Pārvietot uz kravu"
            aria-expanded={colorOpen}
            onClick={(e) => {
              e.stopPropagation();
              onToggleColor();
            }}
          >
            Uz ▾
          </button>
        </span>
        </span>
        {readiness ? (
          <span className={`iriss-log-ready-chip ${readiness}`} data-readiness={readiness}>
            {READINESS_LV[readiness]}
          </span>
        ) : null}
        {stageLabel && onOpenCabinet ? (
          <button
            type="button"
            className="iriss-log-stage-chip"
            title="Atvērt auto kabinetu: statuss, dokumenti, Uz Autoparku"
            {...stopDragStart}
            onClick={(e) => {
              e.stopPropagation();
              onOpenCabinet();
            }}
          >
            {stageLabel}
          </button>
        ) : null}
        {/* Telefonā posms ir ikona (teksta čipi, logo, Kartīte un slēdzis paslēpti CSS; tie ir kabinetā). */}
        {onOpenCabinet ? (
          <button
            type="button"
            className="iriss-log-stage-icon"
            aria-label={`Posms: ${stageLabel ?? "Gaida"}. Atvērt auto kabinetu`}
            title={`${stageLabel ?? "Gaida"} - atvērt kabinetu`}
            {...stopDragStart}
            onClick={(e) => {
              e.stopPropagation();
              onOpenCabinet();
            }}
          >
            <CargoStageIcon label={stageLabel ?? "Gaida"} />
          </button>
        ) : (
          <span className="iriss-log-stage-icon" role="img" aria-label={`Posms: ${stageLabel ?? "Gaida"}`}>
            <CargoStageIcon label={stageLabel ?? "Gaida"} />
          </span>
        )}
        {cardHref ? (
          <a href={cardHref} className="iriss-log-card-link" {...stopDragStart} onClick={(e) => e.stopPropagation()}>
            Kartīte
          </a>
        ) : null}
        <button
          type="button"
          role="switch"
          aria-checked={showOnMap}
          aria-label="Rādīt kartē"
          title={showOnMap ? "Rāda kartē" : "Nerāda kartē"}
          className={`iriss-log-eye ${showOnMap ? "on" : ""}`}
          {...stopDragStart}
          onClick={(e) => {
            e.stopPropagation();
            onToggleMap();
          }}
        >
          {/* Acs (Nils 27.10, makets A): rāda/paslēpj auto kartē; slēdža vietā, aizņem mazāk vietas. */}
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7z" />
            <circle cx="12" cy="12" r="3" />
            {showOnMap ? null : <path d="M4 4l16 16" />}
          </svg>
        </button>
      </div>
      {colorOpen ? <MoveMenu options={moveOptions} className="right-2 top-11" onPick={onPickColor} onExit={onExit} /> : null}
    </li>
  );
}

function ManualCarAdd({ bucket, onAdd }: { bucket: CargoBucket; onAdd: (bucket: CargoBucket, input: ManualCarInput) => Promise<boolean> }) {
  const [open, setOpen] = useState(false);
  const [make, setMake] = useState("");
  const [model, setModel] = useState("");
  const [client, setClient] = useState("");
  const [picked, setPicked] = useState<PickedAddress | null>(null);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  function reset() {
    setOpen(false);
    setMake("");
    setModel("");
    setClient("");
    setPicked(null);
    setNotice("");
  }

  async function save() {
    if (!make.trim()) return setNotice("Ieraksti marku.");
    if (!picked) return setNotice("Atrodi un izvēlies adresi, lai auto ir kartē.");
    setBusy(true);
    const ok = await onAdd(bucket, { make: make.trim(), model: model.trim(), client: client.trim(), address: picked.formatted, lat: picked.lat, lng: picked.lng });
    setBusy(false);
    if (ok) reset();
    else setNotice("Neizdevās saglabāt.");
  }

  if (!open) {
    return (
      <button type="button" className="iriss-log-manual-add" onClick={() => setOpen(true)}>
        + Cits auto ar roku
      </button>
    );
  }
  return (
    <div className="iriss-log-manual-form">
      <p className="text-[13px] font-semibold">Cita klienta auto</p>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <input className="iriss-log-manual-input" value={make} onChange={(e) => setMake(e.target.value)} placeholder="Marka" autoFocus aria-label="Marka" />
        <input className="iriss-log-manual-input" value={model} onChange={(e) => setModel(e.target.value)} placeholder="Modelis" aria-label="Modelis" />
      </div>
      <input className="iriss-log-manual-input mt-2 w-full" value={client} onChange={(e) => setClient(e.target.value)} placeholder="Klients vai piezīme (nav obligāti)" aria-label="Klients vai piezīme (nav obligāti)" />
      <div className="mt-2">
        <IrissAddressAutocomplete
          placeholder="Adrese: sāc rakstīt iela, pilsēta vai indekss"
          onPick={(a) => {
            setPicked(a);
            setNotice("");
          }}
        />
        {picked ? <p className="mt-1 truncate text-[12px] text-[var(--iriss-ok)]">Kartē: {picked.formatted}</p> : null}
      </div>
      {notice ? <p className="mt-1.5 text-[12px] text-[var(--iriss-ink-2)]">{notice}</p> : null}
      <div className="mt-2.5 flex justify-end gap-2">
        <button type="button" className="iriss-log-btn-sec h-9 min-h-9 px-3 text-[12.5px]" onClick={reset}>
          Atcelt
        </button>
        <button type="button" className="iriss-log-btn-dark h-9 min-h-9 px-3 text-[12.5px]" disabled={busy || !picked || !make.trim()} onClick={() => void save()}>
          Pievienot kravai
        </button>
      </div>
    </div>
  );
}

/**
 * Aizver izvēlni, ja pieskaras vai klikšķina ārpus tās (un ārpus «Uz ▾» pogām, kas pašas pārslēdz), vai nospiež Esc.
 * Pieskāriens citas rindas «Uz ▾» aizver veco un atver jauno ar to pašu pieskārienu.
 */
export function keepsMoveMenuOpen(target: unknown): boolean {
  const el = target as { closest?: (sel: string) => unknown } | null;
  return typeof el?.closest === "function" && el.closest(".iriss-log-cargo-menu, [data-move-toggle]") != null;
}

function useCloseOnOutside(open: boolean, close: () => void) {
  const closeRef = useRef(close);
  closeRef.current = close;
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: Event) => {
      if (!keepsMoveMenuOpen(e.target)) closeRef.current();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeRef.current();
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
}

/** «Uz ▾»: uz jebkuru kravu (beigās) vai kravas sākumā. */
type MoveOption = { bucket: CargoBucket; label: string; color: string };

export function MoveMenu({
  options,
  onPick,
  onExit,
  className,
}: {
  options: MoveOption[];
  onPick: (bucket: CargoBucket, where: "start" | "end") => void;
  /** Auto aiziet no Loģistikas (uz Autoparku vai arhīvā kā cita SIA). */
  onExit?: (kind: CargoExitKind) => void;
  className: string;
}) {
  return (
    <div className={`iriss-log-cargo-menu ${className}`} role="menu">
      {options.map(({ bucket, label, color }) => (
        <div key={bucket} className="flex items-center gap-1">
          <button
            type="button"
            role="menuitem"
            className="flex min-w-0 flex-1 items-center gap-2 rounded-[10px] px-2.5 py-2 text-left text-[13px]"
            onClick={() => onPick(bucket, "end")}
          >
            <span className="iriss-log-cargo-dot" style={{ background: color }} />
            {label}
          </button>
          <button
            type="button"
            role="menuitem"
            title={`${label} - sākumā`}
            aria-label={`${label} - sākumā`}
            className="rounded-[10px] px-2 py-2 text-[12px] text-[var(--iriss-ink-2)]"
            onClick={() => onPick(bucket, "start")}
          >
            ⤒ sākumā
          </button>
        </div>
      ))}
      {onExit ? (
        <>
          <div className="iriss-log-cargo-menu-sep" role="separator" />
          {CARGO_EXIT_KINDS.map((kind) => (
            <button
              key={kind}
              type="button"
              role="menuitem"
              className={`iriss-log-cargo-menu-exit ${kind === "other_company" ? "danger" : ""}`}
              onClick={() => onExit(kind)}
            >
              <ExitIcon kind={kind} />
              {CARGO_EXIT_LV[kind]}
            </button>
          ))}
        </>
      ) : null}
    </div>
  );
}

function ExitIcon({ kind }: { kind: CargoExitKind }) {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {kind === "autoparks" ? (
        <>
          <rect x="4" y="4" width="16" height="16" rx="4" />
          <path d="M10 16V8h3a2.5 2.5 0 0 1 0 5h-3" />
        </>
      ) : (
        <path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12" />
      )}
    </svg>
  );
}

function RouteBlock({
  bucket,
  plan,
  rows,
  byId,
  templates,
  addressFor,
  setAddressFor,
  onPlanChange,
  onRefreshDirections,
  busy,
  error,
  onTemplatesChanged,
  children,
}: {
  bucket: CargoRouteBucket;
  plan: CargoPlanState;
  rows: { carId: string }[];
  byId: Map<string, LogisticsOrder>;
  templates: CargoRouteTemplate[];
  addressFor: { bucket: CargoRouteBucket; end: "start" | "end" } | null;
  setAddressFor: (v: { bucket: CargoRouteBucket; end: "start" | "end" } | null) => void;
  onPlanChange: (plan: CargoPlanState) => void;
  onRefreshDirections: (base?: CargoPlanState) => void;
  busy: boolean;
  error: string;
  onTemplatesChanged: () => void;
  children: ReactNode;
}) {
  const route = cargoRoute(plan, bucket);
  // Tie paši punkti kā pieprasījumā (ar caurbraucamajiem punktiem), lai "novecojis" neiedegas bez iemesla.
  const points = cargoRoutePoints(plan, bucket, [...byId.values()]);
  const mapsUrl = logisticsGoogleMapsDirUrl(points);
  const hasLine = route.path.length > 1;
  const stale = hasLine && route.pathKey !== cargoRoutePointsKey(points);

  return (
    <div className="px-3.5 pb-3">
      <EndpointRow
        label="Sākums"
        empty="+ Pievienot sākumu"
        value={route.start}
        open={addressFor?.bucket === bucket && addressFor.end === "start"}
        templates={templates}
        onOpen={() => setAddressFor({ bucket, end: "start" })}
        onClose={() => setAddressFor(null)}
        onTemplatesChanged={onTemplatesChanged}
        onPick={(v) => {
          onPlanChange(setCargoRouteEndpoint(plan, bucket, "start", v));
          setAddressFor(null);
        }}
      />
      <div className="-mx-3.5">{children}</div>
      <EndpointRow
        label="Beigas"
        empty="+ Pievienot beigas"
        value={route.end}
        open={addressFor?.bucket === bucket && addressFor.end === "end"}
        templates={templates}
        onOpen={() => setAddressFor({ bucket, end: "end" })}
        onClose={() => setAddressFor(null)}
        onTemplatesChanged={onTemplatesChanged}
        onPick={(v) => {
          onPlanChange(setCargoRouteEndpoint(plan, bucket, "end", v));
          setAddressFor(null);
        }}
      />
      <div className="mt-3 flex items-end justify-between gap-2">
        <div>
          <p className="text-[22px] font-semibold tracking-tight">{formatCargoKm(route.distanceKm) || "- km"}</p>
          <p className="text-[12px] text-[var(--iriss-ink-2)]">{formatCargoDuration(route.durationMin) || "laiks pēc aprēķina"}</p>
        </div>
        {hasLine && !stale ? <p className="text-[12px] font-medium text-[var(--iriss-ok)]">Maršruts ir kartē</p> : null}
      </div>
      {error ? (
        <p className="mt-2 rounded-[10px] bg-[#fdecea] px-2.5 py-2 text-[12.5px] text-[#9b1c13]" role="alert">
          {error}
        </p>
      ) : null}
      {hasLine ? (
        <p className="mt-2 text-[12px] leading-snug text-[var(--iriss-ink-2)]">
          Lai maršruts iet pa citu ceļu (piem. automaģistrāli), pieskaries zilajai līnijai kartē un pavelc punktu uz vajadzīgo ceļu. Pieskāriens punktam to noņem.
          {route.via.length > 0 ? ` Caurbraucamie punkti: ${route.via.length}.` : ""}
        </p>
      ) : null}
      {stale ? (
        <p className="mt-2 rounded-[10px] bg-[#fffbeb] px-2.5 py-2 text-[12.5px] text-[#92400e]">
          Kravā mainījās auto vai secība. Pārrēķini, lai līnija kartē atbilst.
        </p>
      ) : null}
      <div className="mt-2 flex flex-wrap gap-2">
        <button
          type="button"
          className="iriss-log-btn-dark"
          disabled={points.length < 2 || busy}
          title={points.length < 2 ? "Vajag vismaz 2 punktus ar adresi" : undefined}
          onClick={() => onRefreshDirections()}
        >
          {busy ? "Sastāda…" : !hasLine ? "Sastādīt maršrutu kartē" : stale ? "Pārrēķināt maršrutu" : "Pārrēķināt"}
        </button>
        {mapsUrl ? (
          <a href={mapsUrl} target="_blank" rel="noopener noreferrer" className="iriss-log-btn-sec">
            Atvērt Google Maps
          </a>
        ) : (
          <span className="iriss-log-btn-sec opacity-40">Atvērt Google Maps</span>
        )}
        <DriverLinkButton bucket={bucket} title={cargoBucketLabel(plan, bucket)} disabled={rows.length === 0} />
      </div>
    </div>
  );
}

/** Tikai lasāma saite šoferim (pieturas, adreses, navigācija). Kopīgo caur iPhone kopīgošanu vai nokopē. */
function DriverLinkButton({ bucket, title, disabled }: { bucket: CargoRouteBucket; title: string; disabled: boolean }) {
  const [state, setState] = useState<"idle" | "busy" | "copied" | "revoked" | "error">("idle");

  async function share() {
    setState("busy");
    try {
      const res = await fetch("/api/admin/iriss-logistics/driver-link", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ bucket }),
      });
      const data = (await res.json().catch(() => null)) as { path?: string } | null;
      if (!res.ok || !data?.path) throw new Error("create");
      const url = `${window.location.origin}${data.path}`;
      if (typeof navigator.share === "function") {
        await navigator.share({ title, url }).catch(() => undefined);
        setState("idle");
        return;
      }
      await navigator.clipboard.writeText(url);
      setState("copied");
    } catch {
      setState("error");
    }
  }

  async function revoke() {
    if (!window.confirm("Atsaukt visas šīs kravas šofera saites?")) return;
    setState("busy");
    const res = await fetch("/api/admin/iriss-logistics/driver-link", {
      method: "DELETE",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ bucket }),
    }).catch(() => null);
    setState(res?.ok ? "revoked" : "error");
  }

  return (
    <>
      <button type="button" className="iriss-log-btn-sec" disabled={disabled || state === "busy"} onClick={() => void share()}>
        {state === "copied" ? "Saite nokopēta" : "Saite šoferim"}
      </button>
      <button
        type="button"
        className="text-[12px] font-medium text-[var(--iriss-ink-2)] underline decoration-dotted underline-offset-2"
        disabled={state === "busy"}
        onClick={() => void revoke()}
      >
        {state === "revoked" ? "Saites atsauktas" : "Atsaukt saites"}
      </button>
      {state === "error" ? (
        <p className="w-full text-[12.5px] text-[#9b1c13]" role="alert">
          Neizdevās. Vajag rakstīšanas tiesības loģistikā.
        </p>
      ) : null}
    </>
  );
}

function TemplateIcon({ type }: { type: RouteTemplateType }) {
  if (type === "port") {
    return (
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <circle cx="12" cy="5" r="2" />
        <path d="M12 7v14M5 12H3a9 9 0 0 0 18 0h-2M8 10h8" />
      </svg>
    );
  }
  if (type === "border") {
    return (
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M5 21V4M5 4h11l-2 4 2 4H5" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
      <path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z" />
      <circle cx="12" cy="9.5" r="2.5" />
    </svg>
  );
}

function TemplateEditor({
  tpl,
  onDone,
  onTemplatesChanged,
}: {
  tpl: CargoRouteTemplate;
  onDone: () => void;
  onTemplatesChanged: () => void;
}) {
  const [name, setName] = useState(tpl.name);
  const [type, setType] = useState<RouteTemplateType>(tpl.type);
  const [picked, setPicked] = useState<PickedAddress | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const url = `/api/admin/iriss-logistics/route-templates/${encodeURIComponent(tpl.id)}`;

  async function save() {
    if (!name.trim()) return setError("Ieraksti nosaukumu.");
    setBusy(true);
    const res = await fetch(url, {
      method: "PATCH",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: name.trim(), type, ...(picked ? { address: picked.formatted, lat: picked.lat, lng: picked.lng } : {}) }),
    }).catch(() => null);
    setBusy(false);
    if (!res?.ok) return setError("Neizdevās saglabāt.");
    onTemplatesChanged();
    onDone();
  }

  async function remove() {
    if (!window.confirm(`Dzēst šablonu "${tpl.name}"?`)) return;
    setBusy(true);
    const res = await fetch(url, { method: "DELETE", credentials: "include" }).catch(() => null);
    setBusy(false);
    if (!res?.ok) return setError("Neizdevās dzēst.");
    onTemplatesChanged();
    onDone();
  }

  return (
    <div className="iriss-log-tpl-edit">
      <div className="flex gap-2">
        <input className="iriss-log-manual-input min-w-0 flex-1" value={name} onChange={(e) => setName(e.target.value)} placeholder="Nosaukums" autoFocus aria-label="Nosaukums" />
        <select className="iriss-log-manual-input" value={type} onChange={(e) => setType(e.target.value as RouteTemplateType)} aria-label="Veids">
          {ROUTE_TEMPLATE_TYPES.map((t) => (
            <option key={t} value={t}>
              {ROUTE_TEMPLATE_TYPE_LV[t]}
            </option>
          ))}
        </select>
      </div>
      <div className="mt-2">
        <IrissAddressAutocomplete defaultValue={tpl.address} placeholder="Adrese" onPick={setPicked} />
        {picked ? <p className="mt-1 text-[12px] text-[var(--iriss-ok)]">Jaunā adrese: {picked.formatted}</p> : null}
      </div>
      {error ? <p className="mt-1.5 text-[12px] text-[#c2362b]">{error}</p> : null}
      <div className="mt-2 flex items-center gap-2">
        <button type="button" className="text-[12.5px] font-medium text-[#c2362b]" disabled={busy} onClick={() => void remove()}>
          Dzēst
        </button>
        <span className="flex-1" />
        <button type="button" className="iriss-log-btn-sec h-9 min-h-9 px-3 text-[12.5px]" onClick={onDone}>
          Atcelt
        </button>
        <button type="button" className="iriss-log-btn-dark h-9 min-h-9 px-3 text-[12.5px]" disabled={busy} onClick={() => void save()}>
          Saglabāt
        </button>
      </div>
    </div>
  );
}

function EndpointRow({
  label,
  empty,
  value,
  open,
  templates,
  onOpen,
  onClose,
  onPick,
  onTemplatesChanged,
}: {
  label: string;
  empty: string;
  value: CargoRouteEndpoint | null;
  open: boolean;
  templates: CargoRouteTemplate[];
  onOpen: () => void;
  onClose: () => void;
  onPick: (v: CargoRouteEndpoint | null) => void;
  onTemplatesChanged: () => void;
}) {
  const [saveTpl, setSaveTpl] = useState(false);
  const [tplName, setTplName] = useState("");
  const [editId, setEditId] = useState<string | null>(null);

  async function pickAddress(addr: PickedAddress) {
    const point: CargoRouteEndpoint = {
      label: addr.name || addr.formatted,
      address: addr.formatted,
      lat: addr.lat,
      lng: addr.lng,
      type: "other",
      templateId: "",
    };
    if (saveTpl) {
      const res = await fetch("/api/admin/iriss-logistics/route-templates", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: tplName.trim() || addr.name || addr.formatted, address: addr.formatted, lat: addr.lat, lng: addr.lng, type: "other" }),
      }).catch(() => null);
      const body = (res?.ok ? await res.json().catch(() => ({})) : {}) as { template?: CargoRouteTemplate };
      if (body.template) point.templateId = body.template.id;
      if (body.template) point.label = body.template.name;
      onTemplatesChanged();
    }
    onPick(point);
  }

  if (!value && !open) {
    return (
      <button type="button" className="iriss-log-endpoint-add" onClick={onOpen}>
        {empty}
      </button>
    );
  }
  if (value && !open) {
    return (
      <div className="iriss-log-endpoint">
        <span className="iriss-log-tpl-icon">
          <TemplateIcon type={value.type} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[11px] font-semibold uppercase tracking-wide text-[var(--iriss-ink-2)]">{label}</span>
          <span className="block truncate text-[14px] font-semibold">{value.label || value.address}</span>
        </span>
        <button type="button" className="text-[12.5px] font-medium text-[var(--iriss-log-focus)]" onClick={onOpen}>
          Mainīt
        </button>
        <button type="button" className="px-1 text-[13px] text-[var(--iriss-ink-2)]" onClick={() => onPick(null)} aria-label="Noņemt">
          ✕
        </button>
      </div>
    );
  }
  return (
    <div className="iriss-log-endpoint-picker">
      <div className="flex items-center justify-between px-0.5">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--iriss-ink-2)]">{label}: šabloni</p>
        <button type="button" className="text-[12.5px] font-medium text-[var(--iriss-ink-2)]" onClick={onClose}>
          Aizvērt
        </button>
      </div>
      <ul className="mt-1.5 space-y-1.5">
        {templates.map((tpl) =>
          editId === tpl.id ? (
            <li key={tpl.id}>
              <TemplateEditor tpl={tpl} onDone={() => setEditId(null)} onTemplatesChanged={onTemplatesChanged} />
            </li>
          ) : (
            <li key={tpl.id} className="iriss-log-tpl">
              <button type="button" className="iriss-log-tpl-pick" onClick={() => onPick(endpointFromTemplate(tpl))}>
                <span className="iriss-log-tpl-icon">
                  <TemplateIcon type={tpl.type} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] font-semibold">{tpl.name}</span>
                  <span className="block truncate text-[12px] text-[var(--iriss-ink-2)]">{tpl.address}</span>
                </span>
              </button>
              <button type="button" className="iriss-log-tpl-edit-btn" aria-label={`Labot ${tpl.name}`} title="Labot" onClick={() => setEditId(tpl.id)}>
                <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4" />
                </svg>
              </button>
            </li>
          ),
        )}
      </ul>
      <p className="mt-3 px-0.5 text-[11px] font-semibold uppercase tracking-wide text-[var(--iriss-ink-2)]">Cita adrese</p>
      <div className="mt-1.5">
        <IrissAddressAutocomplete placeholder="Sāc rakstīt adresi vai vietu" onPick={(a) => void pickAddress(a)} />
      </div>
      <label className="mt-2 flex items-center gap-2 px-0.5 text-[12.5px]">
        <input type="checkbox" className="h-4 w-4 accent-[var(--iriss-ink)]" checked={saveTpl} onChange={(e) => setSaveTpl(e.target.checked)} />
        Saglabāt kā šablonu
      </label>
      {saveTpl ? (
        <input className="iriss-log-manual-input mt-1.5 w-full" value={tplName} onChange={(e) => setTplName(e.target.value)} placeholder="Šablona nosaukums, piem. Rostoka" aria-label="Šablona nosaukums, piem. Rostoka" />
      ) : null}
    </div>
  );
}
