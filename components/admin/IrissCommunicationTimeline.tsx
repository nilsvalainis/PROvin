"use client";

import { FilterChips, Grp, Row } from "@/components/admin/ios/ui";
import { IRISS_COMM_CHANNEL_LV, IRISS_COMM_CHANNELS, filterIrissCommunicationTimeline, type IrissCommFilter, type IrissCommTimelineItem } from "@/lib/iriss-communication-timeline";
import { IRISS_COMM_TYPE_FILTERS, formatIrissCommDateLeft, irissCommTypeMatches, type IrissCommTypeFilter } from "@/lib/iriss-order-comm-view";

const TYPE_LABEL: Record<IrissCommTypeFilter, string> = { all: "Viss", sent: "Nosūtīts", answered: "Klienta atbilde", missed: "Neatzīmēts zvans" };

/** Saziņas laika josla: filtri vienā rindā, notikumi rindās. Tukšus kanālus filtrā nerāda. */
export function IrissCommunicationTimeline({
  items,
  filter,
  onFilter,
  typeFilter = "all",
  onTypeFilter,
}: {
  items: readonly IrissCommTimelineItem[];
  filter: IrissCommFilter;
  onFilter: (next: IrissCommFilter) => void;
  typeFilter?: IrissCommTypeFilter;
  onTypeFilter?: (next: IrissCommTypeFilter) => void;
}) {
  const shown = filterIrissCommunicationTimeline(items, filter).filter((row) => irissCommTypeMatches(row, typeFilter));
  const count = (id: IrissCommFilter) => filterIrissCommunicationTimeline(items, id).length;
  const channels = IRISS_COMM_CHANNELS.filter((id) => id === "all" || id === filter || count(id) > 0);
  const types = IRISS_COMM_TYPE_FILTERS.filter((t) => t.id !== "all" && (t.id === typeFilter || items.some((row) => irissCommTypeMatches(row, t.id))));
  return (
    <>
      <FilterChips
        label="Komunikācijas filtri"
        items={[
          ...channels.map((id) => ({ id, label: IRISS_COMM_CHANNEL_LV[id], count: count(id), on: filter === id, onClick: () => onFilter(id) })),
          ...(onTypeFilter ? types.map((t) => ({ id: `tips-${t.id}`, label: TYPE_LABEL[t.id], on: typeFilter === t.id, onClick: () => onTypeFilter(typeFilter === t.id ? "all" : t.id) })) : []),
        ]}
      />
      <Grp>
        {shown.length === 0 ? <Row tt="Šajā filtrā ierakstu nav" /> : null}
        {shown.map((row) => {
          const when = formatIrissCommDateLeft(row.stamp);
          return <Row key={row.id} tt={row.title} sb={[row.statusLabel, row.durationMin ? `${row.durationMin} min` : "", row.body ?? ""].filter(Boolean).join(" · ")} val={[when.date, when.time].filter(Boolean).join(" ")} />;
        })}
      </Grp>
    </>
  );
}
