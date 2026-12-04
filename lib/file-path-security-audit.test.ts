/**
 * Failu ceļu un nosaukumu drošības audits (vitest, bez produkcijas labojumiem).
 * Jauni P1/P2 trūkumi: reģistrēt FILE_PATH_SECURITY_KNOWN_DEBT un atjaunināt KNOWN_DEBT_COUNT.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi, beforeEach } from "vitest";

import { isAllowedSourcePdfBlobUrl, isSafeAdminOrderId } from "@/lib/admin-source-pdf-blob-constants";
import { isSafeStripeCheckoutSessionId, notifyPortfolioPathPrefix } from "@/lib/admin-notify-blob-constants";
import { contentDispositionHeader } from "@/lib/content-disposition";
import {
  clientReportPdfBlobPath,
  isSafeClientReportArchiveBlobPath,
  safeClientReportPdfFilename,
} from "@/lib/client-report-link";
import {
  isInsideDropboxFolder,
  joinDropboxPath,
  sanitizeDropboxName,
} from "@/lib/iriss-autoparks-dropbox-path";
import { isDirectChildOfDropboxFolder, normalizeDropboxPath } from "@/lib/iriss-pavadzimes-dropbox-path";
import { isReportPdfPathname, reportPdfPathPrefix, safeReportPdfFilename } from "@/lib/report-pdf-constants";
import { sanitizeAttachmentFilename } from "@/lib/email/notify-attachments-parse";

/** Fiksēts reģistrs (it.todo); ja atklāj jaunu trūkumu, pievieno šeit un palielini KNOWN_DEBT_COUNT. */
const FILE_PATH_SECURITY_KNOWN_DEBT = [
  {
    priority: "P1",
    id: "dropbox-is-inside-dotdot",
    summary:
      "isInsideDropboxFolder uztic prefix salīdzinājumam bez .. normalizācijas - /STOCK/../cits/ fails šķiet «iekš STOCK»",
  },
  {
    priority: "P1",
    id: "source-pdf-blob-url-substring",
    summary:
      "isAllowedSourcePdfBlobUrl: pathname.includes(needle) bez ceļa saknes - /cits/admin-source-pdf/{sessionId}/file.pdf apiet domāto mapu",
  },
  {
    priority: "P1",
    id: "notify-portfolio-blob-url-substring",
    summary:
      "fetchNotifyBlobAttachmentsForEmail: path.includes(session needle) bez segmentu normalizācijas (līdzīgi avotu PDF)",
  },
  {
    priority: "P2",
    id: "join-dropbox-path-slash",
    summary: "joinDropboxPath neaizsargā pret / un .. mapes nosaukuma daļā, ja izsaucējs nesanitizē",
  },
  {
    priority: "P2",
    id: "content-disposition-lv-routes",
    summary:
      "Daži admin PDF API (piem. carvertical/pdf) Content-Disposition bez filename*=UTF-8 latviešu nosaukumiem",
  },
  {
    priority: "P2",
    id: "blob-pathname-predictable-session",
    summary: "clientReportPdfBlobPath(provin/, cs_*) ir determinēts pēc sessionId - noguļamība, ja ID noplūst",
  },
  {
    priority: "P2",
    id: "sanitize-attachment-windows-reserved",
    summary: "sanitizeAttachmentFilename neatpazīst Windows rezervētos nosaukumus (CON, PRN, AUX, NUL, COM1, LPT1)",
  },
  {
    priority: "P2",
    id: "admin-iriss-logistics-doc-disposition",
    summary: "iriss-logistics/documents GET: tikai vāja title sanitizācija, nav RFC 5987 filename*",
  },
  {
    priority: "P2",
    id: "sanitize-dropbox-name-dotdot",
    summary: "sanitizeDropboxName aizstāj / ar atstarpi, bet atstāj blakus .. tekstā (ne normalizē ceļu)",
  },
  {
    priority: "P2",
    id: "safe-client-report-filename-dotdot",
    summary: "safeClientReportPdfFilename: .. paliek kā _.._ ceļā noņemtajā fragmentā",
  },
] as const;

/** Jāatbilst FILE_PATH_SECURITY_KNOWN_DEBT garumam - jauns it.todo bez šī skaita lauž CI. */
const KNOWN_DEBT_COUNT = 10;

for (const debt of FILE_PATH_SECURITY_KNOWN_DEBT) {
  it.todo(`[${debt.priority}] ${debt.id}: ${debt.summary}`);
}

describe("known-debt reģistrs", () => {
  it("zināmo trūkumu skaits", () => {
    expect(FILE_PATH_SECURITY_KNOWN_DEBT.length).toBe(KNOWN_DEBT_COUNT);
    expect(FILE_PATH_SECURITY_KNOWN_DEBT.map((d) => d.id)).toHaveLength(KNOWN_DEBT_COUNT);
  });
});

const MALICIOUS_PATH_INPUTS = [
  "../secret",
  "..\\secret",
  "%2e%2e/secret",
  "/abs/olute",
  "foo/../../../bar",
  "a\u0000b",
  "CON.pdf",
  "PRN",
  ".\u0000.",
] as const;

const LATVIAN_SAMPLE = "Jānis Čēsis ģērbtuve šūpoļi žāvētājs.pdf";

function walkRoutes(rootDir: string): string[] {
  return fs.readdirSync(rootDir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(rootDir, entry.name);
    if (entry.isDirectory()) return walkRoutes(full);
    return entry.name === "route.ts" ? [full] : [];
  });
}

function relFromRepo(abs: string): string {
  return abs.slice(process.cwd().length + 1).replace(/\\/g, "/");
}

describe("statiska inventarizācija: servera kodu ar ceļiem / nosaukumiem", () => {
  const apiRoutes = walkRoutes(path.join(process.cwd(), "app/api"));

  it("atrasta API route.ts koda bāze", () => {
    expect(apiRoutes.length).toBeGreaterThan(80);
  });

  it("Content-Disposition ar mainīgo interpolāciju (inventārs)", () => {
    const hits = apiRoutes
      .filter((f) => /Content-Disposition/.test(fs.readFileSync(f, "utf8")))
      .map(relFromRepo)
      .sort();
    expect(hits).toEqual(
      [
        "app/api/admin/ad-attribution/export/route.ts",
        "app/api/admin/auction-archive-offer/route.ts",
        "app/api/admin/dealer-check/server-pdf/route.ts",
        "app/api/admin/invoice/[sessionId]/pdf/route.ts",
        "app/api/admin/iriss-autoparks-v2/iegade/[id]/faili/[fileId]/route.ts",
        "app/api/admin/iriss-autoparks-v2/serviss/[id]/faili/[fileId]/route.ts",
        "app/api/admin/iriss-logistics/autoparks/[id]/bundle/route.ts",
        "app/api/admin/iriss-logistics/autoparks/files/[fileId]/route.ts",
        "app/api/admin/iriss-logistics/documents/[id]/route.ts",
        "app/api/admin/iriss-pasutijumi/[id]/dzintarzeme-tame/route.ts",
        "app/api/admin/iriss-pasutijumi/[id]/offer/[offerId]/print/route.ts",
        "app/api/admin/iriss-pasutijumi/[id]/print/route.ts",
        "app/api/admin/iriss-pasutijumi/export/route.ts",
        "app/api/admin/iriss-pavadzimes/[id]/pdf/route.ts",
        "app/api/admin/iriss/waybill-requests/[id]/pdf/route.ts",
        "app/api/admin/orders/export/route.ts",
        "app/api/admin/pkd-commission-invoice/pdf/route.ts",
        "app/api/admin/report-pdf/route.ts",
        "app/api/admin/iriss-pasutijumi/[id]/generated-document/[docId]/route.ts",
        "app/api/atskaite/[token]/route.ts",
        "app/api/b2b-demo/orders/[id]/offer/[offerId]/pdf/route.ts",
        "app/api/b2b-demo/orders/[id]/pdf/route.ts",
        "app/api/invoice/download/route.ts",
        "app/api/partner/invoice/[sessionId]/route.ts",
        "app/api/partner/report/[sessionId]/route.ts",
      ].sort(),
    );
  });

  it("Dropbox / Vercel Blob / fs ceļu atslēgvārdi lib/ un app/api (nav tukšs)", () => {
    const needles = ["dropbox", "pathname", "readFile", "writeFile", "path.join", "joinDropboxPath", "sanitizeDropbox"];
    const libAndApi = ["lib", "app/api"].flatMap((d) => {
      const root = path.join(process.cwd(), d);
      const out: string[] = [];
      const walk = (dir: string) => {
        for (const name of fs.readdirSync(dir)) {
          if (name === "node_modules" || name.startsWith(".")) continue;
          const p = path.join(dir, name);
          if (fs.statSync(p).isDirectory()) walk(p);
          else if (/\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name)) out.push(p);
        }
      };
      walk(root);
      return out;
    });
    const matched = libAndApi.filter((f) => {
      const s = fs.readFileSync(f, "utf8").toLowerCase();
      return needles.some((n) => s.includes(n.toLowerCase()));
    });
    expect(matched.length).toBeGreaterThan(40);
  });
});

describe("tīrās funkcijas: path traversal un Dropbox", () => {
  it.each(MALICIOUS_PATH_INPUTS)("sanitizeDropboxName: nav null baitu, max garums: %s", (raw) => {
    const out = sanitizeDropboxName(raw);
    expect(out).not.toContain("\u0000");
    expect(out).not.toMatch(/[\\/:*?"<>|]/);
    expect(out.length).toBeLessThanOrEqual(120);
  });

  it("sanitizeDropboxName: .. fragmenti paliek (known debt sanitize-dropbox-name-dotdot)", () => {
    expect(sanitizeDropboxName("../secret")).toBe(".. secret");
    expect(sanitizeDropboxName("foo/../../../bar")).toBe("foo .. .. .. bar");
  });

  it("joinDropboxPath šobrīd salīdzina.. (known debt join-dropbox-path-slash)", () => {
    const joined = joinDropboxPath("/STOCK/Auto", "../../Cits/ZZ999-9.pdf");
    expect(joined).toBe("/STOCK/Auto/../../Cits/ZZ999-9.pdf");
  });

  it("isInsideDropboxFolder: .. segments (known debt dropbox-is-inside-dotdot)", () => {
    expect(isInsideDropboxFolder("/STOCK/../Other/secret.pdf", "/STOCK")).toBe(true);
    expect(isInsideDropboxFolder("/STOCK/Auto/ok.pdf", "/STOCK")).toBe(true);
    expect(isInsideDropboxFolder("/Other/secret.pdf", "/STOCK")).toBe(false);
  });

  it("pavadzīmju mape: tikai tiešie bērni, ne ../", () => {
    const folder = "/Pavadzīmes_IRISS";
    expect(isDirectChildOfDropboxFolder("/Pavadzīmes_IRISS/P02890.pdf", folder)).toBe(true);
    expect(isDirectChildOfDropboxFolder("/Pavadzīmes_IRISS/../Other/P02890.pdf", folder)).toBe(false);
    expect(normalizeDropboxPath("/Pavadzīmes_IRISS/")).toBe("/Pavadzīmes_IRISS");
  });

  it("pasūtījuma Dropbox mapes nosaukums: sanitize noņem slīpsvītras, .. paliek tekstā", () => {
    const evil = `RO8544_${"../AUDITS"}`;
    expect(sanitizeDropboxName(evil)).toBe("RO8544_.. AUDITS");
  });
});

describe("Vercel Blob pathname un URL", () => {
  const SID = "cs_test_abc12345";

  it("report PDF pathname noraida .. un citu session mapi", () => {
    const prefix = reportPdfPathPrefix(SID);
    expect(isReportPdfPathname(SID, `${prefix}1700-test.pdf`, ".pdf")).toBe(true);
    expect(isReportPdfPathname(SID, `${prefix}../other.pdf`, ".pdf")).toBe(false);
    expect(isReportPdfPathname(SID, `${reportPdfPathPrefix("cs_other_zzzzz9")}x.pdf`, ".pdf")).toBe(false);
  });

  it("source PDF Blob URL: derīgs tiešais ceļš", () => {
    const url = `https://abc.public.blob.vercel-storage.com/admin-source-pdf/${SID}/report.pdf`;
    expect(isAllowedSourcePdfBlobUrl(SID, url)).toBe(true);
  });

  it("source PDF Blob URL: needle kā apakšvirkne (known debt source-pdf-blob-url-substring)", () => {
    const url = `https://abc.public.blob.vercel-storage.com/extra/admin-source-pdf/${SID}/x.pdf`;
    expect(isAllowedSourcePdfBlobUrl(SID, url)).toBe(true);
  });

  it("isSafeAdminOrderId / notify portfolio: noraida ../", () => {
    expect(isSafeAdminOrderId("../../etc")).toBe(false);
    expect(isSafeStripeCheckoutSessionId("../etc")).toBe(false);
    expect(notifyPortfolioPathPrefix("manual_order_99_abc")).toBe("admin-notify-portfolio/manual_order_99_abc");
  });

  it("klienta atskaites Blob: sessionId mapē un arhīvs bez ..", () => {
    expect(clientReportPdfBlobPath("provin/", SID)).toBe(`provin/client-reports/${SID}.pdf`);
    const ok = `provin/client-reports/${SID}/v2-PROVIN_AUDITS_ZZ999ZZZZZZZZZZZZZ.pdf`;
    expect(isSafeClientReportArchiveBlobPath(ok, "provin/", SID)).toBe(true);
    expect(isSafeClientReportArchiveBlobPath(`provin/client-reports/${SID}/../${SID}/v1-x.pdf`, "provin/", SID)).toBe(
      false,
    );
  });

  it("clientReportPdfBlobPath determinisms (known debt blob-pathname-predictable-session)", () => {
    expect(clientReportPdfBlobPath("provin/", "cs_demo_zz9999")).toBe("provin/client-reports/cs_demo_zz9999.pdf");
  });
});

describe("Content-Disposition un e-pasta pielikumu nosaukumi", () => {
  it("contentDispositionHeader: latviešu burti un bez CRLF header injection", () => {
    const h = contentDispositionHeader(LATVIAN_SAMPLE, "attachment", "pavadzime.pdf");
    expect(() => new Headers({ "Content-Disposition": h })).not.toThrow();
    expect(h).not.toMatch(/[\r\n]/);
    expect(h).toContain("filename*=UTF-8''");
    expect(decodeURIComponent(h.split("UTF-8''")[1]!)).toBe(LATVIAN_SAMPLE);
    const inj = 'evil"\r\nX-Injected: 1.pdf';
    const h2 = contentDispositionHeader(inj, "inline", "x.pdf");
    expect(h2).not.toMatch(/\r|\n/);
    expect(() => new Headers({ "Content-Disposition": h2 })).not.toThrow();
  });

  it("safeClientReportPdfFilename un safeReportPdfFilename: pēdiņas un slīpsvītras", () => {
    expect(safeClientReportPdfFilename('..\\..\\x.pdf')).toBe(".._.._x.pdf");
    expect(safeClientReportPdfFilename('a"\r\nb.pdf')).not.toMatch(/["\r\n]/);
    expect(safeReportPdfFilename('%.%2e/%2f')).not.toMatch(/[/\\]/);
  });

  it("sanitizeAttachmentFilename: noņem ceļus un backslash", () => {
    for (const raw of MALICIOUS_PATH_INPUTS) {
      const name = sanitizeAttachmentFilename(raw, "pielikums.pdf");
      expect(name).not.toMatch(/[/\\]/);
      expect(name).not.toContain("..");
    }
    expect(sanitizeAttachmentFilename(`C:\\Users\\x\\${LATVIAN_SAMPLE}`, "x.pdf")).not.toMatch(/[/\\]/);
  });

  it("sanitizeAttachmentFilename: Windows rezervētie (known debt)", () => {
    expect(sanitizeAttachmentFilename("CON.pdf", "x.pdf")).toBe("CON.pdf");
    expect(sanitizeAttachmentFilename("LPT1.pdf", "x.pdf")).toBe("LPT1.pdf");
  });
});

const blobFetchState = vi.hoisted(() => ({
  pathname: "admin-notify-portfolio/cs_good_12345678/ok.pdf",
  body: new Uint8Array([37, 80, 68, 70]),
}));

vi.mock("server-only", () => ({}));

vi.mock("@vercel/blob", () => ({
  get: vi.fn(async () => ({
    statusCode: 200,
    stream: new ReadableStream({
      start(controller) {
        controller.enqueue(blobFetchState.body);
        controller.close();
      },
    }),
    blob: { pathname: blobFetchState.pathname, contentType: "application/pdf" },
  })),
  del: vi.fn(),
}));

describe("fetchNotifyBlobAttachmentsForEmail (mock)", () => {
  beforeEach(() => {
    blobFetchState.pathname = "admin-notify-portfolio/cs_good_12345678/ok.pdf";
  });

  it("noraida session id ar traversal", async () => {
    const { fetchNotifyBlobAttachmentsForEmail } = await import("@/lib/email/notify-blob-attachments-fetch");
    await expect(
      fetchNotifyBlobAttachmentsForEmail(
        "../evil",
        [{ url: "https://x.public.blob.vercel-storage.com/admin-notify-portfolio/cs_good/ok.pdf" }],
        "tok",
      ),
    ).rejects.toThrow(/invalid_session/);
  });

  it("noraida Blob URL ārpus session mapes", async () => {
    const { fetchNotifyBlobAttachmentsForEmail } = await import("@/lib/email/notify-blob-attachments-fetch");
    await expect(
      fetchNotifyBlobAttachmentsForEmail(
        "cs_good_12345678",
        [{ url: "https://x.public.blob.vercel-storage.com/admin-notify-portfolio/cs_other_99999999/ok.pdf" }],
        "tok",
      ),
    ).rejects.toThrow(/blob_path_session_mismatch/);
  });

  it("apstiprina derīgu session mapes failu", async () => {
    const sid = "cs_good_12345678";
    blobFetchState.pathname = `${notifyPortfolioPathPrefix(sid)}/ok.pdf`;
    const { fetchNotifyBlobAttachmentsForEmail } = await import("@/lib/email/notify-blob-attachments-fetch");
    const out = await fetchNotifyBlobAttachmentsForEmail(
      sid,
      [{ url: `https://x.public.blob.vercel-storage.com/${blobFetchState.pathname}` }],
      "tok",
    );
    expect(out).toHaveLength(1);
    expect(out[0]!.filename).toMatch(/\.pdf$/i);
  });

  it("portfolio path ar prefiksu mapē (known debt notify-portfolio-blob-url-substring)", async () => {
    const sid = "cs_good_12345678";
    const needle = `/${notifyPortfolioPathPrefix(sid)}/`;
    const poisoned = `/zz/${notifyPortfolioPathPrefix(sid)}/ok.pdf`;
    expect(poisoned.includes(needle)).toBe(true);
    blobFetchState.pathname = poisoned.replace(/^\//, "");
    const { fetchNotifyBlobAttachmentsForEmail } = await import("@/lib/email/notify-blob-attachments-fetch");
    const out = await fetchNotifyBlobAttachmentsForEmail(
      sid,
      [{ url: `https://x.public.blob.vercel-storage.com${poisoned}` }],
      "tok",
    );
    expect(out).toHaveLength(1);
  });
});