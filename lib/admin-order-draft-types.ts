import type { OrderAdminNote } from "@/lib/order-admin-note";
/**
 * Admin pasūtījuma melnraksts (kopīgi tipi — klients + serveris).
 * Portfeļa binārie faili paliek IndexedDB; serverī — tikai JSON (lauki + darba zona).
 */

export type OrderDraftOrderEdits = {
  vin?: string;
  /** Klienta ievadītā LV numurzīme (ja VIN atrisināts atsevišķi). */
  licensePlate?: string;
  listingUrl?: string;
  customerName?: string;
  customerEmail?: string;
  /** Salīdzināšanai (`normalizeCustomerEmail`); nav obligāts — vecie melnraksti. */
  customerEmailKey?: string;
  customerPhone?: string;
  contactMethod?: string;
  notes?: string;
  /** Admin piezīmes — melnrakstā; PDF zem negadījumu tabulas. */
  internalComment?: string;
  /** Nobraukuma vēstures komentārs — melnrakstā; PDF zem nobraukuma grafika. */
  mileageComment?: string;
  /** Avotu salīdzinājums — tikai admin; nav PDF (bloga / mārketinga materiāls). */
  sourcesComparisonComment?: string;
  /** Admina izvēlēta klienta valoda (lv/en/ru/de); tukšs = automātiski (Nils 27.11). */
  clientLangOverride?: string;
  /**
   * Iekšēja admina piezīme (galvenes čips + saraksta punkts). TIKAI adminā - nekad PDF, e-pastos, AI vai klienta saitēs.
   * PATCH: `null` = dzēst.
   */
  adminNote?: OrderAdminNote | null;
  /**
   * Rēķina pircēja pārraksts pēc fakta (uzņēmums, nevis privātpersona). Rēķina numurs nemainās.
   * PATCH: `null` = dzēst pārrakstu.
   */
  invoiceBuyer?: {
    companyName: string;
    companyReg?: string | null;
    companyAddress?: string | null;
    replacesInvoiceNote?: string | null;
  } | null;
};

/** Tīrs JSON — `sourceBlocks` validē serverī ar `hydrateWorkspaceFromStorage`. */
export type OrderDraftWorkspaceBody = {
  sourceBlocks: unknown;
  iriss: string;
  apskatesPlāns: string;
  tehniskoRiskuAnalize: string;
  cenasAtbilstiba: string;
  previewConfirmed: boolean;
  pdfVisibility?: import("@/lib/pdf-visibility").PdfVisibilitySettings;
  pdfBannerInclude?: import("@/lib/provin-alert-banners").ProvinBannerPdfInclude;
  /** Manuāli pievienoti PDF / admin augšējās joslas brīdinājumi. */
  manualBanners?: import("@/lib/provin-alert-banners").ProvinManualBanner[];
  vehicleAiExtraction?: import("@/lib/vehicle-ai-extraction-types").VehicleAIExtraction | null;
  vehicleAiExtractionMeta?: import("@/lib/vehicle-ai-extraction-types").VehicleAiExtractionMeta | null;
  /** Negadījumu kopsavilkuma fotogrāfijas (PDF zem apraksta). */
  incidentPhotoGroups?: import("@/lib/incident-photo-types").IncidentPhotoGroup[];
  incidentPhotos?: import("@/lib/incident-photo-types").IncidentPhotoMeta[];
  /** Operatora apzināta avotu notīrīšana — PATCH coalesce nedrīkst atjaunot šos blokus. */
  sourceBlockWipes?: import("@/lib/admin-source-blocks").SourceBlockKey[];
  /** K1: dzēsto bilžu id (kapakmeņi). */
  deletedPhotoIds?: string[];
  /** K2: apzināti iztukšoti lauki (lauks → ms). */
  clearedFields?: Record<string, number>;
  /** Tehnisko risku v2 JSON karte (operatoram; nav PDF). */
  technicalRiskMap?: import("@/lib/admin-ai-technical-risk-map-types").TechnicalRiskMap;
  /** Operatora odometra karodziņu apstiprinājums / atcelšana. Nav vecos pasūtījumos. */
  odometerAnomalyOverrides?: import("@/lib/odometer-anomaly-classify").OdometerAnomalyOverride[];
  contradictionFeedback?: import("@/lib/contradiction-feedback").ContradictionFeedbackEntry[];
  /** Operatora Lielie darbi labojumi. Nav vecos pasūtījumos; servisa rindas nemaina. */
  dealerMajorWorkOverrides?: import("@/lib/dealer-major-works-override-persist").DealerMajorWorkOverride[];
  dealerSignals?: import("@/lib/dealer-signals-persist").DealerSignalsState;
};

export type OrderDraftState = {
  orderEdits: OrderDraftOrderEdits;
  workspace: OrderDraftWorkspaceBody | null;
  updatedAt: string;
  /** Kad pēdējo reizi saglabāta darba zona (atsevišķi no `updatedAt`, kas mainās arī pie `orderEdits`). */
  workspaceSavedAt?: string;
  /** Monotonic workspace revision — optimistic concurrency. */
  workspaceRevision?: number;
  /** Post-write integrity fingerprint. */
  workspaceChecksum?: string;
  /** Relatīva saite uz saglabātu PDF rēķinu (pēc pirmās ģenerēšanas), piem. `/api/admin/invoice/cs_…/pdf` */
  invoicePdfUrl?: string;
  invoicePdfGeneratedAt?: string;
  /** Piem. PRV-2026-0001 */
  invoiceNumber?: string;
  /** 48 h termiņa „Izpildīts” — ISO laiks; `null`/nav = nav atzīmēts. Persistē ar melnrakstu (Blob). */
  auditCompletedAt?: string | null;
  /** Kad admin nosūtījis atskaiti klientam un PDF saglabāts partnera arhīvam. */
  clientReportReadyAt?: string;
  clientReportFilename?: string;
  /** Automātiskā ielase pēc apmaksas (CSDD, DK/EE/SE, sludinājuma vēsture). */
  autoIngest?: import("@/lib/admin-auto-ingest").AutoIngestStatus;
  /** Bezmaksas VIN SCAN pēc pasūtījuma izveides (Stripe / manuāls). */
  vinScan?: import("@/lib/order-vin-scan").OrderVinScanRecord;
  /** CSDD mēģinājums pārvērst numurzīmi par VIN pēc pasūtījuma. */
  vinPlateResolution?: import("@/lib/order-vin-plate-resolution").OrderVinPlateResolution;
};

export function orderDraftHasOrderEdits(e: OrderDraftOrderEdits | undefined): boolean {
  if (!e || typeof e !== "object") return false;
  return Object.keys(e).length > 0;
}

export type OrderDraftRevisionMeta = {
  revisionId: string;
  updatedAt: string;
  savedAt: string;
  reason: string;
};
