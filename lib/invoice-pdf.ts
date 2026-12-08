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
  buildInvoiceServiceLineDescription,
  getInvoicePvnFooterText,
  invoiceBuyerFromOrder,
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

const ACCENT_PROVIN = rgb(0 / 255, 97 / 255, 210 / 255);
const WORDMARK_BLACK = rgb(0, 0, 0);
const INK = rgb(29 / 255, 29 / 255, 31 / 255);
const MUTED = rgb(110 / 255, 110 / 255, 115 / 255);
const LINE = rgb(0.91, 0.91, 0.93);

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

/** B2B: PROVIN vārdzīme bez .LV (PRO melns, VIN zils). */
function drawProvinWordmark(ctx: Ctx, size: number, includeLvSuffix: boolean) {
  ensureSpace(ctx, lineHeight(size));
  const parts: Array<[string, ReturnType<typeof rgb>]> = [
    ["PRO", WORDMARK_BLACK],
    ["VIN", ACCENT_PROVIN],
    ...(includeLvSuffix ? [[".LV", WORDMARK_BLACK] as [string, ReturnType<typeof rgb>]] : []),
  ];
  let x = ctx.margin;
  for (const [text, color] of parts) {
    ctx.page.drawText(text, { x, y: ctx.y, size, font: ctx.fontBold, color });
    x += ctx.fontBold.widthOfTextAtSize(text, size);
  }
  ctx.y -= lineHeight(size);
}

export async function buildInvoicePdfBytes(order: InvoiceOrderPayload): Promise<Uint8Array> {
  const topup = order.variant === "b2b_topup";
  const legal = getCompanyLegal();
  const brand = getCompanyPublicBrand();
  const lineDesc = topup ? B2B_TOPUP_INVOICE.serviceLine : buildInvoiceServiceLineDescription(order);
  const pvnFooter = topup ? getB2bTopupInvoicePvnNote() : getInvoicePvnFooterText();
  const money = formatMoneyEur(order.amountTotal, order.currency);
  const vin = order.vin?.trim() || "-";
  const buyerLines = invoiceBuyerLines(invoiceBuyerFromOrder(order));
  const invoiceNo = order.invoiceNumber;
  const accent = ACCENT_PROVIN;

  const dateFmt = new Intl.DateTimeFormat("lv-LV", {
    dateStyle: "long",
    timeStyle: "short",
    timeZone: "Europe/Riga",
  });
  const invoiceDate = dateFmt.format(new Date(order.created * 1000));

  const pdfDoc = await PDFDocument.create();
  pdfDoc.registerFontkit(fontkit);
  const { reg, bold } = await loadInterFontBytes();
  const font = await pdfDoc.embedFont(reg, { subset: true });
  const fontBold = await pdfDoc.embedFont(bold, { subset: true });

  const pageW = 595;
  const pageH = 842;
  const margin = 48;
  const contentW = pageW - margin * 2;

  const ctx: Ctx = {
    pdfDoc,
    page: pdfDoc.addPage([pageW, pageH]),
    margin,
    contentW,
    pageW,
    pageH,
    font,
    fontBold,
    y: pageH - margin,
  };

  drawTextLine(ctx, "RĒĶINS", 11, { font: fontBold, color: MUTED });
  ctx.y -= 2;
  if (topup) {
    ctx.y -= 10;
    drawProvinWordmark(ctx, 22, false);
  } else drawTextLine(ctx, brand, 20, { font: fontBold, color: accent });
  ctx.y -= 8;
  drawTextLine(ctx, `Rēķina Nr.: ${invoiceNo}`, 10);
  drawTextLine(ctx, `Datums: ${invoiceDate}`, 10);
  const replacesLine = invoiceReplacesNoteLine(order.replacesInvoiceNote);
  if (replacesLine) drawParagraph(ctx, replacesLine, 10);
  ctx.y -= 10;

  ctx.page.drawLine({
    start: { x: margin, y: ctx.y },
    end: { x: pageW - margin, y: ctx.y },
    thickness: 2,
    color: accent,
  });
  ctx.y -= 24;

  drawTextLine(ctx, "Pakalpojuma sniedzējs", 9, { font: fontBold, color: MUTED });
  if (topup) {
    drawParagraph(ctx, b2bTopupInvoiceProviderLine(), 10);
    for (const line of b2bTopupInvoiceSellerExtraLines()) {
      drawParagraph(ctx, line, 10);
    }
  } else {
    drawParagraph(ctx, brand, 10);
    if (legal.legalName) drawParagraph(ctx, legal.legalName, 10);
    if (legal.regNo) drawParagraph(ctx, `Reģ. Nr.: ${legal.regNo}`, 10);
    if (legal.legalAddress) drawParagraph(ctx, legal.legalAddress, 10);
  }
  ctx.y -= 8;

  drawTextLine(ctx, "Klients", 9, { font: fontBold, color: MUTED });
  if (buyerLines.length) {
    for (const line of buyerLines) {
      drawParagraph(ctx, line, 10);
    }
  } else {
    drawParagraph(ctx, "-", 10);
  }
  if (!topup) drawParagraph(ctx, `Transportlīdzekļa VIN: ${vin}`, 10);
  ctx.y -= 12;

  drawTextLine(ctx, "Preces / pakalpojumi", 9, { font: fontBold, color: MUTED });
  const descMaxW = contentW * 0.5;
  const descLines = wrapText(lineDesc, font, 10, descMaxW);
  const lh10 = lineHeight(10);
  const rowBodyH = Math.max(28, descLines.length * lh10 + 18);
  const rowTotalH = rowBodyH + 22;
  ensureSpace(ctx, rowTotalH + 80);
  const tableTop = ctx.y;
  ctx.page.drawRectangle({
    x: margin,
    y: tableTop - rowTotalH,
    width: contentW,
    height: rowTotalH,
    color: rgb(0.98, 0.98, 0.99),
    borderColor: LINE,
    borderWidth: 1,
  });
  const hPad = 10;
  const tBase = tableTop - 17;
  ctx.page.drawText("Apraksts", { x: margin + hPad, y: tBase, size: 9, font: fontBold, color: MUTED });
  ctx.page.drawText("Daudz.", {
    x: margin + contentW * 0.55,
    y: tBase,
    size: 9,
    font: fontBold,
    color: MUTED,
  });
  ctx.page.drawText("Summa", {
    x: margin + contentW * 0.78,
    y: tBase,
    size: 9,
    font: fontBold,
    color: MUTED,
  });

  const bodyTopY = tableTop - 42;
  let lineY = bodyTopY;
  for (const ln of descLines) {
    ctx.page.drawText(ln, { x: margin + hPad, y: lineY, size: 10, font, color: INK });
    lineY -= lh10;
  }
  const qtyY = bodyTopY;
  ctx.page.drawText("1", {
    x: margin + contentW * 0.55,
    y: qtyY,
    size: 10,
    font,
    color: INK,
  });
  ctx.page.drawText(money, {
    x: margin + contentW * 0.78,
    y: qtyY,
    size: 10,
    font,
    color: INK,
  });

  ctx.y = tableTop - rowTotalH - 8;

  const boxH = topup ? 86 : 112;
  const boxW = contentW * 0.52;
  const boxLeft = margin + contentW * 0.48;
  ensureSpace(ctx, boxH + 40);
  const sumTop = ctx.y;
  ctx.page.drawRectangle({
    x: boxLeft,
    y: sumTop - boxH,
    width: boxW,
    height: boxH,
    borderColor: LINE,
    borderWidth: 1,
    color: rgb(1, 1, 1),
  });
  const pad = 16;
  let sy = sumTop - 22;
  ctx.page.drawText("Starpsumma", { x: boxLeft + pad, y: sy, size: 11, font, color: MUTED });
  ctx.page.drawText(money, {
    x: boxLeft + boxW - pad - font.widthOfTextAtSize(money, 11),
    y: sy,
    size: 11,
    font,
    color: INK,
  });
  if (!topup) {
    sy -= 26;
    ctx.page.drawText("PVN likme", { x: boxLeft + pad, y: sy, size: 10, font, color: MUTED });
    const pvnLab = "0%";
    ctx.page.drawText(pvnLab, {
      x: boxLeft + boxW - pad - font.widthOfTextAtSize(pvnLab, 10),
      y: sy,
      size: 10,
      font,
      color: INK,
    });
  }
  sy -= 30;
  ctx.page.drawText("Kopā", { x: boxLeft + pad, y: sy, size: 14, font: fontBold, color: INK });
  ctx.page.drawText(money, {
    x: boxLeft + boxW - pad - fontBold.widthOfTextAtSize(money, 14),
    y: sy,
    size: 14,
    font: fontBold,
    color: accent,
  });
  ctx.y = sumTop - boxH - 18;

  if (pvnFooter) drawParagraph(ctx, pvnFooter, 8, MUTED);

  return pdfDoc.save();
}
