"use client";

import Link from "next/link";
import { AdminDashboardHeaderWithMenu } from "@/components/admin/AdminDashboardHeaderWithMenu";
import { AdminListingPeekCommentComposer } from "@/components/admin/AdminListingPeekCommentComposer";
import { AdminListingPeekPhoneField } from "@/components/admin/AdminListingPeekPhoneField";
import { AdminListingPeekPhotos } from "@/components/admin/AdminListingPeekPhotos";
import { AdminListingPeekSla } from "@/components/admin/AdminListingPeekSla";
import {
  AdminCopyVinButton,
  AdminQuickEvalExportMenu,
  AdminQuickEvalRefreshAll,
  AdminQuickEvalSourceGrid,
  AdminQuickEvalVinBar,
} from "@/components/admin/AdminQuickEvalDetail";
import { AdminWhatsAppOpenButton } from "@/components/admin/AdminWhatsAppOpenButton";
import { AdminClipboardButton } from "@/components/admin/AdminClipboardButton";
import { AdminVinCopyButton } from "@/components/admin/AdminVinClipboardAndLinks";
import { ADMIN_RAIL_ASIDE, ADMIN_RAIL_BOX, ADMIN_RAIL_BTN } from "@/lib/admin-rail-styles";
import { fmtLv, type QuickEvalCardInput } from "@/lib/quick-eval-cards";
import type { QuickEvalCandidateView } from "@/lib/quick-eval-service";
import type { QuickEvalDoc } from "@/lib/quick-eval-store";
import type { QuickEvalV4View } from "@/lib/quick-eval-v4";
import { isValidVin } from "@/lib/order-field-validation";
import { AdminQuickEvalAutoPanel } from "@/components/admin/AdminQuickEvalAutoPanel";
import type { QuickEvalAutoStatus, QuickEvalAutoView } from "@/lib/quick-eval-auto-core";
import { AdminVinMemoryPanel } from "@/components/admin/AdminVinMemoryPanel";
import { AdminQuickEvalCheckcarSection } from "@/components/admin/AdminQuickEvalCheckcarSection";
import { heardAboutDisplayLabel } from "@/lib/stripe-session";
import type { ListingPeekEntry } from "@/lib/listing-peek-store";
import type { VinHistoryEntry } from "@/lib/vin-history";
import { parseListingPeekCustomerComment } from "@/lib/listing-peek-comment-presets";
import { saveQuickEvalContact, setQuickEvalStatus } from "@/app/admin/(dashboard)/atras-vertesanas/actions";
import type { QuickEvalVinScanView } from "@/lib/quick-eval-vin-scan";

function ExportSection({
  peekId,
  exports,
  candidates,
  dropUp = false,
  rail = false,
}: {
  peekId: string;
  exports: Array<{ sessionId: string; at: string; mode: string }>;
  candidates: QuickEvalCandidateView[];
  dropUp?: boolean;
  rail?: boolean;
}) {
  return (
    <AdminQuickEvalExportMenu
      peekId={peekId}
      candidates={candidates}
      exports={exports}
      dropUp={dropUp}
      {...(rail ? { triggerClassName: ADMIN_RAIL_BTN, triggerLabel: "Eksportēt" } : {})}
    />
  );
}

const STATUS_PILL: Record<string, { label: string; cls: string }> = {
  new: { label: "Jauns", cls: "bg-sky-50 text-sky-800 ring-sky-200" },
  in_progress: { label: "Procesā", cls: "bg-amber-50 text-amber-900 ring-amber-200" },
  completed: { label: "Pabeigts", cls: "bg-emerald-50 text-emerald-800 ring-emerald-200" },
  rejected: { label: "Noraidīts", cls: "bg-slate-100 text-slate-600 ring-slate-300" },
};

const hdrBtn =
  "inline-flex items-center justify-center rounded-[9px] border border-slate-300 bg-white px-3 py-1.5 text-[12px] font-semibold text-[var(--color-apple-text)] hover:bg-slate-50";

export type AdminQuickEvalDetailViewProps = {
  peek: ListingPeekEntry;
  doc: QuickEvalDoc | null;
  prevId: string | null;
  nextId: string | null;
  queueIndex: number;
  queueLength: number;
  contactFlash: string | undefined;
  smtpOk: boolean;
  exportCandidates: QuickEvalCandidateView[];
  vinHistoryEntries: VinHistoryEntry[];
  title: string;
  year: string;
  listingUrl: string;
  vin: string;
  scanVin: string;
  plateVin: string;
  railPlate: string;
  cards: ReturnType<typeof import("@/lib/quick-eval-cards").buildSourceCards>;
  facts: ReturnType<typeof import("@/lib/quick-eval-cards").buildLetterFacts>;
  vinScanView: QuickEvalVinScanView | null;
  v4View: Omit<QuickEvalV4View, "absorbed"> & { absorbed: string[] };
  input: QuickEvalCardInput | null;
  autoView: QuickEvalAutoView;
  autoStatus: QuickEvalAutoStatus | null;
  autoProducts: string[];
};

export function AdminQuickEvalDetailView({
  peek,
  doc,
  prevId,
  nextId,
  queueIndex,
  queueLength,
  contactFlash,
  smtpOk,
  exportCandidates,
  vinHistoryEntries,
  title,
  year,
  listingUrl,
  vin,
  scanVin,
  plateVin,
  railPlate,
  cards,
  facts,
  vinScanView,
  v4View,
  input,
  autoView,
  autoStatus,
  autoProducts,
}: AdminQuickEvalDetailViewProps) {
  const isDone = peek.status === "completed";
  const isRejected = peek.status === "rejected";
  const parsed = peek.comment ? parseListingPeekCustomerComment(peek.comment) : null;
  const back = `/admin/atras-vertesanas/${encodeURIComponent(peek.id)}`;
  const pill = STATUS_PILL[peek.status] ?? STATUS_PILL.new!;

  return (
    <div className="w-full max-w-none pb-24 md:pb-6 lg:pr-[4.75rem]">
      <AdminDashboardHeaderWithMenu>
        <p className="text-[11px] text-[var(--color-provin-muted)]">
          <Link href="/admin/atras-vertesanas" className="text-[var(--color-provin-accent)] hover:underline">
            ← Ātrie vērtējumi
          </Link>
          {queueLength > 1 && queueIndex >= 0 ? (
            <span className="ml-3">
              {prevId ? (
                <Link href={`/admin/atras-vertesanas/${encodeURIComponent(prevId)}`} className="hover:underline">
                  ‹ iepriekšējais
                </Link>
              ) : null}
              <span className="mx-1.5">
                {queueIndex + 1}/{queueLength}
              </span>
              {nextId ? (
                <Link href={`/admin/atras-vertesanas/${encodeURIComponent(nextId)}`} className="hover:underline">
                  nākamais ›
                </Link>
              ) : null}
            </span>
          ) : null}
        </p>
        <h1 className="mt-1 flex flex-wrap items-center gap-2 text-[1.3rem] font-semibold leading-tight tracking-tight text-[var(--color-apple-text)]">
          {title}
          <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ${pill.cls}`}>{pill.label}</span>
        </h1>
      </AdminDashboardHeaderWithMenu>

      {contactFlash === "saved" ? (
        <p className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm text-emerald-900">Kontakti saglabāti.</p>
      ) : contactFlash ? (
        <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-950">
          Kontaktus neizdevās saglabāt{contactFlash === "invalid" ? " (adrese/tālrunis nav derīgs)" : ""}.
        </p>
      ) : null}

      {/* Galvene: auto + klients + darbības */}
      <section className="mt-4 rounded-2xl border border-slate-200 bg-white px-4 py-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 text-[12.5px]">
            <p className="font-mono text-[12.5px] text-[var(--color-apple-text)]">
              {[plateVin || vin, year].filter(Boolean).join(" · ") || "VIN nav norādīts"}
            </p>
            <p className="mt-1 text-[var(--color-provin-muted)]">
              <b className="text-[var(--color-apple-text)]">{peek.email}</b>
              {peek.phone ? ` · ${peek.phone}` : ""}
              {peek.heardAbout ? ` · uzzināja: ${heardAboutDisplayLabel(peek.heardAbout, "lv")}` : ""}
            </p>
            <a href={listingUrl} target="_blank" rel="noopener noreferrer" className="mt-0.5 block truncate text-[var(--color-provin-accent)] hover:underline">
              {listingUrl} ↗
            </a>
            <div className="mt-1.5">
              <AdminListingPeekSla createdAt={peek.createdAt} complete={isDone} rejected={isRejected} />
            </div>
          </div>
          <div className="hidden flex-wrap items-center gap-1.5 md:flex lg:hidden">
            {peek.phone ? (
              <AdminWhatsAppOpenButton phone={peek.phone} variant="pill" templateId="wa.listing_peek" />
            ) : null}
            <AdminCopyVinButton vin={vin} />
            <ExportSection peekId={peek.id} exports={doc?.exports ?? []} candidates={exportCandidates} />
            <form action={setQuickEvalStatus} className="flex gap-1.5">
              <input type="hidden" name="id" value={peek.id} />
              <input type="hidden" name="back" value={back} />
              <button type="submit" name="status" value="rejected" disabled={isRejected} className={`${hdrBtn} text-rose-700 disabled:opacity-40`}>
                Noraidīt
              </button>
              <button
                type="submit"
                name="status"
                value="completed"
                disabled={isDone}
                className="inline-flex items-center rounded-[9px] bg-emerald-600 px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-40"
              >
                Pabeigts
              </button>
            </form>
          </div>
        </div>
        <details className="mt-2 text-[12px]">
          <summary className="cursor-pointer text-[11px] font-semibold text-[var(--color-provin-muted)]">✎ Labot kontaktus</summary>
          <form action={saveQuickEvalContact} className="mt-2 grid gap-1.5 sm:max-w-xl sm:grid-cols-[1fr_1fr_auto] sm:items-end">
            <input type="hidden" name="id" value={peek.id} />
            <input type="hidden" name="back" value={back} />
            <label className="min-w-0">
              <span className="mb-0.5 block text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--color-provin-muted)]">E-pasts</span>
              <input
                type="email"
                name="email"
                required
                defaultValue={peek.email}
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-sm outline-none focus:border-[var(--color-provin-accent)]"
              />
            </label>
            <AdminListingPeekPhoneField defaultValue={peek.phone} />
            <button type="submit" className={hdrBtn}>
              Saglabāt
            </button>
          </form>
        </details>
      </section>

      <AdminQuickEvalAutoPanel peekId={peek.id} view={autoView} status={autoStatus} productLabels={autoProducts} />

      <AdminQuickEvalVinBar peekId={peek.id} entries={vinHistoryEntries} />

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[11px] font-bold uppercase tracking-[0.08em] text-[var(--color-provin-muted)]">
          Avoti {doc?.seed?.at ? <span className="font-normal normal-case tracking-normal">· ielasīts {fmtLv(doc.seed.at)}</span> : null}
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          {isValidVin(scanVin) ? (
            <Link href={`/admin/vin-scan?vin=${encodeURIComponent(scanVin)}`} className={hdrBtn} title="Maksas avoti (JoJ, OneAuto, Speckr) un pārlūka avoti - rezultāts parādās arī šeit">
              Ātrā pārbaude ↗
            </Link>
          ) : null}
          <AdminQuickEvalRefreshAll peekId={peek.id} />
        </div>
      </div>
      {isValidVin(scanVin) ? (
        <div className="mt-2">
          <AdminVinMemoryPanel vin={scanVin} />
        </div>
      ) : null}
      {input ? (
        <AdminQuickEvalSourceGrid
          peekId={peek.id}
          vin={vin}
          cards={cards}
          vinScan={vinScanView}
          ccVin={doc?.ccVin ?? null}
          v4={{ ...v4View, absorbed: [...v4View.absorbed] }}
          hasListing={Boolean(listingUrl)}
        />
      ) : (
        <p className="mt-3 rounded-xl border border-dashed border-slate-300 bg-white px-4 py-6 text-center text-[13px] text-[var(--color-provin-muted)]">
          Bezmaksas avoti vēl nav ielasīti. Spied „Atjaunot visus avotus”.
        </p>
      )}
      {doc ? <AdminQuickEvalCheckcarSection peekId={peek.id} block={doc.sourceBlocks.cc_vin} /> : null}

    <section className="mt-4 rounded-2xl bg-white px-4 py-3 shadow-[0_0_0_0.5px_rgba(0,0,0,0.1)]">
      <h3 className="mb-2 text-[11px] font-bold uppercase tracking-[0.06em] text-[var(--color-apple-text)]">
        {isDone ? "Vēstule klientam · nosūtīta" : "Vēstule klientam"}
        {peek.commentSentAt ? (
          <span className="ml-2 font-normal normal-case tracking-normal text-[var(--color-provin-muted)]">{fmtLv(peek.commentSentAt)}</span>
        ) : null}
      </h3>
      <AdminListingPeekCommentComposer
        fieldId={`peek-${peek.id}`}
        peekId={peek.id}
        listingUrl={listingUrl}
        smtpOk={smtpOk}
        facts={facts}
        {...(isDone && peek.comment
          ? {
              initialLines: parsed?.lines,
              initialCloser: parsed?.closer,
              initialLetter: peek.comment,
              submitLabel: "Nosūtīt vēlreiz",
            }
          : {})}
      />
    </section>
    <details id="qe-foto" className="group mt-3 rounded-2xl bg-white px-4 py-3 shadow-[0_0_0_0.5px_rgba(0,0,0,0.1)]">
      <summary className="cursor-pointer select-none text-[12px] font-semibold text-[#3a3a3c]">Foto ({(peek.photos ?? []).length})</summary>
      <div className="mt-2">
      <AdminListingPeekPhotos peekId={peek.id} photos={peek.photos ?? []} />
    </div>
    </details>
    <details id="qe-vesture" className="mt-3 rounded-2xl bg-white px-4 py-3 text-[12px] shadow-[0_0_0_0.5px_rgba(0,0,0,0.1)]">
      <summary className="cursor-pointer select-none text-[12px] font-semibold text-[#3a3a3c]">Vēsture</summary>
      <div className="mt-2">
      <ul className="space-y-1 text-[var(--color-provin-muted)]">
        <li>{fmtLv(peek.createdAt)} · pieprasījums saņemts</li>
        {doc?.seed?.at ? <li>{fmtLv(doc.seed.at)} · bezmaksas avoti ielasīti</li> : null}
        {(doc?.reusedFrom ?? []).map((r) => (
          <li key={`${r.fromId}-${r.at}`}>
            {fmtLv(r.at)} · pārnesti nopirktie dati ({r.keys.join(", ")})
          </li>
        ))}
        {doc?.ltab ? <li>{fmtLv(doc.ltab.at)} · LTAB atzīme: {doc.ltab.mark === "clean" ? "nav zaudējumu" : "ir zaudējumi"}</li> : null}
        {peek.commentSentAt ? <li>{fmtLv(peek.commentSentAt)} · vēstule nosūtīta</li> : null}
        {(doc?.exports ?? []).map((x) => (
          <li key={`${x.sessionId}-${x.at}`}>
            {fmtLv(x.at)} · {x.mode === "auto" ? "automātiski importēts" : "eksportēts"} uz{" "}
            <Link href={`/admin/orders/${x.sessionId}`} className="text-[var(--color-provin-accent)] hover:underline">
              pasūtījumu
            </Link>
          </li>
        ))}
      </ul>
    </div>
    </details>

      {/* Labā mala 1:1 kā pasūtījuma darba zonā (AdminOrderStickyActionRail stils) + ātrā vērtējuma darbības. */}
      <aside className={ADMIN_RAIL_ASIDE} aria-label="Ātrās darbības">
        <div className={ADMIN_RAIL_BOX}>
          <div className="flex flex-col items-center gap-0.5 px-0.5">
            <span className="font-mono text-[8px] leading-none tracking-tight" title={vin || "VIN"}>
              {vin ? vin.slice(-6) : "VIN"}
            </span>
            {vin ? <AdminVinCopyButton value={vin} /> : null}
          </div>
          <div className="flex flex-col items-center gap-0.5 px-0.5">
            <span className="max-w-full truncate font-mono text-[8px] leading-none" title={railPlate || "Reģ. nr."}>
              {railPlate || "Reģ."}
            </span>
            <AdminClipboardButton
              value={railPlate}
              titleReady="Kopēt reģistrācijas numuru"
              titleCopied="Kopēts"
              ariaReady="Kopēt reģistrācijas numuru starpliktuvē"
              ariaCopied="Reģistrācijas numurs nokopēts"
            />
          </div>
          <div className="flex justify-center">
            <AdminWhatsAppOpenButton phone={peek.phone ?? ""} templateId="wa.listing_peek" />
          </div>
          {listingUrl ? (
            <a href={listingUrl} target="_blank" rel="noopener noreferrer" className={ADMIN_RAIL_BTN} title={listingUrl}>
              ss.lv
            </a>
          ) : (
            <span className={`${ADMIN_RAIL_BTN} cursor-not-allowed opacity-40`} title="Nav sludinājuma saites">
              ss.lv
            </span>
          )}
          <div className="my-0.5 h-px bg-black/10" aria-hidden />
          <ExportSection peekId={peek.id} exports={doc?.exports ?? []} candidates={exportCandidates} rail />
          <form action={setQuickEvalStatus} className="flex flex-col gap-1">
            <input type="hidden" name="id" value={peek.id} />
            <input type="hidden" name="back" value={back} />
            <button type="submit" name="status" value="rejected" disabled={isRejected} className={`${ADMIN_RAIL_BTN} text-rose-700`}>
              Noraidīt
            </button>
            <button
              type="submit"
              name="status"
              value="completed"
              disabled={isDone}
              className={`${ADMIN_RAIL_BTN} border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700`}
            >
              Pabeigts
            </button>
          </form>
          <div className="my-0.5 h-px bg-black/10" aria-hidden />
          <a href="#qe-foto" className={ADMIN_RAIL_BTN}>
            Foto {(peek.photos ?? []).length}
          </a>
          <a href="#qe-vesture" className={ADMIN_RAIL_BTN}>
            Vēsture
          </a>
        </div>
      </aside>

      {/* Telefonā: lēmums īkšķa zonā. */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 px-3 py-2 backdrop-blur md:hidden">
        <div className="grid grid-cols-[1fr_1fr_1.3fr] gap-2">
          <form action={setQuickEvalStatus} className="contents">
            <input type="hidden" name="id" value={peek.id} />
            <input type="hidden" name="back" value={back} />
            <button type="submit" name="status" value="rejected" disabled={isRejected} className="rounded-xl border border-rose-200 bg-rose-50 py-3 text-[13px] font-semibold text-rose-700 disabled:opacity-40">
              Noraidīt
            </button>
            {peek.phone ? (
              <span className="flex items-center justify-center rounded-xl border border-slate-200">
                <AdminWhatsAppOpenButton phone={peek.phone} variant="pill" templateId="wa.listing_peek" />
              </span>
            ) : (
              <span />
            )}
            <button type="submit" name="status" value="completed" disabled={isDone} className="rounded-xl bg-emerald-600 py-3 text-[13px] font-semibold text-white disabled:opacity-40">
              Pabeigts
            </button>
          </form>
        </div>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <AdminCopyVinButton vin={vin} />
          <ExportSection peekId={peek.id} exports={doc?.exports ?? []} candidates={exportCandidates} dropUp />
        </div>
      </div>
    </div>
  );
}
