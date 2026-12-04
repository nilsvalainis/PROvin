import { notFound } from "next/navigation";
import { AdminQuickEvalDetailPageClient } from "@/components/admin/AdminQuickEvalDetailPageClient";
import { isSmtpConfigured } from "@/lib/email/send-transactional";
import { getListingPeekById, listListingPeeks, updateListingPeekStatus } from "@/lib/listing-peek-store";
import { canonicalizeListingUrl, isValidVin, normalizeVin } from "@/lib/order-field-validation";
import { buildLetterFacts, buildSourceCards, csddCardFacts } from "@/lib/quick-eval-cards";
import { listQuickEvalExportCandidates } from "@/lib/quick-eval-service";
import { readQuickEval } from "@/lib/quick-eval-store";
import { mergeQuickEvalVinScan } from "@/lib/quick-eval-vin-scan";
import { buildQuickEvalV4View } from "@/lib/quick-eval-v4";
import { buildCheckcarVinReportUrl, CHECKCAR_VIN_HOME_URL, normalizeVinForServiceUrls } from "@/lib/admin-vin-urls";
import { refreshQuickEvalSmartId } from "@/lib/quick-eval-auto";
import { quickEvalAutoView, quickEvalProductPriceLabel } from "@/lib/quick-eval-auto-core";
import { readVinScanSnapshot } from "@/lib/vin-scan/store";
import { findVinHistory } from "@/lib/vin-history";
import { requireAdminPage } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

export default async function QuickEvalDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams?: Promise<{ contact?: string }>;
}) {
  await requireAdminPage();
  const { id } = await params;
  const sp = searchParams ? await searchParams : undefined;
  let peek = await getListingPeekById(decodeURIComponent(id));
  if (!peek) notFound();
  if (peek.status === "new") {
    peek = (await updateListingPeekStatus(peek.id, "in_progress").catch(() => null)) ?? { ...peek, status: "in_progress" };
  }
  if (await refreshQuickEvalSmartId(peek.id, { startIfActive: false }).catch(() => false)) {
    console.info("[quick-eval] smart-id results applied", { peekId: peek.id.slice(0, 8) });
  }
  const [doc, all] = await Promise.all([readQuickEval(peek.id).catch(() => null), listListingPeeks(200).catch(() => [])]);
  const autoStatus = doc?.auto ?? null;
  const autoView = quickEvalAutoView(autoStatus, Date.now());
  const autoProducts = [...new Set((autoStatus?.recommendations ?? []).map((r) => r.product))].map(quickEvalProductPriceLabel);
  const vinKeys = [peek.vin, doc?.vin, doc?.sourceBlocks?.csdd?.registrationNumber, doc?.sourceBlocks?.csdd?.vin];

  const listingUrl = canonicalizeListingUrl(peek.listingUrl);
  const blocks = doc?.sourceBlocks;
  const input = blocks
    ? {
        blocks,
        parts: (doc?.seed?.parts ?? {}) as Record<string, string | undefined>,
        sourceAt: doc?.sourceAt ?? {},
        seedAt: doc?.seed?.at ?? null,
        peekVin: peek.vin ?? "",
        listingUrl,
        ltab: doc?.ltab ?? null,
        ccVinCount: doc?.ccVin?.count ?? null,
      }
    : null;
  const cards = input ? buildSourceCards(input) : [];
  const facts = input ? buildLetterFacts(input) : {};
  const csdd = blocks ? csddCardFacts(blocks.csdd, peek.vin ?? "") : [];
  const csddTitle = csdd.find((f) => f.label === "Marka, modelis")?.value || "";
  const plateVinRaw = csdd.find((f) => f.label === "Reģ. nr. · VIN")?.value.replace(/ \(VIN.*$/, "");
  const plateVin = plateVinRaw ?? "";
  const railPlate = (plateVinRaw ?? "").split(" · ")[0]?.trim() || "";
  const csddYear = csdd.find((f) => f.label === "Izlaiduma gads")?.value;
  const vin = doc?.vin || peek.vin || "";
  const scanVin = normalizeVin(vin);
  const sharedScan = isValidVin(scanVin) ? await readVinScanSnapshot(scanVin).catch(() => null) : null;
  const vinScanView = mergeQuickEvalVinScan(doc?.vinScan ?? null, sharedScan);
  const v4View = buildQuickEvalV4View({
    blocks: blocks ?? null,
    parts: (doc?.seed?.parts ?? {}) as Record<string, string | undefined>,
    sourceAt: doc?.sourceAt ?? {},
    seedAt: doc?.seed?.at ?? null,
    listingUrl,
    vinScan: vinScanView,
    ccVin: doc?.ccVin ?? null,
    ccVinUrl: buildCheckcarVinReportUrl(normalizeVinForServiceUrls(vin)) ?? CHECKCAR_VIN_HOME_URL,
  });
  const title = csddTitle || v4View.title || "Auto";
  const year = csddYear || v4View.year;

  const queue = all.filter((e) => e.status === "new" || e.status === "in_progress" || e.id === peek!.id);
  const idx = queue.findIndex((e) => e.id === peek!.id);
  const prev = idx > 0 ? queue[idx - 1] : null;
  const next = idx >= 0 && idx < queue.length - 1 ? queue[idx + 1] : null;
  const smtpOk = isSmtpConfigured();

  const [exportCandidates, vinHistoryEntries] = await Promise.all([
    listQuickEvalExportCandidates(peek.id).catch(() => []),
    findVinHistory(vinKeys, { peekId: peek.id }).catch(() => []),
  ]);

  return (
    <AdminQuickEvalDetailPageClient
      key={peek.id}
      peek={peek}
      doc={doc}
      prevId={prev?.id ?? null}
      nextId={next?.id ?? null}
      queueIndex={idx}
      queueLength={queue.length}
      contactFlash={sp?.contact}
      smtpOk={smtpOk}
      exportCandidates={exportCandidates}
      vinHistoryEntries={vinHistoryEntries}
      title={title}
      year={year ?? ""}
      listingUrl={listingUrl}
      vin={vin}
      scanVin={scanVin}
      plateVin={plateVin}
      railPlate={railPlate}
      cards={cards}
      facts={facts}
      vinScanView={vinScanView}
      v4View={{ ...v4View, absorbed: Array.from(v4View.absorbed) }}
      input={input}
      autoView={autoView}
      autoStatus={autoStatus}
      autoProducts={autoProducts}
    />
  );
}