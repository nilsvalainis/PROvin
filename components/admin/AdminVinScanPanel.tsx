"use client";

import { ADMIN_SESSION_EXPIRED_TEXT } from "@/lib/admin-session-expired";
import { useEffect, useMemo, useState } from "react";
import { ExternalLink } from "lucide-react";

import dynamic from "next/dynamic";

import { AdminUserscriptUpdateHint } from "@/components/admin/AdminUserscriptUpdateHint";
import { AdminVinScanBrowserFetchHandoff } from "@/components/admin/AdminVinScanBrowserFetchHandoff";
import { AdminVinScanSourceTable, type SourceTableItem } from "@/components/admin/AdminVinScanSourceTable";
import { Gh, Grp, LegacyBody, Row, Sheet, StateBox, Toast } from "@/components/admin/ios/ui";
import { AdminVinScanV4, VIN_SCAN_V4_BTN, type VinScanV4Row } from "@/components/admin/vin-scan-v4/AdminVinScanV4";

// Rezultātu kartītes vajag tikai pēc pārbaudes — atsevišķs gabals, nav sākuma JS.
const AdminVinScanResultCards = dynamic(
  () => import("@/components/admin/AdminVinScanResultCards").then((m) => m.AdminVinScanResultCards),
  { ssr: false },
);
import { isPlausibleListingUrl, isValidVin, normalizeVin } from "@/lib/order-field-validation";
import { VIN_SCAN_CATALOG, resolveVinScanOpenUrl, vinScanSourceLinkOnly } from "@/lib/vin-scan/catalog";
import { vinScanLinkOnlyRowVisible, vinScanManualLinks } from "@/lib/vin-scan/manual-links";
import { freeVinScanSourceIds } from "@/lib/vin-scan/free-sources";
import { GOOGLE_VIN_SOURCE_ID, sanitizeWebHits } from "@/lib/vin-scan/google-vin";
import { vinScanScanPhases } from "@/lib/vin-scan/progressive";
import type { VinScanSourceId } from "@/lib/vin-scan/catalog";
import { applyFinlandLink } from "@/lib/vin-scan/finland-link";
import { AdminTraficomBrowserCodeForm } from "@/components/admin/AdminTraficomBrowserCodeForm";
import { useVinScanTraficom } from "@/components/admin/vin-scan-v4/useVinScanTraficom";
import { traficomFiAutoSignal, traficomFiScanRowView } from "@/lib/traficom-fi-auto-logic";
import { isTraficomFiAutoActive } from "@/lib/traficom-fi-auto-types";
import { vinScanResultCards } from "@/lib/vin-scan/result-fields";
import { hasAnyVinScanPlate, type VinScanPlates } from "@/lib/vin-scan/plates";
import {
  buildVinScanFacts,
  formatVinScanExportJson,
  formatVinScanExportText,
  formatVinScanScannedAt,
} from "@/lib/vin-scan/summary";
import {
  VIN_SCAN_STATUSES,
  formatVinScanCountLine,
  vinScanCountBreakdown,
  vinScanNeedsBrowser,
  type VinScanIndicator,
  type VinScanStatus,
} from "@/lib/vin-scan/types";
import {
  browserImportRowNote,
  parseVinScanBrowserEventDetail,
} from "@/lib/vin-scan/browser-fetch";
import {
  decodeVinLocal,
  nordicVinSearchLinks,
  vinDecodeParseFromLocal,
} from "@/lib/vin-scan/vin-decode";
import {
  isVinScanWantedSource,
  vinScanWantedDotClass,
  vinScanWantedStatusLabel,
  vinScanWantedTileClass,
} from "@/lib/vin-scan/wanted";

type ScanRow = {
  id: string;
  label: string;
  country: string;
  status: VinScanStatus;
  summary: string;
  detail: string;
  openUrl: string | null;
  vehicle?: VinScanIndicator["vehicle"];
  mileage: NonNullable<VinScanIndicator["mileage"]>;
  media?: VinScanIndicator["media"];
  flags?: VinScanIndicator["flags"];
  inspections?: VinScanIndicator["inspections"];
  recalls?: VinScanIndicator["recalls"];
  incidents?: VinScanIndicator["incidents"];
  auctions?: VinScanIndicator["auctions"];
  listings?: VinScanIndicator["listings"];
  webHits?: VinScanIndicator["webHits"];
};

/** Viena `/api/admin/vin-scan` pieprasījuma griesti klientā (servera `maxDuration` 300 s + rezerve). */
const VIN_SCAN_CLIENT_TIMEOUT_MS = 320_000;

export type VinScanPanelSnapshotRow = {
  id: string;
  label: string;
  country: string;
  status: VinScanStatus | "idle";
  summary: string;
  openUrl: string;
  vehicle?: ScanRow["vehicle"];
  mileage: ScanRow["mileage"];
  detail?: string;
  flags?: ScanRow["flags"];
  media?: ScanRow["media"];
  inspections?: ScanRow["inspections"];
  recalls?: ScanRow["recalls"];
  incidents?: ScanRow["incidents"];
  auctions?: ScanRow["auctions"];
  listings?: ScanRow["listings"];
  webHits?: ScanRow["webHits"];
};

export type VinScanPanelSnapshot = {
  scannedAt: string;
  rows: VinScanPanelSnapshotRow[];
  busy?: boolean;
};

const FREE_VIN_SCAN_IDS = new Set(freeVinScanSourceIds());
const CATALOG = VIN_SCAN_CATALOG.filter((item) => FREE_VIN_SCAN_IDS.has(item.id));

const DOT: Record<VinScanStatus | "idle" | "checking", string> = {
  found: "bg-emerald-500",
  none: "bg-rose-500",
  unknown: "bg-slate-400",
  blocked: "bg-orange-500",
  timeout: "bg-amber-600",
  config_missing: "bg-amber-400",
  browser_only: "bg-sky-500",
  manual: "bg-amber-400",
  skipped: "bg-slate-300 dark:bg-slate-600",
  needs_input: "bg-amber-300",
  idle: "bg-transparent ring-1 ring-slate-300 dark:ring-slate-600",
  checking: "animate-pulse bg-sky-400",
};

const STATUS_LV: Record<VinScanStatus | "idle" | "checking", string> = {
  found: "Ir dati",
  none: "Nav",
  unknown: "Neizdevās",
  blocked: "Bloķē",
  timeout: "Noildze",
  config_missing: "Nav atslēgas",
  browser_only: "Tikai pārlūkā",
  manual: "Līdz pogai",
  skipped: "Nav atslēgas",
  needs_input: "Vajag ievadi",
  idle: "Gaida",
  checking: "Pārbauda…",
};

function statusLabel(id: string, status: VinScanStatus | "idle" | "checking", summary = ""): string {
  const wanted = isVinScanWantedSource(id) ? vinScanWantedStatusLabel(status) : "";
  if (wanted) return wanted;
  if (status === "unknown" && vinScanNeedsBrowser(status, summary)) return "Atver pārlūkā";
  return STATUS_LV[status];
}

function statusDot(id: string, status: VinScanStatus | "idle" | "checking"): string {
  const wanted = isVinScanWantedSource(id) ? vinScanWantedDotClass(status) : "";
  return wanted || DOT[status];
}

function isStatus(v: unknown): v is VinScanStatus {
  return typeof v === "string" && (VIN_SCAN_STATUSES as readonly string[]).includes(v);
}

function isServerIndicator(v: unknown): v is ScanRow {
  if (!v || typeof v !== "object") return false;
  const o = v as Record<string, unknown>;
  return typeof o.id === "string" && isStatus(o.status) && typeof o.summary === "string";
}

function asMileage(v: unknown): ScanRow["mileage"] {
  if (!Array.isArray(v)) return [];
  return v
    .map((row) => {
      if (!row || typeof row !== "object") return null;
      const o = row as Record<string, unknown>;
      return {
        date: String(o.date || ""),
        odometer: String(o.odometer || ""),
        source: String(o.source || ""),
      };
    })
    .filter((row): row is ScanRow["mileage"][number] => Boolean(row && (row.date || row.odometer)));
}

function asVehicle(v: unknown): ScanRow["vehicle"] {
  if (!v || typeof v !== "object") return undefined;
  const o = v as Record<string, unknown>;
  const make = String(o.make || "");
  const model = String(o.model || "");
  const year = String(o.year || "");
  if (!make && !model && !year) return undefined;
  return { make, model, year };
}

function asObjectArray<T>(v: unknown, map: (o: Record<string, unknown>) => T | null): T[] {
  if (!Array.isArray(v)) return [];
  return v
    .map((row) => {
      if (!row || typeof row !== "object") return null;
      return map(row as Record<string, unknown>);
    })
    .filter((row): row is T => Boolean(row));
}

function asMedia(v: unknown): ScanRow["media"] {
  const fromObj = v && typeof v === "object" ? (v as Record<string, unknown>) : {};
  const url = String(fromObj.photoUrl || "");
  const countRaw = fromObj.photoCount;
  const count = typeof countRaw === "number" ? countRaw : Number(countRaw);
  if (!url && !Number.isFinite(count)) return undefined;
  return { photoUrl: url || undefined, photoCount: Number.isFinite(count) ? count : undefined };
}

function cacheKey(vin: string): string {
  return `provin-vin-scan-v2:${vin}`;
}

function localVinDecodeRow(vin: string): ScanRow | null {
  const parsed = vinDecodeParseFromLocal(decodeVinLocal(vin));
  if (parsed.status !== "found") return null;
  const meta = CATALOG.find((source) => source.id === "vin_decode");
  if (!meta) return null;
  return {
    id: "vin_decode",
    label: meta.label,
    country: meta.country,
    status: parsed.status,
    summary: parsed.summary,
    detail: parsed.detail ?? "",
    openUrl: meta.openUrl(vin),
    vehicle: parsed.vehicle,
    mileage: [],
    flags: parsed.flags,
  };
}

function rowsFromIndicators(
  indicators: unknown[],
  vin: string,
  plates: VinScanPlates,
  listingUrl = "",
): Record<string, ScanRow> {
  const next: Record<string, ScanRow> = {};
  for (const item of indicators) {
    if (!isServerIndicator(item)) continue;
    const meta = CATALOG.find((source) => source.id === item.id);
    const rec = item as ScanRow & {
      vehicle?: unknown;
      mileage?: unknown;
      media?: unknown;
      flags?: unknown;
      detail?: unknown;
      inspections?: unknown;
      recalls?: unknown;
      incidents?: unknown;
      auctions?: unknown;
      listings?: unknown;
      webHits?: unknown;
    };
    next[item.id] = {
      id: item.id,
      label: meta?.label || item.label,
      country: meta?.country || item.country,
      status: item.status,
      summary: item.summary,
      detail: String(rec.detail || item.detail || ""),
      openUrl:
        typeof item.openUrl === "string" && item.openUrl
          ? item.openUrl
          : meta?.openUrl(vin, plates, listingUrl) ?? null,
      vehicle: asVehicle(rec.vehicle) ?? item.vehicle,
      mileage: asMileage(rec.mileage).map((row) => ({ ...row, source: row.source || meta?.label || item.label })),
      media: asMedia(rec.media) ?? item.media,
      flags: rec.flags && typeof rec.flags === "object" ? (rec.flags as ScanRow["flags"]) : item.flags,
      inspections: asObjectArray(rec.inspections, (o) => {
        const date = String(o.date || "");
        const result = String(o.result || "");
        const odometer = String(o.odometer || "");
        if (!date && !result && !odometer) return null;
        return { date, result, odometer };
      }),
      recalls: asObjectArray(rec.recalls, (o) => {
        const title = String(o.title || "");
        if (!title) return null;
        return { title, date: String(o.date || "") };
      }),
      incidents: asObjectArray(rec.incidents, (o) => {
        const summary = String(o.summary || "");
        if (!summary) return null;
        return { date: String(o.date || ""), summary };
      }),
      auctions: asObjectArray(rec.auctions, (o) => {
        const photoCountRaw = o.photoCount;
        const photoCount = typeof photoCountRaw === "number" ? photoCountRaw : Number(photoCountRaw);
        const row = {
          title: String(o.title || ""),
          date: String(o.date || ""),
          price: String(o.price || ""),
          venue: String(o.venue || ""),
          photoUrl: String(o.photoUrl || "") || undefined,
          photoCount: Number.isFinite(photoCount) && photoCount > 0 ? photoCount : undefined,
        };
        if (!row.title && !row.date && !row.price && !row.venue && !row.photoUrl && !row.photoCount) return null;
        return row;
      }),
      listings: asObjectArray(rec.listings, (o) => {
        const date = String(o.date || "");
        const price = String(o.price || "");
        const odometer = String(o.odometer || "");
        const photoUrl = String(o.photoUrl || "");
        if (!date && !price && !odometer && !photoUrl) return null;
        return { date, price, odometer, photoUrl: photoUrl || undefined };
      }),
      // Google (precīzs VIN): neuzticams ārējs teksts - pārtīram arī klientā (http/https, garumi).
      ...(Array.isArray(rec.webHits) ? { webHits: sanitizeWebHits(rec.webHits) } : {}),
    };
  }
  return next;
}

type HistoryEntry = { vin: string; scannedAt: string; found: number; none: number };

function vinScanRowHasCard(row: ScanRow): boolean {
  return vinScanResultCards([row]).length > 0;
}

export { browserImportRowNote };

export function AdminVinScanPanel({
  vin,
  plates,
  listingUrl = "",
  scanNonce = 0,
  scanForce = false,
  onSnapshot,
  historyOpen = false,
  sourceIds,
  paidSourceIds,
  layout = "tiles",
  v4,
  ios,
}: {
  vin: string;
  plates: VinScanPlates;
  listingUrl?: string;
  scanNonce?: number;
  scanForce?: boolean;
  onSnapshot?: (snapshot: VinScanPanelSnapshot) => void;
  /** Iepriekšējās pārbaudes — ielādē un rāda tikai, kad atvērts. */
  historyOpen?: boolean;
  /**
   * «Ātrā pārbaude»: ieķeksētie avoti (bezmaksas + TheCarApi paketē). Bez tā - visi bezmaksas (vecā uzvedība).
   */
  sourceIds?: readonly string[];
  /** «Ātrā pārbaude»: maksas VIN SCAN avoti ar admina ķeksi (JoJ). Skrien pēc bezmaksas, bez force. */
  paidSourceIds?: readonly string[];
  /**
   * `table`: vecā kompaktā avotu tabula. `tiles`: vecās flīzes.
   * `v4`: Nila makets v4 (26.11) - viena komponente visās VIN SCAN vietās (`AdminVinScanV4`).
   */
  layout?: "tiles" | "table" | "v4";
  /** v4 papildu dati un sloti (CSDD API, Smart-ID, SMS izziņa, maksas pakalpojumi). */
  v4?: Omit<React.ComponentProps<typeof AdminVinScanV4>, "vin" | "rows" | "busy" | "scannedAt" | "onRetry" | "links">;
  /** Telefona skats (`layout="v4"`): galvenā poga, «···» lapa ar šī paneļa darbībām un visu skenējumu lapa. */
  ios?: { main?: React.ReactNode; menuOpen: boolean; onMenuClose: () => void; menuTop?: React.ReactNode; menuEnd?: React.ReactNode; onHistoryClose: () => void };
}) {
  const clean = normalizeVin(vin);
  const valid = isValidVin(clean);
  const listing = listingUrl.trim();
  const canScan = valid || hasAnyVinScanPlate(plates) || isPlausibleListingUrl(listing);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [byId, setById] = useState<Record<string, ScanRow>>({});
  const [openId, setOpenId] = useState<string | null>(null);
  const [scannedAt, setScannedAt] = useState("");
  const [copyNote, setCopyNote] = useState("");
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [importNotes, setImportNotes] = useState<Record<string, string>>({});

  useEffect(() => {
    const localDecode = valid ? localVinDecodeRow(clean) : null;
    setById(localDecode ? { vin_decode: localDecode } : {});
    setError("");
    setOpenId(null);
    setScannedAt("");
    setCopyNote("");
    setImportNotes({});
    if (!valid) return;
    let cancelled = false;
    (async () => {
      try {
        const raw = localStorage.getItem(cacheKey(clean));
        if (raw) {
          const parsed = JSON.parse(raw) as { scannedAt?: string; indicators?: unknown[] };
          if (Array.isArray(parsed.indicators) && !cancelled) {
            setById({
              ...(localDecode ? { vin_decode: localDecode } : {}),
              ...rowsFromIndicators(parsed.indicators, clean, plates, listing),
            });
            setScannedAt(typeof parsed.scannedAt === "string" ? parsed.scannedAt : "");
          }
        }
      } catch {
        /* ignore */
      }
      try {
        const res = await fetch(`/api/admin/vin-scan?vin=${encodeURIComponent(clean)}`, { credentials: "include" });
        const data = (await res.json().catch(() => null)) as {
          snapshot?: { scannedAt?: string; indicators?: unknown[] } | null;
          stale?: boolean;
        } | null;
        if (cancelled || !res.ok || !data?.snapshot || !Array.isArray(data.snapshot.indicators)) return;
        setById({
          ...(localDecode ? { vin_decode: localDecode } : {}),
          ...rowsFromIndicators(data.snapshot.indicators, clean, plates, listing),
        });
        setScannedAt(typeof data.snapshot.scannedAt === "string" ? data.snapshot.scannedAt : "");
        try {
          localStorage.setItem(cacheKey(clean), JSON.stringify(data.snapshot));
        } catch {
          /* ignore */
        }
      } catch {
        /* ignore */
      }
    })();
    return () => {
      cancelled = true;
    };
    // plates/listing used only to rebuild openUrl; VIN is the cache key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clean, valid]);

  useEffect(() => {
    if (!historyOpen) return;
    void fetch("/api/admin/vin-scan?history=1", { credentials: "include" })
      .then((res) => res.json())
      .then((data: { entries?: HistoryEntry[] }) => {
        if (Array.isArray(data?.entries)) setHistory(data.entries.slice(0, 12));
      })
      .catch(() => undefined);
  }, [scannedAt, historyOpen]);

  // Traficom (FI) caur eParaksts: automātiski tikai ar Somijas pazīmēm skenēšanas rezultātā (tikai adminam - v4 Smart-ID).
  const traficomSignal = useMemo(() => {
    if (busy) return { start: false, reason: "" };
    return traficomFiAutoSignal(Object.values(byId), plates);
  }, [byId, plates, busy]);
  const traficom = useVinScanTraficom({ vin: valid ? clean : "", enabled: layout === "v4" && Boolean(v4?.smartId), signal: traficomSignal });
  const traficomView = useMemo(() => traficomFiScanRowView(traficom.status), [traficom.status]);

  const displayById = useMemo(() => {
    const list = applyFinlandLink(Object.values(byId), plates);
    const next: Record<string, ScanRow> = {};
    for (const row of list) next[row.id] = row;
    if (traficomView) {
      const item = VIN_SCAN_CATALOG.find((c) => c.id === "traficom");
      const base: ScanRow = next.traficom ?? {
        id: "traficom",
        label: item?.label ?? "Traficom (FI)",
        country: "FI",
        status: "unknown",
        summary: "",
        detail: "",
        openUrl: null,
        mileage: [],
      };
      // «checking» (gaida eParaksts / meklē) ir tikai v4 skata statuss - tabulai «unknown».
      next.traficom = {
        ...base,
        status: traficomView.status === "checking" ? "unknown" : traficomView.status,
        summary: traficomView.summary,
        detail: traficomView.detail,
      };
    }
    return next;
  }, [byId, plates, traficomView]);

  const sourceKey = sourceIds ? sourceIds.join(",") : "";
  const paidKey = paidSourceIds ? paidSourceIds.join(",") : "";
  const tiles = useMemo(() => {
    if (sourceIds) {
      // Ieķeksētie + tie, kam jau ir rinda (TheCarApi/JoJ no iepriekšējās pārbaudes).
      const wanted = new Set<string>([...sourceIds, ...(paidSourceIds ?? [])]);
      return VIN_SCAN_CATALOG.filter(
        (item) =>
          !item.disabled &&
          (vinScanLinkOnlyRowVisible(item.id, displayById[item.id]?.status ?? "") || (item.id === "traficom" && Boolean(traficomView))) &&
          (wanted.has(item.id) || ((item.id === "thecarapi_eu" || item.id === "joj_copart_iaai") && displayById[item.id])),
      );
    }
    // Saišu avoti (26.11) rindā tikai ar reāliem datiem (piem. pārlūka imports), citādi tikai saite augšā.
    const linkRows = VIN_SCAN_CATALOG.filter(
      (item) =>
        vinScanSourceLinkOnly(item.id) && (displayById[item.id]?.status === "found" || (item.id === "traficom" && Boolean(traficomView))),
    );
    const extra = VIN_SCAN_CATALOG.find((item) => item.id === "thecarapi_eu");
    const base = !extra || !displayById[extra.id] || CATALOG.some((item) => item.id === extra.id) ? CATALOG : [...CATALOG, extra];
    return linkRows.length ? [...base, ...linkRows] : base;
    // sourceKey/paidKey aizstāj masīvu identitāti.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [displayById, sourceKey, paidKey, traficomView]);

  const rows = tiles.map((item) => displayById[item.id]).filter((row): row is ScanRow => Boolean(row));
  const facts = rows.length > 0 ? buildVinScanFacts(rows, clean) : null;
  const countLine = rows.length > 0 ? formatVinScanCountLine(vinScanCountBreakdown(rows)) : "";
  // Google (Serper) netiek atkārtots masveidā: katrs mēģinājums tērē kredītu.
  const unknownIds = tiles
    .filter((item) => item.id !== GOOGLE_VIN_SOURCE_ID && displayById[item.id]?.status === "unknown")
    .map((item) => item.id);
  const canRetry = !busy && unknownIds.length > 0;
  const nordicLinks = useMemo(() => {
    if (!valid) return [];
    const list: { id: string; label: string; href: string }[] = [...nordicVinSearchLinks(clean)];
    for (const link of vinScanManualLinks(clean, plates)) {
      if (!list.some((row) => row.id === link.id)) list.push(link);
    }
    return list;
  }, [valid, clean, plates]);
  const linkBtn =
    "rounded-md border border-slate-300 px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--color-apple-text)] hover:bg-black/[0.04] dark:border-slate-600";

  async function scanServer(opts: { force?: boolean; sources?: string[]; paidSources?: string[] } = {}): Promise<boolean> {
    // 26.11: bez taimauta karājošs pieprasījums turēja «lasa…» kopsavilkumā bezgalīgi. Serveris beidz ≤300 s.
    const res = await fetch("/api/admin/vin-scan", {
      method: "POST",
      credentials: "include",
      signal: AbortSignal.timeout(VIN_SCAN_CLIENT_TIMEOUT_MS),
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        vin: clean,
        plates,
        listingUrl: listing,
        force: Boolean(opts.force),
        ...(opts.sources?.length ? { sources: opts.sources } : {}),
        ...(opts.paidSources?.length ? { paidSources: opts.paidSources } : {}),
      }),
    });
    const data = (await res.json().catch(() => null)) as {
      indicators?: unknown;
      scannedAt?: string;
      vin?: string;
      cached?: boolean;
    } | null;
    if (!res.ok || !data || !Array.isArray(data.indicators)) {
      setError(res.status === 401 ? ADMIN_SESSION_EXPIRED_TEXT : "Servera skenēšana neizdevās");
      return false;
    }
    if (typeof data.scannedAt === "string") setScannedAt(data.scannedAt);
    const next = rowsFromIndicators(data.indicators, clean, plates, listing);
    setById((prev) => ({ ...prev, ...next }));
    try {
      localStorage.setItem(
        cacheKey(typeof data.vin === "string" && data.vin ? data.vin : clean),
        JSON.stringify({ vin: data.vin || clean, scannedAt: data.scannedAt, indicators: data.indicators, plates }),
      );
    } catch {
      /* ignore */
    }
    return true;
  }

  async function scan(force = false) {
    if (!canScan || busy) return;
    setBusy(true);
    setError("");
    setScannedAt(new Date().toISOString());
    try {
      // Ar VIN: vispirms ātrie avoti (rezultāti redzami pēc dažām sekundēm), tad lēnie. Viens pēc otra, ne paralēli.
      const picked = sourceIds
        ? (sourceIds.filter((id) => id !== "joj_copart_iaai" && id !== GOOGLE_VIN_SOURCE_ID) as VinScanSourceId[])
        : null;
      const phases = valid ? vinScanScanPhases(picked ?? undefined) : null;
      let ok = true;
      if (phases && phases.fast.length > 0 && phases.slow.length > 0) {
        ok = await scanServer({ force, sources: phases.fast });
        if (ok) ok = await scanServer({ force, sources: phases.slow });
      } else if (picked && picked.length === 0) {
        ok = true;
      } else {
        ok = await scanServer({ force, ...(picked ? { sources: picked } : {}) });
      }
      // Maksas avoti (JoJ) - tikai ar ķeksi un VIN, nekad ar force (kešs 12 h pasargā no atkārtotas maksas).
      const paid = valid && paidSourceIds?.length ? [...paidSourceIds] : [];
      if (ok && paid.length) await scanServer({ sources: paid, paidSources: paid });
      // Google (Serper, 2400 vienreizēji): tikai ar ķeksi, tikai admina lapā (sourceIds), atsevišķs pieprasījums, bez force.
      if (ok && valid && sourceIds?.includes(GOOGLE_VIN_SOURCE_ID)) await scanServer({ sources: [GOOGLE_VIN_SOURCE_ID] });
    } catch {
      setError("Servera skenēšana neizdevās");
    } finally {
      setBusy(false);
    }
  }

  async function retryUnknown() {
    if (!canScan || busy || !canRetry) return;
    setBusy(true);
    setError("");
    try {
      await scanServer({ force: true, sources: unknownIds });
    } catch {
      setError("Servera skenēšana neizdevās");
    } finally {
      setBusy(false);
    }
  }

  async function retryIds(ids: string[]) {
    // Google (Serper) tikai viens atsevišķs klikšķis uz savas rindas; masveida «Mēģināt vēlreiz» to izlaiž.
    const googleOnly = ids.length === 1 && ids[0] === GOOGLE_VIN_SOURCE_ID;
    const list = googleOnly ? ids : ids.filter((id) => id !== GOOGLE_VIN_SOURCE_ID);
    if (!canScan || busy || !list.length) return;
    setBusy(true);
    setError("");
    try {
      await scanServer(googleOnly ? { sources: list } : { force: true, sources: list });
    } catch {
      setError("Servera skenēšana neizdevās");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!ios || !copyNote) return;
    const t = setTimeout(() => setCopyNote(""), 2200);
    return () => clearTimeout(t);
  }, [ios, copyNote]);

  async function copyExport(kind: "text" | "json") {
    const payload =
      kind === "json"
        ? formatVinScanExportJson({ vin: clean, scannedAt, rows: rows as VinScanIndicator[] })
        : formatVinScanExportText({ vin: clean, scannedAt, rows: rows as VinScanIndicator[] });
    try {
      await navigator.clipboard.writeText(payload);
      setCopyNote(kind === "json" ? "JSON nokopēts" : "Teksts nokopēts");
    } catch {
      setCopyNote("Neizdevās kopēt");
    }
  }

  useEffect(() => {
    if (scanNonce > 0 && canScan) void scan(scanForce);
    // scanNonce is the only trigger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scanNonce]);

  useEffect(() => {
    const onResult = (ev: Event) => {
      const parsed = parseVinScanBrowserEventDetail((ev as CustomEvent).detail);
      if (!parsed || parsed.vin !== clean) return;
      const html = parsed.html;
      const sourceId = parsed.id;
      const noteFor = (text: string) => setImportNotes((prev) => (prev[sourceId] === text ? prev : { ...prev, [sourceId]: text }));
      void fetch("/api/admin/vin-scan", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          vin: clean,
          plates,
          listingUrl: listing,
          browserResult: {
            id: parsed.id,
            status: parsed.status,
            summary: parsed.summary,
            ...(html.trim()
              ? {
                  html,
                  pageUrl: parsed.pageUrl,
                  ...(typeof parsed.httpStatus === "number" ? { httpStatus: parsed.httpStatus } : {}),
                }
              : {}),
          },
        }),
      })
        .then(async (r) => {
          const data = (await r.json().catch(() => null)) as {
            indicators?: unknown;
            scannedAt?: string;
            vin?: string;
            error?: string;
          } | null;
          if (!r.ok) {
            noteFor(browserImportRowNote(data?.error));
            return;
          }
          setImportNotes((prev) => {
            if (!(sourceId in prev)) return prev;
            const next = { ...prev };
            delete next[sourceId];
            return next;
          });
          const indicators = data?.indicators;
          if (!data || !Array.isArray(indicators)) return;
          if (typeof data.scannedAt === "string") setScannedAt(data.scannedAt);
          setById((prev) => ({ ...prev, ...rowsFromIndicators(indicators, clean, plates, listing) }));
          try {
            localStorage.setItem(
              cacheKey(typeof data.vin === "string" && data.vin ? data.vin : clean),
              JSON.stringify({ vin: data.vin || clean, scannedAt: data.scannedAt, indicators: data.indicators, plates }),
            );
          } catch {
            /* ignore */
          }
        })
        .catch(() => noteFor("Importēšana neizdevās"));
    };
    document.addEventListener("provin-vin-scan-result", onResult);
    return () => document.removeEventListener("provin-vin-scan-result", onResult);
  }, [clean, plates, listing]);

  useEffect(() => {
    onSnapshot?.({
      scannedAt,
      busy,
          rows: tiles.map((item) => {
        const row = displayById[item.id];
        return {
          id: item.id,
          label: item.label,
          country: item.country,
          status: row?.status ?? "idle",
          summary: row?.summary ?? "",
          openUrl: resolveVinScanOpenUrl(item, clean, row?.openUrl, plates, listing),
          vehicle: row?.vehicle,
          mileage: row?.mileage ?? [],
          detail: row?.detail,
          flags: row?.flags,
          media: row?.media,
          inspections: row?.inspections,
          recalls: row?.recalls,
          incidents: row?.incidents,
          auctions: row?.auctions,
          listings: row?.listings,
          webHits: row?.webHits,
        };
      }),
    });
  }, [displayById, scannedAt, busy, clean, onSnapshot, plates, listing, tiles]);

  const exportBtn =
    "rounded-[8px] border border-[#e5e5ea] bg-white px-2.5 py-1 text-[12.5px] font-semibold text-[#111] hover:bg-[#f7f7f9] disabled:opacity-45";

  if (layout === "v4") {
    const v4Rows: VinScanV4Row[] = tiles.map((item) => {
      const row = displayById[item.id];
      const status =
        item.id === "traficom" && traficomView?.status === "checking"
          ? "checking"
          : busy && (!row || row.status === "unknown")
            ? "checking"
            : (row?.status ?? (busy ? "checking" : "idle"));
      return {
        ...(row ?? {}),
        id: item.id,
        label: item.label,
        country: item.country,
        status,
        summary: row?.summary ?? "",
        detail: row?.detail ?? "",
        openUrl: canScan ? resolveVinScanOpenUrl(item, clean, row?.openUrl, plates, listing) : "",
        mileage: row?.mileage ?? [],
        ...(importNotes[item.id] ? { note: importNotes[item.id] } : {}),
      } as VinScanV4Row;
    });
    const started = busy || rows.length > 0 || Boolean(v4?.csdd);
    if (ios) {
      const act = (fn: () => void) => () => {
        ios.onMenuClose();
        fn();
      };
      const traficomDone = traficom.status?.state === "found" || traficom.status?.state === "not_found";
      return (
        <>
          {!busy && scannedAt ? <AdminVinScanBrowserFetchHandoff vin={clean} at={scannedAt} rows={Object.values(byId)} /> : null}
          <Sheet open={ios.menuOpen} title="Vairāk" onClose={ios.onMenuClose}>
            {ios.menuTop}
            {canRetry || (traficom.configured && v4?.smartId) ? (
              <Grp>
                {canRetry ? <Row tt="Atkārtot neizdevušos" val={unknownIds.length} onClick={act(() => void retryUnknown())} data="atkartot" /> : null}
                {traficom.configured && v4?.smartId ? (
                  <Row
                    tt={traficomDone ? "Traficom (FI) vēlreiz" : "Traficom (FI)"}
                    sb="Pieteikšanos apstiprini eParaksts mobile"
                    disabled={traficom.busy || isTraficomFiAutoActive(traficom.status)}
                    onClick={act(() => traficom.start(true))}
                    data="traficom"
                  />
                ) : null}
              </Grp>
            ) : null}
            <Gh>Kopēt</Gh>
            <Grp>
              <Row tt="Kopēt tekstu" disabled={rows.length === 0} onClick={act(() => void copyExport("text"))} data="kopet-tekstu" />
              <Row tt="Kopēt JSON" disabled={rows.length === 0} onClick={act(() => void copyExport("json"))} data="kopet-json" />
            </Grp>
            {ios.menuEnd}
          </Sheet>
          <Sheet open={historyOpen} title="Visi skenējumi" onClose={ios.onHistoryClose}>
            {history.length === 0 ? (
              <StateBox kind="empty" title="Nav ko rādīt" text="Vēsture tukša vai ielādējas…" />
            ) : (
              <Grp>
                {history.map((entry) => (
                  <Row
                    key={`${entry.vin}-${entry.scannedAt}`}
                    tt={entry.vin}
                    sb={formatVinScanScannedAt(entry.scannedAt)}
                    val={`${entry.found} ar datiem`}
                    chv
                    href={`/admin/vin-scan?vin=${encodeURIComponent(entry.vin)}`}
                    data="skenejums"
                  />
                ))}
              </Grp>
            )}
          </Sheet>
          {copyNote ? <Toast text={copyNote} /> : null}
          {error ? <StateBox kind="error" title="Pārbaude neizdevās" text={error} action={canScan ? { label: "Mēģināt vēlreiz", onClick: () => void scan(true) } : undefined} /> : null}
          {traficom.status?.state === "awaiting_browser_code" ? (
            <LegacyBody>
              <AdminTraficomBrowserCodeForm source={traficom.status} />
            </LegacyBody>
          ) : null}
          {started ? (
            <AdminVinScanV4
              {...v4}
              vin={clean}
              rows={v4Rows}
              busy={busy}
              scannedAt={scannedAt}
              onRetry={(ids) => void retryIds(ids)}
              links={nordicLinks}
              ios={{ main: ios.main }}
            />
          ) : (
            ios.main
          )}
        </>
      );
    }
    return (
      <>
        {!busy && scannedAt ? <AdminVinScanBrowserFetchHandoff vin={clean} at={scannedAt} rows={Object.values(byId)} /> : null}
        <AdminUserscriptUpdateHint />
        {historyOpen ? (
          <div className="flex flex-wrap gap-1" aria-label="Iepriekšējās pārbaudes">
            {history.length === 0 ? <span className="text-[12px] text-[#86868b]">Vēsture tukša vai ielādējas…</span> : null}
            {history.map((entry) => (
              <a
                key={`${entry.vin}-${entry.scannedAt}`}
                href={`/admin/vin-scan?vin=${encodeURIComponent(entry.vin)}`}
                className={`rounded-md border px-1.5 py-0.5 font-mono text-[11px] ${
                  entry.vin === clean ? "border-[#1d1d1f] bg-[#f5f5f7]" : "border-[#d2d2d7] text-[#424245] hover:bg-[#f5f5f7]"
                }`}
              >
                {entry.vin} · {entry.found}
              </a>
            ))}
          </div>
        ) : null}
        {error ? <p className="text-[12.5px] text-[#b3261e]">{error}</p> : null}
        {started ? (
          <AdminVinScanV4
            {...v4}
            vin={clean}
            rows={v4Rows}
            busy={busy}
            scannedAt={scannedAt}
            onRetry={(ids) => void retryIds(ids)}
            links={nordicLinks}
            toolbar={
              <>
                {v4?.toolbar}
                {traficom.configured && v4?.smartId ? (
                  <button
                    type="button"
                    disabled={traficom.busy || isTraficomFiAutoActive(traficom.status)}
                    onClick={() => traficom.start(true)}
                    className={VIN_SCAN_V4_BTN}
                    title="Somijas Traficom pēc VIN (bezmaksas dati). Pieteikšanos apstiprini eParaksts mobile."
                  >
                    {traficom.status?.state === "found" || traficom.status?.state === "not_found" ? "Traficom (FI) vēlreiz" : "Traficom (FI)"}
                  </button>
                ) : null}
                {traficom.status?.state === "awaiting_browser_code" ? <AdminTraficomBrowserCodeForm source={traficom.status} /> : null}
                {canRetry ? (
                  <button type="button" onClick={() => void retryUnknown()} className={VIN_SCAN_V4_BTN}>
                    Atkārtot neizdevušos
                  </button>
                ) : null}
                <button type="button" disabled={rows.length === 0} onClick={() => void copyExport("text")} className={VIN_SCAN_V4_BTN}>
                  Kopēt tekstu
                </button>
                <button type="button" disabled={rows.length === 0} onClick={() => void copyExport("json")} className={VIN_SCAN_V4_BTN}>
                  JSON
                </button>
                {copyNote ? <span className="text-[12px] text-[#86868b]">{copyNote}</span> : null}
              </>
            }
          />
        ) : null}
      </>
    );
  }

  if (layout === "table") {
    const items: SourceTableItem[] = tiles.map((item) => {
      const row = displayById[item.id];
      const status = busy && !row ? "checking" : busy && row?.status === "unknown" ? "checking" : (row?.status ?? (busy ? "checking" : "idle"));
      const hasDetails = Boolean(row && (row.detail.trim() || vinScanRowHasCard(row)));
      return {
        id: item.id,
        label: item.label,
        country: item.country,
        status,
        summary: row?.summary ?? "",
        note: importNotes[item.id],
        href: canScan ? resolveVinScanOpenUrl(item, clean, row?.openUrl, plates, listing) : "",
        hasDetails,
      };
    });
    const showTable = busy || rows.length > 0;
    return (
      <>
        {!busy && scannedAt ? <AdminVinScanBrowserFetchHandoff vin={clean} at={scannedAt} rows={Object.values(byId)} /> : null}
        <AdminUserscriptUpdateHint />
        {historyOpen ? (
          <div className="flex flex-wrap gap-1" aria-label="Iepriekšējās pārbaudes">
            {history.length === 0 ? <span className="text-[12px] text-[#8e8e93]">Vēsture tukša vai ielādējas…</span> : null}
            {history.map((entry) => (
              <a
                key={`${entry.vin}-${entry.scannedAt}`}
                href={`/admin/vin-scan?vin=${encodeURIComponent(entry.vin)}`}
                className={`rounded-md border px-1.5 py-0.5 font-mono text-[11px] ${
                  entry.vin === clean ? "border-[#0b3fa8]/40 bg-[#e8eefc]" : "border-[#e5e5ea] text-[#3a3a3c] hover:bg-[#f7f7f9]"
                }`}
              >
                {entry.vin} · {entry.found}
              </a>
            ))}
          </div>
        ) : null}
        {showTable ? (
          <AdminVinScanSourceTable
            items={items}
            busy={busy}
            error={error}
            meta={[scannedAt ? formatVinScanScannedAt(scannedAt) : "", copyNote].filter(Boolean).join(" · ")}
            actions={
              <>
                {nordicLinks.map((link) => (
                  <a
                    key={link.id}
                    href={link.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-provin-handoff-vin={clean || undefined}
                    className={exportBtn}
                  >
                    {link.label}
                  </a>
                ))}
                {canRetry ? (
                  <button type="button" onClick={() => void retryUnknown()} className={exportBtn}>
                    Atkārtot neizdevušos
                  </button>
                ) : null}
                <button type="button" disabled={rows.length === 0} onClick={() => void copyExport("text")} className={exportBtn}>
                  Kopēt tekstu
                </button>
                <button type="button" disabled={rows.length === 0} onClick={() => void copyExport("json")} className={exportBtn}>
                  JSON
                </button>
              </>
            }
            details={(id) => {
              const row = displayById[id];
              if (!row) return null;
              return (
                <>
                  {row.detail.trim() ? <p className="whitespace-pre-line break-words">{row.detail}</p> : null}
                  {vinScanRowHasCard(row) ? (
                    <div className={row.detail.trim() ? "mt-2" : ""}>
                      <AdminVinScanResultCards rows={[row]} bare />
                    </div>
                  ) : null}
                </>
              );
            }}
          />
        ) : null}
      </>
    );
  }

  return (
    <section
      className={`rounded-xl border border-[var(--admin-border-subtle)] bg-[var(--admin-surface-elevated)] ${
        !busy && !scannedAt ? "max-md:hidden" : ""
      }`}
      aria-busy={busy}
    >
      {!busy && scannedAt ? (
        <AdminVinScanBrowserFetchHandoff vin={clean} at={scannedAt} rows={Object.values(byId)} />
      ) : null}
      <AdminUserscriptUpdateHint className="mx-2.5 mt-2" />
      {canRetry || rows.length > 0 || nordicLinks.length > 0 ? (
        <div className="flex flex-wrap items-center justify-end gap-1.5 px-2.5 py-2">
          {nordicLinks.map((link) => (
            <a
              key={link.id}
              href={link.href}
              target="_blank"
              rel="noopener noreferrer"
              data-provin-handoff-vin={clean || undefined}
              className={linkBtn}
            >
              {link.label}
            </a>
          ))}
          {canRetry ? (
            <button
              type="button"
              disabled={!canScan || busy}
              onClick={() => void retryUnknown()}
              className="rounded-md border border-slate-300 px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--color-apple-text)] hover:bg-black/[0.04] disabled:opacity-50 dark:border-slate-600"
            >
              Atkārtot neizdevušos
            </button>
          ) : null}
          {rows.length > 0 ? (
            <>
              <button
                type="button"
                onClick={() => void copyExport("text")}
                className="rounded-md border border-slate-300 px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--color-apple-text)] hover:bg-black/[0.04] dark:border-slate-600"
              >
                Kopēt
              </button>
              <button
                type="button"
                onClick={() => void copyExport("json")}
                className="rounded-md border border-slate-300 px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--color-apple-text)] hover:bg-black/[0.04] dark:border-slate-600"
              >
                JSON
              </button>
            </>
          ) : null}
        </div>
      ) : null}
      {historyOpen ? (
        <div className="mx-2 mt-2 mb-1 flex flex-wrap gap-1" aria-label="Iepriekšējās pārbaudes">
          {history.length === 0 ? <span className="text-[11px] text-[#86868b]">Vēsture tukša vai ielādējas…</span> : null}
          {history.map((entry) => (
            <a
              key={`${entry.vin}-${entry.scannedAt}`}
              href={`/admin/vin-scan?vin=${encodeURIComponent(entry.vin)}`}
              className={`rounded-md border px-1.5 py-0.5 font-mono text-[9px] ${
                entry.vin === clean
                  ? "border-[var(--color-provin-accent)]/40 bg-[var(--color-provin-accent-soft)]/40"
                  : "border-slate-200 text-[var(--color-provin-muted)] hover:bg-black/[0.04] dark:border-slate-700"
              }`}
            >
              {entry.vin} · {entry.found}
            </a>
          ))}
        </div>
      ) : null}
      {facts && (facts.wanted.length || facts.mileageRollback || scannedAt || countLine) ? (
        <div className="mx-2 mb-1 space-y-0.5 px-1 py-1">
          {facts.mileageRollback ? (
            <p className="text-[10px] font-semibold text-rose-700 dark:text-rose-300">Nobraukuma nesakritība</p>
          ) : null}
          {facts.wanted.length ? (
            <p className="text-[10px] font-semibold text-rose-700 dark:text-rose-300">{facts.wanted.join(", ")}</p>
          ) : null}
          {countLine ? (
            <p className="text-[10px] tabular-nums text-[var(--color-provin-muted)]">{countLine}</p>
          ) : null}
          {scannedAt ? (
            <p className="text-[10px] text-[var(--color-provin-muted)]">{formatVinScanScannedAt(scannedAt)}</p>
          ) : null}
        </div>
      ) : null}
      {error ? <p className="px-2.5 pb-2 text-[10px] text-rose-600 dark:text-rose-300">{error}</p> : null}
      {copyNote ? <p className="px-2.5 pb-1 text-[10px] text-[var(--color-provin-muted)]">{copyNote}</p> : null}
      <ul className="grid grid-cols-2 gap-1 px-2 py-2 sm:grid-cols-4">
        {tiles.map((item) => {
          const row = displayById[item.id];
          const status = busy && !row ? "checking" : busy && row?.status === "unknown" ? "checking" : (row?.status ?? (busy ? "checking" : "idle"));
          const active = openId === item.id;
          const href = canScan ? resolveVinScanOpenUrl(item, clean, row?.openUrl, plates, listing) : "";
          return (
            <li key={item.id}>
              <div
                className={`flex min-w-0 items-stretch rounded-lg border ${
                  vinScanWantedTileClass(item.id, status) ||
                  (active
                    ? "border-[var(--color-provin-accent)]/40 bg-[var(--color-provin-accent-soft)]/35"
                    : "border-transparent hover:bg-black/[0.04] dark:hover:bg-white/[0.06]")
                }`}
              >
                <button
                  type="button"
                  onClick={() => setOpenId(active ? null : item.id)}
                  className="flex min-w-0 flex-1 items-center gap-1.5 px-1.5 py-1 text-left"
                >
                  <span className={`h-2 w-2 shrink-0 rounded-full ${statusDot(item.id, status)}`} aria-hidden />
                  <span className="min-w-0">
                    <span className="block truncate text-[10px] font-semibold text-[var(--color-apple-text)]">{item.label}</span>
                    <span
                      className={`block truncate text-[9px] ${
                        isVinScanWantedSource(item.id) && status === "found"
                          ? "font-semibold text-rose-700 dark:text-rose-300"
                          : "text-[var(--color-provin-muted)]"
                      }`}
                    >
                      {importNotes[item.id] && status !== "found" && status !== "none" && status !== "checking"
                        ? importNotes[item.id]
                        : statusLabel(item.id, status, row?.summary)}
                      {status !== "checking" && row?.summary && !importNotes[item.id] ? ` · ${row.summary}` : ""}
                    </span>
                  </span>
                </button>
                {href ? (
                  <a
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={item.label}
                    data-provin-handoff-vin={clean || undefined}
                    className="inline-flex shrink-0 items-center px-1.5 text-[var(--color-provin-accent)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06]"
                  >
                    <ExternalLink className="h-3 w-3" aria-hidden />
                  </a>
                ) : (
                  <span
                    className="inline-flex shrink-0 items-center px-1.5 text-slate-300 dark:text-slate-600"
                    aria-hidden
                  >
                    <ExternalLink className="h-3 w-3" />
                  </span>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {rows.length > 0 ? <AdminVinScanResultCards rows={rows} /> : null}
    </section>
  );
}
