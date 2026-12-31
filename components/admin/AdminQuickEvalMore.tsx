"use client";

import { useRouter } from "next/navigation";
import { Suspense, use, useEffect, useState, type ReactNode } from "react";
import { AdminListingPeekPhotos } from "@/components/admin/AdminListingPeekPhotos";
import { vinHistoryEntryHref, vinHistoryReusable } from "@/components/admin/AdminVinHistoryList";
import { AdminVinMemoryPanel } from "@/components/admin/AdminVinMemoryPanel";
import { postQuickEval } from "@/components/admin/quick-eval-client";
import { Btn, Dot, Field, Gh, Grp, LegacyBody, Row, Sheet, SheetInline, StateBox, cx, iosStyles as s, useSheetInline, type IosTone } from "@/components/admin/ios/ui";
import { VinScanV4SourceDetail, type VinScanV4Row } from "@/components/admin/vin-scan-v4/AdminVinScanV4";
import { adminErrorLv } from "@/lib/admin-error-lv";
import { SOURCE_BLOCK_LABELS } from "@/lib/admin-source-blocks";
import { buildCheckcarVinReportUrl, CHECKCAR_VIN_HOME_URL, normalizeVinForServiceUrls } from "@/lib/admin-vin-urls";
import { type ListingPeekPhotoRef } from "@/lib/listing-peek-photos";
import { canonicalizeListingUrl, isPlausibleListingUrl, isValidOrderEmail, isValidOrderPhone } from "@/lib/order-field-validation";
import { isProvinUserscriptPresent } from "@/lib/provin-userscript-presence";
import type { QuickEvalAutoStatus, QuickEvalAutoStepState } from "@/lib/quick-eval-auto-core";
import { fmtLv, type CardFact, type CardTone } from "@/lib/quick-eval-cards";
import type { QuickEvalCandidateView } from "@/lib/quick-eval-service";
import { QUICK_EVAL_MISSING_LABEL, QUICK_EVAL_PROBLEM_NODE_LABEL, type QuickEvalIdentTile, type QuickEvalProblemsState } from "@/lib/quick-eval-summary";
import { QUICK_EVAL_STEPS, type QuickEvalSourceItem } from "@/lib/quick-eval-view";
import { quickEvalNordicSearchLinks } from "@/lib/quick-eval-vin-scan";
import type { VinHistoryEntry } from "@/lib/vin-history";
import q from "./quick-eval.module.css";

export type QuickEvalMoreData = {
  peekId: string;
  vin: string;
  /** Pilns VIN (17 zīmes) - tikai tad ir arhīvs un «Ātrā pārbaude». */
  scanVin: string;
  sources: { data: QuickEvalSourceItem[]; empty: QuickEvalSourceItem[] };
  scanned: boolean;
  ltabMark: "clean" | "claims" | null;
  ccVin: { at: string; count: number | null } | null;
  checkcar: ReactNode;
  hasCheckcar: boolean;
  ident: QuickEvalIdentTile[];
  csddFacts: CardFact[];
  engineCode: string;
  problems: QuickEvalProblemsState | null;
  client: { email: string; phone: string; createdAt: string; heardAbout: string; listingUrl: string; previousListingUrls: string[] };
  photos: ListingPeekPhotoRef[];
  auto: Pick<QuickEvalAutoStatus, "steps" | "error" | "cacheHit"> | null;
  autoLabel: string;
  canRetryAuto: boolean;
  exports: Array<{ sessionId: string; at: string; mode: string }>;
  log: Array<{ at: string; text: string; href?: string }>;
  candidates: Promise<QuickEvalCandidateView[]>;
  vinHistory: Promise<VinHistoryEntry[]>;
};

export type QuickEvalPanelId = "auto-dati" | "problemas" | "klients" | "foto" | "pasutijums" | "vesture" | "izsolu-foto" | "tuksie";
export type QuickEvalSheetId = "auto-dati" | "problemas" | "klients" | "foto" | "pasutijums" | "vesture" | "automatika" | "izsolu-foto" | "tuksie" | `avots:${string}`;

const DOT: Record<CardTone, IosTone> = { ok: "ok", warn: "warn", bad: "err", none: "muted", pending: "muted" };
const STEP_TEXT: Record<QuickEvalAutoStepState, string> = { ok: "Gatavs", none: "Nav datu", skipped: "Izlaists", error: "Kļūda", smartid_wait: "Gaida Smart-ID", running: "Ielasa" };
const STEP_DOT: Record<QuickEvalAutoStepState, IosTone> = { ok: "ok", none: "muted", skipped: "muted", error: "err", smartid_wait: "warn", running: "muted" };
const day = (iso: string | null) => (iso ? fmtLv(iso, false).slice(0, 5).concat(".") : "");

type Fact = { label: string; value: string; sub?: string; tone?: CardTone };

/** Blīvs saraksts vienas lapas blokos: nosaukums, avots pelēki, vērtība. */
function Facts({ rows }: { rows: ReadonlyArray<Fact> }) {
  return (
    <dl className={q.facts}>
      {rows.map((f, i) => (
        <div key={`${f.label}-${i}`}>
          <dt>
            {f.label}
            {f.sub ? <small>{f.sub}</small> : null}
          </dt>
          <dd>
            {f.tone && f.tone !== "ok" ? <Dot tone={DOT[f.tone]} /> : null}
            {f.value.replace(/ [✓✕]$/, "")}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** Tukšs bloks: lapā no apakšas liels paziņojums, vienā lapā - viena rinda. */
function Empty({ title }: { title: string }) {
  return useSheetInline() ? (
    <Grp>
      <Row tt={title} data="tukss" />
    </Grp>
  ) : (
    <StateBox kind="empty" title={title} />
  );
}

/** Nosaukums un vērtība; gara vērtība - zem nosaukuma. */
function Kv({ rows }: { rows: ReadonlyArray<Fact> }) {
  const inline = useSheetInline();
  if (!rows.length) return null;
  if (inline)
    return (
      <Grp className={q.factsBox}>
        <Facts rows={rows} />
      </Grp>
    );
  return (
    <Grp>
      {rows.map((r, i) => {
        const value = r.value.replace(/ [✓✕]$/, "");
        const long = value.length > 22 || r.label.length + value.length > 30;
        return <Row key={`${r.label}-${i}`} dot={r.tone && r.tone !== "ok" ? DOT[r.tone] : undefined} tt={r.label} sb={[long ? value : "", r.sub].filter(Boolean).join(" · ") || undefined} val={long ? undefined : value} data="kv" />;
      })}
    </Grp>
  );
}

/** Pirms lapas: darbība, kas pārlādē datus, ar vienu kļūdas vietu. */
function useJob(show: (text: string) => void) {
  const router = useRouter();
  const [busy, setBusy] = useState("");
  const run = async (key: string, peekId: string, body: Record<string, unknown>, done: string | ((r: Record<string, unknown>) => string)) => {
    if (busy) return false;
    setBusy(key);
    const r = await postQuickEval(peekId, body);
    setBusy("");
    show(r ? (typeof done === "string" ? done : done(r)) : "Neizdevās. Mēģini vēlreiz.");
    if (r) router.refresh();
    return Boolean(r);
  };
  return { busy, run };
}

function copiedText(r: Record<string, unknown>): string {
  const n = Array.isArray(r.copied) ? r.copied.length : 0;
  const conflicts = Array.isArray(r.conflicts) ? (r.conflicts as string[]) : [];
  return `Pārnesti bloki: ${n}.${conflicts.length ? ` Atšķiras, paliek esošais: ${conflicts.map((k) => SOURCE_BLOCK_LABELS[k as keyof typeof SOURCE_BLOCK_LABELS] ?? k).join(", ")}.` : ""}`;
}

const nothing = () => {};

/** Šie avoti laukā «recalls» glabā priekšskata pazīmes, nevis atsaukumus; tās pašas ir arī `detail` tekstā. */
const NOT_RECALLS = new Set(["autodna_precheck", "wmi"]);

/** Avotā ir kas vairāk par nobraukumu (tas jau ir lapas augšā) un kopsavilkuma rindu. */
function hasFindings({ row, facts }: QuickEvalSourceItem): boolean {
  if (!row || facts.length) return false;
  return Boolean(row.auctions?.length || row.incidents?.length || row.inspections?.length || row.recalls?.length || row.listings?.length || row.media?.photoUrl || row.detail?.trim());
}

/** Vienas lapas bloks: tas pats saturs un darbības, kas lapā no apakšas, tikai uz vietas. */
export function QuickEvalPanel({ d, id, show }: { d: QuickEvalMoreData; id: QuickEvalPanelId; show: (text: string) => void }) {
  return (
    <SheetInline>
      <QuickEvalSheets d={d} id={id} onClose={nothing} show={show} />
    </SheetInline>
  );
}

/** Šis VIN jau bijis citā pasūtījumā vai vērtējumā. */
export function QuickEvalVinSeen({ d, show }: { d: QuickEvalMoreData; show: (text: string) => void }) {
  return (
    <Suspense fallback={null}>
      <VinSeen d={d} show={show} />
    </Suspense>
  );
}

/** Visi avoti ar atrastajiem datiem uzreiz redzami; nospiežot avotu - pilnā lapa ar darbībām. */
export function QuickEvalSources({ d, open, onScan, show }: { d: QuickEvalMoreData; open: (id: QuickEvalSheetId) => void; onScan: () => void; show: (text: string) => void }) {
  const job = useJob(show);
  const total = d.sources.data.length + d.sources.empty.length;
  return (
    <section aria-label="Avoti">
      <Gh end={total ? `${d.sources.data.length} no ${total}` : undefined}>Avoti</Gh>
      <div className={q.masonry}>
        {d.sources.data.map((x) => (
          <Grp key={x.key}>
            <Row dot={DOT[x.tone]} tt={x.title} sb={x.facts.length ? undefined : x.sub} val={day(x.at)} strong chv onClick={() => open(`avots:${x.key}`)} data={`avots-${x.key}`} />
            {x.facts.length ? <Facts rows={x.facts} /> : null}
            {x.more ? <p className={q.factsMore}>{x.more}</p> : null}
            {hasFindings(x) ? (
              <div className={q.detail}>
                <VinScanV4SourceDetail row={{ ...x.row, summary: "", mileage: [], openUrl: "", ...(NOT_RECALLS.has(x.row?.id ?? "") ? { recalls: [] } : {}) } as unknown as VinScanV4Row} />
              </div>
            ) : null}
          </Grp>
        ))}
        {d.scanVin ? <AdminVinMemoryPanel vin={d.scanVin} ios /> : null}
        <Grp>
          <Row tt={job.busy === "all" ? "Ielasa avotus…" : "Atjaunot visus avotus"} disabled={Boolean(job.busy)} onClick={() => void job.run("all", d.peekId, { action: "refresh" }, "Avoti atjaunoti")} data="atjaunot-avotus" />
          {d.scanned ? <Row tt="VIN SCAN kopskats" chv onClick={onScan} data="vinscan" /> : null}
          {d.scanVin ? <Row tt="Ātrā pārbaude" chv href={`/admin/vin-scan?vin=${encodeURIComponent(d.scanVin)}`} data="atra-parbaude" /> : null}
          <Row dot={d.auto?.error ? "err" : undefined} tt="Automātika" val={d.autoLabel} chv onClick={() => open("automatika")} data="automatika" />
        </Grp>
        <QuickEvalPanel d={d} id="izsolu-foto" show={show} />
      </div>
      <div className={q.empty}>
        <QuickEvalPanel d={d} id="tuksie" show={show} />
      </div>
    </section>
  );
}

function VinSeen({ d, show }: { d: QuickEvalMoreData; show: (text: string) => void }) {
  const entries = use(d.vinHistory);
  const [open, setOpen] = useState(false);
  const job = useJob(show);
  if (!entries.length) return null;
  const reusable = vinHistoryReusable(entries);
  const name = (e: VinHistoryEntry) => `${e.kind === "order" ? "Pasūtījums" : "Ātrais vērtējums"} ${fmtLv(e.createdAt, false)}`;
  return (
    <>
      <Grp>
        <Row dot="warn" tt="VIN jau pārbaudīts" sb={entries.length > 1 ? `${name(entries[0]!)} un vēl ${entries.length - 1}` : name(entries[0]!)} chv onClick={() => setOpen(true)} data="vin-jau" />
      </Grp>
      <Sheet open={open} title="VIN jau pārbaudīts" onClose={() => setOpen(false)}>
        {reusable.length ? <Kv rows={reusable.map((r) => ({ label: r.label, value: r.at ? fmtLv(r.at, false) : "", sub: "Nav jāpērk atkārtoti" }))} /> : null}
        {entries.map((e) => (
          <Grp key={e.id}>
            <Row tt={name(e)} sb={[e.who, e.status, e.labels.length ? `Nopirkts: ${e.labels.join(", ")}` : e.dataKeys.length ? "Tikai bezmaksas avoti" : "Datu nav"].filter(Boolean).join(" · ")} chv href={vinHistoryEntryHref(e)} />
            {e.purchasedKeys.length ? (
              <Row
                tt={job.busy === e.id ? "Pārnes…" : "Pārnest datus"}
                disabled={Boolean(job.busy)}
                onClick={() => void job.run(e.id, d.peekId, { action: "reuse", fromId: e.id }, copiedText).then((ok) => ok && setOpen(false))}
                data="parnest"
              />
            ) : null}
          </Grp>
        ))}
      </Sheet>
    </>
  );
}

/** Lapas no apakšas; `id` tur vecāks, tāpēc tās pašas atver arī «···». */
export function QuickEvalSheets({ d, id, onClose, show }: { d: QuickEvalMoreData; id: QuickEvalSheetId | null; onClose: () => void; show: (text: string) => void }) {
  const router = useRouter();
  if (!id) return null;
  if (id.startsWith("avots:")) {
    const x = [...d.sources.data, ...d.sources.empty].find((i) => `avots:${i.key}` === id);
    return x ? <SourceSheet d={d} x={x} onClose={onClose} show={show} /> : null;
  }
  switch (id) {
    case "tuksie":
      return <EmptySources d={d} onClose={onClose} show={show} />;
    case "izsolu-foto":
      return <AuctionPhotoSheet d={d} onClose={onClose} />;
    case "auto-dati":
      return <CarSheet key={d.engineCode} d={d} onClose={onClose} show={show} />;
    case "problemas":
      return <ProblemsSheet d={d} onClose={onClose} show={show} />;
    case "klients":
      return <ClientSheet key={`${d.client.email}|${d.client.phone}|${d.client.listingUrl}`} d={d} onClose={onClose} show={show} />;
    case "foto":
      return (
        <Sheet open title="Foto klientam" onClose={onClose}>
          <AdminListingPeekPhotos peekId={d.peekId} photos={d.photos} onCount={(n) => n !== d.photos.length && router.refresh()} />
        </Sheet>
      );
    case "pasutijums":
      return (
        <Sheet open title="Pasūtījums" onClose={onClose}>
          <Suspense fallback={<StateBox kind="loading" title="Meklē pasūtījumus" />}>
            <OrderCandidates d={d} show={show} />
          </Suspense>
        </Sheet>
      );
    case "vesture":
      return (
        <Sheet open title="Vēsture" onClose={onClose}>
          <Grp>
            {d.log.map((l, i) => (
              <Row key={i} tt={l.text} val={fmtLv(l.at)} {...(l.href ? { href: l.href, chv: true } : {})} data="vesture-rinda" />
            ))}
          </Grp>
        </Sheet>
      );
    case "automatika":
      return <AutoSheet d={d} onClose={onClose} show={show} />;
  }
  return null;
}

function AuctionPhotoSheet({ d, onClose }: { d: QuickEvalMoreData; onClose: () => void }) {
  const router = useRouter();
  const cc = useAuctionPhotoCount(d, () => router.refresh());
  return (
    <Sheet open title="Izsoļu foto" onClose={onClose}>
      <Grp>
        <a href={cc.href} target="_blank" rel="noopener noreferrer" className={cx("admin-nav-link", s.row)} data-provin-cc-photo-probe="1" data-provin-handoff-vin={cc.vin || undefined} data-ios-row="cc-foto" onClick={cc.onClick}>
          <span className={s.main}>
            <span className={s.tt}>{SOURCE_BLOCK_LABELS.cc_vin}</span>
            {d.ccVin?.at ? <span className={s.sb}>Pārbaudīts {fmtLv(d.ccVin.at)}</span> : null}
          </span>
          <span className={s.val}>{cc.label}</span>
          <span className={s.chv} aria-hidden />
        </a>
      </Grp>
      {d.hasCheckcar ? <LegacyBody>{d.checkcar}</LegacyBody> : null}
    </Sheet>
  );
}

function SourceSheet({ d, x, onClose, show }: { d: QuickEvalMoreData; x: QuickEvalSourceItem; onClose: () => void; show: (t: string) => void }) {
  const job = useJob(show);
  const mark = (m: "clean" | "claims") => void job.run("ltab", d.peekId, { action: "ltab", mark: d.ltabMark === m ? null : m }, "Atzīme saglabāta");
  return (
    <Sheet open title={x.title} onClose={onClose}>
      <Kv rows={x.facts} />
      {x.more ? <div className={s.quote}>{x.more}</div> : null}
      {x.row ? <VinScanV4SourceDetail row={x.row as unknown as VinScanV4Row} /> : null}
      {x.key === "ltab" ? (
        <Grp>
          <Row tt="Nav zaudējumu" ck={d.ltabMark === "clean"} disabled={Boolean(job.busy)} onClick={() => mark("clean")} data="ltab-nav" />
          <Row tt="Ir zaudējumi" ck={d.ltabMark === "claims"} disabled={Boolean(job.busy)} onClick={() => mark("claims")} data="ltab-ir" />
        </Grp>
      ) : null}
      <Grp>
        {x.at ? <Row tt="Ielasīts" val={fmtLv(x.at)} /> : null}
        {x.link && !x.row?.openUrl ? <Row tt="Atvērt avotu" chv href={x.link} newTab data="atvert-avotu" /> : null}
        {x.retry ? (
          <Row tt={job.busy ? "Ielasa…" : "Ielasīt vēlreiz"} disabled={Boolean(job.busy)} onClick={() => void job.run("one", d.peekId, { action: "refresh", only: x.retry }, "Avots ielasīts")} data="ielasit" />
        ) : null}
      </Grp>
    </Sheet>
  );
}

function EmptySources({ d, onClose, show }: { d: QuickEvalMoreData; onClose: () => void; show: (t: string) => void }) {
  const job = useJob(show);
  const links = quickEvalNordicSearchLinks(d.vin);
  // VIN SCAN avotus servera pusē ielasa kopā - viena poga visiem.
  const own = d.sources.empty.filter((x) => x.retry !== "vin_scan");
  const scan = d.sources.empty.filter((x) => x.retry === "vin_scan");
  const again = (key: string, only: string) => (
    <button type="button" className={s.rowBtn} disabled={Boolean(job.busy)} onClick={() => void job.run(key, d.peekId, { action: "refresh", only }, "Avots ielasīts")}>
      {job.busy === key ? "Ielasa…" : "Ielasīt"}
    </button>
  );
  const line = (x: QuickEvalSourceItem, btn: ReactNode) => (
    <Row
      key={x.key}
      dot={DOT[x.tone]}
      tt={x.title}
      sb={x.sub}
      end={
        <span className="flex gap-2">
          {x.link ? (
            <a href={x.link} target="_blank" rel="noopener noreferrer" className={s.rowBtn} data-provin-handoff-vin={d.vin || undefined} aria-label={`Atvērt avotu: ${x.title}`}>
              Atvērt
            </a>
          ) : null}
          {btn}
        </span>
      }
      data={`tukss-${x.key}`}
    />
  );
  const ltab = (m: "clean" | "claims", label: string) => (
    <Row tt={label} disabled={Boolean(job.busy)} onClick={() => void job.run("ltab", d.peekId, { action: "ltab", mark: m }, "Atzīme saglabāta")} data={`ltab-${m}`} />
  );
  return (
    <Sheet open title="Bez datiem" onClose={onClose}>
      {own.length ? <Grp>{own.map((x) => line(x, x.retry ? again(x.key, x.retry) : null))}</Grp> : null}
      {own.some((x) => x.key === "ltab") ? (
        <>
          <Gh>LTAB atzīme</Gh>
          <Grp>
            {ltab("clean", "Nav zaudējumu")}
            {ltab("claims", "Ir zaudējumi")}
          </Grp>
        </>
      ) : null}
      <Gh>VIN SCAN</Gh>
      <Grp>
        <Row
          tt={job.busy === "scan" ? "Ielasa…" : d.scanned ? "Ielasīt visus vēlreiz" : "Ielasīt"}
          disabled={Boolean(job.busy)}
          onClick={() => void job.run("scan", d.peekId, { action: "refresh", only: "vin_scan" }, "Avoti ielasīti")}
          data="vinscan-velreiz"
        />
        {scan.map((x) => line(x, null))}
      </Grp>
      {links.length ? (
        <>
          <Gh>Meklēt pašam</Gh>
          <Grp>
            {links.map((l) => (
              <div key={l.id} data-provin-handoff-vin={d.vin || undefined}>
                <Row tt={l.label} chv href={l.href} newTab />
              </div>
            ))}
          </Grp>
        </>
      ) : null}
    </Sheet>
  );
}

function CarSheet({ d, onClose, show }: { d: QuickEvalMoreData; onClose: () => void; show: (t: string) => void }) {
  const [code, setCode] = useState(d.engineCode);
  const job = useJob(show);
  const guess = d.problems?.engineCodeGuess;
  const tiles = d.ident.filter((t) => t.value && t.label !== "Dzinēja kods");
  const have = new Set(tiles.map((t) => t.label));
  return (
    <Sheet
      open
      title="Auto dati"
      onClose={onClose}
      footer={
        <Btn disabled={Boolean(job.busy) || code.trim() === d.engineCode} onClick={() => void job.run("code", d.peekId, { action: "summary_problems", engineCode: code.trim() }, "Dzinēja kods saglabāts")}>
          {job.busy ? "Saglabā…" : "Saglabāt"}
        </Btn>
      }
    >
      <Grp>
        <Field label={guess ? `Dzinēja kods, AI minējums ${guess}` : "Dzinēja kods"} mono value={code} onChange={(v) => setCode(v.toUpperCase())} maxLength={14} autoCapitalize="characters" autoComplete="off" spellCheck={false} placeholder="Ierakstīt kodu" />
      </Grp>
      <Kv
        rows={[
          ...tiles.map((t) => ({ label: t.label, value: t.value, sub: t.source })),
          ...d.csddFacts.filter((f) => !have.has(f.label) && f.label !== "Izlaiduma gads").map((f) => ({ label: f.label, value: f.value, tone: f.tone })),
        ]}
      />
    </Sheet>
  );
}

function ProblemsSheet({ d, onClose, show }: { d: QuickEvalMoreData; onClose: () => void; show: (t: string) => void }) {
  const job = useJob(show);
  const p = d.problems;
  return (
    <Sheet
      open
      title="Modeļa vājās vietas"
      onClose={onClose}
      footer={
        <Btn sec disabled={Boolean(job.busy)} onClick={() => void job.run("gen", d.peekId, { action: "summary_problems" }, "Vājās vietas atjaunotas")}>
          {job.busy ? "Ģenerē…" : p ? "Ģenerēt vēlreiz" : "Meklēt vājās vietas"}
        </Btn>
      }
    >
      {p?.lines.length ? (
        <>
          <Gh end={p.lines.some((l) => l.source === "kb") ? "Zināšanu bāze" : "AI"}>{p.vehicleLabel || "Modelis"}</Gh>
          <Grp>
            {p.lines.map((l, i) => (
              <Row key={i} tt={QUICK_EVAL_PROBLEM_NODE_LABEL[l.node]} sb={l.text} data="vaja-vieta" />
            ))}
          </Grp>
        </>
      ) : (
        <Empty title={p?.error || (p ? "Ierakstu nav" : "Nav ģenerēts")} />
      )}
      <Kv rows={[...(p?.missing.length ? [{ label: "Trūkst", value: p.missing.map((m) => QUICK_EVAL_MISSING_LABEL[m]).join(", ") }] : []), ...(p?.at ? [{ label: "Ģenerēts", value: fmtLv(p.at) }] : [])]} />
    </Sheet>
  );
}

function ClientSheet({ d, onClose, show }: { d: QuickEvalMoreData; onClose: () => void; show: (t: string) => void }) {
  const router = useRouter();
  const [email, setEmail] = useState(d.client.email);
  const [phone, setPhone] = useState(d.client.phone);
  const [listing, setListing] = useState(d.client.listingUrl);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const contactChanged = email !== d.client.email || phone !== d.client.phone;
  const listingChanged = listing.trim() !== d.client.listingUrl.trim();
  async function save() {
    setErr("");
    if (contactChanged && (!isValidOrderEmail(email.trim()) || (phone.trim() && !isValidOrderPhone(phone.trim())))) return setErr("E-pasts vai tālrunis nav derīgs.");
    if (listingChanged && !isPlausibleListingUrl(canonicalizeListingUrl(listing.trim()))) return setErr("Sludinājuma saite nav derīga.");
    setBusy(true);
    const r =
      (!contactChanged || (await postQuickEval(d.peekId, { action: "save_contact", email, phone }))) &&
      (!listingChanged || (await postQuickEval(d.peekId, { action: "change_listing", url: listing.trim() })));
    setBusy(false);
    if (!r) return setErr("Neizdevās saglabāt. Mēģini vēlreiz.");
    show(listingChanged ? "Saglabāts, sludinājumu pārlasa" : "Kontakti saglabāti");
    router.refresh();
    onClose();
  }
  return (
    <Sheet
      open
      title="Klients"
      onClose={onClose}
      footer={
        <Btn disabled={busy || (!contactChanged && !listingChanged)} onClick={() => void save()}>
          {busy ? "Saglabā…" : "Saglabāt"}
        </Btn>
      }
    >
      <Grp>
        <Field label="E-pasts" type="email" autoComplete="off" value={email} onChange={setEmail} />
        <Field label="Tālrunis" type="tel" autoComplete="off" value={phone} onChange={setPhone} />
        <Field label="Sludinājuma saite" type="url" autoComplete="off" value={listing} onChange={setListing} />
      </Grp>
      {err ? (
        <p className={q.err} role="alert">
          {err}
        </p>
      ) : null}
      <Kv
        rows={[
          { label: "Iesūtīts", value: fmtLv(d.client.createdAt) },
          ...(d.client.heardAbout ? [{ label: "Uzzināja", value: d.client.heardAbout }] : []),
          ...d.client.previousListingUrls.map((u) => ({ label: "Iepriekšējā saite", value: u })),
        ]}
      />
    </Sheet>
  );
}

function OrderCandidates({ d, show }: { d: QuickEvalMoreData; show: (t: string) => void }) {
  const list = use(d.candidates);
  const job = useJob(show);
  const done = new Map(d.exports.map((e) => [e.sessionId, e.at]));
  if (!list.length) return <Empty title="Nav atbilstoša pasūtījuma" />;
  const by = { vin: "VIN", email: "e-pasts", phone: "tālrunis" } as const;
  return (
    <>
      {list.map((c) => {
        const at = done.get(c.id);
        return (
          <Grp key={c.id}>
            <Row
              tt={`${c.product} ${fmtLv(new Date(c.createdMs).toISOString(), false)}`}
              sb={[c.name || c.email, `sakrīt: ${c.matchedBy.map((m) => by[m]).join(", ")}`, at ? `pārnests ${fmtLv(at)}` : ""].filter(Boolean).join(" · ")}
              chv
              href={`/admin/orders/${encodeURIComponent(c.id)}`}
              data="pasutijums-rinda"
            />
            <Row tt={job.busy === c.id ? "Pārnes…" : at ? "Pārnest vēlreiz" : "Pārnest datus"} disabled={Boolean(job.busy)} onClick={() => void job.run(c.id, d.peekId, { action: "export", sessionId: c.id }, copiedText)} data="parnest" />
          </Grp>
        );
      })}
    </>
  );
}

function AutoSheet({ d, onClose, show }: { d: QuickEvalMoreData; onClose: () => void; show: (t: string) => void }) {
  const job = useJob(show);
  return (
    <Sheet
      open
      title="Automātika"
      onClose={onClose}
      footer={
        d.canRetryAuto ? (
          <Btn sec disabled={Boolean(job.busy)} onClick={() => void job.run("auto", d.peekId, { action: "auto_retry" }, "Automātika sākta")}>
            {job.busy ? "Sāk…" : "Atkārtot"}
          </Btn>
        ) : undefined
      }
    >
      {d.auto?.error ? (
        <Grp>
          <Row dot="err" tt="Kļūda" sb={adminErrorLv(d.auto.error, d.auto.error)} />
        </Grp>
      ) : null}
      <Grp>
        {QUICK_EVAL_STEPS.map(([id, label]) => {
          const st = d.auto?.steps[id];
          return <Row key={id} dot={st ? STEP_DOT[st.state] : "muted"} tt={label} sb={[st?.note, id === "vin_scan" && d.auto?.cacheHit ? "no keša" : ""].filter(Boolean).join(" · ") || undefined} val={st ? STEP_TEXT[st.state] : "Nav"} />;
        })}
      </Grp>
    </Sheet>
  );
}

/** Izsoļu portālu arhīva foto skaits: PROVIN skripts pārlūkā atver checkcar.vin fonā un atgriež skaitu. */
function useAuctionPhotoCount(d: QuickEvalMoreData, refresh: () => void) {
  const [state, setState] = useState<"idle" | "checking" | "error">("idle");
  const [err, setErr] = useState("");
  const [popup, setPopup] = useState<Window | null>(null);
  const vin = normalizeVinForServiceUrls(d.vin);
  const href = buildCheckcarVinReportUrl(vin) ?? CHECKCAR_VIN_HOME_URL;
  const { peekId } = d;
  useEffect(() => {
    const onResult = (event: Event) => {
      const r = (event as CustomEvent<{ vin?: string; count?: number; error?: string }>).detail;
      if (!r || normalizeVinForServiceUrls(r.vin ?? "") !== vin) return;
      if (r.error) {
        setState("error");
        setErr(r.error);
        void postQuickEval(peekId, { action: "ccvin", count: null, error: r.error });
        return;
      }
      const n = typeof r.count === "number" ? r.count : 0;
      setState("idle");
      void postQuickEval(peekId, { action: "ccvin", count: n }).then(refresh);
      if (n > 0) window.setTimeout(() => popup?.focus(), 900);
    };
    document.addEventListener("provin-cc-photo", onResult);
    return () => document.removeEventListener("provin-cc-photo", onResult);
  }, [vin, peekId, popup, refresh]);
  useEffect(() => {
    if (state !== "checking") return;
    const t = window.setTimeout(() => {
      setState("error");
      setErr("nav atbildes");
    }, 65_000);
    return () => window.clearTimeout(t);
  }, [state]);
  const count = d.ccVin?.count;
  return {
    vin,
    href,
    label: state === "checking" ? "Pārbauda…" : state === "error" ? err : typeof count === "number" ? `${count} foto` : "Pārbaudīt",
    onClick: (e: React.MouseEvent) => {
      e.preventDefault();
      if (vin.length < 11) {
        setState("error");
        return setErr("nav VIN");
      }
      const w = window.open(href, "_blank");
      setPopup(w);
      if (!w || !isProvinUserscriptPresent()) {
        setState("error");
        return setErr(w ? "PROVIN skripts nav ieslēgts" : "pārlūks bloķēja cilni");
      }
      setState("checking");
    },
  };
}

