import { formatDateTime, formatINR, formatShortDate } from "@/lib/utils";
import type { Invoice } from "@/types/inventory";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function buildInvoiceQrPayload(invoice: Invoice): string {
  return JSON.stringify({
    inv: invoice.invoiceNumber,
    date: invoice.issuedAt.slice(0, 10),
    total: invoice.grandTotal,
    items: invoice.totalUnits,
    pay: invoice.paymentMethod,
  });
}

export function formatInvoiceText(invoice: Invoice): string {
  const lines: string[] = [
    invoice.storeSnapshot.storeName,
    invoice.storeSnapshot.address,
    invoice.storeSnapshot.phone ? `Tel: ${invoice.storeSnapshot.phone}` : "",
    invoice.storeSnapshot.gstin ? `GSTIN: ${invoice.storeSnapshot.gstin}` : "",
    "--------------------------------",
    `Invoice: ${invoice.invoiceNumber}`,
    `Date: ${formatDateTime(invoice.issuedAt)}`,
    `Customer: ${invoice.customerName}${invoice.customerPhone ? ` (${invoice.customerPhone})` : ""}`,
    `Payment: ${invoice.paymentMethod}${invoice.paymentStatus ? ` (${invoice.paymentStatus})` : ""}`,
    invoice.paymentRef ? `Ref: ${invoice.paymentRef}` : "",
    "--------------------------------",
    ...invoice.items.flatMap((item) => [
      `${item.productName} (${item.packSize})`,
      `  ${item.quantity} x ${formatINR(item.unitPrice, 2)} = ${formatINR(item.lineTotal, 2)}${
        item.discountPercent > 0 ? ` (${item.discountPercent}% off MRP ${formatINR(item.mrp)})` : ""
      }`,
      `  Batch ${item.batchNumber} · Exp ${formatShortDate(item.expiryDate)}`,
    ]),
    "--------------------------------",
    `MRP Subtotal: ${formatINR(invoice.subtotalMrp, 2)}`,
    invoice.totalDiscount > 0 ? `Discount: -${formatINR(invoice.totalDiscount, 2)}` : "",
    invoice.gstRate && invoice.gstAmount
      ? `GST (${invoice.gstRate}%): +${formatINR(invoice.gstAmount, 2)}`
      : "",
    `TOTAL PAYABLE: ${formatINR(invoice.grandTotal, 2)}`,
    invoice.notes ? `Note: ${invoice.notes}` : "",
    "--------------------------------",
    invoice.storeSnapshot.footerNote,
  ].filter(Boolean);

  return lines.join("\n");
}

export function downloadInvoiceHtml(invoice: Invoice, qrDataUrl?: string) {
  const store = invoice.storeSnapshot;
  const rowsHtml = invoice.items
    .map(
      (item) => `
      <tr>
        <td>
          <strong>${escapeHtml(item.productName)}</strong><br/>
          <span class="meta">${escapeHtml(item.packSize)} · Batch ${escapeHtml(item.batchNumber)} · Exp ${escapeHtml(formatShortDate(item.expiryDate))}</span>
        </td>
        <td class="num">${item.quantity}</td>
        <td class="num">${escapeHtml(formatINR(item.mrp, 2))}</td>
        <td class="num">${item.discountPercent > 0 ? `${item.discountPercent}%` : "—"}</td>
        <td class="num"><strong>${escapeHtml(formatINR(item.lineTotal, 2))}</strong></td>
      </tr>`,
    )
    .join("");

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(invoice.invoiceNumber)} - ${escapeHtml(store.storeName)}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #f3f1ed; color: #111; margin: 0; padding: 24px; }
    .sheet { max-width: 680px; margin: 0 auto; background: #fff; border: 1px solid #d9d4cd; border-radius: 16px; padding: 32px; }
    .top { display: flex; justify-content: space-between; gap: 16px; border-bottom: 1px solid #d9d4cd; padding-bottom: 20px; }
    h1 { margin: 0; font-size: 22px; letter-spacing: -0.02em; }
    .meta { color: #6f6a64; font-size: 12px; line-height: 1.5; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
    .bill-to { display: flex; justify-content: space-between; gap: 16px; padding: 18px 0; border-bottom: 1px solid #e4dfd8; font-size: 13px; }
    table { width: 100%; border-collapse: collapse; margin-top: 12px; font-size: 13px; }
    th { text-align: left; font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; color: #6f6a64; padding: 10px 4px; border-bottom: 1px solid #d9d4cd; }
    td { padding: 12px 4px; border-bottom: 1px solid #ece8e1; vertical-align: top; }
    .num { text-align: right; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; white-space: nowrap; }
    .totals { margin-top: 18px; margin-left: auto; max-width: 280px; font-size: 13px; }
    .totals div { display: flex; justify-content: space-between; padding: 5px 0; }
    .grand { border-top: 2px solid #111; margin-top: 8px; padding-top: 10px !important; font-size: 17px; font-weight: 700; }
    .footer { display: flex; align-items: center; justify-content: space-between; gap: 16px; border-top: 1px solid #e4dfd8; margin-top: 28px; padding-top: 18px; }
    .qr { width: 88px; height: 88px; object-fit: contain; }
    @media print { body { background: #fff; padding: 0; } .sheet { border: none; border-radius: 0; padding: 0; } }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="top">
      <div>
        <h1>${escapeHtml(store.storeName)}</h1>
        <div class="meta">${escapeHtml(store.address)}</div>
        ${store.phone ? `<div class="meta">Tel: ${escapeHtml(store.phone)}</div>` : ""}
        ${store.gstin ? `<div class="meta mono">GSTIN: ${escapeHtml(store.gstin)}</div>` : ""}
      </div>
      <div style="text-align:right">
        <div class="meta" style="font-weight:600;color:#111;text-transform:uppercase;letter-spacing:0.06em">Retail Invoice</div>
        <div class="mono" style="font-size:16px;font-weight:700;margin-top:4px">${escapeHtml(invoice.invoiceNumber)}</div>
        <div class="meta mono">${escapeHtml(formatDateTime(invoice.issuedAt))}</div>
      </div>
    </div>

    <div class="bill-to">
      <div>
        <div class="meta">Billed To</div>
        <strong>${escapeHtml(invoice.customerName)}</strong>
        ${invoice.customerPhone ? `<div class="meta mono">${escapeHtml(invoice.customerPhone)}</div>` : ""}
      </div>
      <div style="text-align:right">
        <div class="meta">Payment Mode</div>
        <strong class="mono">${escapeHtml(invoice.paymentMethod)}${invoice.paymentStatus ? ` · ${escapeHtml(invoice.paymentStatus)}` : ""}</strong>
        ${invoice.paymentRef ? `<div class="meta mono">Ref: ${escapeHtml(invoice.paymentRef)}</div>` : ""}
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th>Item &amp; Batch</th>
          <th class="num">Qty</th>
          <th class="num">MRP</th>
          <th class="num">Disc</th>
          <th class="num">Amount</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>

    <div class="totals">
      <div><span>MRP Subtotal</span><span class="mono">${escapeHtml(formatINR(invoice.subtotalMrp, 2))}</span></div>
      ${
        invoice.totalDiscount > 0
          ? `<div style="color:#15803d"><span>Discount Saved</span><span class="mono">-${escapeHtml(formatINR(invoice.totalDiscount, 2))}</span></div>`
          : ""
      }
      ${
        invoice.gstRate && invoice.gstAmount
          ? `<div><span>GST (${escapeHtml(String(invoice.gstRate))}%)</span><span class="mono">+${escapeHtml(formatINR(invoice.gstAmount, 2))}</span></div>`
          : ""
      }
      <div class="grand"><span>Total Payable</span><span class="mono">${escapeHtml(formatINR(invoice.grandTotal, 2))}</span></div>
      <div class="meta"><span>${invoice.gstRate ? "Tax breakdown shown above." : "All prices inclusive of applicable taxes."}</span></div>
    </div>

    <div class="footer">
      <div class="meta">${escapeHtml(store.footerNote)}</div>
      ${qrDataUrl ? `<img class="qr" src="${qrDataUrl}" alt="Invoice verification QR" />` : ""}
    </div>
  </div>
</body>
</html>`;

  const blob = new Blob([html], { type: "text/html;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${invoice.invoiceNumber}.html`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
