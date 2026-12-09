"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AdminMobilePrimaryButton,
  AdminMobileSecondaryButton,
  AdminMobileSegments,
  AdminMobileSheet,
  AdminMobileTopBar,
} from "@/components/admin/mobile/AdminMobileChrome";
import { AdminMobileIcon } from "@/components/admin/mobile/AdminMobileIcon";
import { AdminMobileVinCameraSheet } from "@/components/admin/mobile/AdminMobileVinCameraSheet";
import { AdminVinScanRecent } from "@/components/admin/AdminVinScanRecent";
import {
  VIN_SCAN_HISTORY_KEY,
  mergeVinScanHistory,
  parseVinScanHistory,
  pushVinScanHistory,
  type VinScanHistoryEntry,
} from "@/lib/vin-scan/camera-vin";
import { useRouter } from "next/navigation";
import { useAdminShellLayout } from "@/components/admin/AdminShellLayoutContext";
import { AdminVinHandoffBinder } from "@/components/admin/AdminVinHandoffBinder";
import {
  AdminVinScanPanel,
  type VinScanPanelSnapshot,
} from "@/components/admin/AdminVinScanPanel";
import { canonicalizeListingUrl, isPlausibleListingUrl, isValidVin, normalizeVin } from "@/lib/order-field-validation";
import { isCsddTechDataResult, type CsddTechData } from "@/lib/csdd-tech-data";
import { AdminVinMemoryPanel } from "@/components/admin/AdminVinMemoryPanel";
import {
  emptyVinScanPlates,
  isValidScanPlate,
  normalizeScanPlate,
  type VinScanPlateKind,
  type VinScanPlates,
} from "@/lib/vin-scan/plates";
import { formatCsddPlateLookup } from "@/lib/vin-scan/parse";
import { VinScanLiveCountsContext } from "@/components/admin/AdminSourceHealthStrip";
import { collectVinScanMileage, pickVinScanVehicle } from "@/lib/vin-scan/summary";
import { vinScanCountBreakdown } from "@/lib/vin-scan/types";
import { AdminAtraCopyButton, AdminAtraPotential } from "@/components/admin/AdminAtraParbaudeFacts";
import { useVinScanSmartId } from "@/components/admin/vin-scan-v4/useVinScanSmartId";
import { withEcsddFactRow } from "@/lib/vin-scan/ecsdd-facts";
import { VinScanV4CsddSms, VinScanV4PaidServices } from "@/components/admin/vin-scan-v4/VinScanV4Paid";
import { vinScanV4PaidServices } from "@/lib/vin-scan/v4-paid-services";
import { ECSDD_URL, atraStoryScore, atraSummaryText, buildAtraFacts } from "@/lib/atra-parbaude-facts";
import { useSettledWhileBusy } from "@/lib/use-settled-while-busy";

const inp =
  "min-w-0 w-full rounded-md border border-slate-200 bg-white px-3 py-2 font-mono text-[13px] tracking-wide text-[var(--color-apple-text)] focus:border-[var(--color-provin-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--color-provin-accent)]/25 max-md:h-12 max-md:rounded-[10px] max-md:text-[17px]";

const btnSecondary =
  "rounded-md border border-slate-300 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--color-apple-text)] hover:bg-black/[0.04] disabled:opacity-50 dark:border-slate-600 max-md:h-11 max-md:rounded-xl max-md:px-4 max-md:text-[15px] max-md:normal-case max-md:tracking-normal";

const FOREIGN_FIELDS: { kind: Exclude<VinScanPlateKind, "lv">; label: string }[] = [
  { kind: "nl", label: "NL numurs" },
  { kind: "lt", label: "LT numurs" },
  { kind: "fi", label: "FI numurs" },
  { kind: "uk", label: "UK numurs" },
  { kind: "se", label: "SE numurs" },
];

type PlateView = { ok: boolean; vin: string; make: string; model: string; year: string; status: string };

function Chevron({ open }: { open: boolean }) {
  return (
    <svg viewBox="0 0 20 20" className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden>
      <path d="M5 7.5l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const lab = "mb-0.5 block text-[10px] font-semibold uppercase tracking-wide text-[#86868b]";
const dockInp =
  "min-w-0 w-full h-11 rounded-[10px] border border-[#d2d2d7] bg-white px-3 font-mono text-[16px] tracking-wide text-[#1d1d1f] focus:border-[#1d1d1f] focus:outline-none md:h-10 md:text-[14px]";

/**
 * Variants A: telefonā VIN + LV numurs piestiprināti apakšā (vienas rokas lietošana), zem tiem ↺ vēsture + „Pārbaudīt”;
 * rezultāti virs tiem. Galddatorā — viena rinda augšā (VIN · numurs · Pārbaudīt). Vēsture sakļauta, ielādējas tikai pēc pieskāriena.
 */
export function AdminVinScanPageClient({
  initialVin = "",
  footer,
  isAdmin = false,
  suppressMobileTitle = false,
}: {
  initialVin?: string;
  /** e.csdd / LTAB (Smart-ID), CSDD SMS izziņa un maksas pakalpojumi - tikai adminam. */
  isAdmin?: boolean;
  /** Avotu stāvoklis - pašā apakšā (straumēts no servera). */
  footer?: React.ReactNode;
  /** Segmentu joslā jau ir «VIN pārbaude» - H1 nedublē. */
  suppressMobileTitle?: boolean;
}) {
  const router = useRouter();
  // 3. posms (22.11 makets v2): telefonā stikla stils tikai PRO; IRISS VIN pārbaude nemainās.
  const glass = useAdminShellLayout()?.workspace !== "iriss";
  const [draft, setDraft] = useState(() => normalizeVin(initialVin));
  const [platesDraft, setPlatesDraft] = useState<VinScanPlates>(() => emptyVinScanPlates());
  const [plateBusy, setPlateBusy] = useState(false);
  const [plate, setPlate] = useState<PlateView | null>(null);
  const [csddData, setCsddData] = useState<CsddTechData | null>(null);
  const [scanNonce, setScanNonce] = useState(() => (isValidVin(normalizeVin(initialVin)) ? 1 : 0));
  const [scanForce, setScanForce] = useState(false);
  const [scanSnapshot, setScanSnapshot] = useState<VinScanPanelSnapshot | null>(null);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");
  const [foreignOpen, setForeignOpen] = useState(false);
  const [listingDraft, setListingDraft] = useState("");
  const [historyOpen, setHistoryOpen] = useState(false);
  const [vinMode, setVinMode] = useState<"listing" | "vin">("listing");
  const [cameraOpen, setCameraOpen] = useState(false);
  const [recent, setRecent] = useState<VinScanHistoryEntry[]>([]);

  // Pārlūka kopija parādās uzreiz, servera saraksts (kopīgs iPhone un datoram) pievienojas pēc ielādes.
  useEffect(() => {
    let local: VinScanHistoryEntry[] = [];
    try {
      local = parseVinScanHistory(localStorage.getItem(VIN_SCAN_HISTORY_KEY));
    } catch {
      local = [];
    }
    setRecent(local);
    let stop = false;
    void fetch("/api/admin/vin-scan/history", { credentials: "include", cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { entries?: unknown } | null) => {
        if (stop || !data || !Array.isArray(data.entries)) return;
        const server = parseVinScanHistory(JSON.stringify(data.entries));
        setRecent((prev) => mergeVinScanHistory(prev, server));
      })
      .catch(() => undefined);
    return () => {
      stop = true;
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(VIN_SCAN_HISTORY_KEY, JSON.stringify(recent));
    } catch {
      // nav krātuves
    }
  }, [recent]);

  function rememberVin(v: string) {
    setRecent((prev) => pushVinScanHistory(prev, v, new Date().toISOString()));
    void fetch("/api/admin/vin-scan/history", {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ vin: v }),
    }).catch(() => undefined);
  }
  const vin = useMemo(() => normalizeVin(draft), [draft]);
  const valid = isValidVin(vin);
  const listingUrl = useMemo(() => canonicalizeListingUrl(listingDraft), [listingDraft]);
  const plates = useMemo(
    () => ({
      lv: normalizeScanPlate(platesDraft.lv),
      nl: normalizeScanPlate(platesDraft.nl),
      lt: normalizeScanPlate(platesDraft.lt),
      fi: normalizeScanPlate(platesDraft.fi),
      uk: normalizeScanPlate(platesDraft.uk),
      se: normalizeScanPlate(platesDraft.se),
    }),
    [platesDraft],
  );
  const canScan =
    valid ||
    isValidScanPlate("lv", plates.lv) ||
    FOREIGN_FIELDS.some((f) => isValidScanPlate(f.kind, plates[f.kind])) ||
    isPlausibleListingUrl(listingUrl);
  const hasScanResult = Boolean(
    scanSnapshot?.scannedAt && scanSnapshot.rows.some((row) => row.status !== "idle"),
  );
  const scanBusy = Boolean(scanSnapshot?.busy);
  const smartIdPlate = plates.lv || csddData?.registrationNumber || "";
  const smartId = useVinScanSmartId({ vin: valid ? vin : "", plate: smartIdPlate, enabled: isAdmin && valid, startNonce: scanNonce, force: scanForce });
  const ecsddRaw = smartId.state?.ecsdd?.state === "found" ? (smartId.state.ecsdd.rawText ?? "") : "";
  // «Ātrā pārbaude» telefonā: stāsta potenciāls, faktu kartītes un kopsavilkums (kods, tie paši fakti kā datorā).
  const atraLive = useMemo(() => {
    if (!glass || !valid || !hasScanResult || !scanSnapshot) return null;
    const v = plate?.ok ? { make: plate.make, model: plate.model, year: plate.year } : pickVinScanVehicle(scanSnapshot.rows);
    const title = [v?.make, v?.model].filter(Boolean).join(" ");
    const year = v?.year ?? "";
    const facts = buildAtraFacts({
      vin,
      plate: plates.lv,
      title,
      year,
      rows: withEcsddFactRow(scanSnapshot.rows, ecsddRaw),
      dealer: null,
      csdd: csddData,
      hasListing: isPlausibleListingUrl(listingUrl),
    });
    const score = atraStoryScore(facts);
    return { facts, score, text: atraSummaryText({ vin, title, year }, facts, score) };
  }, [glass, valid, hasScanResult, scanSnapshot, plate, vin, plates.lv, csddData, listingUrl, ecsddRaw]);
  // Kamēr avoti ielādējas, kartītes paliek iepriekšējās - jaunās parādās vienā reizē, bez lēcieniem.
  const atra = useSettledWhileBusy(atraLive, scanBusy, vin);
  const paidServices = useMemo(() => (isAdmin && valid ? vinScanV4PaidServices(vin) : []), [isAdmin, valid, vin]);
  const onSnapshot = useCallback((snapshot: VinScanPanelSnapshot) => {
    setScanSnapshot(snapshot);
  }, []);

  async function lookupLvPlate(): Promise<PlateView | null> {
    if (!isValidScanPlate("lv", plates.lv) || plateBusy) return plate;
    setPlateBusy(true);
    try {
      const res = await fetch("/api/admin/csdd-tech-data", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ nr1: plates.lv }),
      });
      const data: unknown = await res.json().catch(() => null);
      if (!res.ok || !isCsddTechDataResult(data)) {
        const next = {
          ok: false,
          vin: "",
          make: "",
          model: "",
          year: "",
          status: res.status === 401 ? "Nav admin sesijas" : "CSDD vaicājums neizdevās",
        };
        setPlate(next);
        setCsddData(null);
        return next;
      }
      const next = formatCsddPlateLookup(data);
      setPlate(next);
      setCsddData(data.found ? data.data : null);
      if (next.ok && isValidVin(next.vin)) setDraft(normalizeVin(next.vin));
      return next;
    } catch {
      const next = { ok: false, vin: "", make: "", model: "", year: "", status: "CSDD vaicājums neizdevās" };
      setPlate(next);
      setCsddData(null);
      return next;
    } finally {
      setPlateBusy(false);
    }
  }

  function requestScan(force = false) {
    if (valid) rememberVin(vin);
    setScanForce(force);
    setScanNonce((n) => n + 1);
  }

  async function runScan(force = false) {
    if (!valid && isValidScanPlate("lv", plates.lv)) {
      const resolved = plate?.ok && plate.vin ? plate : await lookupLvPlate();
      if (resolved?.ok && isValidVin(resolved.vin)) setDraft(normalizeVin(resolved.vin));
      requestScan(true);
      return;
    }
    requestScan(force);
  }

  async function createManualOrder() {
    if (!valid || creating) return;
    setCreating(true);
    setCreateError("");
    const rows = scanSnapshot?.rows ?? [];
    const plateVehicle =
      plate?.ok && (plate.make || plate.model || plate.year)
        ? { make: plate.make, model: plate.model, year: plate.year }
        : null;
    const vehicle = plateVehicle ?? pickVinScanVehicle(rows);
    try {
      const res = await fetch("/api/admin/manual-orders", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          vin,
          plate: plates.lv || csddData?.registrationNumber || "",
          plates,
          plateStatus: plate?.status || "",
          csdd: csddData,
          vehicle,
          mileage: collectVinScanMileage(rows),
          scannedAt: scanSnapshot?.scannedAt || "",
          sources: rows,
        }),
      });
      const data = (await res.json().catch(() => null)) as { orderId?: unknown; record?: { id?: unknown }; error?: unknown } | null;
      const orderId =
        (typeof data?.orderId === "string" && data.orderId) ||
        (typeof data?.record?.id === "string" && data.record.id) ||
        "";
      if (!res.ok || !orderId) {
        setCreateError(
          res.status === 401
            ? "Nav admin sesijas"
            : typeof data?.error === "string"
              ? data.error
              : "Neizdevās izveidot pasūtījumu",
        );
        return;
      }
      router.push(`/admin/orders/${encodeURIComponent(orderId)}`);
    } catch (e) {
      setCreateError(e instanceof Error ? e.message : "Tīkla kļūda");
    } finally {
      setCreating(false);
    }
  }

  const foreignCount = FOREIGN_FIELDS.filter((f) => platesDraft[f.kind].trim()).length;

  const vinInput = (
    <input
      type="text"
      inputMode="text"
      autoCapitalize="characters"
      autoComplete="off"
      spellCheck={false}
      className={dockInp}
      value={draft}
      onChange={(e) => setDraft(e.target.value.toUpperCase())}
      onKeyDown={(e) => {
        if (e.key === "Enter" && canScan) {
          e.preventDefault();
          void runScan(false);
        }
      }}
      aria-label="VIN"
    />
  );
  const plateInput = (
    <input
      type="text"
      inputMode="text"
      autoCapitalize="characters"
      autoComplete="off"
      spellCheck={false}
      className={dockInp}
      value={platesDraft.lv}
      onChange={(e) => setPlatesDraft((prev) => ({ ...prev, lv: e.target.value.toUpperCase() }))}
      onBlur={() => {
        void lookupLvPlate();
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          void lookupLvPlate();
        }
      }}
      aria-label="LV numurs"
    />
  );
  const scanButton = (
    <button
      type="button"
      disabled={!canScan || scanBusy || plateBusy}
      onClick={() => void runScan(false)}
      className="h-[50px] rounded-[10px] bg-[#1d1d1f] px-5 text-[17px] font-semibold text-white transition hover:bg-black disabled:opacity-40 md:h-10 md:text-[14px]"
    >
      {scanBusy ? "Pārbauda…" : "Pārbaudīt"}
    </button>
  );
  const historyButton = (
    <button
      type="button"
      aria-expanded={historyOpen}
      aria-label="Iepriekšējās pārbaudes"
      title="Iepriekšējās pārbaudes"
      onClick={() => setHistoryOpen((o) => !o)}
      className={`h-11 w-11 shrink-0 rounded-[10px] border text-[17px] transition ${
        historyOpen ? "border-[#1d1d1f] bg-[#f5f5f7]" : "border-[#d2d2d7] bg-white"
      } text-[#1d1d1f]`}
    >
      ↺
    </button>
  );

  return (
    <div
      className={`mt-4 space-y-4 max-md:pb-[calc(var(--admin-tabbar-h,0px)+8.75rem)] md:mt-5${glass ? " amx amx-pg amx-pg--vin max-md:mt-0" : ""}`}
    >
      <AdminVinHandoffBinder vin={valid ? vin : ""} />
      {/* Galddators: viena rinda augšā. */}
      <div className="hidden md:block">
        <div className="mb-2 flex justify-end">
          <button
            type="button"
            aria-expanded={historyOpen}
            onClick={() => setHistoryOpen((o) => !o)}
            className="text-[12px] text-[#86868b] hover:text-[#1d1d1f]"
          >
            Vēsture {historyOpen ? "▾" : "›"}
          </button>
        </div>
        <div className="grid grid-cols-[2fr_1fr_auto] gap-2.5 rounded-xl border border-[#e5e5ea] bg-white p-3">
          <label className="block min-w-0"><span className={lab}>VIN</span>{vinInput}</label>
          <label className="block min-w-0"><span className={lab}>LV numurs</span>{plateInput}</label>
          <div className="flex items-end">{scanButton}</div>
        </div>
        {vin.length === 17 ? (
          <div className="mt-2.5">
            <AdminVinMemoryPanel vin={vin} />
          </div>
        ) : null}
      </div>
      {/* Telefons: tikai ievade + kamera, līdz ielādei avoti paliek slēpti. */}
      <div className="md:hidden">
        <AdminMobileTopBar title="VIN pārbaude" suppressTitle={suppressMobileTitle}>
          <AdminMobileSegments
            size="lg"
            value={vinMode}
            onChange={(id) => {
              setVinMode(id as "listing" | "vin");
              setForeignOpen(id === "listing");
            }}
            items={[
              { id: "listing", label: "Sludinājums un ārvalstu nr." },
              { id: "vin", label: "Tikai VIN" },
            ]}
          />
        </AdminMobileTopBar>
        <div className="mx-4 mt-3 overflow-hidden rounded-[18px] bg-[var(--am-s1)] shadow-[var(--am-card-shadow)]">
          <label className="block border-b border-[var(--am-hair)] px-4 py-3">
            <span className="block text-[11px] font-semibold uppercase tracking-[0.045em] text-[var(--am-ink3)]">VIN</span>
            <span className="flex items-center gap-2">
            <input
              type="text"
              inputMode="text"
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              className="mt-1.5 h-11 w-full px-3 font-mono text-[17px] text-[var(--am-ink)] outline-none placeholder:text-[var(--am-ink3)]"
              value={draft}
              onChange={(e) => setDraft(e.target.value.toUpperCase())}
              aria-label="VIN"
            />
            {glass ? (
              // Kamera - ikona VIN laukā (tā pati funkcija kā «Ieslēgt kameru»).
              <button
                type="button"
                aria-label="Ieslēgt kameru"
                data-amx-camera
                data-amx-keep
                onClick={(e) => {
                  e.preventDefault();
                  setCameraOpen(true);
                }}
                className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-[var(--am-ink)]"
              >
                <AdminMobileIcon name="kamera" className="h-5 w-5" />
              </button>
            ) : null}
            </span>
          </label>
          {vinMode === "listing" ? (
            <>
            <label className="block border-b border-[var(--am-hair)] px-4 py-3">
              <span className="block text-[11px] font-semibold uppercase tracking-[0.045em] text-[var(--am-ink3)]">LV numurs</span>
              <input
                type="text"
                inputMode="text"
                autoCapitalize="characters"
                autoComplete="off"
                spellCheck={false}
                className="mt-1.5 h-11 w-full px-3 font-mono text-[17px] text-[var(--am-ink)] outline-none placeholder:text-[var(--am-ink3)]"
                value={platesDraft.lv}
                onChange={(e) => setPlatesDraft((prev) => ({ ...prev, lv: e.target.value.toUpperCase() }))}
                aria-label="LV numurs"
              />
            </label>
            <label className="block px-4 py-3">
              <span className="block text-[11px] font-semibold uppercase tracking-[0.045em] text-[var(--am-ink3)]">Sludinājums</span>
              <input
                type="url"
                inputMode="url"
                autoComplete="off"
                spellCheck={false}
                className="mt-1.5 h-11 w-full px-3 text-[17px] text-[var(--am-ink)] outline-none placeholder:text-[var(--am-ink3)]"
                value={listingDraft}
                onChange={(e) => setListingDraft(e.target.value)}
                aria-label="Sludinājums"
              />
            </label>
            </>
          ) : null}
        </div>
        <div className="mt-3 space-y-2 px-4">
          <AdminMobilePrimaryButton disabled={!canScan || scanBusy || plateBusy} onClick={() => void runScan(false)}>
            {scanBusy ? "Pārbauda…" : "Pārbaudīt"}
          </AdminMobilePrimaryButton>
          {glass ? null : (
            <AdminMobileSecondaryButton onClick={() => setCameraOpen(true)}>
              <AdminMobileIcon name="kamera" className="h-5 w-5" />
              Ieslēgt kameru
            </AdminMobileSecondaryButton>
          )}
        </div>
        <div className="mx-4 mt-3">
          <AdminVinScanRecent entries={recent} onPick={(v) => setDraft(v)} />
        </div>
        {!hasScanResult ? (
          <p className="mx-4 mt-3 text-center text-[13px] leading-snug text-[var(--am-ink3)]">
            Rezultāti pēc pārbaudes
          </p>
        ) : (
          <div className="mt-2 px-4">{historyButton}</div>
        )}
        <AdminMobileVinCameraSheet
          open={cameraOpen}
          onClose={() => setCameraOpen(false)}
          onVin={(v) => {
            setDraft(v);
            rememberVin(v);
            setCameraOpen(false);
          }}
        />
      </div>
      <div className="max-md:hidden">
        <button
          type="button"
          aria-expanded={foreignOpen}
          onClick={() => setForeignOpen((open) => !open)}
          className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--color-provin-muted)] hover:text-[var(--color-apple-text)]"
        >
          Sludinājums un ārvalstu numuri
          {foreignCount + (listingDraft.trim() ? 1 : 0) && !foreignOpen
            ? ` · ${foreignCount + (listingDraft.trim() ? 1 : 0)}`
            : ""}
          <Chevron open={foreignOpen} />
        </button>
        {foreignOpen ? (
          <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="block space-y-1 sm:col-span-2 lg:col-span-4">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--color-provin-muted)]">
                Sludinājums
              </span>
              <input
                type="url"
                inputMode="url"
                autoComplete="off"
                spellCheck={false}
                className={inp}
                value={listingDraft}
                onChange={(e) => setListingDraft(e.target.value)}
                aria-label="Sludinājums"
              />
            </label>
            {FOREIGN_FIELDS.map((field) => (
              <label key={field.kind} className="block space-y-1">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--color-provin-muted)]">
                  {field.label}
                </span>
                <input
                  type="text"
                  inputMode="text"
                  autoCapitalize="characters"
                  autoComplete="off"
                  spellCheck={false}
                  className={inp}
                  value={platesDraft[field.kind]}
                  onChange={(e) => setPlatesDraft((prev) => ({ ...prev, [field.kind]: e.target.value.toUpperCase() }))}
                  aria-label={field.label}
                />
              </label>
            ))}
          </div>
        ) : null}
      </div>
      {plate || plateBusy || hasScanResult ? (
        <div className="flex flex-wrap items-center gap-2 max-md:flex-col max-md:items-stretch">
          {plate || plateBusy ? (
            <p className="text-[11px] text-[var(--color-apple-text)]">
              {plateBusy
                ? "CSDD…"
                : plate
                  ? plate.ok
                    ? [plate.vin, [plate.year, plate.make, plate.model].filter(Boolean).join(" "), plate.status]
                        .filter(Boolean)
                        .join(" · ")
                    : plate.status
                  : ""}
            </p>
          ) : null}
          {hasScanResult ? (
            <>
              <button
                type="button"
                disabled={!canScan || scanBusy}
                onClick={() => void runScan(true)}
                className={btnSecondary}
              >
                Skenēt no jauna
              </button>
              <button type="button" disabled={!valid || creating} onClick={() => void createManualOrder()} className={btnSecondary}>
                {creating ? "Veido…" : "Izveidot manuālo pasūtījumu"}
              </button>
            </>
          ) : null}
        </div>
      ) : null}
      {createError ? <p className="text-[10px] text-rose-600 dark:text-rose-300">{createError}</p> : null}
      {atra ? (
        <div className="space-y-2.5 px-4 md:hidden" data-atra-phone>
          <AdminAtraPotential score={atra.score} glass />
          <AdminAtraCopyButton
            text={atra.text}
            className="h-11 w-full rounded-full bg-[var(--am-s1)] text-[15px] font-semibold text-[var(--am-ink)] shadow-[var(--am-card-shadow)]"
          />
        </div>
      ) : null}
      <AdminVinScanPanel
        vin={vin}
        plates={plates}
        listingUrl={listingUrl}
        scanNonce={scanNonce}
        scanForce={scanForce}
        onSnapshot={onSnapshot}
        historyOpen={historyOpen}
        layout="v4"
        v4={{
          plate: smartIdPlate,
          title: plate?.ok ? [plate.make, plate.model].filter(Boolean).join(" ") : "",
          csdd: csddData,
          smartId: smartId.state,
          onSmartIdRetry: smartId.retry,
          smsStep: isAdmin && valid ? <VinScanV4CsddSms vin={vin} plate={smartIdPlate} /> : undefined,
          paidServices: paidServices.length ? <VinScanV4PaidServices services={paidServices} /> : undefined,
          hasListing: isPlausibleListingUrl(listingUrl),
        }}
      />
      {atra ? (
        <p className="px-4 text-[13px] md:hidden" data-atra-ecsdd>
          <a href={ECSDD_URL} target="_blank" rel="noopener noreferrer" className="font-semibold text-[var(--am-accent,#0b3fa8)]">
            Liegumi - pārbaudīt e.csdd.lv ›
          </a>
        </p>
      ) : null}
      {footer ? (
        <VinScanLiveCountsContext.Provider
          value={
            hasScanResult && scanSnapshot
              ? vinScanCountBreakdown(scanSnapshot.rows.filter((row) => row.status !== "idle"))
              : null
          }
        >
          <div className={`border-t border-[#e5e5ea] pt-3 ${hasScanResult ? "" : "max-md:hidden"}`}>{footer}</div>
        </VinScanLiveCountsContext.Provider>
      ) : null}
    </div>
  );
}
