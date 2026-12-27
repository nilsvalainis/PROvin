"use client";

import { ADMIN_SESSION_EXPIRED_TEXT } from "@/lib/admin-session-expired";
import { adminErrorLv } from "@/lib/admin-error-lv";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AdminVinHandoffBinder } from "@/components/admin/AdminVinHandoffBinder";
import { AdminVinMemoryPanel } from "@/components/admin/AdminVinMemoryPanel";
import { AdminVinScanPanel, type VinScanPanelSnapshot } from "@/components/admin/AdminVinScanPanel";
import { useVinScanSmartId } from "@/components/admin/vin-scan-v4/useVinScanSmartId";
import { withEcsddFactRow } from "@/lib/vin-scan/ecsdd-facts";
import { VinScanV4CsddSms, VinScanV4PaidServices } from "@/components/admin/vin-scan-v4/VinScanV4Paid";
import { vinScanV4PaidServices } from "@/lib/vin-scan/v4-paid-services";
import { VinScanLiveCountsContext } from "@/components/admin/AdminSourceHealthStrip";
import { AdminMobileVinCameraSheet } from "@/components/admin/mobile/AdminMobileVinCameraSheet";
import { AdminDealerCheckPage, type DealerCheckEmbedState } from "@/components/admin/AdminDealerCheckPage";
import { AdminAtraFreeSources, AdminAtraPaidSources, RunButton } from "@/components/admin/AdminAtraParbaudeSources";
import { AdminAtraParbaudeHistory } from "@/components/admin/AdminAtraParbaudeHistory";
import { AdminAtraCopyButton, AdminAtraPotential } from "@/components/admin/AdminAtraParbaudeFacts";
import { ATRA_SCORE_MAX, ECSDD_URL, atraStoryScore, atraSummaryText, buildAtraFacts } from "@/lib/atra-parbaude-facts";
import { useSettledWhileBusy } from "@/lib/use-settled-while-busy";
import { AtraPhoneForm, AtraPhoneHistory, AtraPhoneNumbers, AtraPhoneSources } from "@/components/admin/AdminAtraParbaudePhone";
import { Btn, Gh, Grp, IconBtn, iosStyles, LargeTitle, LegacyBody, Page, Row, Segments, Sheet, StateBox, Toast, TopRow } from "@/components/admin/ios/ui";
import { useIosBack } from "@/components/admin/ios/useIosBack";
import { useAdminIsPhone } from "@/lib/use-admin-is-phone";
import {
  ATRA_JOJ_APPROX_CENTS,
  ATRA_JOJ_ID,
  ATRA_PAGE_PATH,
  ATRA_POTENTIAL_LABEL,
  atraRunLabel,
  ATRA_SPECKR_ID,
  ATRA_TITLE,
  atraFreeGroups,
  atraFreeSourceIds,
  atraHistoryToCsv,
  atraOneautoSelected,
  atraPaidCost,
  mergeAtraHistory,
  parseAtraQuery,
  type AtraHistoryEntry,
  type AtraHistoryMeta,
  type AtraPaidId,
} from "@/lib/atra-parbaude";
import { ATRA_MANUAL_ORDER_LABEL, buildAtraManualOrderBody } from "@/lib/atra-parbaude-manual-order";
import {
  DEALER_CHECK_DEFAULT_TEMPLATE,
  type DealerCheckRecord,
  type DealerCheckTemplateId,
} from "@/lib/dealer-check";
import { dealerCheckCsddLookupQuery } from "@/lib/dealer-check-csdd";
import type { DealerCheckHistoryEntry } from "@/lib/dealer-check-history";
import { buildDealerCheckManualOrderBody, dealerCheckManualOrderCanCreate } from "@/lib/dealer-check-manual-order";
import { isCsddTechDataResult, type CsddTechData } from "@/lib/csdd-tech-data";
import { canonicalizeListingUrl, isPlausibleListingUrl, isValidVin, normalizeVin } from "@/lib/order-field-validation";
import { emptyVinScanPlates, isValidScanPlate, normalizeScanPlate, type VinScanPlateKind, type VinScanPlates } from "@/lib/vin-scan/plates";
import { formatCsddPlateLookup } from "@/lib/vin-scan/parse";
import { VIN_SCAN_HISTORY_KEY, mergeVinScanHistory, parseVinScanHistory } from "@/lib/vin-scan/camera-vin";
import { collectVinScanMileage, pickVinScanVehicle } from "@/lib/vin-scan/summary";
import { vinScanCountBreakdown } from "@/lib/vin-scan/types";
import type { SpeckrOrderSnapshot } from "@/lib/speckr-order";
import { parseSpeckrOrderSnapshotRaw } from "@/lib/speckr-order";

export type AtraDealerInitial = {
  initialVin: string;
  initialPlate: string;
  initialCsdd: CsddTechData | null;
  initialCsddMessage: string;
  fromAutoparks: boolean;
  initialRecord: DealerCheckRecord | null;
  initialEntries: DealerCheckHistoryEntry[];
};

type PlateView = { ok: boolean; vin: string; make: string; model: string; year: string; status: string };

const FOREIGN_FIELDS: { kind: Exclude<VinScanPlateKind, "lv">; label: string }[] = [
  { kind: "nl", label: "NL numurs" },
  { kind: "lt", label: "LT numurs" },
  { kind: "fi", label: "FI numurs" },
  { kind: "uk", label: "UK numurs" },
  { kind: "se", label: "SE numurs" },
];

const card = "rounded-[14px] border border-[#e5e5ea] bg-white px-[18px] py-4";
const fld =
  "flex min-h-[48px] flex-col justify-center rounded-[10px] border border-[#d1d1d6] bg-white px-3.5 py-1.5 focus-within:border-[#0b3fa8]";
const fldLabel = "text-[11px] font-semibold text-[#8e8e93]";
const fldInput =
  "w-full min-w-0 bg-transparent text-[17px] font-semibold tracking-[0.5px] text-[#111] outline-none placeholder:text-[15px] placeholder:font-normal placeholder:tracking-normal placeholder:text-[#b0b0b5]";
const btn =
  "inline-flex min-h-[42px] items-center justify-center gap-2 whitespace-nowrap rounded-[10px] border border-[#e5e5ea] bg-white px-[18px] text-[14.5px] font-semibold text-[#111] disabled:opacity-45";

function vehicleTitle(v: { make?: string; model?: string } | null | undefined): string {
  return [v?.make, v?.model].filter(Boolean).join(" ").trim();
}

/**
 * «Ātrā pārbaude»: viens lauks (VIN vai LV numurs), bezmaksas avoti ieslēgti, maksas izslēgti ar kopsummu,
 * rezultāti pakāpeniski, viens «Izveidot manuālu pasūtījumu» ar VIN SCAN + dīlera datiem.
 */
export function AdminAtraParbaudePage({
  initialVin = "",
  initialPlate = "",
  autoScan = false,
  isAdmin,
  thecarapiEnabled,
  dealer,
  footer,
  ios,
}: {
  /** Telefona skats (zem 1024 px): tā pati lapa un funkcijas, cits izkārtojums. */
  ios?: { tabs: React.ReactNode; onResult?: (open: boolean) => void };
  initialVin?: string;
  initialPlate?: string;
  autoScan?: boolean;
  isAdmin: boolean;
  thecarapiEnabled: boolean;
  dealer: AtraDealerInitial | null;
  footer?: React.ReactNode;
}) {
  const router = useRouter();
  const startVin = isValidVin(normalizeVin(initialVin)) ? normalizeVin(initialVin) : "";
  const [query, setQuery] = useState(() => startVin || initialPlate);
  const [vin, setVin] = useState(startVin);
  const [plate, setPlate] = useState(() => {
    const p = normalizeScanPlate(initialPlate);
    return isValidScanPlate("lv", p) ? p : "";
  });
  const [plateInfo, setPlateInfo] = useState<PlateView | null>(null);
  const [plateBusy, setPlateBusy] = useState(false);
  const [csdd, setCsdd] = useState<CsddTechData | null>(dealer?.initialRecord?.csddSnapshot ?? dealer?.initialCsdd ?? null);
  const [listingDraft, setListingDraft] = useState("");
  const [foreign, setForeign] = useState<VinScanPlates>(() => emptyVinScanPlates());
  const [foreignOpen, setForeignOpen] = useState(false);
  const freeAll = useMemo(() => atraFreeSourceIds(thecarapiEnabled), [thecarapiEnabled]);
  const groups = useMemo(() => atraFreeGroups(thecarapiEnabled), [thecarapiEnabled]);
  const [freeOn, setFreeOn] = useState<string[]>(freeAll);
  const [paidOn, setPaidOn] = useState<AtraPaidId[]>([]);
  const [template, setTemplate] = useState<DealerCheckTemplateId>(dealer?.initialRecord?.template ?? DEALER_CHECK_DEFAULT_TEMPLATE);
  const [scanNonce, setScanNonce] = useState(() => (autoScan && startVin ? 1 : 0));
  const [scanForce, setScanForce] = useState(false);
  const [snapshot, setSnapshot] = useState<VinScanPanelSnapshot | null>(null);
  const [dealerNonce, setDealerNonce] = useState(0);
  const [dealerState, setDealerState] = useState<DealerCheckEmbedState | null>(null);
  const [speckr, setSpeckr] = useState<SpeckrOrderSnapshot | null>(null);
  const [speckrBusy, setSpeckrBusy] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");
  const [recent, setRecent] = useState<AtraHistoryEntry[]>([]);
  const [allScansOpen, setAllScansOpen] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [historyTarget, setHistoryTarget] = useState<HTMLElement | null>(null);
  const [lvDraft, setLvDraft] = useState("");
  const [resultOpen, setResultOpen] = useState(() => Boolean(ios && autoScan && startVin));
  const [sheet, setSheet] = useState<"" | "vairak" | "avoti" | "numuri" | "pedejas" | "stavoklis" | "dileris">("");
  const [toast, setToast] = useState("");
  const dealerSeen = useRef<string>(dealer?.initialRecord?.id ?? "");

  const valid = isValidVin(vin);
  const listingUrl = useMemo(() => canonicalizeListingUrl(listingDraft), [listingDraft]);
  const plates = useMemo<VinScanPlates>(
    () => ({
      lv: plate,
      nl: normalizeScanPlate(foreign.nl),
      lt: normalizeScanPlate(foreign.lt),
      fi: normalizeScanPlate(foreign.fi),
      uk: normalizeScanPlate(foreign.uk),
      se: normalizeScanPlate(foreign.se),
    }),
    [plate, foreign],
  );
  const hasForeign = FOREIGN_FIELDS.some((f) => isValidScanPlate(f.kind, plates[f.kind]));
  const canRun = valid || Boolean(plate) || hasForeign || isPlausibleListingUrl(listingUrl);
  const paidAllowed = useMemo<AtraPaidId[]>(() => (isAdmin ? paidOn : []), [isAdmin, paidOn]);
  const cost = useMemo(() => atraPaidCost(paidAllowed), [paidAllowed]);
  const oneauto = useMemo(() => atraOneautoSelected(paidAllowed), [paidAllowed]);
  const jojOn = paidAllowed.includes(ATRA_JOJ_ID);
  const paidScanIds = useMemo(() => (jojOn ? [ATRA_JOJ_ID] : []), [jojOn]);
  const rows = useMemo(() => snapshot?.rows ?? [], [snapshot]);
  const doneRows = rows.filter((r) => r.status !== "idle");
  const hasScanResult = Boolean(snapshot?.scannedAt && doneRows.length > 0);
  const scanBusy = Boolean(snapshot?.busy);
  const busy = scanBusy || plateBusy || Boolean(dealerState?.busy) || speckrBusy;
  const vehicle = useMemo(() => {
    if (plateInfo?.ok && (plateInfo.make || plateInfo.model)) return { make: plateInfo.make, model: plateInfo.model, year: plateInfo.year };
    if (csdd?.make || csdd?.model) return { make: csdd.make, model: csdd.model, year: csdd.year };
    return pickVinScanVehicle(rows);
  }, [plateInfo, csdd, rows]);
  const title = vehicleTitle(vehicle);
  // VIN SCAN v4: e.csdd + LTAB automātiski skenēšanas laikā caur servera Smart-ID sesiju (tikai adminam).
  const smartIdPlate = plate || csdd?.registrationNumber || "";
  const smartId = useVinScanSmartId({ vin: valid ? vin : "", plate: smartIdPlate, enabled: isAdmin && valid, startNonce: scanNonce, force: scanForce });
  // e.csdd (2. solis) nobraukums / apskates / CSNg arī kopsavilkumā (26.11).
  const ecsddRaw = smartId.state?.ecsdd?.state === "found" ? (smartId.state.ecsdd.rawText ?? "") : "";
  const factRows = useMemo(() => withEcsddFactRow(rows, ecsddRaw), [rows, ecsddRaw]);
  const dealerRecordForFacts = dealerState?.record ?? null;
  const facts = useMemo(
    () =>
      buildAtraFacts({
        vin,
        plate,
        title,
        year: vehicle?.year ?? "",
        rows: factRows,
        dealer: dealerRecordForFacts && normalizeVin(dealerRecordForFacts.vin) === vin ? dealerRecordForFacts : null,
        csdd,
        hasListing: isPlausibleListingUrl(listingUrl),
      }),
    [vin, plate, title, vehicle, factRows, dealerRecordForFacts, csdd, listingUrl],
  );
  const score = useMemo(() => atraStoryScore(facts), [facts]);
  // Augšējās kartītes: kamēr avoti ielādējas, paliek iepriekšējās (vai nav nekā) - jaunās parādās vienā reizē, bez lēcieniem.
  const conclusionFacts = useSettledWhileBusy(
    hasScanResult || dealerRecordForFacts ? facts : null,
    scanBusy || Boolean(dealerState?.busy),
    vin,
  );
  const conclusionScore = useMemo(() => (conclusionFacts ? atraStoryScore(conclusionFacts) : null), [conclusionFacts]);
  const summary = useMemo(() => atraSummaryText({ vin, title, year: vehicle?.year ?? "" }, facts, score), [vin, title, vehicle, facts, score]);

  const paidServices = useMemo(() => (isAdmin && valid ? vinScanV4PaidServices(vin) : []), [isAdmin, valid, vin]);

  /* ---------- vēsture: abas krātuves ---------- */
  useEffect(() => {
    let local: AtraHistoryEntry[] = [];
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
        const server = parseVinScanHistory(JSON.stringify(data.entries)) as AtraHistoryEntry[];
        // Serveris ir galvenais (tur ir «Ātrā pārbaude» lauki); pārlūka kopija tikai papildina.
        setRecent((prev) => mergeVinScanHistory(server, prev) as AtraHistoryEntry[]);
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
      /* nav krātuves */
    }
  }, [recent]);

  const remember = useCallback((v: string, meta: AtraHistoryMeta | null) => {
    if (!isValidVin(v)) return;
    void fetch("/api/admin/vin-scan/history", {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ vin: v, ...(meta ? { meta } : {}) }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { entries?: unknown } | null) => {
        if (data && Array.isArray(data.entries) && data.entries.length) {
          setRecent(parseVinScanHistory(JSON.stringify(data.entries)) as AtraHistoryEntry[]);
        }
      })
      .catch(() => undefined);
    setRecent((prev) => {
      const at = new Date().toISOString();
      const old = prev.find((e) => e.vin === v);
      return [{ ...(old ?? {}), ...(meta ?? {}), vin: v, at }, ...prev.filter((e) => e.vin !== v)].slice(0, 15);
    });
  }, []);

  const dealerEntriesState = dealerState?.entries;
  const dealerEntriesInitial = dealer?.initialEntries;
  const historyRows = useMemo(
    () => mergeAtraHistory(recent, dealerEntriesState ?? dealerEntriesInitial ?? []),
    [recent, dealerEntriesState, dealerEntriesInitial],
  );

  /* ---------- CSDD ---------- */
  async function lookupCsdd(nr1: string): Promise<{ view: PlateView; data: CsddTechData | null }> {
    setPlateBusy(true);
    try {
      const res = await fetch("/api/admin/csdd-tech-data", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ nr1 }),
      });
      const data: unknown = await res.json().catch(() => null);
      if (!res.ok || !isCsddTechDataResult(data)) {
        const status = res.status === 401 ? ADMIN_SESSION_EXPIRED_TEXT : "CSDD vaicājums neizdevās";
        return { view: { ok: false, vin: "", make: "", model: "", year: "", status }, data: null };
      }
      return { view: formatCsddPlateLookup(data), data: data.found ? data.data : null };
    } catch {
      return { view: { ok: false, vin: "", make: "", model: "", year: "", status: "CSDD vaicājums neizdevās" }, data: null };
    } finally {
      setPlateBusy(false);
    }
  }

  async function resolvePlate(p: string): Promise<{ vin: string; csdd: CsddTechData | null }> {
    if (!p) return { vin: "", csdd: null };
    if (plateInfo?.ok && isValidVin(plateInfo.vin)) return { vin: normalizeVin(plateInfo.vin), csdd };
    const { view, data } = await lookupCsdd(p);
    setPlateInfo(view);
    setCsdd(data);
    if (view.ok && isValidVin(view.vin)) {
      const v = normalizeVin(view.vin);
      setVin(v);
      return { vin: v, csdd: data };
    }
    return { vin: "", csdd: data };
  }

  function onQuery(text: string) {
    const upper = text.toUpperCase();
    setQuery(upper);
    const q = parseAtraQuery(upper);
    setPlateInfo(null);
    setSpeckr(null);
    if (q.kind === "vin") {
      if (q.vin !== vin) setCsdd(null);
      setVin(q.vin);
      // Telefonā LV numurs var būt ievadīts atsevišķi (datorā `lvDraft` vienmēr tukšs).
      const lv = normalizeScanPlate(lvDraft);
      setPlate(isValidScanPlate("lv", lv) ? lv : "");
    } else if (q.kind === "plate") {
      setPlate(q.plate);
      setVin("");
      setCsdd(null);
    } else {
      setVin("");
      setPlate("");
    }
  }

  function onLvPlate(text: string) {
    const upper = text.toUpperCase();
    setLvDraft(upper);
    setPlateInfo(null);
    const lv = normalizeScanPlate(upper);
    setPlate(isValidScanPlate("lv", lv) ? lv : "");
  }

  /* ---------- palaišana ---------- */
  async function runCheck(force = false) {
    if (!canRun || busy) return;
    if (ios) openResult();
    setCreateError("");
    let v = vin;
    let csddNow = csdd;
    if (!isValidVin(v) && plate) {
      const resolved = await resolvePlate(plate);
      v = resolved.vin;
      csddNow = resolved.csdd;
    }
    // Dīlera datiem vajag CSDD (kā agrāk dīlera lapā); tikai, ja ieķeksēts OneAuto.
    if (isAdmin && oneauto.length && isValidVin(v) && !csddNow) {
      const query = dealerCheckCsddLookupQuery(plate, v);
      if (query) {
        const { data } = await lookupCsdd(query);
        csddNow = data;
        setCsdd(data);
      }
    }
    if (isValidVin(v)) {
      remember(v, {
        ...(plate ? { plate } : {}),
        ...(title ? { title } : {}),
        // OneAuto faktiski iekasēto pieskaita dīlera ieraksts; šeit tikai JoJ.
        costCents: jojOn ? ATRA_JOJ_APPROX_CENTS : 0,
      });
    }
    setScanForce(force);
    setScanNonce((n) => n + 1);
    if (isAdmin && oneauto.length && (isValidVin(v) || plate)) {
      setDealerNonce((n) => n + 1);
    }
    if (isAdmin && paidAllowed.includes(ATRA_SPECKR_ID) && isValidVin(v)) void loadSpeckr(v);
  }

  async function loadSpeckr(v: string) {
    setSpeckrBusy(true);
    try {
      const res = await fetch("/api/admin/sources/speckr", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ vin: v }),
      });
      const data: unknown = await res.json().catch(() => null);
      const snap = parseSpeckrOrderSnapshotRaw(data);
      setSpeckr(
        snap ?? {
          vin: v,
          fetchedAt: new Date().toISOString(),
          result: { outcome: "error", summary: res.status === 503 ? "Speckr nav konfigurēts" : "Speckr neatbildēja", lines: [] },
        },
      );
    } catch {
      setSpeckr({ vin: v, fetchedAt: new Date().toISOString(), result: { outcome: "error", summary: "Tīkla kļūda", lines: [] } });
    } finally {
      setSpeckrBusy(false);
    }
  }

  /* ---------- dīlera ieraksts → vēsture ---------- */
  const onDealerState = useCallback((s: DealerCheckEmbedState) => setDealerState(s), []);
  const dealerRecord = dealerState?.record ?? null;
  useEffect(() => {
    if (!dealerRecord?.id || dealerSeen.current === dealerRecord.id) return;
    dealerSeen.current = dealerRecord.id;
    const rv = normalizeVin(dealerRecord.vin);
    // Saraksta «Atvērt» rāda citu auto - ievade seko.
    if (isValidVin(rv) && rv !== vin) {
      setQuery(rv);
      setVin(rv);
      setPlate(dealerRecord.plate ? normalizeScanPlate(dealerRecord.plate) : "");
      setPlateInfo(null);
    }
    if (isValidVin(rv) && dealerRecord.fetchedAt) remember(rv, { dealerCheckId: dealerRecord.id });
  }, [dealerRecord, vin, remember]);

  // Pēc pārbaudes: potenciāls un auto nosaukums vēsturē (vienreiz katrai skenēšanai).
  const savedPotential = useRef("");
  const scannedAt = snapshot?.scannedAt ?? "";
  useEffect(() => {
    // Tikai pēc šajā lapā palaistas pārbaudes (kešā atvērts auto vēsturē laiku nemaina).
    if (!scanNonce || !valid || scanBusy || !scannedAt || !hasScanResult) return;
    const key = `${vin}|${scannedAt}|${score.level}`;
    if (savedPotential.current === key) return;
    savedPotential.current = key;
    remember(vin, { potential: score.level, ...(title ? { title } : {}) });
  }, [scanNonce, valid, scanBusy, scannedAt, hasScanResult, vin, score.level, title, remember]);

  /* ---------- manuālais pasūtījums (viens ceļš) ---------- */
  const dealerCsdd = dealerState?.csdd ?? csdd;
  const dealerUsable =
    isAdmin &&
    valid &&
    dealerCheckManualOrderCanCreate({ vin, plate, csdd: dealerCsdd, record: dealerRecord, comments: dealerState?.comments });
  const canCreate = isAdmin && valid && !creating && !busy && (hasScanResult || dealerUsable);

  async function createManualOrder() {
    if (!canCreate) return;
    setCreating(true);
    setCreateError("");
    const plateVehicle =
      plateInfo?.ok && (plateInfo.make || plateInfo.model || plateInfo.year)
        ? { make: plateInfo.make, model: plateInfo.model, year: plateInfo.year }
        : null;
    const vinScan = {
      vin,
      plate: plate || csdd?.registrationNumber || "",
      plates,
      plateStatus: plateInfo?.status || "",
      csdd,
      vehicle: plateVehicle ?? pickVinScanVehicle(rows),
      mileage: collectVinScanMileage(rows),
      scannedAt: snapshot?.scannedAt || "",
      sources: rows,
    };
    const dealerBody = dealerUsable
      ? buildDealerCheckManualOrderBody({ vin, plate, csdd: dealerCsdd, record: dealerRecord, comments: dealerState?.comments })
      : null;
    try {
      const res = await fetch("/api/admin/manual-orders", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(buildAtraManualOrderBody({ vinScan, dealer: dealerBody, speckr: speckr?.vin === vin ? speckr : null })),
      });
      const data = (await res.json().catch(() => null)) as { orderId?: unknown; error?: unknown } | null;
      const orderId = typeof data?.orderId === "string" ? data.orderId : "";
      if (!res.ok || !orderId) {
        setCreateError(
          res.status === 401 ? ADMIN_SESSION_EXPIRED_TEXT : typeof data?.error === "string" ? data.error : "Neizdevās izveidot pasūtījumu",
        );
        return;
      }
      remember(vin, { orderId });
      router.push(`/admin/orders/${encodeURIComponent(orderId)}`);
    } catch (e) {
      setCreateError(adminErrorLv(e, "Tīkla kļūda"));
    } finally {
      setCreating(false);
    }
  }

  function exportCsv() {
    const blob = new Blob([atraHistoryToCsv(historyRows)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "atras-parbaudes.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  const phoneView = Boolean(ios);
  const onResult = ios?.onResult;
  useEffect(() => {
    if (!phoneView) return;
    onResult?.(resultOpen);
    window.scrollTo(0, 0);
  }, [phoneView, resultOpen, onResult]);
  const closeResult = useCallback(() => setResultOpen(false), []);
  useIosBack(phoneView && resultOpen, closeResult);
  function openResult() {
    (document.activeElement as HTMLElement | null)?.blur?.();
    setResultOpen(true);
  }
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 2200);
    return () => clearTimeout(t);
  }, [toast]);

  const q = parseAtraQuery(query);
  const foreignCount = FOREIGN_FIELDS.filter((f) => foreign[f.kind].trim()).length;
  const showResult = hasScanResult || scanBusy || Boolean(dealerRecord) || Boolean(dealerState?.busy) || Boolean(speckr);

  const v4Props: React.ComponentProps<typeof AdminVinScanPanel>["v4"] = {
    plate: smartIdPlate,
    title,
    spec: [vehicle?.year, csdd?.displacementCm3 ? `${csdd.displacementCm3} cm³` : "", csdd?.powerKw ? `${csdd.powerKw} kW` : "", csdd?.fuel]
      .filter(Boolean)
      .join(" · "),
    csdd,
    csddMessage: plateInfo && !plateInfo.ok ? plateInfo.status : "",
    smartId: smartId.state,
    onSmartIdRetry: smartId.retry,
    smsStep: isAdmin && valid ? <VinScanV4CsddSms vin={vin} plate={smartIdPlate} /> : undefined,
    paidServices: paidServices.length ? <VinScanV4PaidServices services={paidServices} /> : undefined,
    progressLead: plate && plateInfo?.ok ? (
      <>
        VIN atrasts CSDD pēc <b className="font-semibold text-[#1d1d1f]">{plate}</b>
      </>
    ) : undefined,
    hasListing: isPlausibleListingUrl(listingUrl),
  };

  if (ios) {
    const close = () => setSheet("");
    const go = (fn: () => void) => () => {
      close();
      fn();
    };
    const hasAnything = showResult || Boolean(csdd && valid);
    const carTitle = title || vin || plate || "Rezultāts";
    const history = (
      <AtraPhoneHistory
        rows={historyRows}
        onPick={(v) => {
          close();
          onQuery(v);
          setResultOpen(false);
        }}
      />
    );
    return (
      <Page bar={false} label={ATRA_TITLE}>
        <div data-atra-parbaude>
          <AdminVinHandoffBinder vin={valid ? vin : ""} />
          <div hidden={resultOpen} data-atra-form>
            <TopRow end={<IconBtn icon="more" label="Vairāk" onClick={() => setSheet("vairak")} />} />
            <LargeTitle>{ATRA_TITLE}</LargeTitle>
            {ios.tabs}
            <AtraPhoneForm
              query={query}
              onQuery={onQuery}
              onQueryBlur={() => {
                if (q.kind === "plate" && !plateInfo) void resolvePlate(q.plate);
              }}
              onEnter={() => void runCheck(false)}
              onCamera={() => setCameraOpen(true)}
              listing={listingDraft}
              onListing={setListingDraft}
              numbers={foreignCount + (lvDraft.trim() ? 1 : 0)}
              onNumbers={() => setSheet("numuri")}
              sources={`${freeOn.length}${paidAllowed.length ? ` + ${paidAllowed.length} maksas` : ""}`}
              onSources={() => setSheet("avoti")}
              note={
                plateBusy
                  ? "Meklē CSDD…"
                  : plate && plateInfo
                    ? plateInfo.ok
                      ? [plateInfo.vin, [plateInfo.make, plateInfo.model].filter(Boolean).join(" "), plateInfo.year].filter(Boolean).join(" · ")
                      : plateInfo.status
                    : query.trim() && q.kind === "none"
                      ? "Ievadi 17 zīmju VIN vai LV numuru"
                      : ""
              }
            />
            <div className={iosStyles.mainBtn}>
              <Btn disabled={!canRun || busy} onClick={() => void runCheck(false)}>
                {busy ? "Pārbauda…" : atraRunLabel(cost)}
              </Btn>
            </div>
            {hasAnything ? (
              <Grp>
                <Row tt="Rezultāts" sb={[title || vin, scanBusy ? "pārbauda…" : ""].filter(Boolean).join(" · ")} chv onClick={openResult} data="rezultats" />
              </Grp>
            ) : null}
            {valid && !resultOpen ? <AdminVinMemoryPanel vin={vin} ios /> : null}
            {historyRows.length ? (
              <>
                <Gh>Pēdējās pārbaudes</Gh>
                <AtraPhoneHistory rows={historyRows.slice(0, 5)} onPick={onQuery} more={historyRows.length > 5 ? { n: historyRows.length, open: () => setSheet("pedejas") } : undefined} />
              </>
            ) : null}
          </div>

          <div hidden={!resultOpen} data-atra-result>
            <TopRow back={ATRA_TITLE} onBack={closeResult} end={<IconBtn icon="more" label="Vairāk" onClick={() => setSheet("vairak")} />} />
            <LargeTitle sub={title ? [vin, plate].filter(Boolean).join(" · ") : undefined}>{carTitle}</LargeTitle>
            {!hasAnything && !busy && !snapshot?.scannedAt ? <StateBox kind="empty" title="Vēl nav datu" text="Palaid pārbaudi vēlreiz." /> : null}
            <AdminVinScanPanel
              vin={vin}
              plates={plates}
              listingUrl={listingUrl}
              scanNonce={scanNonce}
              scanForce={scanForce}
              onSnapshot={setSnapshot}
              historyOpen={allScansOpen}
              sourceIds={freeOn}
              paidSourceIds={paidScanIds}
              layout="v4"
              v4={v4Props}
              ios={{
                main: isAdmin ? (
                  <div className={iosStyles.mainBtn}>
                    <Btn disabled={!canCreate} onClick={() => void createManualOrder()}>
                      {creating ? "Veido…" : ATRA_MANUAL_ORDER_LABEL}
                    </Btn>
                    {createError ? (
                      <p className={iosStyles.sheetErr} role="alert">
                        {createError}
                      </p>
                    ) : null}
                  </div>
                ) : undefined,
                menuOpen: sheet === "vairak",
                onMenuClose: close,
                onHistoryClose: () => setAllScansOpen(false),
                menuTop: (
                  <Grp>
                    <Row tt="Skenēt no jauna" disabled={!canRun || busy} onClick={go(() => void runCheck(true))} data="no-jauna" />
                    <Row tt="Mainīt VIN vai numuru" disabled={!resultOpen} onClick={go(closeResult)} data="mainit" />
                    <Row
                      tt="Kopēt kopsavilkumu"
                      disabled={!showResult}
                      onClick={go(() => {
                        navigator.clipboard.writeText(summary).then(
                          () => setToast("Kopsavilkums nokopēts"),
                          () => setToast("Neizdevās kopēt"),
                        );
                      })}
                      data="kopet-kopsavilkumu"
                    />
                  </Grp>
                ),
                menuEnd: (
                  <>
                    <Gh>Citur</Gh>
                    <Grp>
                      <Row tt="Avotu izvēle" val={freeOn.length + paidAllowed.length} chv onClick={() => setSheet("avoti")} data="avotu-izvele" />
                      <Row tt="Pēdējās pārbaudes" val={historyRows.length} chv onClick={() => setSheet("pedejas")} data="pedejas" />
                      <Row tt="Visi skenējumi" chv onClick={go(() => setAllScansOpen(true))} data="visi-skenejumi" />
                      {isAdmin ? <Row tt="Dīlera pārbaužu saraksts" chv onClick={() => setSheet("dileris")} data="dilera-saraksts" /> : null}
                      <Row tt="Eksportēt CSV" disabled={!historyRows.length} onClick={go(exportCsv)} data="csv" />
                      <Row tt="Liegumi e.csdd.lv" chv href={ECSDD_URL} newTab data="liegumi" />
                      {footer ? <Row tt="Avotu stāvoklis" chv onClick={() => setSheet("stavoklis")} data="avotu-stavoklis" /> : null}
                    </Grp>
                  </>
                ),
              }}
            />
            {speckr || speckrBusy ? (
              <>
                <Gh end={speckrBusy ? "lasa…" : undefined}>Speckr</Gh>
                <Grp>
                  {speckr ? <Row tt={speckr.result.summary || speckr.result.outcome} data="speckr" /> : null}
                  {speckr?.result.lines.slice(0, 16).map((l) => (
                    <Row key={`${l.label}-${l.value}`} tt={l.value} sb={l.label} data="kv" />
                  ))}
                </Grp>
              </>
            ) : null}
            {showResult && valid && conclusionScore ? (
              <div data-atra-conclusion>
                <Gh end={`${conclusionScore.points} no ${ATRA_SCORE_MAX}`}>Stāsta potenciāls</Gh>
                <Grp>
                  <Row tt={ATRA_POTENTIAL_LABEL[conclusionScore.level]} strong data="potencials" />
                  {conclusionScore.reasons.map((r) => (
                    <Row key={r.text} tt={r.text} val={r.points ? `+${r.points}` : "0"} data="iemesls" />
                  ))}
                </Grp>
              </div>
            ) : null}
            {isAdmin && dealer ? (
              <LegacyBody>
                <AdminDealerCheckPage
                  ios
                  initialVin={dealer.initialRecord?.vin || dealer.initialVin}
                  initialPlate={dealer.initialRecord?.plate || dealer.initialPlate}
                  initialCsdd={dealer.initialCsdd}
                  initialCsddMessage={dealer.initialCsddMessage}
                  fromAutoparks={dealer.fromAutoparks}
                  initialRecord={dealer.initialRecord}
                  initialEntries={dealer.initialEntries}
                  basePath={ATRA_PAGE_PATH}
                  embed={{ vin, plate, template, selected: oneauto, csdd, loadNonce: dealerNonce, onState: onDealerState, historyTarget }}
                />
              </LegacyBody>
            ) : null}
            {valid && resultOpen ? <AdminVinMemoryPanel vin={vin} ios /> : null}
          </div>
        </div>

        <Sheet open={sheet === "numuri"} title="Reģistrācijas numuri" onClose={close} left="Gatavs">
          <AtraPhoneNumbers
            lv={lvDraft || (q.kind === "plate" ? plate : "")}
            onLv={onLvPlate}
            lvLocked={q.kind === "plate"}
            fields={FOREIGN_FIELDS.map((f) => ({ ...f, value: foreign[f.kind], onChange: (v: string) => setForeign((prev) => ({ ...prev, [f.kind]: v.toUpperCase() })) }))}
          />
        </Sheet>
        <Sheet open={sheet === "avoti"} title="Avotu izvēle" onClose={close} left="Gatavs">
          <AtraPhoneSources
            groups={groups}
            free={freeOn}
            onFree={(id) => setFreeOn((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]))}
            onAll={(on) => setFreeOn(on ? [...freeAll] : [])}
            paid={
              isAdmin
                ? {
                    selected: paidOn,
                    onToggle: (id) => setPaidOn((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id])),
                    template,
                    onTemplate: setTemplate,
                    cost,
                    ledgerBar: dealerState?.ledgerBar ?? "",
                    vin: valid ? vin : "",
                  }
                : null
            }
          />
        </Sheet>
        <Sheet open={sheet === "pedejas"} title="Pēdējās pārbaudes" onClose={close}>
          {historyRows.length ? history : <StateBox kind="empty" title="Vēl nav pārbaužu" />}
        </Sheet>
        <Sheet open={sheet === "dileris"} title="Dīlera pārbaudes" onClose={close}>
          <LegacyBody>
            <div ref={setHistoryTarget} />
          </LegacyBody>
        </Sheet>
        <Sheet open={sheet === "stavoklis"} title="Avotu stāvoklis" onClose={close}>
          <LegacyBody>
            <VinScanLiveCountsContext.Provider value={hasScanResult ? vinScanCountBreakdown(doneRows) : null}>{footer}</VinScanLiveCountsContext.Provider>
          </LegacyBody>
        </Sheet>
        {toast ? <Toast text={toast} /> : null}
        <AdminMobileVinCameraSheet
          open={cameraOpen}
          onClose={() => setCameraOpen(false)}
          onVin={(v) => {
            onQuery(v);
            setCameraOpen(false);
          }}
        />
      </Page>
    );
  }

  return (
    <div className="mt-4 space-y-3 pb-10 md:mt-5" data-atra-parbaude>
      <AdminVinHandoffBinder vin={valid ? vin : ""} />
      <div className="flex items-center justify-between gap-3 md:hidden">
        <h1 className="text-[22px] font-semibold tracking-tight text-[#111]">{ATRA_TITLE}</h1>
      </div>
      {/* Ievade */}
      <section className={card}>
        <div className="flex flex-wrap items-stretch gap-2.5">
          <label className={`${fld} min-w-[240px] flex-[2]`}>
            <span className={fldLabel}>VIN vai numurs</span>
            <input
              className={`${fldInput} font-mono`}
              value={query}
              onChange={(e) => onQuery(e.target.value)}
              onBlur={() => {
                if (q.kind === "plate" && !plateInfo) void resolvePlate(q.plate);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void runCheck(false);
                }
              }}
              placeholder="WBA… vai AB1234"
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              aria-label="VIN vai numurs"
              data-provin-handoff-vin
            />
          </label>
          <label className={`${fld} min-w-[200px] flex-[1.2]`}>
            <span className={fldLabel}>Sludinājums</span>
            <input
              type="url"
              inputMode="url"
              className={`${fldInput} !text-[14px] !font-normal !tracking-normal`}
              value={listingDraft}
              onChange={(e) => setListingDraft(e.target.value)}
              placeholder="saite - nav obligāti"
              autoComplete="off"
              spellCheck={false}
              aria-label="Sludinājums"
            />
          </label>
          <button type="button" className={`${btn} md:hidden`} onClick={() => setCameraOpen(true)}>
            Kamera
          </button>
          <RunButton cost={cost} canRun={canRun} busy={busy} onRun={() => void runCheck(false)} />
        </div>
        <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[13px] text-[#3a3a3c]">
          {plateBusy ? <span className="text-[#8e8e93]">CSDD…</span> : null}
          {plate && plateInfo ? (
            plateInfo.ok ? (
              <>
                <span className="rounded-full bg-[#e8eefc] px-2.5 py-[3px] text-[12.5px] font-semibold text-[#0b3fa8]">LV numurs → VIN no CSDD</span>
                <span className="font-mono">{plateInfo.vin}</span>
                <span>{[plateInfo.make, plateInfo.model].filter(Boolean).join(" ")}{plateInfo.year ? ` · ${plateInfo.year}` : ""}</span>
              </>
            ) : (
              <span className="text-[#d70015]">{plateInfo.status}</span>
            )
          ) : null}
          {query.trim() && q.kind === "none" ? <span className="text-[#8e8e93]">Ievadi 17 zīmju VIN vai LV numuru</span> : null}
          <button
            type="button"
            aria-expanded={foreignOpen}
            onClick={() => setForeignOpen((o) => !o)}
            className="ml-auto text-[13px] text-[#8e8e93] hover:text-[#111]"
          >
            Ārvalstu numuri{foreignCount && !foreignOpen ? ` · ${foreignCount}` : ""} {foreignOpen ? "▾" : "›"}
          </button>
          <a href="#atra-pedejas" className="text-[13px] text-[#8e8e93] hover:text-[#111]">
            Pēdējās pārbaudes ›
          </a>
        </div>
        {foreignOpen ? (
          <div className="mt-2.5 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
            {FOREIGN_FIELDS.map((f) => (
              <label key={f.kind} className={fld}>
                <span className={fldLabel}>{f.label}</span>
                <input
                  className={`${fldInput} font-mono !text-[15px]`}
                  value={foreign[f.kind]}
                  onChange={(e) => setForeign((prev) => ({ ...prev, [f.kind]: e.target.value.toUpperCase() }))}
                  autoCapitalize="characters"
                  autoComplete="off"
                  spellCheck={false}
                  aria-label={f.label}
                />
              </label>
            ))}
          </div>
        ) : null}
        {valid ? (
          <div className="mt-2.5">
            <AdminVinMemoryPanel vin={vin} />
          </div>
        ) : null}
      </section>

      {/* Avoti: sakļauti pēc noklusējuma (bezmaksas ieslēgti, maksas izslēgti) */}
      <section className="grid grid-cols-1 rounded-[14px] border border-[#e5e5ea] bg-white px-[18px] py-1 md:grid-cols-2 md:gap-x-6" data-atra-source-picker>
        <AdminAtraFreeSources
          groups={groups}
          selected={freeOn}
          onToggle={(id) => setFreeOn((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]))}
          onAll={(on) => setFreeOn(on ? [...freeAll] : [])}
        />
        {isAdmin ? (
          <AdminAtraPaidSources
            selected={paidOn}
            onToggle={(id) => setPaidOn((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]))}
            template={template}
            onTemplate={setTemplate}
            cost={cost}
            ledgerBar={dealerState?.ledgerBar ?? ""}
            vin={valid ? vin : ""}
          />
        ) : null}
      </section>

      {/* Rezultāts */}
      {showResult ? (
        <section className={card} data-atra-result>
          <div className="flex flex-wrap items-center gap-3.5">
            <div className="ml-auto flex flex-wrap gap-2">
              {isAdmin ? (
                <button
                  type="button"
                  disabled={!canCreate}
                  onClick={() => void createManualOrder()}
                  className={`${btn} !border-[#1b1c1f] !bg-[#1b1c1f] !text-white`}
                >
                  {creating ? "Veido…" : ATRA_MANUAL_ORDER_LABEL}
                </button>
              ) : null}
              <AdminAtraCopyButton text={summary} className={btn} />
              <button type="button" disabled={!canRun || busy} onClick={() => void runCheck(true)} className={btn}>
                Skenēt no jauna
              </button>
            </div>
          </div>
          {createError ? <p className="mt-2 text-[13px] text-[#d70015]">{createError}</p> : null}
          {speckr ? (
            <div className="mt-3 rounded-[10px] bg-[#f7f7f9] px-3.5 py-2.5 text-[13px] text-[#3a3a3c]" data-atra-speckr>
              <b className="font-semibold">Speckr</b> · {speckr.result.summary || speckr.result.outcome}
              {speckr.result.lines.length ? (
                <ul className="mt-1 grid grid-cols-1 gap-x-4 sm:grid-cols-2">
                  {speckr.result.lines.slice(0, 16).map((l) => (
                    <li key={`${l.label}-${l.value}`}>
                      <span className="text-[#8e8e93]">{l.label}:</span> {l.value}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : speckrBusy ? (
            <p className="mt-3 text-[13px] text-[#8e8e93]">Speckr…</p>
          ) : null}
        </section>
      ) : null}

      <AdminVinScanPanel
        vin={vin}
        plates={plates}
        listingUrl={listingUrl}
        scanNonce={scanNonce}
        scanForce={scanForce}
        onSnapshot={setSnapshot}
        historyOpen={allScansOpen}
        sourceIds={freeOn}
        paidSourceIds={paidScanIds}
        layout="v4"
        v4={v4Props}
      />
      {valid ? (
        <p className="px-1 text-[13px]" data-atra-ecsdd>
          <a href={ECSDD_URL} target="_blank" rel="noopener noreferrer" className="font-semibold text-[#0b3fa8]">
            Liegumi - pārbaudīt e.csdd.lv ›
          </a>
        </p>
      ) : null}

      {showResult && valid && conclusionFacts && conclusionScore ? (
        <section className="space-y-2.5" data-atra-conclusion>
          <AdminAtraPotential score={conclusionScore} />
        </section>
      ) : null}

      {isAdmin && dealer ? (
        <AdminDealerCheckPage
          initialVin={dealer.initialRecord?.vin || dealer.initialVin}
          initialPlate={dealer.initialRecord?.plate || dealer.initialPlate}
          initialCsdd={dealer.initialCsdd}
          initialCsddMessage={dealer.initialCsddMessage}
          fromAutoparks={dealer.fromAutoparks}
          initialRecord={dealer.initialRecord}
          initialEntries={dealer.initialEntries}
          basePath={ATRA_PAGE_PATH}
          embed={{
            vin,
            plate,
            template,
            selected: oneauto,
            csdd,
            loadNonce: dealerNonce,
            onState: onDealerState,
            historyTarget,
          }}
        />
      ) : null}

      <AdminAtraParbaudeHistory
        rows={historyRows}
        onExport={exportCsv}
        allScansOpen={allScansOpen}
        onToggleAllScans={() => setAllScansOpen((o) => !o)}
      />
      {isAdmin ? (
        <details className="rounded-[14px] border border-[#e5e5ea] bg-white px-[18px] py-3">
          <summary className="cursor-pointer text-[12px] font-semibold uppercase tracking-[0.5px] text-[#3a3a3c]">
            Dīlera pārbaužu saraksts ar filtriem
          </summary>
          <div ref={setHistoryTarget} />
        </details>
      ) : null}

      {footer ? (
        <VinScanLiveCountsContext.Provider value={hasScanResult ? vinScanCountBreakdown(doneRows) : null}>
          <div className="border-t border-[#e5e5ea] pt-3">{footer}</div>
        </VinScanLiveCountsContext.Provider>
      ) : null}

      <AdminMobileVinCameraSheet
        open={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onVin={(v) => {
          onQuery(v);
          setCameraOpen(false);
        }}
      />
    </div>
  );
}

/**
 * Telefonā (zem 1024 px) iOS skats: «VIN pārbaude» un «Dīlera dati» kā divi segmenti; abi paliek ielādēti, tāpēc
 * pārslēdzoties ievade un rezultāts nepazūd. Kamēr nav zināms ekrāna platums, neko nezīmē (lai nepalaiž skenēšanu divreiz).
 */
export function AdminAtraParbaudeShell({
  phoneDealerTab = false,
  ...props
}: React.ComponentProps<typeof AdminAtraParbaudePage> & { phoneDealerTab?: boolean }) {
  const phone = useAdminIsPhone();
  const [ready, setReady] = useState(false);
  const dealer = props.isAdmin ? props.dealer : null;
  const dealerFirst = Boolean(dealer && (phoneDealerTab || dealer.initialRecord || dealer.fromAutoparks || dealer.initialPlate));
  const [tab, setTab] = useState<"vin" | "dilera">(dealerFirst ? "dilera" : "vin");
  const [seen, setSeen] = useState({ vin: !dealerFirst, dilera: dealerFirst });
  useEffect(() => setReady(true), []);
  if (!ready) return null;
  if (!phone) return <AdminAtraParbaudePage {...props} />;
  const tabs = dealer ? (
    <Segments
      label="Pārbaudes veids"
      value={tab}
      onChange={(id) => {
        setTab(id);
        setSeen((s) => ({ ...s, [id]: true }));
      }}
      items={[
        { id: "vin", label: "VIN pārbaude" },
        { id: "dilera", label: "Dīlera dati" },
      ]}
    />
  ) : null;
  return (
    <>
      {seen.vin ? (
        <div hidden={tab !== "vin"}>
          <AdminAtraParbaudePage
            {...props}
            initialVin={props.autoScan ? props.initialVin : ""}
            initialPlate=""
            dealer={dealer ? { ...dealer, initialVin: "", initialPlate: "", initialCsdd: null, initialCsddMessage: "", fromAutoparks: false, initialRecord: null } : null}
            ios={{ tabs }}
          />
        </div>
      ) : null}
      {seen.dilera && dealer ? (
        <div hidden={tab !== "dilera"}>
          <Page bar={false} label="Dīlera dati">
            <TopRow />
            <LargeTitle>{ATRA_TITLE}</LargeTitle>
            {tabs}
            <LegacyBody>
              <AdminDealerCheckPage
                ios
                initialVin={dealer.initialVin}
                initialPlate={dealer.initialPlate}
                initialCsdd={dealer.initialCsdd}
                initialCsddMessage={dealer.initialCsddMessage}
                fromAutoparks={dealer.fromAutoparks}
                initialRecord={dealer.initialRecord}
                initialEntries={dealer.initialEntries}
              />
            </LegacyBody>
          </Page>
        </div>
      ) : null}
    </>
  );
}
