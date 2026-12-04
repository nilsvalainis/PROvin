import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

/** Kā maršruts tiek aizsargāts (augstākā noteiktā kategorija). */
export type UploadRouteAuth = "public" | "token" | "partner" | "admin";

export type UploadBodyKind =
  | "multipart"
  | "arrayBuffer"
  | "jsonBase64"
  | "blobClient"
  | "largeTextJson";

export type UploadRouteSignals = {
  kinds: UploadBodyKind[];
  readsMultipart: boolean;
  readsArrayBuffer: boolean;
  readsJson: boolean;
  readsText: boolean;
  handleUpload: boolean;
  usesClientFileName: boolean;
};

export type UploadRouteChecks = {
  sizeLimit: boolean;
  sizeBeforeRead: boolean;
  mimeAllowlist: boolean;
  magicBytes: boolean;
  fileCountLimit: boolean;
  nameSanitization: boolean;
  allowsSvgOrHtmlUpload: boolean;
};

export type UploadSecurityGap = {
  id: string;
  severity: "P1" | "P2";
  route: string;
  message: string;
};

export type UploadRouteReport = {
  route: string;
  relFile: string;
  auth: UploadRouteAuth;
  signals: UploadRouteSignals;
  checks: UploadRouteChecks;
  gaps: UploadSecurityGap[];
};

function stripTsComments(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|\n)\s*\/\/.*(?=\n|$)/g, "$1");
}

function walkRouteFiles(dir: string, base: string, out: string[]): void {
  for (const name of readdirSync(dir)) {
    const abs = path.join(dir, name);
    const st = statSync(abs);
    if (st.isDirectory()) walkRouteFiles(abs, base, out);
    else if (name === "route.ts") out.push(path.relative(base, abs).split(path.sep).join("/"));
  }
}

function routePathFromRel(relFile: string): string {
  const without = relFile.replace(/^app\/api\//, "").replace(/\/route\.ts$/, "");
  return without || "(root)";
}

function detectSignals(code: string): UploadRouteSignals | null {
  const readsMultipart = /\bformData\s*\(/.test(code);
  const readsArrayBuffer = /\barrayBuffer\s*\(/.test(code);
  const readsJson = /\breq\.json\s*\(/.test(code) || /\brequest\.json\s*\(/.test(code);
  const readsText = /\breq\.text\s*\(/.test(code);
  const handleUpload = /handleUpload\s*\(/.test(code);

  const multipartFile =
    readsMultipart &&
    /form\.get\(\s*["'](?:file|files|image|images|photo|photos)["']\)|getAll\(\s*["']files["']\)|instanceof File/.test(
      code,
    );

  const rawArrayBuffer =
    readsArrayBuffer && !multipartFile && /POST\s*\(/.test(code) && readsArrayBuffer;

  const jsonBase64 =
    readsJson &&
    /pdfBase64|chunkBase64/.test(code) &&
    /Buffer\.from|Uint8Array/.test(code);

  const largeTextJson =
    readsText && (/pdfBase64|MAX_BODY/.test(code) || (readsText && /JSON\.parse/.test(code) && /too_large/.test(code)));

  const blobClient = handleUpload;

  const kinds: UploadBodyKind[] = [];
  if (multipartFile) kinds.push("multipart");
  if (rawArrayBuffer) kinds.push("arrayBuffer");
  if (jsonBase64) kinds.push("jsonBase64");
  if (blobClient) kinds.push("blobClient");
  if (largeTextJson) kinds.push("largeTextJson");

  if (!kinds.length) return null;

  const usesClientFileName =
    /file\.name|fileName\s*=\s*file\.name|fileName\s*=\s*String\(form\.get/.test(code) &&
    !/makeSourceBlockPhotoId|makeListingPeekPhotoId|photoId\s*=/.test(code);

  return {
    kinds,
    readsMultipart,
    readsArrayBuffer,
    readsJson,
    readsText,
    handleUpload,
    usesClientFileName,
  };
}

function classifyAuth(route: string, code: string): UploadRouteAuth {
  if (
    /getAdminSession|requireIrissSectionApi|requireStaff|staff-auth|gate\.ok/.test(code) ||
    route.startsWith("admin/")
  ) {
    return "admin";
  }
  if (/resolveActiveB2bPartner|b2b-partner-auth/.test(code) || route.startsWith("partner/")) {
    return "partner";
  }
  if (
    /verifyIrissLogisticsUploadToken|verifyPdfInboxToken|verifyLtabRelayToken|verifyIrissAivarsApiToken|verifyCtrIngestToken|verifyTraficomRelayToken|CSDD_PDF_INBOX_TOKEN|CTR_INGEST_TOKEN|timingSafeEqual|constructEvent|verifyToken\(/.test(
      code,
    ) ||
    route.includes("relay-callback") ||
    route.includes("pdf-inbox") ||
    route.includes("ctr/ingest") ||
    route.startsWith("webhooks/")
  ) {
    return "token";
  }
  return "public";
}

function runChecks(code: string, signals: UploadRouteSignals): UploadRouteChecks {
  const sizeLimit =
    /content-length|MAX_BYTES|MAX_BODY|PDF_MAX|FILE_MAX|DIRECT_MAX|NOTIFY_REPORT_MAX|maximumSizeInBytes|CSDD_PDF_INBOX_MAX|COPILOT_IMAGE_MAX|ADMIN_PHOTO_UPLOAD_MAX|file\.size|blob\.size|text\.length\s*>|bytes\.byteLength|parseCtrDocumentChunk|parseCarfaxInboxChunk/i.test(
      code,
    );

  const sizeBeforeRead =
    /content-length[\s\S]{0,500}(formData|arrayBuffer)/i.test(code) ||
    (/MAX_BODY|text\.length\s*>/i.test(code) && signals.readsText) ||
    (/file\.size|blob\.size/i.test(code) && signals.readsArrayBuffer && signals.readsMultipart);

  const mimeAllowlist =
    /allowedContentTypes|isCopilotImageMimeType|isPdfFile|\.endsWith\(["']\.pdf|application\/pdf|jpegFromAdminPhotoUpload|invalid_file_type|not_pdf|file_type|contentType\s*===/i.test(
      code,
    );

  const magicBytes =
    /jpegFromAdminPhotoUpload|sniffImageKind|isHeicMagic|%PDF-|looksLike|parseCarfaxInboxChunk|parseCtrDocumentChunk|csddPdfIdentity|extractPdfTextDetailed|isLikelyCsddPdfText|detectVendorFromReport|ingestSourcePdfFile/i.test(
      code,
    );

  const fileCountLimit =
    /PDF_MAX_FILES|COPILOT_IMAGE_MAX_FILES|photo_limit|SOURCE_BLOCK_PHOTO_WORKSPACE_MAX|files\.length\s*>|getAll\(["']files["']\)[\s\S]{0,250}length/i.test(
      code,
    );

  const nameSanitization =
    !signals.usesClientFileName ||
    /sanitizeDropboxName|waybillDropboxFileName|csddPdfFileName|notifyPortfolioPathPrefix|pathname\.startsWith|fileName\.slice\(0/i.test(
      code,
    );

  const allowsSvgOrHtmlUpload =
    /allowedContentTypes[\s\S]{0,400}(text\/html|image\/svg\+xml)|["']text\/html["']|["']image\/svg\+xml["']/.test(code);

  return {
    sizeLimit,
    sizeBeforeRead,
    mimeAllowlist,
    magicBytes,
    fileCountLimit,
    nameSanitization,
    allowsSvgOrHtmlUpload,
  };
}

function gapId(route: string, code: string): string {
  return `${route}::${code}`;
}

function buildGaps(
  route: string,
  auth: UploadRouteAuth,
  signals: UploadRouteSignals,
  checks: UploadRouteChecks,
  code: string,
): UploadSecurityGap[] {
  const gaps: UploadSecurityGap[] = [];
  const push = (severity: "P1" | "P2", codeKey: string, message: string) => {
    gaps.push({ id: gapId(route, codeKey), severity, route, message });
  };

  const sensitive = auth === "public" || auth === "token";

  if (!checks.sizeLimit) {
    push(
      sensitive ? "P1" : "P2",
      "no-size-limit",
      sensitive
        ? "Nav skaidra izmēra robeža pirms vai pēc ielasīšanas atmiņā"
        : "Nav dokumentēta izmēra robeža maršrutā",
    );
  }

  if (
    sensitive &&
    !checks.sizeBeforeRead &&
    (signals.kinds.includes("jsonBase64") || signals.kinds.includes("arrayBuffer"))
  ) {
    push("P1", "no-size-before-read", "Liels ķermenis var tikt nolasīts pirms izmēra pārbaudes");
  }

  if (signals.kinds.includes("arrayBuffer") && auth === "admin" && !checks.sizeBeforeRead && /camera-ocr/.test(route)) {
    push("P2", "no-size-before-read", "arrayBuffer pirms izmēra pārbaudes");
  }

  if (checks.allowsSvgOrHtmlUpload) {
    push(sensitive ? "P1" : "P2", "svg-html-upload", "Blob MIME sarakstā ir SVG vai HTML");
  }

  if (signals.kinds.includes("multipart") && !checks.mimeAllowlist && !checks.magicBytes) {
    push(auth === "admin" || auth === "partner" ? "P2" : "P1", "weak-mime-guard", "Multipart bez MIME saraksta un maģijas baitiem");
  }

  const extensionOnlyPdf =
    signals.kinds.includes("multipart") &&
    /\.endsWith\(["']\.pdf["']\)/.test(code) &&
    !checks.magicBytes;
  if (extensionOnlyPdf) {
    push("P2", "mime-without-magic", "Tikai .pdf paplašinājums bez PDF parakstes pārbaudes maršrutā");
  }

  if (signals.usesClientFileName && !checks.nameSanitization) {
    push("P2", "no-filename-sanitize", "Klienta file.name nonāk krātuvē bez maršruta sanitizeDropboxName");
  }

  if (/getAll\(\s*["']files["']\)|getAll\(\s*["']images["']\)|files\.map\s*\(/.test(code) && !checks.fileCountLimit) {
    push("P2", "no-multi-file-limit", "Vairāku failu augšupielāde bez skaita limita");
  }

  if (signals.kinds.includes("jsonBase64") && !checks.magicBytes) {
    const libValidates = /parseCtrDocumentChunk|parseCarfaxInboxChunk|CSDD_PDF_INBOX_MAX|bytes\.byteLength/i.test(code);
    if (!libValidates) {
      push(sensitive ? "P1" : "P2", "json-base64-weak", "Base64 JSON bez satura validācijas maršrutā");
    }
  }

  if (signals.kinds.includes("jsonBase64") && sensitive && !checks.sizeBeforeRead && !checks.sizeLimit) {
    if (!gaps.some((g) => g.id === gapId(route, "no-size-limit"))) {
      push("P1", "no-size-limit", "Base64 JSON bez izmēra griesta");
    }
  }

  if (signals.kinds.includes("blobClient") && !/maximumSizeInBytes|allowedContentTypes/.test(code)) {
    push("P2", "blob-client-limits-delegated", "handleUpload limiti nav redzami šajā route.ts (var būt callback citur)");
  }

  return gaps;
}

export function analyzeUploadRouteSource(relFile: string, src: string): UploadRouteReport | null {
  const code = stripTsComments(src);
  const signals = detectSignals(code);
  if (!signals) return null;
  const route = routePathFromRel(relFile);
  const auth = classifyAuth(route, code);
  const checks = runChecks(code, signals);
  const gaps = buildGaps(route, auth, signals, checks, code);
  return { route, relFile, auth, signals, checks, gaps };
}

export function scanUploadRoutes(repoRoot = process.cwd()): UploadRouteReport[] {
  const apiDir = path.join(repoRoot, "app", "api");
  const relFiles: string[] = [];
  walkRouteFiles(apiDir, repoRoot, relFiles);
  const reports: UploadRouteReport[] = [];
  for (const rel of relFiles.sort()) {
    const src = readFileSync(path.join(repoRoot, rel), "utf8");
    const report = analyzeUploadRouteSource(rel, src);
    if (report) reports.push(report);
  }
  return reports;
}

export function flattenUploadSecurityGaps(reports: UploadRouteReport[]): UploadSecurityGap[] {
  const byId = new Map<string, UploadSecurityGap>();
  for (const r of reports) {
    for (const g of r.gaps) byId.set(g.id, g);
  }
  return [...byId.values()].sort((a, b) => a.id.localeCompare(b.id));
}

/** Zināmo trūkumu reģistrs. Ja audits atrod jaunu ID, CI krīt. */
export const KNOWN_UPLOAD_SECURITY_DEBT: readonly string[] = [
  "admin/copilot/vendor-pdf::mime-without-magic",
  "admin/copilot/vendor-pdf::no-filename-sanitize",
  "admin/copilot::no-filename-sanitize",
  "admin/iriss-autoparks-v2/iegade/[id]/faili::no-filename-sanitize",
  "admin/iriss-autoparks-v2/serviss/[id]/skenet::weak-mime-guard",
  "admin/iriss-logistics/autoparks/[id]/files::no-multi-file-limit",
  "admin/iriss-logistics/orders/[id]/documents::no-filename-sanitize",
  "admin/iriss-logistics/orders/[id]/documents::weak-mime-guard",
  "admin/iriss-pavadzimes/upload::mime-without-magic",
  "admin/iriss-pavadzimes/upload::no-filename-sanitize",
  "admin/kfzgutachten/parse::mime-without-magic",
  "admin/kfzgutachten/parse::no-filename-sanitize",
  "admin/order-dropbox-upload::no-filename-sanitize",
  "admin/partner-client-report::mime-without-magic",
  "admin/prepare-draft::no-filename-sanitize",
  "admin/report-pdf/upload::svg-html-upload",
  "admin/reports/ai-extract::no-filename-sanitize",
  "admin/reports/parse-pdf::no-filename-sanitize",
  "admin/vin-scan/camera-ocr::no-size-before-read",
  "ecsdd/pdf-inbox::no-size-before-read",
  "iriss/aivars/waybill-requests/[id]/result::json-base64-weak",
  "iriss/aivars/waybill-requests/[id]/result::no-size-before-read",
  "iriss/aivars/waybill-requests/[id]/result::no-size-limit",
  "iriss/logistics/cars::no-filename-sanitize",
  "iriss/logistics/cars::weak-mime-guard",
  "iriss/logistics/documents::no-filename-sanitize",
  "iriss/logistics/documents::weak-mime-guard",
];

export const KNOWN_UPLOAD_SECURITY_DEBT_COUNT = KNOWN_UPLOAD_SECURITY_DEBT.length;