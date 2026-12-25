"use client";

/** «Ātrā pārbaude» telefonā: ievades forma, numuri, avotu izvēle un vēsture (tikai zīmē, stāvoklis ir lapā). */

import { Field, Gh, Grp, IconBtn, iosStyles, Row, Segments, SwitchRow } from "@/components/admin/ios/ui";
import {
  ATRA_PAID_SOURCES,
  ATRA_POTENTIAL_LABEL,
  atraHistoryDate,
  atraShortVin,
  formatAtraCost,
  type AtraCost,
  type AtraFreeGroup,
  type AtraHistoryRow,
  type AtraPaidId,
} from "@/lib/atra-parbaude";
import { DEALER_CHECK_TEMPLATE_LABEL, DEALER_CHECK_TEMPLATES, formatDealerCheckEur, type DealerCheckTemplateId } from "@/lib/dealer-check";
import { buildCarverticalPrecheckPurchaseUrl } from "@/lib/admin-vin-urls";

const code = { autoCapitalize: "characters", autoComplete: "off", autoCorrect: "off", spellCheck: false } as const;

export function AtraPhoneForm(p: {
  query: string;
  onQuery: (v: string) => void;
  onQueryBlur: () => void;
  onEnter: () => void;
  onCamera: () => void;
  listing: string;
  onListing: (v: string) => void;
  numbers: number;
  onNumbers: () => void;
  sources: string;
  onSources: () => void;
  /** CSDD atbilde vai norāde zem formas. */
  note: string;
}) {
  return (
    <>
      <Grp>
        <Field
          label="VIN vai numurs"
          mono
          value={p.query}
          onChange={p.onQuery}
          onBlur={p.onQueryBlur}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            p.onEnter();
          }}
          enterKeyHint="search"
          {...code}
          {...{ "data-provin-handoff-vin": "" }}
          end={<IconBtn icon="camera" label="Ieslēgt kameru" onClick={p.onCamera} />}
        />
        <Field label="Sludinājuma saite" type="url" inputMode="url" autoComplete="off" spellCheck={false} value={p.listing} onChange={p.onListing} />
        <Row tt="Citi numuri" val={p.numbers || "Nav"} chv onClick={p.onNumbers} data="numuri" />
        <Row tt="Avoti" val={p.sources} chv onClick={p.onSources} data="avoti" />
      </Grp>
      {p.note ? (
        <p className={iosStyles.fn} role="status">
          {p.note}
        </p>
      ) : null}
    </>
  );
}

export function AtraPhoneNumbers({
  lv,
  onLv,
  lvLocked,
  fields,
}: {
  lv: string;
  onLv: (v: string) => void;
  /** LV numurs jau ierakstīts galvenajā laukā. */
  lvLocked: boolean;
  fields: readonly { kind: string; label: string; value: string; onChange: (v: string) => void }[];
}) {
  return (
    <Grp>
      <Field label="LV numurs" mono value={lv} onChange={onLv} readOnly={lvLocked} {...code} />
      {fields.map((f) => (
        <Field key={f.kind} label={f.label} mono value={f.value} onChange={f.onChange} {...code} />
      ))}
    </Grp>
  );
}

export function AtraPhoneSources({
  groups,
  free,
  onFree,
  onAll,
  paid,
}: {
  groups: AtraFreeGroup[];
  free: readonly string[];
  onFree: (id: string) => void;
  onAll: (on: boolean) => void;
  /** Tikai adminam. */
  paid: {
    selected: readonly AtraPaidId[];
    onToggle: (id: AtraPaidId) => void;
    template: DealerCheckTemplateId;
    onTemplate: (t: DealerCheckTemplateId) => void;
    cost: AtraCost;
    ledgerBar: string;
    vin: string;
  } | null;
}) {
  const carvertical = paid ? buildCarverticalPrecheckPurchaseUrl(paid.vin) : null;
  return (
    <>
      {paid ? (
        <>
          <Gh end={formatAtraCost(paid.cost)}>Maksas avoti, šī pārbaude maksās</Gh>
          <Grp>
            {ATRA_PAID_SOURCES.map((src) => (
              <SwitchRow
                key={src.id}
                label={src.label}
                sub={[src.priceCents == null ? "1 kredīts" : `${src.approx ? "~" : ""}${formatDealerCheckEur(src.priceCents)}`, src.note, src.hint].filter(Boolean).join(" · ")}
                checked={paid.selected.includes(src.id)}
                onChange={() => paid.onToggle(src.id)}
              />
            ))}
            {carvertical ? (
              <Row tt="CarVertical" sb="Pilna atskaite, pirkums pārlūkā" chv href={carvertical} newTab data="carvertical" />
            ) : (
              <Row tt="CarVertical" sb="Vispirms ievadi VIN" data="carvertical" />
            )}
            <Row tt="AutoDNA" val="Pauzē" data="autodna" />
          </Grp>
          <Gh>Uzskaite</Gh>
          <Segments
            label="Uzskaite"
            value={paid.template}
            onChange={paid.onTemplate}
            items={DEALER_CHECK_TEMPLATES.map((id) => ({ id, label: DEALER_CHECK_TEMPLATE_LABEL[id] }))}
          />
          {paid.ledgerBar ? <div className={iosStyles.fnBelow}>{paid.ledgerBar}</div> : null}
        </>
      ) : null}
      <Grp>
        <Row tt={free.length ? "Izslēgt visus bezmaksas" : "Ieslēgt visus bezmaksas"} val={free.length} onClick={() => onAll(free.length === 0)} data="visi" />
      </Grp>
      {groups.map((g) => (
        <div key={g.id}>
          <Gh>{g.label}</Gh>
          <Grp>
            {g.items.map((it) => (
              <SwitchRow key={it.id} label={it.label} sub={it.hint} checked={free.includes(it.id)} onChange={() => onFree(it.id)} />
            ))}
          </Grp>
        </div>
      ))}
    </>
  );
}

/** Pieskāriens ieliek VIN laukā (kā līdz šim «Pēdējie skenējumi»); pasūtījumu atver poga labajā pusē. */
export function AtraPhoneHistory({ rows, onPick, more }: { rows: readonly AtraHistoryRow[]; onPick: (vin: string) => void; more?: { n: number; open: () => void } }) {
  return (
    <Grp>
      {rows.map((r) => (
        <div key={r.key} className={iosStyles.histRow}>
          <Row
            tt={r.title || atraShortVin(r.vin)}
            sb={[
              r.title ? r.plate || atraShortVin(r.vin) : r.plate,
              atraHistoryDate(r.at),
              r.potential ? `potenciāls: ${ATRA_POTENTIAL_LABEL[r.potential]}` : "",
              r.costCents ? formatDealerCheckEur(r.costCents) : "",
            ]
              .filter(Boolean)
              .join(" · ")}
            {...(r.href.includes("id=") ? { href: r.href } : { onClick: () => onPick(r.vin) })}
            data="vesture"
          />
          {r.orderId ? (
            <a className={iosStyles.rowBtn} href={`/admin/orders/${encodeURIComponent(r.orderId)}`}>
              Pasūtījums
            </a>
          ) : null}
        </div>
      ))}
      {more ? <Row tt="Visas pārbaudes" val={more.n} chv onClick={more.open} data="visas-parbaudes" /> : null}
    </Grp>
  );
}
