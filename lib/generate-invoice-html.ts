import {
  B2B_TOPUP_INVOICE,
  B2B_TOPUP_INVOICE_PDF_BRAND,
  b2bTopupInvoiceProviderLine,
  b2bTopupInvoiceSellerExtraLines,
  getB2bTopupInvoicePvnNote,
} from "@/lib/b2b-topup-invoice";
import { getCompanyLegal, getCompanyPublicBrand, getCompanyVatNo } from "@/lib/company";
import { formatMoneyEur } from "@/lib/format-money";
import { provincLogoSvg } from "@/lib/client-report-pdf-layout-draft";
import { isUrgentAddonFulfillment } from "@/lib/urgent-addon-fulfillment";
import { escapeHtml as esc } from "@/lib/html-escape";
import { paidProductLabel } from "@/lib/admin-customer-identity";
import { invoiceBuyerLines, invoiceReplacesNoteLine, normalizeInvoiceBuyer } from "@/lib/invoice-buyer";

/** Dizains pēc Nila 16.12 apstiprinātā maketa (variants A): balts, Inter, plānas līnijas, zils tikai logo «VIN». */
export type InvoiceOrderPayload = {
  id: string;
  created: number;
  amountTotal: number;
  currency: string | null;
  customerEmail: string | null;
  customerDetailsEmail: string | null;
  vin: string | null;
  customerName?: string | null;
  customerPhone?: string | null;
  companyName?: string | null;
  companyReg?: string | null;
  companyAddress?: string | null;
  companyVat?: string | null;
  /** Admina piezīme: kuru iepriekšējo rēķinu šis aizstāj (rāda zem datuma). */
  replacesInvoiceNote?: string | null;
  /** Formāts PRV-YYYY-XXXX vai IRS-YYYY-XXXX (B2B top-up). */
  invoiceNumber: string;
  /** Stripe `metadata.checkout_line` (mini / premium / audit / dealer / business ...); nezināms = vispārīgs nosaukums. */
  checkoutLine?: string | null;
  /** Stripe `metadata.fulfillment`: «Steidzami» piemaksai pēc pasūtījuma rēķina rinda ir piemaksa, ne produkts. */
  fulfillment?: string | null;
  /** IRISS maka papildināšana: bez VIN, bez PVN rindām. */
  variant?: "b2b_topup";
  /**
   * Admina «Rēķini» sadaļas manuāls rēķins (vēl neapmaksāts): savs datums, termiņš, apraksts un
   * bankas rekvizīti; PDF tas pats PROVIN dizains kā klientiem pēc apmaksas (Nils 19.12).
   */
  manual?: ManualInvoiceExtras;
};

export type ManualInvoiceExtras = {
  dateText: string;
  paymentText: string;
  title: string;
  sub: string;
  sellerName: string;
  sellerReg: string;
  sellerAddress: string;
  bankLines: string[];
};

export function toInvoiceOrderPayload(
  order: {
    id: string;
    created: number;
    amountTotal: number | null;
    currency: string | null;
    customerEmail: string | null;
    customerDetailsEmail: string | null;
    vin: string | null;
    customerName?: string | null;
    phone?: string | null;
    customerDetailsPhone?: string | null;
    companyName?: string | null;
    companyReg?: string | null;
    companyAddress?: string | null;
    companyVat?: string | null;
    checkoutLine?: string | null;
    fulfillment?: string | null;
  },
  invoiceNumber: string,
  variant?: "b2b_topup",
): InvoiceOrderPayload {
  if (order.amountTotal == null) {
    throw new Error("Rēķinam nav summas (amountTotal).");
  }
  return {
    id: order.id,
    created: order.created,
    amountTotal: order.amountTotal,
    currency: order.currency,
    customerEmail: order.customerEmail,
    customerDetailsEmail: order.customerDetailsEmail,
    vin: order.vin,
    customerName: order.customerName ?? null,
    customerPhone: order.phone?.trim() || order.customerDetailsPhone?.trim() || null,
    companyName: order.companyName ?? null,
    companyReg: order.companyReg ?? null,
    companyAddress: order.companyAddress ?? null,
    companyVat: order.companyVat ?? null,
    checkoutLine: order.checkoutLine ?? null,
    ...(isUrgentAddonFulfillment(order.fulfillment) ? { fulfillment: order.fulfillment } : {}),
    invoiceNumber,
    ...(variant ? { variant } : {}),
  };
}

export function invoiceBuyerFromOrder(order: InvoiceOrderPayload) {
  return normalizeInvoiceBuyer({
    companyName: order.companyName,
    companyReg: order.companyReg,
    companyAddress: order.companyAddress,
    companyVat: order.companyVat,
    contactName: order.customerName,
    email: order.customerEmail ?? order.customerDetailsEmail,
    phone: order.customerPhone,
  });
}

/** Pakalpojuma apraksts rindā: VIN un klients (e-pasts). */
export function buildInvoiceServiceLineDescription(
  order: Pick<InvoiceOrderPayload, "customerEmail" | "customerDetailsEmail" | "vin">,
): string {
  const email = order.customerEmail ?? order.customerDetailsEmail ?? "-";
  const vin = order.vin?.trim() || "-";
  return `Pakalpojums: transportlīdzekļa VIN ${vin}; klients: ${email}`;
}

/** PVN 0%; noklusējuma juridiskā piezīme (var pārrakstīt ar env). */
export function getInvoicePvnFooterText(): string {
  const v = process.env.NEXT_PUBLIC_INVOICE_PVN_DISCLAIMER?.trim();
  if (v) return v;
  return (
    "Pakalpojuma sniedzējs ir fiziska persona, kas veic saimniecisko darbību un VID PVN maksātāju reģistrā reģistrēta " +
    "īpašā kārtībā (PVN likuma 139.² pants). Šim pakalpojumam pievienotās vērtības nodoklis netiek piemērots."
  );
}

const INVOICE_SERVICE_TITLE = "Transportlīdzekļa vēstures pārbaude";

/**
 * Klientam saprotams produkta nosaukums rēķina rindai (tie paši nosaukumi kā adminā/e-pastos).
 * `checkout_line = audit` ir arī noklusējums vecām sesijām bez lauka, tāpēc tur produktu nosaka pēc summas.
 * Nezināms produkts -> null (rēķinā tikai vispārīgais nosaukums).
 */
export function invoiceProductName(order: Pick<InvoiceOrderPayload, "checkoutLine" | "amountTotal">): string | null {
  const raw = order.checkoutLine?.trim().toLowerCase() || undefined;
  const label = paidProductLabel({
    checkoutLine: raw === "audit" ? undefined : raw,
    amountTotalCents: order.amountTotal,
  });
  switch (label) {
    case "PROVIN MINI":
      return "PROVIN MINI";
    case "PROVIN AUDITS":
      return "PROVIN AUDITS";
    case "PROVIN BUSINESS":
      return "PROVIN Business";
    case "PROVIN SELECT":
      return "PROVIN SELECT";
    case "Dīlera dati":
      return "Oficiālie dīlera dati";
    default:
      return null;
  }
}

/** Rindas nosaukums un apakšvirsraksts (VIN, klients) - maketā sadalīts divās rindās. */
export function buildInvoiceServiceLineParts(
  order: Pick<InvoiceOrderPayload, "customerEmail" | "customerDetailsEmail" | "vin" | "checkoutLine" | "amountTotal" | "fulfillment">,
): { title: string; sub: string } {
  const email = order.customerEmail ?? order.customerDetailsEmail ?? "-";
  const vin = order.vin?.trim() || "-";
  const addon = isUrgentAddonFulfillment(order.fulfillment);
  const product = addon ? (order.checkoutLine === "dealer" ? "Oficiālie dīlera dati" : "PROVIN AUDITS") : invoiceProductName(order);
  return {
    title: addon ? `Steidzama izpilde - ${product}` : product ? `${INVOICE_SERVICE_TITLE} - ${product}` : INVOICE_SERVICE_TITLE,
    sub: `VIN: ${vin}  ·  Klients: ${email}`,
  };
}

/** Maksājuma statusa teksts: vienkāršs teksts visiem rēķiniem (Nila lēmums 17.12). */
export function invoicePaymentStatusText(): string {
  return "Apmaksāts";
}

/** Sniedzēja PVN reģ. nr. rindas tikai uzņēmuma (juridiskas personas) rēķinā, ne B2B maka papildināšanā. */
export function invoiceSellerVatLine(order: InvoiceOrderPayload): string | null {
  if (order.variant === "b2b_topup") return null;
  return order.companyName?.trim() ? `PVN reģ. nr.: ${getCompanyVatNo()}` : null;
}

export function buildInvoiceHtml(order: InvoiceOrderPayload): string {
  const topup = order.variant === "b2b_topup";
  const legal = getCompanyLegal();
  const brand = topup ? B2B_TOPUP_INVOICE_PDF_BRAND : getCompanyPublicBrand();
  const line = topup ? { title: B2B_TOPUP_INVOICE.serviceLine, sub: "" } : buildInvoiceServiceLineParts(order);
  const pvnFooter = topup ? "" : getInvoicePvnFooterText();

  const money = formatMoneyEur(order.amountTotal, order.currency);
  const email = order.customerEmail ?? order.customerDetailsEmail ?? "-";
  const vin = order.vin?.trim() || "-";
  const buyerLines = invoiceBuyerLines(invoiceBuyerFromOrder(order));
  const invoiceNo = order.invoiceNumber;
  const replacesLine = invoiceReplacesNoteLine(order.replacesInvoiceNote);

  const dateFmt = new Intl.DateTimeFormat("lv-LV", {
    dateStyle: "long",
    timeStyle: "short",
    timeZone: "Europe/Riga",
  });
  const invoiceDate = dateFmt.format(new Date(order.created * 1000));

  const vatLine = invoiceSellerVatLine(order);
  const supplierLines = topup
    ? b2bTopupInvoiceSellerExtraLines()
    : ([
        brand,
        legal.legalName || "-",
        legal.regNo ? `Reģ. Nr.: ${legal.regNo}` : null,
        legal.legalAddress || null,
        vatLine,
      ].filter(Boolean) as string[]);

  const css = `
    :root{--inv-ink:#1d1d1f;--inv-muted:#6e6e73;--inv-line:#e5e5ea;}
    *{box-sizing:border-box;}
    body{
      margin:0;
      padding:48px 28px 40px;
      font-family:Inter,system-ui,-apple-system,sans-serif;
      font-size:12px;
      line-height:1.5;
      color:var(--inv-ink);
      background:#fff;
      -webkit-print-color-adjust:exact;
      print-color-adjust:exact;
    }
    p{margin:0;}
    .inv-wrap{max-width:720px;margin:0 auto;}
    .inv-hero{display:flex;align-items:flex-start;justify-content:space-between;gap:20px;}
    .inv-hero .pdf-v1-logo{width:190px;max-width:52vw;height:auto;display:block;}
    .inv-doc-title{margin:0;font-size:30px;font-weight:700;letter-spacing:-.02em;line-height:1;color:var(--inv-ink);}
    .inv-metabar{
      display:grid;
      grid-template-columns:1.1fr 1.4fr 1fr;
      gap:20px;
      margin-top:34px;
      padding:16px 0;
      border-top:1px solid var(--inv-ink);
      border-bottom:1px solid var(--inv-line);
    }
    .inv-lb{margin:0 0 6px;font-size:9px;font-weight:600;letter-spacing:.09em;text-transform:uppercase;color:var(--inv-muted);}
    .inv-meta-val{font-weight:500;}
    .inv-meta-val--no{font-weight:600;font-size:13px;}
    .inv-replaces{margin-top:10px;font-size:11px;color:var(--inv-muted);}
    .inv-grid{display:grid;grid-template-columns:1fr 1fr;gap:20px 40px;margin-top:30px;}
    @media (max-width:560px){.inv-grid,.inv-metabar{grid-template-columns:1fr;}}
    .inv-panel p,.inv-panel address{
      font-size:12px;
      font-style:normal;
      white-space:pre-wrap;
      word-break:break-word;
    }
    table.inv-table{width:100%;border-collapse:collapse;font-size:12px;margin-top:38px;}
    .inv-table th{
      padding:8px 0;
      text-align:left;
      font-size:9px;
      font-weight:600;
      letter-spacing:.08em;
      text-transform:uppercase;
      color:var(--inv-muted);
      border-bottom:1px solid var(--inv-ink);
    }
    .inv-table td{padding:14px 0;text-align:left;border-bottom:1px solid var(--inv-line);vertical-align:top;}
    .inv-table td.num,.inv-table th.num{text-align:right;font-variant-numeric:tabular-nums;}
    .inv-line-title{font-weight:600;font-size:13px;}
    .inv-line-sub{margin-top:3px;font-size:11px;color:var(--inv-muted);}
    .inv-vin{font-family:ui-monospace,Menlo,monospace;font-size:11px;}
    .inv-summary{margin:22px 0 0 auto;width:300px;max-width:100%;}
    .inv-summary-row{display:flex;justify-content:space-between;gap:16px;padding:8px 0;border-bottom:1px solid var(--inv-line);}
    .inv-summary-label{color:var(--inv-muted);}
    .inv-summary-val{font-variant-numeric:tabular-nums;font-weight:500;}
    .inv-grand{
      display:flex;
      justify-content:space-between;
      align-items:baseline;
      margin-top:10px;
      padding-top:12px;
      border-top:1px solid var(--inv-ink);
    }
    .inv-grand span{font-size:10px;font-weight:600;letter-spacing:.09em;text-transform:uppercase;color:var(--inv-muted);}
    .inv-grand b{font-size:26px;font-weight:800;letter-spacing:-.02em;font-variant-numeric:tabular-nums;}
    .inv-pvn-note{margin-top:12px;font-size:9px;line-height:1.55;color:var(--inv-muted);}
    .inv-foot{margin-top:48px;}
    .inv-foot-hair{height:1px;background:var(--inv-line);margin-bottom:12px;}
    .inv-foot-legal{font-size:8.5px;line-height:1.55;color:var(--inv-muted);max-width:640px;}
    .inv-foot-row{display:flex;justify-content:space-between;gap:16px;margin-top:10px;font-size:9.5px;color:var(--inv-muted);}
    @media print{body{padding:12mm 10mm;}}
  `;

  const supplierHtml = supplierLines.map((l) => `<p>${esc(l)}</p>`).join("");
  const contactLine = topup ? "" : "info@provin.lv  ·  +371 29 502 039  ·  provin.lv";

  return `<!DOCTYPE html>
<html lang="lv">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<title>Rēķins ${esc(invoiceNo)} - ${esc(brand)}</title>
<style>${css}</style>
</head>
<body>
<div class="inv-wrap">
  <header class="inv-hero">
    <div>${provincLogoSvg({ includeLvSuffix: !topup })}</div>
    <p class="inv-doc-title">Rēķins</p>
  </header>

  <div class="inv-metabar">
    <div><p class="inv-lb">Rēķina Nr.</p><p class="inv-meta-val inv-meta-val--no">${esc(invoiceNo)}</p></div>
    <div><p class="inv-lb">Datums</p><p class="inv-meta-val">${esc(invoiceDate)}</p></div>
    <div><p class="inv-lb">Maksājums</p><p class="inv-meta-val">${esc(invoicePaymentStatusText())}</p></div>
  </div>${replacesLine ? `\n  <p class="inv-replaces">${esc(replacesLine)}</p>` : ""}

  <div class="inv-grid">
    <section class="inv-panel" aria-labelledby="inv-seller">
      <h2 class="inv-lb" id="inv-seller">Pakalpojuma sniedzējs</h2>
      ${topup ? `<p>${esc(b2bTopupInvoiceProviderLine())}</p>` : ""}
      ${supplierHtml || `<p>-</p>`}
    </section>
    <section class="inv-panel" aria-labelledby="inv-buyer">
      <h2 class="inv-lb" id="inv-buyer">Klients</h2>
      ${
        buyerLines.length
          ? buyerLines.map((l) => `<p>${esc(l)}</p>`).join("")
          : `<p>${esc(email)}</p>`
      }
      ${
        topup
          ? ""
          : `<p style="margin-top:8px"><strong>Transportlīdzekļa VIN:</strong><br/><span class="inv-vin">${esc(vin)}</span></p>`
      }
    </section>
  </div>

  <table class="inv-table" role="table">
    <thead>
      <tr>
        <th>Apraksts</th>
        <th class="num" style="width:60px">Daudz.</th>
        <th class="num" style="width:90px">Cena</th>
        <th class="num" style="width:100px">Summa</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td><p class="inv-line-title">${esc(line.title)}</p>${line.sub ? `<p class="inv-line-sub">${esc(line.sub)}</p>` : ""}</td>
        <td class="num">1</td>
        <td class="num">${esc(money)}</td>
        <td class="num">${esc(money)}</td>
      </tr>
    </tbody>
  </table>

  <div class="inv-summary" role="region" aria-label="Kopsavilkums">
    <div class="inv-summary-row">
      <span class="inv-summary-label">Starpsumma</span>
      <span class="inv-summary-val">${esc(money)}</span>
    </div>
    ${
      topup
        ? ""
        : `<div class="inv-summary-row">
      <span class="inv-summary-label">PVN likme</span>
      <span class="inv-summary-val">0%</span>
    </div>`
    }
    <div class="inv-grand">
      <span>Kopā</span>
      <b>${esc(money)}</b>
    </div>
    ${topup ? `<p class="inv-pvn-note">${esc(getB2bTopupInvoicePvnNote())}</p>` : ""}
  </div>

  ${
    topup
      ? ""
      : `<footer class="inv-foot">
    <div class="inv-foot-hair"></div>
    <p class="inv-foot-legal">${esc(pvnFooter)}</p>
    <div class="inv-foot-row"><span>${esc(brand)}</span><span>${esc(contactLine)}</span></div>
  </footer>`
  }
</div>
</body>
</html>`;
}
