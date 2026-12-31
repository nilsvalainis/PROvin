/**
 * Pasūtījuma darba zonas serializācija un hidratācijas izvēle (jaunākais `savedAt` uzvar).
 */
import { contradictionFeedbackSnapshotField } from "@/lib/contradiction-feedback";
import type { ProvinBannerPdfInclude, ProvinManualBanner } from "@/lib/provin-alert-banners";
import { mergeProvinManualBanners } from "@/lib/provin-alert-banners";
import type { PdfVisibilitySettings } from "@/lib/pdf-visibility";
import type { VehicleAIExtraction, VehicleAiExtractionMeta } from "@/lib/vehicle-ai-extraction-types";
import type { OrderDraftWorkspaceBody } from "@/lib/admin-order-draft-types";
import {
  SOURCE_BLOCK_KEYS,
  createDefaultSourceBlocks,
  mergeSourceBlocksWithDefaults,
  type AutoRecordsBlockState,
  type ListingAnalysisBlockState,
  type SourceBlockKey,
  type WorkspaceSourceBlocks,
} from "@/lib/admin-source-blocks";
import { parseSourceBlockWipes, sourceBlockWipesSnapshotField } from "@/lib/admin-source-block-wipes";
import { deletedPhotoIdsSnapshotField, mergeDeletedPhotoIds, parseDeletedPhotoIds, stripDeletedPhotos } from "@/lib/admin-photo-tombstones";
import { clearedFieldsSnapshotField, mergeClearedFields, parseClearedFields } from "@/lib/admin-cleared-fields";
import { technicalRiskMapSnapshotField } from "@/lib/admin-ai-technical-risk-map-types";
import { odometerAnomalyOverridesSnapshotField } from "@/lib/odometer-anomaly-classify";
import type { OdometerAnomalyOverride } from "@/lib/odometer-anomaly-classify";
import {
  dealerMajorWorkOverridesSnapshotField,
  type DealerMajorWorkOverride,
} from "@/lib/dealer-major-works-override-persist";
import { dealerSignalsSnapshotField } from "@/lib/dealer-signals-persist";
import {
  autoRecordsTrafficLevel,
  ccVinTrafficLevel,
  asvTrafficLevel,
  citiAvotiTrafficLevel,
  csddTrafficLevel,
  listingAnalysisTrafficLevel,
  listingSectionTrafficLevel,
  ltabTrafficLevel,
  oneautoTrafficLevel,
  tirgusTrafficLevel,
  vendorAvotuTrafficLevel,
  carfaxTrafficLevel,
  vinRegistryTrafficLevel,
  type TrafficFillLevel,
} from "@/lib/admin-block-traffic-status";
import {
  mergeAutoRecordsPhotoGroups,
  syncAutoRecordsPhotoGroupsAndFlat,
} from "@/lib/auto-records-photo-types";
import { mergeCcVinPhotoGroups, syncCcVinPhotoGroupsAndFlat } from "@/lib/cc-vin-photo-types";
import { mergeAsvPhotoGroups, syncAsvPhotoGroupsAndFlat } from "@/lib/asv-photo-types";
import type { CcVinBlockState } from "@/lib/cc-vin-report";
import type { AsvBlockState } from "@/lib/asv-report";
import {
  LISTING_HISTORY_MAX_PHOTOS,
  mergeSourceBlockPhotoGroups,
  syncSourceBlockPhotoGroupsAndFlat,
  type SourceBlockPhotoGroup,
  type SourceBlockPhotoMeta,
} from "@/lib/source-block-photo-types";
import {
  mergeListingAnalysisPhotoGroups,
  syncListingAnalysisPhotoGroupsAndFlat,
} from "@/lib/listing-analysis-photo-types";
import {
  incidentPhotosFromUnknown,
  mergeIncidentPhotoGroups,
  syncIncidentPhotoGroupsAndFlat,
  type IncidentPhotoGroup,
  type IncidentPhotoMeta,
} from "@/lib/incident-photo-types";

export type OrderWorkspacePersistBody = {
  sourceBlocks: WorkspaceSourceBlocks;
  iriss: string;
  apskatesPlāns: string;
  tehniskoRiskuAnalize: string;
  cenasAtbilstiba: string;
  previewConfirmed: boolean;
  vehicleAiExtraction: VehicleAIExtraction | null;
  vehicleAiExtractionMeta: VehicleAiExtractionMeta | null;
  incidentPhotoGroups?: IncidentPhotoGroup[];
  incidentPhotos?: IncidentPhotoMeta[];
  /** Operatora apzināta avotu notīrīšana — šie bloki drīkst pārrakstīt bagātāku baseline. */
  sourceBlockWipes?: SourceBlockKey[];
  /** K1: dzēsto bilžu id — apvienošanā vienmēr uzvar (bilde neatgriežas). */
  deletedPhotoIds?: string[];
  /** K2: apzināti iztukšoti lauki (lauks → ms) — tukšais uzvar pār bagātāku baseline. */
  clearedFields?: Record<string, number>;
  technicalRiskMap?: import("@/lib/admin-ai-technical-risk-map-types").TechnicalRiskMap;
  /** Operatora odometra karodziņu apstiprinājums / atcelšana. Nav vecos pasūtījumos. */
  odometerAnomalyOverrides?: OdometerAnomalyOverride[];
  contradictionFeedback?: import("@/lib/contradiction-feedback").ContradictionFeedbackEntry[];
  /** Operatora Lielie darbi labojumi. Nav vecos pasūtījumos. */
  dealerMajorWorkOverrides?: DealerMajorWorkOverride[];
  dealerSignals?: import("@/lib/dealer-signals-persist").DealerSignalsState;
};

export type WorkspaceHydrationSource = "local" | "backup" | "server";

export type WorkspaceHydrationPick<T> = {
  source: WorkspaceHydrationSource;
  data: T;
  savedAtMs: number;
  /** Jaunākais `savedAt` vienāds — izšķir pēc aizpildījuma (lielāks = labāk). */
  fillScore?: number;
};

export function parseWorkspaceSnapshotSavedAtMs(raw: string | null | undefined): number {
  if (!raw?.trim()) return 0;
  try {
    const p = JSON.parse(raw) as { savedAt?: unknown };
    if (typeof p.savedAt !== "string") return 0;
    const t = Date.parse(p.savedAt);
    return Number.isFinite(t) ? t : 0;
  } catch {
    return 0;
  }
}

const TRAFFIC_RANK: Record<TrafficFillLevel, number> = { empty: 0, partial: 1, complete: 2 };

export function sourceBlockIsEmpty(
  key: SourceBlockKey,
  block: WorkspaceSourceBlocks[SourceBlockKey],
): boolean {
  return sourceBlockTrafficRank(key, block) === 0;
}

function sourceBlockTrafficRank(key: SourceBlockKey, block: WorkspaceSourceBlocks[SourceBlockKey]): number {
  switch (key) {
    case "csdd":
      return TRAFFIC_RANK[csddTrafficLevel(block as WorkspaceSourceBlocks["csdd"])];
    case "autodna":
    case "carvertical":
      return TRAFFIC_RANK[vendorAvotuTrafficLevel(block as WorkspaceSourceBlocks["autodna"])];
    case "carfax":
      return TRAFFIC_RANK[carfaxTrafficLevel(block as WorkspaceSourceBlocks["carfax"])];
    case "auto_records":
      return TRAFFIC_RANK[autoRecordsTrafficLevel(block as WorkspaceSourceBlocks["auto_records"])];
    case "cc_vin":
      return TRAFFIC_RANK[ccVinTrafficLevel(block as WorkspaceSourceBlocks["cc_vin"])];
    case "asv":
      return TRAFFIC_RANK[asvTrafficLevel(block as WorkspaceSourceBlocks["asv"])];
    case "oneauto":
      return TRAFFIC_RANK[oneautoTrafficLevel(block as WorkspaceSourceBlocks["oneauto"])];
    case "tjekbil":
    case "finnik":
    case "mnt_ee":
    case "lkf_ee":
    case "carinfo":
    case "traficom_fi":
      return TRAFFIC_RANK[vinRegistryTrafficLevel(block as WorkspaceSourceBlocks["tjekbil"])];
    case "ltab":
      return TRAFFIC_RANK[ltabTrafficLevel(block as WorkspaceSourceBlocks["ltab"])];
    case "citi_avoti":
      return TRAFFIC_RANK[citiAvotiTrafficLevel(block as WorkspaceSourceBlocks["citi_avoti"])];
    case "tirgus":
      return TRAFFIC_RANK[tirgusTrafficLevel(block as WorkspaceSourceBlocks["tirgus"])];
    case "listing_analysis":
      return TRAFFIC_RANK[listingAnalysisTrafficLevel(block as WorkspaceSourceBlocks["listing_analysis"])];
    default:
      return 0;
  }
}

/** Cik atslēgu ir `sourceBlocks` pirms merge (zemāks = nepilnīgs / bīstams melnraksts). */
export function countRawSourceBlockKeys(partial: unknown): number {
  if (!partial || typeof partial !== "object") return 0;
  const o = partial as Record<string, unknown>;
  let n = 0;
  for (const key of SOURCE_BLOCK_KEYS) {
    if (o[key] != null && typeof o[key] === "object") n += 1;
  }
  return n;
}

/** Apgriež HTML bieži tukšu `<p><br></p>` — neuzskatīt par „bagātāku” par īsu lietotāja tekstu (IRISS u.c.). */
function substantivePlainTextLen(htmlOrText: string | null | undefined): number {
  if (htmlOrText == null) return 0;
  return htmlOrText
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim().length;
}

/**
 * Apvieno vienu teksta lauku. Ja ienākošajam ir saturs, tas uzvar — arī īsāks par baseline
 * (piem. lietotājs saīsina AI ģenerētu IRISS / apskates plānu).
 * Tukšs ienākošais neiztukšo aizpildītu baseline (daļējs PATCH).
 */
function pickRicherTextField(incoming: string | null | undefined, baseline: string | null | undefined): string {
  const inLen = substantivePlainTextLen(incoming);
  const baseLen = substantivePlainTextLen(baseline);
  if (baseLen === 0) return typeof incoming === "string" ? incoming : "";
  if (inLen === 0) return typeof baseline === "string" ? baseline : "";
  return typeof incoming === "string" ? incoming : "";
}

function pickRicherSourceBlock<K extends SourceBlockKey>(
  key: K,
  incoming: WorkspaceSourceBlocks[K],
  baseline: WorkspaceSourceBlocks[K],
): WorkspaceSourceBlocks[K] {
  const inRank = sourceBlockTrafficRank(key, incoming);
  const baseRank = sourceBlockTrafficRank(key, baseline);
  if (inRank > baseRank) return incoming;
  if (baseRank > inRank) return baseline;
  return incoming;
}

function pickRicherListingAnalysisBlock(
  incoming: ListingAnalysisBlockState,
  baseline: ListingAnalysisBlockState,
): ListingAnalysisBlockState {
  const picked = pickRicherSourceBlock("listing_analysis", incoming, baseline);
  const mergedGroups = mergeListingAnalysisPhotoGroups(
    incoming.photoGroups,
    incoming.photos,
    baseline.photoGroups,
    baseline.photos,
  );
  const synced = syncListingAnalysisPhotoGroupsAndFlat(mergedGroups);
  const coverPhoto =
    incoming.coverPhoto === null
      ? null
      : incoming.coverPhoto?.id
        ? incoming.coverPhoto
        : baseline.coverPhoto === null
          ? null
          : baseline.coverPhoto?.id
            ? baseline.coverPhoto
            : undefined;
  return {
    ...picked,
    photoGroups: synced.photoGroups,
    photos: synced.photos,
    coverPhoto,
    // Vecs pārlūks (bez šiem laukiem) tos nedrīkst nodzēst; tukšs masīvs = operators iztīrīja.
    sellerRecords: incoming.sellerRecords ?? baseline.sellerRecords,
    sellerRecordsNote: incoming.sellerRecordsNote ?? baseline.sellerRecordsNote,
  };
}

function pickRicherAutoRecordsBlock(
  incoming: AutoRecordsBlockState,
  baseline: AutoRecordsBlockState,
): AutoRecordsBlockState {
  const picked = pickRicherSourceBlock("auto_records", incoming, baseline);
  const mergedGroups = mergeAutoRecordsPhotoGroups(
    incoming.photoGroups,
    incoming.photos,
    baseline.photoGroups,
    baseline.photos,
  );
  const synced = syncAutoRecordsPhotoGroupsAndFlat(mergedGroups);
  // Dīlera foto atlase - admina pēdējā izvēle (arī tad, ja «bagātākais» bloks ir bāzes).
  const dealerPhotos = incoming.dealerPhotos ?? baseline.dealerPhotos;
  // 03.12: «Komplektācija» zvaigznes - admina pēdējā izvēle (karte netiek iztukšota, tikai «on» / «off»).
  const equipmentHighlights = incoming.equipmentHighlights ?? baseline.equipmentHighlights;
  return {
    ...picked,
    photoGroups: synced.photoGroups,
    photos: synced.photos,
    ...(dealerPhotos ? { dealerPhotos } : {}),
    ...(equipmentHighlights ? { equipmentHighlights } : {}),
  };
}

function pickRicherCcVinBlock(incoming: CcVinBlockState, baseline: CcVinBlockState): CcVinBlockState {
  const picked = pickRicherSourceBlock("cc_vin", incoming, baseline);
  const synced = syncCcVinPhotoGroupsAndFlat(
    mergeCcVinPhotoGroups(incoming.photoGroups, incoming.photos, baseline.photoGroups, baseline.photos),
  );
  return { ...picked, photoGroups: synced.photoGroups, photos: synced.photos };
}

function pickRicherAsvBlock(incoming: AsvBlockState, baseline: AsvBlockState): AsvBlockState {
  const picked = pickRicherSourceBlock("asv", incoming, baseline);
  const synced = syncAsvPhotoGroupsAndFlat(
    mergeAsvPhotoGroups(incoming.photoGroups, incoming.photos, baseline.photoGroups, baseline.photos),
  );
  return { ...picked, photoGroups: synced.photoGroups, photos: synced.photos };
}

function withMergedSourceBlockPhotos<T extends { photos?: SourceBlockPhotoMeta[]; photoGroups?: SourceBlockPhotoGroup[] }>(
  picked: T,
  incoming: T,
  baseline: T,
  max?: number,
): T {
  const synced = syncSourceBlockPhotoGroupsAndFlat(
    mergeSourceBlockPhotoGroups(
      incoming.photoGroups,
      incoming.photos,
      baseline.photoGroups,
      baseline.photos,
      max,
    ),
    max,
  );
  return { ...picked, photoGroups: synced.photoGroups, photos: synced.photos };
}

/**
 * Apvieno ienākošo darba zonu ar pēdējo zināmo labo momentuzņēmumu — nekad neiztukšo bloku,
 * kurā baseline jau bija dati (piem. saglabā AutoDNA, ja saglabā tikai Citi avoti),
 * izņemot `sourceBlockWipes` (operatora apzināta notīrīšana).
 */
export function coalesceOrderWorkspacePersistBody(
  incoming: OrderWorkspacePersistBody,
  baseline: OrderWorkspacePersistBody | null | undefined,
): OrderWorkspacePersistBody {
  const incomingBlocks = mergeSourceBlocksWithDefaults(incoming.sourceBlocks);
  const wipes = parseSourceBlockWipes(incoming.sourceBlockWipes);
  const wiped = new Set(wipes);
  if (!baseline) {
    return normalizeOrderWorkspacePersistBody({
      ...incoming,
      sourceBlocks: incomingBlocks,
      ...sourceBlockWipesSnapshotField(wipes),
    });
  }
  // K2: tikai ienākošā marķieri nozīmē „šī ierīce iztukšoja” — tie uzvar pār baseline.
  const cleared = parseClearedFields(incoming.clearedFields);
  const baselineBlocks = mergeSourceBlocksWithDefaults(baseline.sourceBlocks);
  for (const key of Object.keys(cleared)) {
    if (!key.startsWith("block:")) continue;
    const k = key.slice(6) as SourceBlockKey;
    if (k in baselineBlocks && k in incomingBlocks) {
      // Teksta daļai uzvar ienākošais; bildes joprojām apvieno (K1 kapakmeņi).
      (baselineBlocks as Record<string, unknown>)[k] = {
        ...(incomingBlocks as Record<string, unknown>)[k] as object,
        ...(() => {
          const b = (baselineBlocks as Record<string, Record<string, unknown>>)[k] ?? {};
          const o: Record<string, unknown> = {};
          for (const f of ["photos", "photoGroups"]) if (f in b) o[f] = b[f];
          return o;
        })(),
      };
    }
  }
  const mergedBlocks: WorkspaceSourceBlocks = {
    csdd: wiped.has("csdd")
      ? incomingBlocks.csdd
      : withMergedSourceBlockPhotos(
          pickRicherSourceBlock("csdd", incomingBlocks.csdd, baselineBlocks.csdd),
          incomingBlocks.csdd,
          baselineBlocks.csdd,
        ),
    autodna: wiped.has("autodna")
      ? incomingBlocks.autodna
      : withMergedSourceBlockPhotos(
          pickRicherSourceBlock("autodna", incomingBlocks.autodna, baselineBlocks.autodna),
          incomingBlocks.autodna,
          baselineBlocks.autodna,
        ),
    carvertical: wiped.has("carvertical")
      ? incomingBlocks.carvertical
      : withMergedSourceBlockPhotos(
          pickRicherSourceBlock("carvertical", incomingBlocks.carvertical, baselineBlocks.carvertical),
          incomingBlocks.carvertical,
          baselineBlocks.carvertical,
        ),
    carfax: wiped.has("carfax")
      ? incomingBlocks.carfax
      : withMergedSourceBlockPhotos(
          pickRicherSourceBlock("carfax", incomingBlocks.carfax, baselineBlocks.carfax),
          incomingBlocks.carfax,
          baselineBlocks.carfax,
        ),
    auto_records: wiped.has("auto_records")
      ? incomingBlocks.auto_records
      : pickRicherAutoRecordsBlock(incomingBlocks.auto_records, baselineBlocks.auto_records),
    cc_vin: wiped.has("cc_vin")
      ? incomingBlocks.cc_vin
      : pickRicherCcVinBlock(incomingBlocks.cc_vin, baselineBlocks.cc_vin),
    asv: wiped.has("asv")
      ? incomingBlocks.asv
      : pickRicherAsvBlock(incomingBlocks.asv, baselineBlocks.asv),
    oneauto: wiped.has("oneauto")
      ? incomingBlocks.oneauto
      : pickRicherSourceBlock("oneauto", incomingBlocks.oneauto, baselineBlocks.oneauto),
    tjekbil: wiped.has("tjekbil")
      ? incomingBlocks.tjekbil
      : withMergedSourceBlockPhotos(
          pickRicherSourceBlock("tjekbil", incomingBlocks.tjekbil, baselineBlocks.tjekbil),
          incomingBlocks.tjekbil,
          baselineBlocks.tjekbil,
        ),
    finnik: wiped.has("finnik")
      ? incomingBlocks.finnik
      : withMergedSourceBlockPhotos(
          pickRicherSourceBlock("finnik", incomingBlocks.finnik, baselineBlocks.finnik),
          incomingBlocks.finnik,
          baselineBlocks.finnik,
        ),
    mnt_ee: wiped.has("mnt_ee")
      ? incomingBlocks.mnt_ee
      : withMergedSourceBlockPhotos(
          pickRicherSourceBlock("mnt_ee", incomingBlocks.mnt_ee, baselineBlocks.mnt_ee),
          incomingBlocks.mnt_ee,
          baselineBlocks.mnt_ee,
        ),
    lkf_ee: wiped.has("lkf_ee")
      ? incomingBlocks.lkf_ee
      : withMergedSourceBlockPhotos(
          pickRicherSourceBlock("lkf_ee", incomingBlocks.lkf_ee, baselineBlocks.lkf_ee),
          incomingBlocks.lkf_ee,
          baselineBlocks.lkf_ee,
        ),
    carinfo: wiped.has("carinfo")
      ? incomingBlocks.carinfo
      : withMergedSourceBlockPhotos(
          pickRicherSourceBlock("carinfo", incomingBlocks.carinfo, baselineBlocks.carinfo),
          incomingBlocks.carinfo,
          baselineBlocks.carinfo,
        ),
    traficom_fi: wiped.has("traficom_fi")
      ? incomingBlocks.traficom_fi
      : withMergedSourceBlockPhotos(
          pickRicherSourceBlock("traficom_fi", incomingBlocks.traficom_fi, baselineBlocks.traficom_fi),
          incomingBlocks.traficom_fi,
          baselineBlocks.traficom_fi,
        ),
    ltab: wiped.has("ltab")
      ? incomingBlocks.ltab
      : withMergedSourceBlockPhotos(
          pickRicherSourceBlock("ltab", incomingBlocks.ltab, baselineBlocks.ltab),
          incomingBlocks.ltab,
          baselineBlocks.ltab,
        ),
    tirgus: wiped.has("tirgus")
      ? incomingBlocks.tirgus
      : withMergedSourceBlockPhotos(
          pickRicherSourceBlock("tirgus", incomingBlocks.tirgus, baselineBlocks.tirgus),
          incomingBlocks.tirgus,
          baselineBlocks.tirgus,
          LISTING_HISTORY_MAX_PHOTOS,
        ),
    citi_avoti: wiped.has("citi_avoti")
      ? incomingBlocks.citi_avoti
      : (() => {
          const picked = pickRicherSourceBlock(
            "citi_avoti",
            incomingBlocks.citi_avoti,
            baselineBlocks.citi_avoti,
          );
          const inSec = incomingBlocks.citi_avoti.sections ?? [];
          const baseSec = baselineBlocks.citi_avoti.sections ?? [];
          return {
            ...picked,
            sections: (picked.sections ?? []).map((s, i) =>
              withMergedSourceBlockPhotos(s, inSec[i] ?? s, baseSec[i] ?? s),
            ),
          };
        })(),
    listing_analysis: wiped.has("listing_analysis")
      ? incomingBlocks.listing_analysis
      : pickRicherListingAnalysisBlock(
          incomingBlocks.listing_analysis,
          baselineBlocks.listing_analysis,
        ),
  };
  const incidentSynced = syncIncidentPhotoGroupsAndFlat(
    mergeIncidentPhotoGroups(
      incoming.incidentPhotoGroups,
      incoming.incidentPhotos,
      baseline.incidentPhotoGroups,
      baseline.incidentPhotos,
    ),
  );
  const tombstones = mergeDeletedPhotoIds(incoming.deletedPhotoIds, baseline.deletedPhotoIds);
  const dead = new Set(tombstones);
  return {
    sourceBlocks: stripDeletedPhotos(mergeSourceBlocksWithDefaults(mergedBlocks), dead),
    iriss: cleared.iriss ? incoming.iriss ?? "" : pickRicherTextField(incoming.iriss, baseline.iriss),
    apskatesPlāns: cleared["apskatesPlāns"]
      ? incoming.apskatesPlāns ?? ""
      : pickRicherTextField(incoming.apskatesPlāns, baseline.apskatesPlāns),
    tehniskoRiskuAnalize: cleared.tehniskoRiskuAnalize
      ? incoming.tehniskoRiskuAnalize ?? ""
      : pickRicherTextField(incoming.tehniskoRiskuAnalize, baseline.tehniskoRiskuAnalize),
    cenasAtbilstiba: cleared.cenasAtbilstiba
      ? incoming.cenasAtbilstiba ?? ""
      : pickRicherTextField(incoming.cenasAtbilstiba, baseline.cenasAtbilstiba),
    previewConfirmed: incoming.previewConfirmed || baseline.previewConfirmed,
    vehicleAiExtraction: incoming.vehicleAiExtraction ?? baseline.vehicleAiExtraction,
    vehicleAiExtractionMeta: incoming.vehicleAiExtractionMeta ?? baseline.vehicleAiExtractionMeta,
    incidentPhotoGroups: stripDeletedPhotos(incidentSynced.photoGroups, dead),
    incidentPhotos: stripDeletedPhotos({ photos: incidentSynced.photos }, dead).photos,
    ...sourceBlockWipesSnapshotField(wipes),
    ...deletedPhotoIdsSnapshotField(tombstones),
    ...clearedFieldsSnapshotField(mergeClearedFields(baseline.clearedFields, incoming.clearedFields)),
    ...technicalRiskMapSnapshotField(incoming.technicalRiskMap ?? baseline.technicalRiskMap),
    ...odometerAnomalyOverridesSnapshotField(
      incoming.odometerAnomalyOverrides ?? baseline.odometerAnomalyOverrides,
    ),
    ...contradictionFeedbackSnapshotField(incoming.contradictionFeedback ?? baseline.contradictionFeedback),
    ...dealerMajorWorkOverridesSnapshotField(
      incoming.dealerMajorWorkOverrides ?? baseline.dealerMajorWorkOverrides,
    ),
    ...dealerSignalsSnapshotField(incoming.dealerSignals ?? baseline.dealerSignals),
  };
}

/** Vai ienākošais melnraksts ir būtiski „tukšāks” par baseline (noraida regresīvu PATCH). */
export function isRegressiveWorkspacePersist(
  incoming: OrderWorkspacePersistBody,
  baseline: OrderWorkspacePersistBody | null | undefined,
): boolean {
  if (!baseline) return false;
  if (parseSourceBlockWipes(incoming.sourceBlockWipes).length > 0) return false;
  // K2: apzināta iztukšošana nav regresija.
  // Tikai svaigi marķieri (≤10 min), lai vecs marķieris neatslēdz aizsardzību uz visiem laikiem.
  if (Object.values(parseClearedFields(incoming.clearedFields)).some((t) => Date.now() - t < 10 * 60_000)) return false;
  const coalesced = coalesceOrderWorkspacePersistBody(incoming, baseline);
  const inScore = workspaceHydrationFillScore(coalesced);
  const baseScore = workspaceHydrationFillScore(baseline);
  return inScore + 2 < baseScore;
}

/** API / server melnraksts — pilns darba zonas JSON (iesk. AI ekstrakciju). */
export function buildOrderDraftWorkspaceBody(
  body: OrderWorkspacePersistBody,
  pdf: PdfVisibilitySettings,
  bannerInclude: ProvinBannerPdfInclude,
  /** Iepriekšējais canonical state — deep merge, lai daļējs PATCH neiztukšotu blokus. */
  baseline?: OrderWorkspacePersistBody | null,
  manualBanners: ProvinManualBanner[] = [],
): OrderDraftWorkspaceBody {
  const safe =
    baseline != null ? coalesceOrderWorkspacePersistBody(body, baseline) : normalizeOrderWorkspacePersistBody(body);
  return {
    sourceBlocks: safe.sourceBlocks,
    iriss: safe.iriss,
    apskatesPlāns: safe.apskatesPlāns,
    tehniskoRiskuAnalize: safe.tehniskoRiskuAnalize,
    cenasAtbilstiba: safe.cenasAtbilstiba,
    previewConfirmed: safe.previewConfirmed,
    pdfVisibility: pdf,
    pdfBannerInclude: bannerInclude,
    manualBanners: mergeProvinManualBanners(manualBanners),
    vehicleAiExtraction: safe.vehicleAiExtraction,
    vehicleAiExtractionMeta: safe.vehicleAiExtractionMeta,
    incidentPhotoGroups: safe.incidentPhotoGroups,
    incidentPhotos: safe.incidentPhotos,
    ...sourceBlockWipesSnapshotField(safe.sourceBlockWipes),
    ...deletedPhotoIdsSnapshotField(safe.deletedPhotoIds),
    ...clearedFieldsSnapshotField(safe.clearedFields),
    ...technicalRiskMapSnapshotField(safe.technicalRiskMap),
    ...odometerAnomalyOverridesSnapshotField(safe.odometerAnomalyOverrides),
    ...contradictionFeedbackSnapshotField(safe.contradictionFeedback),
    ...dealerMajorWorkOverridesSnapshotField(safe.dealerMajorWorkOverrides),
    ...dealerSignalsSnapshotField(safe.dealerSignals),
  };
}

/** Jaunākā rezerves kopija pēc `savedAt` (masīvs jaunākais elements pirmais). */
export function pickNewestBackupSnapshotRaw(rawBackup: string | null): {
  data: string;
  savedAtMs: number;
} | null {
  if (!rawBackup) return null;
  try {
    const arr = JSON.parse(rawBackup) as { savedAt?: string; data?: string }[];
    if (!Array.isArray(arr)) return null;
    let best: { data: string; savedAtMs: number } | null = null;
    for (const item of arr) {
      if (!item || typeof item.data !== "string") continue;
      const t = typeof item.savedAt === "string" ? Date.parse(item.savedAt) : 0;
      const savedAtMs = Number.isFinite(t) ? t : 0;
      if (!best || savedAtMs > best.savedAtMs) {
        best = { data: item.data, savedAtMs };
      }
    }
    return best;
  } catch {
    return null;
  }
}

/** Pilni bloki no atmiņas — bez baseline apvienošanas (localStorage uzticības avots). */
export function normalizeOrderWorkspacePersistBody(body: OrderWorkspacePersistBody): OrderWorkspacePersistBody {
  const merged = mergeSourceBlocksWithDefaults(body.sourceBlocks);
  const complete: WorkspaceSourceBlocks = { ...createDefaultSourceBlocks(), ...merged };
  const incident = incidentPhotosFromUnknown(body.incidentPhotoGroups, body.incidentPhotos);
  const tombstones = parseDeletedPhotoIds(body.deletedPhotoIds);
  const dead = new Set(tombstones);
  return {
    sourceBlocks: stripDeletedPhotos(complete, dead),
    iriss: typeof body.iriss === "string" ? body.iriss : "",
    apskatesPlāns: typeof body.apskatesPlāns === "string" ? body.apskatesPlāns : "",
    tehniskoRiskuAnalize: typeof body.tehniskoRiskuAnalize === "string" ? body.tehniskoRiskuAnalize : "",
    cenasAtbilstiba: typeof body.cenasAtbilstiba === "string" ? body.cenasAtbilstiba : "",
    previewConfirmed: Boolean(body.previewConfirmed),
    vehicleAiExtraction: body.vehicleAiExtraction ?? null,
    vehicleAiExtractionMeta: body.vehicleAiExtractionMeta ?? null,
    incidentPhotoGroups: stripDeletedPhotos(incident.incidentPhotoGroups, dead),
    incidentPhotos: stripDeletedPhotos({ photos: incident.incidentPhotos }, dead).photos,
    ...sourceBlockWipesSnapshotField(body.sourceBlockWipes),
    ...deletedPhotoIdsSnapshotField(tombstones),
    ...clearedFieldsSnapshotField(body.clearedFields),
    ...technicalRiskMapSnapshotField(body.technicalRiskMap),
    ...odometerAnomalyOverridesSnapshotField(body.odometerAnomalyOverrides),
    ...contradictionFeedbackSnapshotField(body.contradictionFeedback),
    ...dealerMajorWorkOverridesSnapshotField(body.dealerMajorWorkOverrides),
    ...dealerSignalsSnapshotField(body.dealerSignals),
  };
}

/** Tieša serializācija — katrs keystroke / PDF imports raksta tieši `wsPersistRef` saturu. */
export function serializeOrderWorkspaceSnapshotFromRef(
  body: OrderWorkspacePersistBody,
  pdf: PdfVisibilitySettings,
  bannerInclude: ProvinBannerPdfInclude,
  savedAt = new Date().toISOString(),
  manualBanners: ProvinManualBanner[] = [],
  workspaceRevision?: number,
): string {
  const normalized = normalizeOrderWorkspacePersistBody(body);
  return JSON.stringify({
    sourceBlocks: normalized.sourceBlocks,
    iriss: normalized.iriss,
    apskatesPlāns: normalized.apskatesPlāns,
    tehniskoRiskuAnalize: normalized.tehniskoRiskuAnalize,
    cenasAtbilstiba: normalized.cenasAtbilstiba,
    previewConfirmed: normalized.previewConfirmed,
    pdfVisibility: pdf,
    pdfBannerInclude: bannerInclude,
    manualBanners: mergeProvinManualBanners(manualBanners),
    vehicleAiExtraction: normalized.vehicleAiExtraction,
    vehicleAiExtractionMeta: normalized.vehicleAiExtractionMeta,
    incidentPhotoGroups: normalized.incidentPhotoGroups,
    incidentPhotos: normalized.incidentPhotos,
    ...sourceBlockWipesSnapshotField(normalized.sourceBlockWipes),
    ...deletedPhotoIdsSnapshotField(normalized.deletedPhotoIds),
    ...clearedFieldsSnapshotField(normalized.clearedFields),
    ...technicalRiskMapSnapshotField(normalized.technicalRiskMap),
    ...odometerAnomalyOverridesSnapshotField(normalized.odometerAnomalyOverrides),
    ...contradictionFeedbackSnapshotField(normalized.contradictionFeedback),
    ...dealerMajorWorkOverridesSnapshotField(normalized.dealerMajorWorkOverrides),
    ...dealerSignalsSnapshotField(normalized.dealerSignals),
    savedAt,
    ...(typeof workspaceRevision === "number" && workspaceRevision > 0
      ? { workspaceRevision: Math.floor(workspaceRevision) }
      : {}),
  });
}

export function serializeOrderWorkspaceSnapshot(
  body: OrderWorkspacePersistBody,
  pdf: PdfVisibilitySettings,
  bannerInclude: ProvinBannerPdfInclude,
  savedAt = new Date().toISOString(),
  baseline?: OrderWorkspacePersistBody | null,
  manualBanners: ProvinManualBanner[] = [],
): string {
  const safe = coalesceOrderWorkspacePersistBody(body, baseline ?? null);
  return JSON.stringify({
    sourceBlocks: safe.sourceBlocks,
    iriss: safe.iriss,
    apskatesPlāns: safe.apskatesPlāns,
    tehniskoRiskuAnalize: safe.tehniskoRiskuAnalize,
    cenasAtbilstiba: safe.cenasAtbilstiba,
    previewConfirmed: safe.previewConfirmed,
    pdfVisibility: pdf,
    pdfBannerInclude: bannerInclude,
    manualBanners: mergeProvinManualBanners(manualBanners),
    vehicleAiExtraction: safe.vehicleAiExtraction,
    vehicleAiExtractionMeta: safe.vehicleAiExtractionMeta,
    incidentPhotoGroups: safe.incidentPhotoGroups,
    incidentPhotos: safe.incidentPhotos,
    ...sourceBlockWipesSnapshotField(safe.sourceBlockWipes),
    ...deletedPhotoIdsSnapshotField(safe.deletedPhotoIds),
    ...clearedFieldsSnapshotField(safe.clearedFields),
    ...technicalRiskMapSnapshotField(safe.technicalRiskMap),
    ...odometerAnomalyOverridesSnapshotField(safe.odometerAnomalyOverrides),
    ...contradictionFeedbackSnapshotField(safe.contradictionFeedback),
    ...dealerMajorWorkOverridesSnapshotField(safe.dealerMajorWorkOverrides),
    ...dealerSignalsSnapshotField(safe.dealerSignals),
    savedAt,
  });
}

/** Hidratācija — salipina visus avotus bloku pa blokam (neizmet AutoDNA, ja local ir tikai Citi avoti). */
export function mergeWorkspaceHydrationBodies(
  bodies: (OrderWorkspacePersistBody | null | undefined)[],
): OrderWorkspacePersistBody {
  const empty: OrderWorkspacePersistBody = {
    sourceBlocks: createDefaultSourceBlocks(),
    iriss: "",
    apskatesPlāns: "",
    tehniskoRiskuAnalize: "",
    cenasAtbilstiba: "",
    previewConfirmed: false,
    vehicleAiExtraction: null,
    vehicleAiExtractionMeta: null,
    incidentPhotoGroups: [],
    incidentPhotos: [],
  };
  let merged = empty;
  for (const b of bodies) {
    if (b) merged = coalesceOrderWorkspacePersistBody(merged, b);
  }
  return merged;
}

/** Jaunākais `savedAt` uzvar; bez laika zīmoga — `fillScore` un avota prioritāte. */
export function pickNewestWorkspaceHydration<T>(candidates: WorkspaceHydrationPick<T>[]): WorkspaceHydrationPick<T> | null {
  if (candidates.length === 0) return null;
  const rank: Record<WorkspaceHydrationSource, number> = { local: 3, backup: 2, server: 1 };
  const hasAnyTimestamp = candidates.some((c) => c.savedAtMs > 0);
  const sorted = [...candidates].sort((a, b) => {
    if (hasAnyTimestamp) {
      const aTs = a.savedAtMs > 0 ? a.savedAtMs : -1;
      const bTs = b.savedAtMs > 0 ? b.savedAtMs : -1;
      if (aTs !== bTs) return bTs - aTs;
    }
    const scoreA = a.fillScore ?? 0;
    const scoreB = b.fillScore ?? 0;
    if (scoreB !== scoreA) return scoreB - scoreA;
    return rank[b.source] - rank[a.source];
  });
  return sorted[0] ?? null;
}

/**
 * Ja `localStorage` ir jaunāks par izvēlēto avotu, vienmēr uzvar pārlūks —
 * servera vecāks / nepilnīgs JSON nedrīkst pārrakstīt lokālo.
 */
export function applyStrictLocalTimestampHydration<T>(
  picked: WorkspaceHydrationPick<T> | null,
  local: WorkspaceHydrationPick<T> | null,
): WorkspaceHydrationPick<T> | null {
  if (!picked || !local || picked.source === "local") return picked;
  if (local.savedAtMs > 0 && picked.savedAtMs > 0 && local.savedAtMs > picked.savedAtMs) {
    return local;
  }
  return picked;
}

/** Nepilnīgs `sourceBlocks` (< 4 atslēgas) ar augstu citu avotu score — aizdomīgs melnraksts. */
export function isSuspiciouslyIncompleteWorkspaceSnapshot(
  rawSourceBlocks: unknown,
  fillScore: number,
): boolean {
  const keyCount = countRawSourceBlockKeys(rawSourceBlocks);
  return keyCount > 0 && keyCount < 4 && fillScore <= 3;
}

/** Aizpildījuma heuristika hidratācijai — jaunāks `savedAt` ar tukšu serveri nedrīkst pārrakstīt bagātīgu localStorage. */
export function workspaceHydrationFillScore(body: OrderWorkspacePersistBody): number {
  let s = 0;
  if (body.iriss.trim()) s += 2;
  if (body.apskatesPlāns.trim()) s += 2;
  if (body.tehniskoRiskuAnalize.trim()) s += 2;
  if (body.cenasAtbilstiba.trim()) s += 2;
  if (body.previewConfirmed) s += 1;
  s += csddTrafficLevel(body.sourceBlocks.csdd) === "empty" ? 0 : 2;
  s += vendorAvotuTrafficLevel(body.sourceBlocks.autodna) === "empty" ? 0 : 1;
  s += vendorAvotuTrafficLevel(body.sourceBlocks.carvertical) === "empty" ? 0 : 1;
  s += carfaxTrafficLevel(body.sourceBlocks.carfax) === "empty" ? 0 : 1;
  s += autoRecordsTrafficLevel(body.sourceBlocks.auto_records) === "empty" ? 0 : 1;
  s += oneautoTrafficLevel(body.sourceBlocks.oneauto) === "empty" ? 0 : 1;
  s += ltabTrafficLevel(body.sourceBlocks.ltab) === "empty" ? 0 : 1;
  s += citiAvotiTrafficLevel(body.sourceBlocks.citi_avoti) === "empty" ? 0 : 1;
  s +=
    listingSectionTrafficLevel(body.sourceBlocks.tirgus, body.sourceBlocks.listing_analysis) === "empty" ? 0 : 1;
  const incidentCount = body.incidentPhotos?.length ?? 0;
  if (incidentCount > 0) s += Math.min(5, incidentCount);
  return s;
}

/** Vai lokālajā melnrakstā ir reāli dati (ne tikai tukši noklusējuma bloki). */
export function localWorkspaceHasSubstantiveContent(body: OrderWorkspacePersistBody): boolean {
  const hasText = (s: string, min = 8) => s.trim().length >= min;
  if (
    hasText(body.iriss) ||
    hasText(body.apskatesPlāns) ||
    hasText(body.tehniskoRiskuAnalize) ||
    hasText(body.cenasAtbilstiba)
  )
    return true;
  const b = mergeSourceBlocksWithDefaults(body.sourceBlocks);
  if (hasText(b.autodna?.comments ?? "") || hasText(b.carvertical?.comments ?? "")) return true;
  if (hasText(b.autodna?.mileagePasteRaw ?? "", 12) || hasText(b.carvertical?.mileagePasteRaw ?? "", 12)) {
    return true;
  }
  if (
    vendorAvotuTrafficLevel(b.autodna) !== "empty" ||
    vendorAvotuTrafficLevel(b.carvertical) !== "empty" ||
    carfaxTrafficLevel(b.carfax) !== "empty"
  ) {
    return true;
  }
  if (tirgusTrafficLevel(b.tirgus) !== "empty" || listingAnalysisTrafficLevel(b.listing_analysis) !== "empty") {
    return true;
  }
  if (csddTrafficLevel(b.csdd) !== "empty") return true;
  if (
    autoRecordsTrafficLevel(b.auto_records) !== "empty" ||
    oneautoTrafficLevel(b.oneauto) !== "empty" ||
    ltabTrafficLevel(b.ltab) !== "empty"
  ) {
    return true;
  }
  for (const section of b.citi_avoti.sections) {
    if (hasText(section.rawUnprocessedData ?? "", 12) || hasText(section.comments)) return true;
  }
  if ((body.incidentPhotos?.length ?? 0) > 0) return true;
  return false;
}

/** Hidratācijas izvēle: jaunākais `savedAt`; lokālais uzvar, ja jaunāks par izvēlēto. */
export function pickWorkspaceHydrationCandidate<T>(
  candidates: WorkspaceHydrationPick<T>[],
  local: WorkspaceHydrationPick<T> | null,
  rawSourceBlocksBySource?: Partial<Record<WorkspaceHydrationSource, unknown>>,
): WorkspaceHydrationPick<T> | null {
  const filtered = candidates.filter((c) => {
    const raw = rawSourceBlocksBySource?.[c.source];
    if (raw == null) return true;
    return !isSuspiciouslyIncompleteWorkspaceSnapshot(raw, c.fillScore ?? 0);
  });
  const pool = filtered.length > 0 ? filtered : candidates;
  let picked = pickNewestWorkspaceHydration(pool);
  picked = applyStrictLocalTimestampHydration(picked, local);
  return picked;
}

type HydratedWorkspaceShape = {
  sourceBlocks: WorkspaceSourceBlocks;
  iriss: string;
  apskatesPlāns: string;
  tehniskoRiskuAnalize: string;
  cenasAtbilstiba: string;
  previewConfirmed: boolean;
  vehicleAiExtraction: VehicleAIExtraction | null;
  vehicleAiExtractionMeta: VehicleAiExtractionMeta | null;
  incidentPhotoGroups?: IncidentPhotoGroup[];
  incidentPhotos?: IncidentPhotoMeta[];
  technicalRiskMap?: import("@/lib/admin-ai-technical-risk-map-types").TechnicalRiskMap;
  odometerAnomalyOverrides?: OdometerAnomalyOverride[];
  contradictionFeedback?: import("@/lib/contradiction-feedback").ContradictionFeedbackEntry[];
  dealerMajorWorkOverrides?: DealerMajorWorkOverride[];
  dealerSignals?: import("@/lib/dealer-signals-persist").DealerSignalsState;
};

function hydratedToPersistBody(h: HydratedWorkspaceShape): OrderWorkspacePersistBody {
  const incident = incidentPhotosFromUnknown(h.incidentPhotoGroups, h.incidentPhotos);
  return {
    sourceBlocks: h.sourceBlocks,
    iriss: h.iriss,
    apskatesPlāns: h.apskatesPlāns,
    tehniskoRiskuAnalize: h.tehniskoRiskuAnalize,
    cenasAtbilstiba: h.cenasAtbilstiba,
    previewConfirmed: Boolean(h.previewConfirmed),
    vehicleAiExtraction: h.vehicleAiExtraction ?? null,
    vehicleAiExtractionMeta: h.vehicleAiExtractionMeta ?? null,
    incidentPhotoGroups: incident.incidentPhotoGroups,
    incidentPhotos: incident.incidentPhotos,
    ...technicalRiskMapSnapshotField(h.technicalRiskMap),
    ...odometerAnomalyOverridesSnapshotField(h.odometerAnomalyOverrides),
    ...contradictionFeedbackSnapshotField(h.contradictionFeedback),
    ...dealerMajorWorkOverridesSnapshotField(h.dealerMajorWorkOverrides),
    ...dealerSignalsSnapshotField(h.dealerSignals),
  };
}

/**
 * Hidratācija: vienmēr salipina visus avotus (local, backup, server); meta avots — pēc satura,
 * ne tikai jaunākā servera `savedAt` (tukšs servera flush nedrīkst pārrakstīt pilnu localStorage).
 */
export function pickOrderWorkspaceHydrationServerFirst<T extends HydratedWorkspaceShape>(
  candidates: WorkspaceHydrationPick<T>[],
  local: WorkspaceHydrationPick<T> | null,
  rawSourceBlocksBySource?: Partial<Record<WorkspaceHydrationSource, unknown>>,
): WorkspaceHydrationPick<T> | null {
  const filtered = candidates.filter((c) => {
    const raw = rawSourceBlocksBySource?.[c.source];
    if (raw == null) return true;
    return !isSuspiciouslyIncompleteWorkspaceSnapshot(raw, c.fillScore ?? 0);
  });
  const pool = filtered.length > 0 ? filtered : candidates;

  const allPicks: WorkspaceHydrationPick<T>[] = [...pool];
  if (local && !allPicks.some((p) => p.source === "local")) {
    allPicks.push(local);
  }
  if (allPicks.length === 0) return null;

  const bodiesForMerge = allPicks
    .map((c) => ({
      body: hydratedToPersistBody(c.data),
      savedAtMs: c.savedAtMs,
    }))
    .sort((a, b) => {
      const scoreDelta = workspaceHydrationFillScore(a.body) - workspaceHydrationFillScore(b.body);
      if (scoreDelta !== 0) return scoreDelta;
      return a.savedAtMs - b.savedAtMs;
    });
  let merged = bodiesForMerge[0]?.body ?? {
    sourceBlocks: createDefaultSourceBlocks(),
    iriss: "",
    apskatesPlāns: "",
    tehniskoRiskuAnalize: "",
    cenasAtbilstiba: "",
    previewConfirmed: false,
    vehicleAiExtraction: null,
    vehicleAiExtractionMeta: null,
    incidentPhotoGroups: [],
    incidentPhotos: [],
  };
  for (let i = 1; i < bodiesForMerge.length; i++) {
    merged = coalesceOrderWorkspacePersistBody(bodiesForMerge[i]!.body, merged);
  }
  const mergedFillScore = workspaceHydrationFillScore(merged);

  const localPick = allPicks.find((p) => p.source === "local") ?? local ?? null;
  const serverPick = allPicks.find((p) => p.source === "server") ?? null;

  let metaPick = pickNewestWorkspaceHydration(allPicks) ?? allPicks[0]!;

  if (localPick) {
    const localBody = hydratedToPersistBody(localPick.data);
    const localScore = workspaceHydrationFillScore(localBody);
    const serverBody = serverPick ? hydratedToPersistBody(serverPick.data) : null;
    const serverScore = serverBody ? workspaceHydrationFillScore(serverBody) : 0;
    const localSubstantive = localWorkspaceHasSubstantiveContent(localBody);

    if (localSubstantive) {
      const localNewer = !serverPick || localPick.savedAtMs > serverPick.savedAtMs + 500;
      const localRicher = localScore > serverScore;
      if (localNewer || localRicher) {
        metaPick = localPick;
        if (serverPick && localNewer) {
          console.info("[workspace:hydrate] local_newer_merged", {
            localSavedAtMs: localPick.savedAtMs,
            serverSavedAtMs: serverPick.savedAtMs,
          });
        }
      } else if (serverPick && serverScore > localScore) {
        metaPick = serverPick;
      }
    } else if (serverPick && serverScore > localScore) {
      metaPick = serverPick;
    }
  } else if (serverPick) {
    metaPick = serverPick;
  }

  const mergedData = {
    ...metaPick.data,
    sourceBlocks: merged.sourceBlocks,
    iriss: merged.iriss,
    apskatesPlāns: merged.apskatesPlāns,
    tehniskoRiskuAnalize: merged.tehniskoRiskuAnalize,
    cenasAtbilstiba: merged.cenasAtbilstiba,
    previewConfirmed: merged.previewConfirmed,
    vehicleAiExtraction: merged.vehicleAiExtraction,
    vehicleAiExtractionMeta: merged.vehicleAiExtractionMeta,
    incidentPhotoGroups: merged.incidentPhotoGroups,
    incidentPhotos: merged.incidentPhotos,
    ...technicalRiskMapSnapshotField(merged.technicalRiskMap),
    ...odometerAnomalyOverridesSnapshotField(merged.odometerAnomalyOverrides),
    ...contradictionFeedbackSnapshotField(merged.contradictionFeedback),
    ...dealerMajorWorkOverridesSnapshotField(merged.dealerMajorWorkOverrides),
    ...dealerSignalsSnapshotField(merged.dealerSignals),
  } as T;

  const savedAtMs = Math.max(0, ...allPicks.map((p) => p.savedAtMs));

  return {
    source: metaPick.source,
    data: mergedData,
    savedAtMs,
    fillScore: mergedFillScore,
  };
}

/** Alias prasītajam nosaukumam dokumentācijā. */
export const deepMergeWorkspacePersistBody = coalesceOrderWorkspacePersistBody;

/** @deprecated Izmanto `pickOrderWorkspaceHydrationServerFirst`. */
export const pickOrderWorkspaceHydrationForLoad = pickOrderWorkspaceHydrationServerFirst;

/** Apvieno divus hidratētos ierakstus bloku pa blokam (drošs reload). */
export function mergeHydratedWorkspaceBodies(
  primary: OrderWorkspacePersistBody,
  secondary: OrderWorkspacePersistBody,
): OrderWorkspacePersistBody {
  return coalesceOrderWorkspacePersistBody(primary, secondary);
}
