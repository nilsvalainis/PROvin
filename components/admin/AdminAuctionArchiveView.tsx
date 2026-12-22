import { AdminInfoTip } from "@/components/admin/AdminInfoTip";
import { AdminThecarapiRecords } from "@/components/admin/AdminThecarapiRecords";
import { thecarapiCacheLabel, thecarapiDetailMissing, thecarapiUsageLabel } from "@/lib/thecarapi-admin-copy";
import type { ThecarapiAdminRecord } from "@/lib/vin-scan/thecarapi-fields";
import { isAuctionPageTitle, type VinObservation } from "@/lib/vin-memory";
import type { AuctionSourceProgress, VinMemoryArchiveCounts, VinMemoryBrowseRow } from "@/lib/vin-memory-auction";

const SOURCE_LV: Record<string, string> = {
  auto1: "Auto1",
  autobid: "Autobid",
  openline: "Openlane",
  ecarstrade: "eCarsTrade",
  order: "PROVIN pasūtījums",
  quick_eval: "Ātrais vērtējums",
  logistics: "Loģistika",
  thecarapi: "TheCarApi",
};

export type AuctionArchiveCounts = VinMemoryArchiveCounts & { countedAt: string; shards: number; recent?: VinMemoryBrowseRow[] };

export type AuctionArchiveViewProps = {
  counts: AuctionArchiveCounts | null;
  recent: VinMemoryBrowseRow[];
  progress: { autobid: AuctionSourceProgress; openline: AuctionSourceProgress } | null;
  passDay: string;
  completedDay: string | null;
  vin: string;
  observations: VinObservation[];
  rollback: { earlier: VinObservation; later: VinObservation } | null;
  vinNote: string;
  message: string;
  busy: boolean;
  onRun?: () => void;
  onDeleteVin?: () => void;
  onDeleteLedger?: () => void;
  /** Datora skaitītāji ir lapas virsraksta rindā (rāda `AdminAuctionArchiveStatsRow` ārpusē). */
  statsInHeader?: boolean;
  thecarapi?: {
    enabled: boolean;
    used: number;
    cap: number;
    cachedSummary: string;
    cachedStatus?: string;
    cachedAt?: string;
    cacheHasDetail?: boolean;
    busy: boolean;
    note: string;
    rows: { date: string; venue: string; odometer: string; price: string }[];
    records?: ThecarapiAdminRecord[];
    onCheck: (skipCache: boolean) => void;
  } | null;
};

function lvDate(iso: string): string {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}.${m[2]}.${m[1]}` : iso || "-";
}

function km(v: number | null | undefined): string {
  return typeof v === "number" && v > 0 ? `${v.toLocaleString("lv-LV")} km` : "-";
}

/** Openlane lapas virsraksts nav modelis (03.12) - rāda tukšu, nevis lapas nosaukumu. */
function modelOf(model: string | undefined): string {
  return model && !isAuctionPageTitle(model) ? model : "";
}

function sourceLabel(id: string): string {
  return SOURCE_LV[id] ?? id;
}

function otherObservations(counts: VinMemoryArchiveCounts): { vins: number; observations: number } {
  let vins = 0;
  let observations = 0;
  for (const [id, row] of Object.entries(counts.bySource)) {
    if (id === "autobid" || id === "openline") continue;
    observations += row.observations;
    vins += row.vins;
  }
  return { vins, observations };
}

/** 02.12 (9): datorā skaitļi vienā rindā (kā telefonā), nevis 4 lielas kartītes. */
function StatInline({ label, value, title }: { label: string; value: string; title?: string }) {
  return (
    <span className="whitespace-nowrap" title={title}>
      {label} <b className="font-semibold tabular-nums text-[var(--color-apple-text)]">{value}</b>
    </span>
  );
}

/** Skaitītāji vienā rindā (datorā). 03.12: lapas virsraksta rindā (audits nr. 13). */
export function AdminAuctionArchiveStatsRow({ counts, className = "" }: { counts: AuctionArchiveCounts | null; className?: string }) {
  const others = counts ? otherObservations(counts) : { vins: 0, observations: 0 };
  return (
    <div className={`flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-[var(--color-provin-muted)] max-md:hidden ${className}`} aria-label="Kopsavilkums" data-admin-archive-stats>
      <StatInline label="VIN" value={counts ? counts.vins.toLocaleString("lv-LV") : "-"} title={counts ? `${counts.shards} šķembas` : undefined} />
      <StatInline label="Novērojumi" value={counts ? counts.observations.toLocaleString("lv-LV") : "-"} title={counts ? `Skaitīts ${lvDate(counts.countedAt)}` : undefined} />
      <StatInline
        label="Autobid"
        value={counts ? counts.bySource.autobid.observations.toLocaleString("lv-LV") : "-"}
        title={counts ? `${counts.bySource.autobid.vins.toLocaleString("lv-LV")} VIN` : undefined}
      />
      <StatInline
        label="Openlane"
        value={counts ? counts.bySource.openline.observations.toLocaleString("lv-LV") : "-"}
        title={counts ? `${counts.bySource.openline.vins.toLocaleString("lv-LV")} VIN` : undefined}
      />
      <StatInline
        label="Citi avoti"
        value={others.observations.toLocaleString("lv-LV")}
        title={`Pasūtījumi, eCarsTrade, loģistika, ātrais vērtējums: ${others.vins.toLocaleString("lv-LV")} VIN`}
      />
      <AdminInfoTip label="Par arhīvu" align="end">
        Izsoļu portālu arhīvs ir mūsu VIN atmiņa: datums, nobraukums, avots, modelis un pirmā reģistrācija. Autobid un Openlane nāk
        masveidā. TheCarApi ieraksti ar laukiem un bildēm nāk no admin pogas un VIN SCAN. Personas datus šeit neliek. Nakts ielase no
        jau ielādētajiem IRISS sludinājumiem paliek atsevišķi.
      </AdminInfoTip>
    </div>
  );
}

/** Pilns admin skats. Nosaukums vienmēr Izsoļu portālu arhīvs. */
export function AdminAuctionArchiveView(props: AuctionArchiveViewProps) {
  const { counts, recent, progress, passDay, completedDay, vin, observations, rollback, vinNote, message, busy } = props;
  const tc = props.thecarapi;
  const tcCacheLabel = tc ? thecarapiCacheLabel({ status: tc.cachedStatus, summary: tc.cachedSummary, cachedAt: tc.cachedAt }) : null;
  const tcDetailMissing = tc
    ? thecarapiDetailMissing({ status: tc.cachedStatus, summary: tc.cachedSummary, cacheHasDetail: tc.cacheHasDetail })
    : false;
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-4 py-4">

      {/* Telefonā 4 skaitļi vienā rindā (22.11 makets v2), nevis 4 pilna platuma kartītes. */}
      <div className="amx-card amx-pg-stats hidden max-md:grid" data-amx-stats aria-label="Kopsavilkums">
        <div>
          <b>{counts ? counts.vins.toLocaleString("lv-LV") : "-"}</b>
          <span>VIN</span>
        </div>
        <div>
          <b>{counts ? counts.observations.toLocaleString("lv-LV") : "-"}</b>
          <span>Novērojumi</span>
        </div>
        <div>
          <b>{counts ? counts.bySource.autobid.observations.toLocaleString("lv-LV") : "-"}</b>
          <span>Autobid</span>
        </div>
        <div>
          <b>{counts ? counts.bySource.openline.observations.toLocaleString("lv-LV") : "-"}</b>
          <span>Openlane</span>
        </div>
      </div>
      {props.statsInHeader ? null : <AdminAuctionArchiveStatsRow counts={counts} />}

      <section className="overflow-hidden rounded-xl border border-slate-200/80 bg-white">
        <div className="border-b border-slate-100 px-4 py-3">
          <h2 className="text-[15px] font-semibold text-[var(--color-apple-text)]">Jaunākie VIN</h2>
        </div>
        {recent.length ? (
          <>
          {/* Telefonā - saraksta rindas: modelis, avots · datums · nobraukums; pieskāriens atver VIN vēsturi. */}
          <ul className="hidden max-md:block" data-amx-recent>
            {recent.map((row) => (
              <li key={row.vin} className="border-t border-slate-100 first:border-t-0">
                <a className="flex min-h-[54px] flex-col justify-center px-4 py-2.5" href={`/admin/izsolu-arhivs?vin=${encodeURIComponent(row.vin)}`}>
                  <b className="truncate text-[15px] font-semibold">{modelOf(row.model) || row.vin}</b>
                  <span className="truncate text-[13px] text-[var(--color-provin-muted)] tabular-nums">
                    {[row.sources.map(sourceLabel).join(", "), lvDate(row.date), km(row.km)].filter((x) => x && x !== "-").join(" · ")}
                  </span>
                  {modelOf(row.model) ? <span className="truncate font-mono text-[12px] text-[var(--color-provin-muted)]">{row.vin}</span> : null}
                </a>
              </li>
            ))}
          </ul>
          <div className="overflow-x-auto max-md:hidden">
            <table className="w-full min-w-[640px] text-left text-[13px]">
              <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-[var(--color-provin-muted)]">
                <tr>
                  <th className="px-4 py-2 font-semibold">VIN</th>
                  <th className="px-3 py-2 font-semibold">Datums</th>
                  <th className="px-3 py-2 font-semibold">Nobraukums</th>
                  <th className="px-3 py-2 font-semibold">Avots</th>
                  <th className="px-3 py-2 font-semibold">Modelis</th>
                </tr>
              </thead>
              <tbody>
                {recent.map((row) => (
                  <tr key={row.vin} className="border-t border-slate-100">
                    <td className="px-4 py-2 font-mono text-[12px]">
                      <a className="underline" href={`/admin/izsolu-arhivs?vin=${encodeURIComponent(row.vin)}`}>
                        {row.vin}
                      </a>
                    </td>
                    <td className="px-3 py-2 tabular-nums">{lvDate(row.date)}</td>
                    <td className="px-3 py-2 tabular-nums">{km(row.km)}</td>
                    <td className="px-3 py-2">{row.sources.map(sourceLabel).join(", ")}</td>
                    <td className="px-3 py-2">{modelOf(row.model) || "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        ) : (
          <p className="px-4 py-6 text-[13px] text-[var(--color-provin-muted)]">Arhīvā vēl nav VIN, ko pārlūkot. Meklēšana zemāk strādā arī tad.</p>
        )}
      </section>

      <section id="izsolu-meklesana" className="scroll-mt-4 rounded-xl border border-slate-200/80 bg-white px-4 py-3">
        <h2 className="text-[15px] font-semibold text-[var(--color-apple-text)]">Meklēt VIN</h2>
        <form className="mt-3 flex flex-wrap gap-2" action="/admin/izsolu-arhivs" method="get">
          <input
            name="vin"
            defaultValue={vin}
            maxLength={17}
            autoCapitalize="characters"
            spellCheck={false}
            placeholder="17 zīmes"
            aria-label="VIN"
            className="min-w-[16rem] flex-1 rounded-lg border border-slate-200 px-3 py-2 font-mono text-[14px] uppercase"
          />
          <button type="submit" className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-[13px] font-semibold">
            Meklēt
          </button>
          {vin && props.onDeleteVin ? (
            <button
              type="button"
              className="rounded-lg border border-red-200 px-4 py-2 text-[13px] font-semibold text-red-800 disabled:opacity-50"
              disabled={busy}
              onClick={props.onDeleteVin}
            >
              Dzēst šo VIN no arhīva
            </button>
          ) : null}
        </form>
        {vin ? <p className="mt-2 font-mono text-[12px] text-[var(--color-apple-text)]">{vin}</p> : null}
        {vin && props.thecarapi ? (
          <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
            <p className="text-[12px] text-[var(--color-provin-muted)]">
              {props.thecarapi.enabled ? thecarapiUsageLabel(props.thecarapi.used) : "TheCarApi izslēgts (nav apmaksāts / nav atslēgas)"}
            </p>
            {tcCacheLabel ? <p className="mt-1 text-[12px] text-[var(--color-apple-text)]">{tcCacheLabel}</p> : null}
            <button
              type="button"
              className="mt-2 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-[12px] font-semibold max-md:min-h-11 max-md:px-3.5 max-md:text-[13px] disabled:opacity-50"
              disabled={props.thecarapi.busy || props.busy || !props.thecarapi.enabled}
              onClick={() => {
                if (!props.thecarapi?.enabled) return;
                if (props.thecarapi.cachedSummary && !tcDetailMissing) {
                  const ok = window.confirm("Šim VIN TheCarApi dati jau ir saglabāti. Pārbaudīt vēlreiz (paketē)?");
                  if (!ok) return;
                  props.thecarapi.onCheck(true);
                  return;
                }
                props.thecarapi.onCheck(false);
              }}
            >
              {props.thecarapi.busy
                ? "Pārbauda…"
                : props.thecarapi.enabled
                  ? tcDetailMissing
                    ? "Ielādēt detaļas"
                    : "Pārbaudīt TheCarApi"
                  : "TheCarApi izslēgts (nav apmaksāts / nav atslēgas)"}
            </button>
            {props.thecarapi.enabled ? (
              <button
                type="button"
                className="ml-2 mt-2 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-[12px] font-semibold max-md:min-h-11 max-md:px-3.5 max-md:text-[13px] disabled:opacity-50"
                disabled={props.thecarapi.busy || props.busy}
                onClick={() => {
                  if (!props.thecarapi?.enabled) return;
                  const ok = window.confirm("Pārbaudīt TheCarApi no jauna? Saglabātie dati tiks ignorēti un ielādēti vēlreiz.");
                  if (!ok) return;
                  props.thecarapi.onCheck(true);
                }}
              >
                Atjaunot no jauna
              </button>
            ) : null}
            {props.thecarapi.note ? <p className="mt-2 text-[12px] text-[var(--color-apple-text)]">{props.thecarapi.note}</p> : null}
            {props.thecarapi.rows.length ? (
              <table className="mt-2 w-full text-left text-[12px]">
                <thead className="text-[11px] uppercase tracking-wide text-[var(--color-provin-muted)]">
                  <tr>
                    <th className="py-1 pr-2 font-semibold">Datums</th>
                    <th className="py-1 pr-2 font-semibold">Platforma</th>
                    <th className="py-1 pr-2 font-semibold">Nobraukums</th>
                    <th className="py-1 font-semibold">Cena</th>
                  </tr>
                </thead>
                <tbody>
                  {props.thecarapi.rows.map((row) => (
                    <tr key={`${row.date}-${row.venue}-${row.odometer}`} className="border-t border-slate-100">
                      <td className="py-1 pr-2 tabular-nums">{row.date || "-"}</td>
                      <td className="py-1 pr-2">{row.venue || "-"}</td>
                      <td className="py-1 pr-2 tabular-nums">{row.odometer || "-"}</td>
                      <td className="py-1">{row.price || "-"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : null}
            <AdminThecarapiRecords vin={vin} records={props.thecarapi.records ?? []} />
          </div>
        ) : null}
        {vinNote ? <p className="mt-2 text-[13px] text-[var(--color-provin-muted)]">{vinNote}</p> : null}
        {rollback ? (
          <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-[12px] text-red-800">
            Nobraukuma pretruna: {km(rollback.earlier.km)} {lvDate(rollback.earlier.date)} pret {km(rollback.later.km)} {lvDate(rollback.later.date)}
          </p>
        ) : null}
        {observations.length ? (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-[13px]">
              <thead className="border-b border-slate-200 text-[11px] uppercase tracking-wide text-[var(--color-provin-muted)]">
                <tr>
                  <th className="py-2 pr-3 font-semibold">Datums</th>
                  <th className="py-2 pr-3 font-semibold">Nobraukums</th>
                  <th className="py-2 pr-3 font-semibold">Avots</th>
                  <th className="py-2 pr-3 font-semibold">Modelis</th>
                  <th className="py-2 pr-3 font-semibold">Pirmā reģistrācija</th>
                  <th className="py-2 font-semibold">Valsts</th>
                </tr>
              </thead>
              <tbody>
                {[...observations].reverse().map((o) => (
                  <tr key={`${o.date}-${o.platform || o.source}-${o.auctionId || o.km || ""}`} className="border-b border-slate-100 last:border-b-0">
                    <td className="py-2 pr-3 tabular-nums">{lvDate(o.date)}</td>
                    <td className="py-2 pr-3 tabular-nums">{km(o.km)}</td>
                    <td className="py-2 pr-3">{o.venue || sourceLabel(o.source)}</td>
                    <td className="py-2 pr-3">{modelOf(o.model) || "-"}</td>
                    <td className="py-2 pr-3 tabular-nums">{o.firstRegistration || "-"}</td>
                    <td className="py-2">{o.country || "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {observations.some((row) => (row.fields?.length ?? 0) > 0 || (row.photos?.length ?? 0) > 0) ? (
              <div className="mt-3 space-y-3">
                {observations
                  .filter((row) => (row.fields?.length ?? 0) > 0 || (row.photos?.length ?? 0) > 0)
                  .map((row) => (
                    <section key={`${row.platform || row.source}-${row.auctionId || row.date}`} className="rounded-lg border border-slate-200 px-2 py-2">
                      <h3 className="text-[12px] font-semibold">
                        {row.venue || sourceLabel(row.source)} · {row.auctionId || row.date}
                        {row.archivedAt ? ` · arhīvā ${row.archivedAt.slice(0, 10)}` : ""}
                      </h3>
                      {row.fields?.length ? (
                        <dl className="mt-1 grid grid-cols-1 gap-x-3 sm:grid-cols-2">
                          {row.fields.map((field) => (
                            <div key={field.key} className="text-[11px] leading-snug">
                              <dt className="inline font-medium text-[var(--color-provin-muted)]">{field.label}: </dt>
                              <dd className="inline break-words">{field.value || "-"}</dd>
                            </div>
                          ))}
                        </dl>
                      ) : null}
                      {row.raw ? (
                        <details className="mt-2">
                          <summary className="cursor-pointer text-[11px] text-[var(--color-provin-muted)]">Neapstrādātais JSON</summary>
                          <pre className="mt-1 max-h-40 overflow-auto whitespace-pre-wrap break-words text-[10px]">{JSON.stringify(row.raw, null, 2)}</pre>
                        </details>
                      ) : null}
                      {row.photos?.length ? (
                        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                          {row.photos.map((photo) => (
                            <figure key={photo.id}>
                              <img
                                src={`/api/admin/sources/thecarapi/photo?vin=${encodeURIComponent(vin)}&photoId=${encodeURIComponent(photo.id)}`}
                                alt={photo.caption || row.venue || "Izsole"}
                                className="h-24 w-full rounded-md object-cover"
                              />
                              <figcaption className="mt-1 text-[10px]">{photo.caption || photo.date || row.date}</figcaption>
                            </figure>
                          ))}
                        </div>
                      ) : null}
                    </section>
                  ))}
              </div>
            ) : null}
          </div>
        ) : null}
      </section>

      <section className="rounded-xl border border-slate-200/80 bg-white px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[15px] font-semibold text-[var(--color-apple-text)]">Masveida nolasīšana</h2>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="rounded-lg bg-[var(--color-apple-text)] px-3 py-1.5 text-[12px] font-semibold max-md:min-h-11 max-md:px-3.5 max-md:text-[13px] text-white disabled:opacity-50"
              disabled={busy || !props.onRun}
              onClick={props.onRun}
            >
              {busy ? "Nolasa…" : "Nolasīt nākamo soli"}
            </button>
            {props.onDeleteLedger ? (
              <button
                type="button"
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-[12px] font-semibold max-md:min-h-11 max-md:px-3.5 max-md:text-[13px] disabled:opacity-50"
                disabled={busy}
                onClick={props.onDeleteLedger}
              >
                Dzēst gājiena kursoru
              </button>
            ) : null}
          </div>
        </div>
        <div className="mt-2 flex items-center gap-2 text-[12px] text-[var(--color-provin-muted)]">
          <span>
            Gājiens no {passDay ? lvDate(passDay) : "-"}
            {completedDay ? `, pabeigts ${lvDate(completedDay)}` : ""}
          </span>
          <AdminInfoTip label="Par masveida nolasīšanu">
            Autobid ir publiska meklēšana pa lapām. Openlane iet caur sludinājumu releju, pa vienai markai. Kursora dzēšana nenodzēš VIN
            šķembas. Tā tikai sāk gājienu no jauna un notīra skaitītāju kešu.
          </AdminInfoTip>
        </div>
        {progress ? (
          <ul className="mt-2 space-y-1 text-[13px] text-[var(--color-apple-text)]">
            <li>
              Autobid: {progress.autobid.vins} VIN šajā gājienā, {progress.autobid.done} pabeigtas, {progress.autobid.partial} nepilnas,{" "}
              {progress.autobid.pending + progress.autobid.active} rindā
              {progress.autobid.error ? `, ${progress.autobid.error} kļūdas` : ""}
            </li>
            <li>
              Openlane: {progress.openline.vins} VIN šajā gājienā, {progress.openline.done} pabeigtas, {progress.openline.partial} nepilnas,{" "}
              {progress.openline.pending + progress.openline.active} rindā
              {progress.openline.error ? `, ${progress.openline.error} kļūdas` : ""}
            </li>
          </ul>
        ) : null}
        {message ? <p className="mt-2 text-[13px] text-[var(--color-apple-text)]">{message}</p> : null}
      </section>
    </div>
  );
}
