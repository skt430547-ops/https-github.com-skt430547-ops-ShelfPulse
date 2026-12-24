import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import QRCode from "qrcode";
import { Check, Copy, Download, Printer, QrCode, X } from "lucide-react";
import {
  buildInvoiceQrPayload,
  downloadInvoiceHtml,
  formatInvoiceText,
} from "@/services/invoiceFormatter";
import { cn, formatDateTime, formatINR, formatShortDate } from "@/lib/utils";
import type { Invoice, PaymentMethod } from "@/types/inventory";

interface InvoiceModalProps {
  invoice: Invoice | null;
  onClose: () => void;
  onUpdateInvoice: (
    invoiceId: string,
    patch: Partial<Pick<Invoice, "customerName" | "customerPhone" | "paymentMethod" | "paymentStatus" | "paymentRef">>,
  ) => Promise<void>;
  onPayWithQr?: (invoice: Invoice) => void;
}

const PAYMENT_OPTIONS: { key: PaymentMethod; label: string }[] = [
  { key: "CASH", label: "Cash" },
  { key: "UPI", label: "UPI" },
  { key: "CARD", label: "Card" },
];

export function InvoiceModal({ invoice, onClose, onUpdateInvoice, onPayWithQr }: InvoiceModalProps) {
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [copied, setCopied] = useState(false);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("CASH");

  useEffect(() => {
    if (!invoice) return;
    setCustomerName(invoice.customerName === "Walk-in Customer" ? "" : invoice.customerName);
    setCustomerPhone(invoice.customerPhone);
    setPaymentMethod(invoice.paymentMethod);
    setCopied(false);

    let active = true;
    QRCode.toDataURL(buildInvoiceQrPayload(invoice), {
      width: 180,
      margin: 1,
      color: { dark: "#111111", light: "#ffffff" },
      errorCorrectionLevel: "M",
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl("");
      });

    return () => {
      active = false;
    };
  }, [invoice]);

  useEffect(() => {
    if (!invoice) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [invoice, onClose]);

  const handlePaymentChange = async (method: PaymentMethod) => {
    if (!invoice) return;
    setPaymentMethod(method);
    await onUpdateInvoice(invoice.id, { paymentMethod: method });
  };

  const handleCustomerBlur = async () => {
    if (!invoice) return;
    const nextName = customerName.trim() || "Walk-in Customer";
    const nextPhone = customerPhone.trim();
    if (nextName === invoice.customerName && nextPhone === invoice.customerPhone) return;
    await onUpdateInvoice(invoice.id, {
      customerName: nextName,
      customerPhone: nextPhone,
    });
  };

  const buildCurrentInvoice = (): Invoice | null => {
    if (!invoice) return null;
    return {
      ...invoice,
      customerName: customerName.trim() || "Walk-in Customer",
      customerPhone: customerPhone.trim(),
      paymentMethod,
    };
  };

  const handleCopy = async () => {
    const current = buildCurrentInvoice();
    if (!current) return;
    await onUpdateInvoice(current.id, {
      customerName: current.customerName,
      customerPhone: current.customerPhone,
      paymentMethod: current.paymentMethod,
    });
    try {
      await navigator.clipboard.writeText(formatInvoiceText(current));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API may be unavailable in restricted contexts
    }
  };

  const handleDownload = async () => {
    const current = buildCurrentInvoice();
    if (!current) return;
    await onUpdateInvoice(current.id, {
      customerName: current.customerName,
      customerPhone: current.customerPhone,
      paymentMethod: current.paymentMethod,
    });
    downloadInvoiceHtml(current, qrDataUrl || undefined);
  };

  const handlePrint = async () => {
    const current = buildCurrentInvoice();
    if (!current) return;
    await onUpdateInvoice(current.id, {
      customerName: current.customerName,
      customerPhone: current.customerPhone,
      paymentMethod: current.paymentMethod,
    });
    window.print();
  };

  return (
    <AnimatePresence>
      {invoice && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label={`Invoice ${invoice.invoiceNumber}`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={onClose}
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/55 p-3 backdrop-blur-xs sm:p-5"
        >
          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.97 }}
            transition={{ type: "spring", bounce: 0, duration: 0.34 }}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[92dvh] w-full max-w-[600px] flex-col overflow-hidden rounded-3xl bg-[#f3f1ed] shadow-[0_24px_60px_rgba(0,0,0,0.3)]"
          >
            {/* Modal Top Bar (hidden in print) */}
            <div className="print-hidden flex items-center justify-between border-b border-[#d9d4cd] px-5 py-3.5">
              <div>
                <div className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#15803d]">
                  Sale Completed · Invoice Ready
                </div>
                <div className="font-mono text-[14px] font-semibold text-[#111111]">
                  {invoice.invoiceNumber}
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close invoice"
                className="grid size-10 place-items-center rounded-xl text-[#6f6a64] transition-colors hover:bg-black/[0.06] hover:text-[#111111]"
              >
                <X className="size-5" />
              </button>
            </div>

            {/* Scrollable Printable Invoice Sheet */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5">
              <div
                id="shelfpulse-printable-invoice"
                className="rounded-2xl border border-[#d9d4cd] bg-white p-5 text-[#111111] sm:p-6"
              >
                {/* Store Header */}
                <div className="flex flex-col justify-between gap-3 border-b border-[#d9d4cd] pb-4 sm:flex-row sm:items-start">
                  <div>
                    <h2 className="font-display text-[20px] font-bold tracking-[-0.02em] text-[#111111]">
                      {invoice.storeSnapshot.storeName}
                    </h2>
                    <p className="mt-0.5 text-[12px] text-[#6f6a64]">
                      {invoice.storeSnapshot.address}
                    </p>
                    {invoice.storeSnapshot.phone && (
                      <p className="font-mono text-[11px] text-[#6f6a64]">
                        Tel: {invoice.storeSnapshot.phone}
                      </p>
                    )}
                    {invoice.storeSnapshot.gstin && (
                      <p className="font-mono text-[11px] text-[#6f6a64]">
                        GSTIN: {invoice.storeSnapshot.gstin}
                      </p>
                    )}
                  </div>
                  <div className="sm:text-right">
                    <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#6f6a64]">
                      Retail Invoice
                    </div>
                    <div className="mt-0.5 font-mono text-[15px] font-bold text-[#111111]">
                      {invoice.invoiceNumber}
                    </div>
                    <div className="font-mono text-[11px] text-[#6f6a64] tabular-nums">
                      {formatDateTime(invoice.issuedAt)}
                    </div>
                  </div>
                </div>

                {/* Editable Customer & Payment Controls (printed cleanly) */}
                <div className="grid grid-cols-1 gap-3 border-b border-[#e4dfd8] py-4 sm:grid-cols-[1.2fr_1fr]">
                  <div className="space-y-2">
                    <div className="text-[11px] font-medium uppercase tracking-[0.04em] text-[#6f6a64]">
                      Billed To
                    </div>
                    <div className="print-hidden grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <input
                        type="text"
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        onBlur={() => void handleCustomerBlur()}
                        placeholder="Walk-in Customer"
                        aria-label="Customer name"
                        className="h-9 rounded-lg border border-[#d9d4cd] bg-[#faf9f6] px-2.5 text-[13px] text-[#111111] placeholder:text-[#8f8982] focus:border-[#111111] focus:outline-none"
                      />
                      <input
                        type="tel"
                        value={customerPhone}
                        onChange={(e) => setCustomerPhone(e.target.value)}
                        onBlur={() => void handleCustomerBlur()}
                        placeholder="Phone (optional)"
                        aria-label="Customer phone"
                        className="h-9 rounded-lg border border-[#d9d4cd] bg-[#faf9f6] px-2.5 font-mono text-[12px] text-[#111111] placeholder:text-[#8f8982] focus:border-[#111111] focus:outline-none"
                      />
                    </div>
                    <div className="hidden print:block text-[13px]">
                      <div className="font-semibold">{customerName.trim() || "Walk-in Customer"}</div>
                      {customerPhone.trim() && (
                        <div className="font-mono text-[12px] text-[#6f6a64]">{customerPhone.trim()}</div>
                      )}
                    </div>
                  </div>

                  <div className="sm:text-right">
                    <div className="text-[11px] font-medium uppercase tracking-[0.04em] text-[#6f6a64]">
                      Payment Mode
                    </div>
                    <div className="print-hidden mt-2 inline-flex items-center gap-1 rounded-lg bg-[#f3f1ed] p-0.5">
                      {PAYMENT_OPTIONS.map((opt) => (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => void handlePaymentChange(opt.key)}
                          className={cn(
                            "rounded-md px-2.5 py-1 text-[12px] font-medium transition-colors",
                            paymentMethod === opt.key
                              ? "bg-[#111111] text-white"
                              : "text-[#6f6a64] hover:text-[#111111]",
                          )}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                    <div className="mt-2 hidden print:block font-mono text-[13px] font-semibold">
                      {paymentMethod}
                      {invoice.paymentStatus ? ` · ${invoice.paymentStatus}` : ""}
                    </div>
                    {invoice.paymentRef && (
                      <div className="mt-1 font-mono text-[10px] text-[#6f6a64]">
                        Ref: {invoice.paymentRef}
                      </div>
                    )}
                    {invoice.paymentStatus && (
                      <div
                        className={cn(
                          "mt-1 text-[11px] font-semibold",
                          invoice.paymentStatus === "PAID" ? "text-[#15803d]" : "text-[#b45309]",
                        )}
                      >
                        {invoice.paymentStatus === "PAID" ? "PAID" : "PAYMENT PENDING"}
                      </div>
                    )}
                  </div>
                </div>

                {/* Line Items Table */}
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[380px] text-left text-[13px]">
                    <thead>
                      <tr className="border-b border-[#d9d4cd] text-[11px] uppercase tracking-[0.04em] text-[#6f6a64]">
                        <th className="py-2.5 pr-3 font-medium">Item &amp; Batch</th>
                        <th className="py-2.5 pr-3 text-right font-medium">Qty</th>
                        <th className="py-2.5 pr-3 text-right font-medium">MRP</th>
                        <th className="py-2.5 pr-3 text-right font-medium">Disc</th>
                        <th className="py-2.5 text-right font-medium">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#ece8e1]">
                      {invoice.items.map((item) => (
                        <tr key={item.id}>
                          <td className="py-3 pr-3 align-top">
                            <div className="font-medium text-[#111111]">{item.productName}</div>
                            <div className="mt-0.5 font-mono text-[11px] text-[#6f6a64] tabular-nums">
                              {item.packSize} · Batch {item.batchNumber} · Exp{" "}
                              {formatShortDate(item.expiryDate)}
                            </div>
                          </td>
                          <td className="py-3 pr-3 text-right align-top font-mono tabular-nums">
                            {item.quantity}
                          </td>
                          <td className="py-3 pr-3 text-right align-top font-mono text-[#6f6a64] tabular-nums">
                            {formatINR(item.mrp, 2)}
                          </td>
                          <td className="py-3 pr-3 text-right align-top font-mono text-[#15803d] tabular-nums">
                            {item.discountPercent > 0 ? `${item.discountPercent}%` : "—"}
                          </td>
                          <td className="py-3 text-right align-top font-mono font-semibold text-[#111111] tabular-nums">
                            {formatINR(item.lineTotal, 2)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Totals */}
                <div className="mt-4 flex justify-end border-t border-[#d9d4cd] pt-4">
                  <div className="w-full max-w-[260px] space-y-1.5 text-[13px]">
                    <div className="flex justify-between text-[#6f6a64]">
                      <span>MRP Subtotal ({invoice.totalUnits} units)</span>
                      <span className="font-mono tabular-nums">
                        {formatINR(invoice.subtotalMrp, 2)}
                      </span>
                    </div>
                    {invoice.totalDiscount > 0 && (
                      <div className="flex justify-between text-[#15803d]">
                        <span>Discount Saved</span>
                        <span className="font-mono tabular-nums">
                          -{formatINR(invoice.totalDiscount, 2)}
                        </span>
                      </div>
                    )}
                    {invoice.gstRate && invoice.gstAmount ? (
                      <div className="flex justify-between text-[#6f6a64]">
                        <span>GST ({invoice.gstRate}%)</span>
                        <span className="font-mono tabular-nums">
                          +{formatINR(invoice.gstAmount, 2)}
                        </span>
                      </div>
                    ) : null}
                    <div className="flex items-baseline justify-between border-t-2 border-[#111111] pt-2 text-[16px] font-bold text-[#111111]">
                      <span>Total Payable</span>
                      <span className="font-mono tabular-nums">
                        {formatINR(invoice.grandTotal, 2)}
                      </span>
                    </div>
                    <div className="text-right text-[11px] text-[#8f8982]">
                      {invoice.gstRate ? "Tax breakdown shown above" : "Inclusive of all applicable taxes"}
                    </div>
                  </div>
                </div>

                {/* Footer & Verification QR */}
                <div className="mt-5 flex items-center justify-between gap-4 border-t border-dashed border-[#d9d4cd] pt-4">
                  <p className="text-[12px] leading-relaxed text-[#6f6a64]">
                    {invoice.storeSnapshot.footerNote}
                  </p>
                  {qrDataUrl && (
                    <div className="shrink-0 text-center">
                      <img
                        src={qrDataUrl}
                        alt={`Verification QR for ${invoice.invoiceNumber}`}
                        className="size-[68px] rounded-md border border-[#ece8e1] bg-white p-0.5 object-contain"
                      />
                      <div className="mt-0.5 font-mono text-[9px] text-[#8f8982]">Scan Bill</div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Action Bar (hidden in print) */}
            <div className="print-hidden flex flex-wrap items-center gap-2 border-t border-[#d9d4cd] bg-[#f3f1ed] px-5 py-3.5 pb-safe">
              <button
                type="button"
                onClick={() => void handlePrint()}
                className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[#111111] px-4 text-[13px] font-semibold text-white transition-transform active:scale-[0.98]"
              >
                <Printer className="size-4" />
                Print / PDF
              </button>
              <button
                type="button"
                onClick={() => void handleDownload()}
                className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl border border-[#d9d4cd] bg-white px-4 text-[13px] font-medium text-[#111111] transition-colors hover:border-[#111111]"
              >
                <Download className="size-4" />
                Download
              </button>
              {onPayWithQr && (
                <button
                  type="button"
                  onClick={() => onPayWithQr(buildCurrentInvoice() ?? invoice)}
                  className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl border border-[#111111] bg-white px-4 text-[13px] font-semibold text-[#111111] transition-colors hover:bg-black/[0.04]"
                >
                  <QrCode className="size-4" />
                  Pay QR
                </button>
              )}
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl border border-[#d9d4cd] bg-white px-4 text-[13px] font-medium text-[#111111] transition-colors hover:border-[#111111]"
              >
                {copied ? <Check className="size-4 text-[#15803d]" /> : <Copy className="size-4" />}
                {copied ? "Copied" : "Copy"}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
