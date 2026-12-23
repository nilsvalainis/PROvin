import "server-only";

import fs from "node:fs/promises";
import path from "node:path";

import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import {
  B2B_TOPUP_INVOICE,
  b2bTopupInvoiceProviderLine,
  b2bTopupInvoiceSellerExtraLines,
  getB2bTopupInvoicePvnNote,
} from "@/lib/b2b-topup-invoice";
import { getCompanyLegal, getCompanyPublicBrand } from "@/lib/company";
import {
  buildInvoiceServiceLineParts,
  getInvoicePvnFooterText,
  invoiceBuyerFromOrder,
  invoicePaymentStatusText,
  invoiceSellerVatLine,
  type InvoiceOrderPayload,
} from "@/lib/generate-invoice-html";
import { invoiceBuyerLines, invoiceReplacesNoteLine } from "@/lib/invoice-buyer";
import { formatMoneyEur } from "@/lib/format-money";

/**
 * Inter 4.1 statiskie TTF (extras/ttf no oficiālā Inter izlaiduma, OFL) - pilns latīņu diapazons,
 * nevis WOFF2 apakškopa; ar @pdf-lib/fontkit + subset mazāks PDF nekā pilna embed.
 * Standarta Helvetica pdf-lib nevar kodēt latviešu diakritiku (WinAnsi).
 */
const INTER_REG_PATH = path.join(process.cwd(), "public", "fonts", "invoice-inter", "Inter-Regular.ttf");
const INTER_BOLD_PATH = path.join(process.cwd(), "public", "fonts", "invoice-inter", "Inter-Bold.ttf");

let interFontBytesCache: Promise<{ reg: Uint8Array; bold: Uint8Array }> | null = null;

async function loadInterFontBytes(): Promise<{ reg: Uint8Array; bold: Uint8Array }> {
  if (!interFontBytesCache) {
    interFontBytesCache = (async () => {
      const [regBuf, boldBuf] = await Promise.all([fs.readFile(INTER_REG_PATH), fs.readFile(INTER_BOLD_PATH)]);
      return {
        reg: new Uint8Array(regBuf),
        bold: new Uint8Array(boldBuf),
      };
    })();
  }
  return interFontBytesCache;
}

function wrapText(text: string, font: PDFFont, fontSize: number, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (font.widthOfTextAtSize(test, fontSize) <= maxWidth) {
      line = test;
    } else {
      if (line) lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines.length ? lines : [""];
}

function lineHeight(size: number): number {
  return Math.round(size * 1.38);
}

/** Maketa A palete: zils tikai logo «VIN»; viss pārējais melns/pelēks, nekādu citu krāsu. */
const ACCENT_PROVIN = rgb(0 / 255, 97 / 255, 210 / 255);
const WORDMARK_BLACK = rgb(0, 0, 0);
const INK = rgb(29 / 255, 29 / 255, 31 / 255);
const MUTED = rgb(110 / 255, 110 / 255, 115 / 255);
const LINE = rgb(229 / 255, 229 / 255, 234 / 255);

type Ctx = {
  pdfDoc: PDFDocument;
  page: PDFPage;
  margin: number;
  contentW: number;
  pageW: number;
  pageH: number;
  font: PDFFont;
  fontBold: PDFFont;
  y: number;
};

function ensureSpace(ctx: Ctx, need: number): void {
  if (ctx.y - need < ctx.margin + 36) {
    ctx.page = ctx.pdfDoc.addPage([ctx.pageW, ctx.pageH]);
    ctx.y = ctx.pageH - ctx.margin;
  }
}

function drawTextLine(ctx: Ctx, text: string, size: number, opts?: { font?: PDFFont; color?: ReturnType<typeof rgb> }) {
  const f = opts?.font ?? ctx.font;
  const c = opts?.color ?? INK;
  ensureSpace(ctx, lineHeight(size));
  ctx.page.drawText(text, { x: ctx.margin, y: ctx.y, size, font: f, color: c });
  ctx.y -= lineHeight(size);
}

function drawParagraph(ctx: Ctx, text: string, size: number, color = INK, f?: PDFFont) {
  const font = f ?? ctx.font;
  for (const ln of wrapText(text, font, size, ctx.contentW)) {
    drawTextLine(ctx, ln, size, { font, color });
  }
}

/** PROVIN vārdzīme (PRO melns, VIN zils, .LV melns); B2B bez .LV. */
function drawProvinWordmarkAt(ctx: Ctx, x0: number, y: number, size: number, includeLvSuffix: boolean) {
  const parts: Array<[string, ReturnType<typeof rgb>]> = [
    ["PRO", WORDMARK_BLACK],
    ["VIN", ACCENT_PROVIN],
    ...(includeLvSuffix ? [[".LV", WORDMARK_BLACK] as [string, ReturnType<typeof rgb>]] : []),
  ];
  let x = x0;
  for (const [text, color] of parts) {
    ctx.page.drawText(text, { x, y, size, font: ctx.fontBold, color });
    x += ctx.fontBold.widthOfTextAtSize(text, size);
  }
}

function drawLabel(ctx: Ctx, text: string, x: number, y: number) {
  ctx.page.drawText(text.toUpperCase(), { x, y, size: 6.8, font: ctx.fontBold, color: MUTED });
}

function drawRight(ctx: Ctx, text: string, rightX: number, y: number, size: number, f: PDFFont, color = INK) {
  ctx.page.drawText(text, { x: rightX - f.widthOfTextAtSize(text, size), y, size, font: f, color });
}

function hline(ctx: Ctx, x1: number, x2: number, y: number, color: ReturnType<typeof rgb>, thickness = 0.75) {
  ctx.page.drawLine({ start: { x: x1, y }, end: { x: x2, y }, thickness, color });
}

const INVOICE_PDF_TITLE_PREFIX = "Rēķins ";

/** Rēķina numurs no PDF metadatiem; `null` - vecs PDF bez tā (vai nenolasāms). */
export async function readInvoicePdfNumber(bytes: Uint8Array): Promise<string | null> {
  try {
    const title = (await PDFDocument.load(bytes, { updateMetadata: false })).getTitle() ?? "";
    return title.startsWith(INVOICE_PDF_TITLE_PREFIX) ? title.slice(INVOICE_PDF_TITLE_PREFIX.length) : null;
  } catch {
    return null;
  }
}

export async function buildInvoicePdfBytes(order: InvoiceOrderPayload): Promise<Uint8Array> {
  const topup = order.variant === "b2b_topup";
  const legal = getCompanyLegal();
  const brand = getCompanyPublicBrand();
  const manual = order.manual;
  const line = topup
    ? { title: B2B_TOPUP_INVOICE.serviceLine, sub: "" }
    : manual
      ? { title: manual.title, sub: manual.sub }
      : buildInvoiceServiceLineParts(order);
  const pvnFooter = topup ? getB2bTopupInvoicePvnNote() : getInvoicePvnFooterText();
  const money = formatMoneyEur(order.amountTotal, order.currency);
  const vin = order.vin?.trim() || "-";
  const buyerLines = invoiceBuyerLines(invoiceBuyerFromOrder(order));
  const invoiceNo = order.invoiceNumber;

  const dateFmt = new Intl.DateTimeFormat("lv-LV", {
    dateStyle: "long",
    timeStyle: "short",
    timeZone: "Europe/Riga",
  });
  const invoiceDate = manual ? manual.dateText : dateFmt.format(new Date(order.created * 1000));

  const pdfDoc = await PDFDocument.create();
  pdfDoc.registerFontkit(fontkit);
  pdfDoc.setTitle(`${INVOICE_PDF_TITLE_PREFIX}${order.invoiceNumber}`);
  const { reg, bold } = await loadInterFontBytes();
  const font = await pdfDoc.embedFont(reg, { subset: true });
  const fontBold = await pdfDoc.embedFont(bold, { subset: true });

  const pageW = 595;
  const pageH = 842;
  const margin = 42;
  const contentW = pageW - margin * 2;
  const right = pageW - margin;

  const ctx: Ctx = {
    pdfDoc,
    page: pdfDoc.addPage([pageW, pageH]),
    margin,
    contentW,
    pageW,
    pageH,
    font,
    fontBold,
    y: pageH - 50,
  };

  /* Galvene: logo kreisajā pusē, «Rēķins» labajā. */
  drawProvinWordmarkAt(ctx, margin, ctx.y - 20, 24, !topup);
  drawRight(ctx, "Rēķins", right, ctx.y - 20, 23, fontBold);
  ctx.y -= 52;

  /* Meta josla: Nr., datums, maksājums. */
  hline(ctx, margin, right, ctx.y, INK);
  const colX = [margin, margin + contentW * 0.27, margin + contentW * 0.65];
  drawLabel(ctx, "Rēķina Nr.", colX[0], ctx.y - 17);
  ctx.page.drawText(invoiceNo, { x: colX[0], y: ctx.y - 31, size: 10, font: fontBold, color: INK });
  drawLabel(ctx, "Datums", colX[1], ctx.y - 17);
  ctx.page.drawText(invoiceDate, { x: colX[1], y: ctx.y - 31, size: 9.5, font, color: INK });
  drawLabel(ctx, "Maksājums", colX[2], ctx.y - 17);
  ctx.page.drawText(manual ? manual.paymentText : invoicePaymentStatusText(), { x: colX[2], y: ctx.y - 31, size: 9.5, font, color: INK });
  ctx.y -= 44;
  hline(ctx, margin, right, ctx.y, LINE);
  ctx.y -= 4;

  const replacesLine = invoiceReplacesNoteLine(order.replacesInvoiceNote);
  if (replacesLine) {
    ctx.y -= 10;
    drawParagraph(ctx, replacesLine, 8.5, MUTED);
  }
  ctx.y -= 24;

  /* Sniedzējs un klients divās kolonnās. */
  const sellerLines: string[] = topup
    ? [b2bTopupInvoiceProviderLine(), ...b2bTopupInvoiceSellerExtraLines()]
    : ([
        brand,
        (manual ? manual.sellerName : legal.legalName) || null,
        manual ? (manual.sellerReg ? `Reģ. Nr.: ${manual.sellerReg}` : null) : legal.regNo ? `Reģ. Nr.: ${legal.regNo}` : null,
        (manual ? manual.sellerAddress : legal.legalAddress) || null,
        invoiceSellerVatLine(order),
      ].filter(Boolean) as string[]);
  const clientLines: string[] = buyerLines.length ? [...buyerLines] : ["-"];
  if (!topup && !manual) clientLines.push(`Transportlīdzekļa VIN: ${vin}`);
  const colW = contentW / 2 - 20;
  const clientX = margin + contentW / 2 + 20;
  const wrapped = (lines: string[]) => lines.flatMap((l) => wrapText(l, font, 9.5, colW));
  const sellerW = wrapped(sellerLines);
  const clientW = wrapped(clientLines);
  const lh = lineHeight(9.5);
  drawLabel(ctx, "Pakalpojuma sniedzējs", margin, ctx.y);
  drawLabel(ctx, "Klients", clientX, ctx.y);
  const blockTop = ctx.y - 14;
  sellerW.forEach((l, k) => ctx.page.drawText(l, { x: margin, y: blockTop - k * lh, size: 9.5, font, color: INK }));
  clientW.forEach((l, k) => ctx.page.drawText(l, { x: clientX, y: blockTop - k * lh, size: 9.5, font, color: INK }));
  ctx.y = blockTop - Math.max(sellerW.length, clientW.length) * lh - 26;

  /* Tabula: virsraksti ar melnu līniju zem, rinda ar plānu līniju. */
  const cQty = right - 190;
  const cPrice = right - 105;
  const descMaxW = cQty - margin - 10;
  ensureSpace(ctx, 200);
  const titleLines = wrapText(line.title, fontBold, 10, descMaxW);
  const subLines = line.sub ? wrapText(line.sub, font, 8.5, descMaxW) : [];
  ctx.page.drawText("APRAKSTS", { x: margin, y: ctx.y, size: 6.8, font: fontBold, color: MUTED });
  drawRight(ctx, "DAUDZ.", cQty + 30, ctx.y, 6.8, fontBold, MUTED);
  drawRight(ctx, "CENA", cPrice + 40, ctx.y, 6.8, fontBold, MUTED);
  drawRight(ctx, "SUMMA", right, ctx.y, 6.8, fontBold, MUTED);
  ctx.y -= 8;
  hline(ctx, margin, right, ctx.y, INK);
  let ry = ctx.y - 20;
  const rowTop = ry;
  for (const t of titleLines) {
    ctx.page.drawText(t, { x: margin, y: ry, size: 10, font: fontBold, color: INK });
    ry -= lineHeight(10);
  }
  for (const t of subLines) {
    ctx.page.drawText(t, { x: margin, y: ry, size: 8.5, font, color: MUTED });
    ry -= lineHeight(8.5);
  }
  drawRight(ctx, "1", cQty + 30, rowTop, 10, font);
  drawRight(ctx, money, cPrice + 40, rowTop, 10, font);
  drawRight(ctx, money, right, rowTop, 10, font);
  ctx.y = ry - 6;
  hline(ctx, margin, right, ctx.y, LINE);

  /* Kopsavilkums: tikai tipogrāfija, bez laukumiem. */
  const sumW = 225;
  const sumL = right - sumW;
  ctx.y -= 24;
  ctx.page.drawText("Starpsumma", { x: sumL, y: ctx.y, size: 9.5, font, color: MUTED });
  drawRight(ctx, money, right, ctx.y, 9.5, font);
  ctx.y -= 9;
  hline(ctx, sumL, right, ctx.y, LINE);
  if (!topup) {
    ctx.y -= 16;
    ctx.page.drawText("PVN likme", { x: sumL, y: ctx.y, size: 9.5, font, color: MUTED });
    drawRight(ctx, "0%", right, ctx.y, 9.5, font);
    ctx.y -= 9;
    hline(ctx, sumL, right, ctx.y, LINE);
  }
  ctx.y -= 18;
  hline(ctx, sumL, right, ctx.y + 6, INK);
  ctx.y -= 12;
  ctx.page.drawText("Kopā".toUpperCase(), { x: sumL, y: ctx.y, size: 7.5, font: fontBold, color: MUTED });
  drawRight(ctx, money, right, ctx.y - 1, 20, fontBold);
  ctx.y -= 28;

  /* Manuālam rēķinam: apmaksas rekvizīti (tā pati tipogrāfija kā sniedzējam/klientam). */
  if (manual && manual.bankLines.length) {
    ctx.y -= 6;
    drawLabel(ctx, "Apmaksas rekvizīti", margin, ctx.y);
    let by = ctx.y - 14;
    for (const l of manual.bankLines.flatMap((x) => wrapText(x, font, 9.5, contentW))) {
      ctx.page.drawText(l, { x: margin, y: by, size: 9.5, font, color: INK });
      by -= lineHeight(9.5);
    }
    ctx.y = by - 10;
  }

  /* Kājene: juridiskā piezīme un kontakti. */
  ensureSpace(ctx, 80);
  if (topup) {
    ctx.y -= 6;
    drawParagraph(ctx, pvnFooter, 8, MUTED);
  } else {
    const footText = manual ? `${pvnFooter} Rēķins sagatavots elektroniski un ir derīgs bez paraksta.` : pvnFooter;
    const footLines = wrapText(footText, font, 7.5, contentW);
    const footH = footLines.length * lineHeight(7.5) + 34;
    const footTop = Math.min(ctx.y - 16, margin + footH);
    let fy = footTop;
    hline(ctx, margin, right, fy + 10, LINE);
    for (const l of footLines) {
      ctx.page.drawText(l, { x: margin, y: fy - 4, size: 7.5, font, color: MUTED });
      fy -= lineHeight(7.5);
    }
    fy -= 8;
    ctx.page.drawText(brand, { x: margin, y: fy, size: 8, font, color: MUTED });
    drawRight(ctx, "info@provin.lv  ·  +371 29 502 039  ·  provin.lv", right, fy, 8, font, MUTED);
  }

  return pdfDoc.save();
}
