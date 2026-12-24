import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import QRCode from "qrcode";
import {
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Loader2,
  QrCode,
  RefreshCw,
  ShieldCheck,
  X,
} from "lucide-react";
import { cn, formatINR } from "@/lib/utils";

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
    };
  }
}

export interface PaymentQrModalProps {
  open: boolean;
  amountInr: number;
  storeName: string;
  upiId: string;
  description: string;
  receiptRef: string;
  customerName?: string;
  customerPhone?: string;
  onSaveUpiId?: (upiId: string) => Promise<void>;
  onPaymentConfirmed: (info: {
    method: "UPI" | "CARD";
    paymentRef: string;
  }) => Promise<void>;
  onClose: () => void;
}

function buildUpiDeepLink(params: {
  upiId: string;
  storeName: string;
  amountInr: number;
  note: string;
  receiptRef: string;
}): string {
  const pa = params.upiId.trim();
  const pn = params.storeName.trim().slice(0, 60) || "ShelfPulse";
  const am = params.amountInr.toFixed(2);
  const tn = params.note.trim().slice(0, 60) || "Store Bill Payment";
  const tr = params.receiptRef.trim().slice(0, 35);
  const query = new URLSearchParams({
    pa,
    pn,
    am,
    cu: "INR",
    tn,
    tr,
  });
  return `upi://pay?${query.toString()}`;
}

function isSafeQrImageUrl(url: string): boolean {
  if (!url) return false;
  if (url.startsWith("data:image/png;base64,")) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function loadRazorpayCheckoutScript(): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);
  return new Promise((resolve) => {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export function PaymentQrModal({
  open,
  amountInr,
  storeName,
  upiId,
  description,
  receiptRef,
  customerName,
  customerPhone,
  onSaveUpiId,
  onPaymentConfirmed,
  onClose,
}: PaymentQrModalProps) {
  const [gatewayMode, setGatewayMode] = useState<"checking" | "razorpay_live" | "upi_direct">(
    "checking",
  );
  const [activeUpiId, setActiveUpiId] = useState(upiId || "shelfpulse@upi");
  const [editingUpi, setEditingUpi] = useState(false);
  const [qrImageUrl, setQrImageUrl] = useState("");
  const [razorpayQrId, setRazorpayQrId] = useState<string | null>(null);
  const [loadingQr, setLoadingQr] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [manualRef, setManualRef] = useState("");
  const [paidSuccess, setPaidSuccess] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(15 * 60);

  useEffect(() => {
    if (upiId) setActiveUpiId(upiId);
  }, [upiId]);

  const generateLocalUpiQr = useCallback(
    async (vpa: string) => {
      const cleanVpa = vpa.trim() || "shelfpulse@upi";
      const upiUrl = buildUpiDeepLink({
        upiId: cleanVpa,
        storeName,
        amountInr,
        note: description,
        receiptRef,
      });
      const dataUrl = await QRCode.toDataURL(upiUrl, {
        width: 280,
        margin: 2,
        color: { dark: "#111111", light: "#ffffff" },
        errorCorrectionLevel: "M",
      });
      setQrImageUrl(dataUrl);
      setRazorpayQrId(null);
      setSecondsLeft(15 * 60);
    },
    [amountInr, description, receiptRef, storeName],
  );

  const initQrPayment = useCallback(async () => {
    if (!open || amountInr <= 0) return;
    setLoadingQr(true);
    setError(null);
    setPaidSuccess(false);
    setManualRef("");

    try {
      const statusRes = await fetch("/api/razorpay/status");
      const statusData = (await statusRes.json()) as {
        configured?: boolean;
        mode?: "razorpay_live" | "upi_direct";
      };

      if (statusRes.ok && statusData.configured) {
        setGatewayMode("razorpay_live");
        const qrRes = await fetch("/api/razorpay/create-qr", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            amountInr,
            description,
            receiptRef,
            customerName,
          }),
        });
        const qrData = (await qrRes.json()) as {
          qrId?: string;
          imageUrl?: string;
          error?: string;
        };

        if (qrRes.ok && qrData.qrId && qrData.imageUrl && isSafeQrImageUrl(qrData.imageUrl)) {
          setRazorpayQrId(qrData.qrId);
          setQrImageUrl(qrData.imageUrl);
          setSecondsLeft(15 * 60);
          return;
        }
        setError(qrData.error || "Could not fetch Razorpay QR; switched to standard UPI QR.");
      }

      setGatewayMode("upi_direct");
      await generateLocalUpiQr(activeUpiId);
    } catch {
      setGatewayMode("upi_direct");
      await generateLocalUpiQr(activeUpiId);
    } finally {
      setLoadingQr(false);
    }
  }, [activeUpiId, amountInr, customerName, description, generateLocalUpiQr, open, receiptRef]);

  useEffect(() => {
    if (open) {
      void initQrPayment();
    }
  }, [open, initQrPayment]);

  // Countdown timer
  useEffect(() => {
    if (!open || paidSuccess) return;
    const t = window.setInterval(() => {
      setSecondsLeft((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(t);
  }, [open, paidSuccess]);

  // Automatic polling for live Razorpay QR payment completion
  useEffect(() => {
    if (!open || gatewayMode !== "razorpay_live" || !razorpayQrId || paidSuccess) return;
    const poller = window.setInterval(async () => {
      try {
        const res = await fetch(`/api/razorpay/qr-status/${encodeURIComponent(razorpayQrId)}`);
        if (!res.ok) return;
        const data = (await res.json()) as { paid?: boolean; qrId?: string };
        if (data.paid) {
          setPaidSuccess(true);
          window.clearInterval(poller);
          await onPaymentConfirmed({
            method: "UPI",
            paymentRef: razorpayQrId,
          });
        }
      } catch {
        // Ignore transient network poll error
      }
    }, 3000);
    return () => window.clearInterval(poller);
  }, [gatewayMode, onPaymentConfirmed, open, paidSuccess, razorpayQrId]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, open]);

  const handleRazorpayCheckout = async () => {
    setError(null);
    setConfirming(true);
    try {
      const loaded = await loadRazorpayCheckoutScript();
      if (!loaded || !window.Razorpay) {
        setError("Could not load Razorpay Checkout script. Please check internet connection.");
        return;
      }

      const orderRes = await fetch("/api/razorpay/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amountInr, receiptRef, description }),
      });
      const orderData = (await orderRes.json()) as {
        orderId?: string;
        amountPaise?: number;
        currency?: string;
        keyId?: string;
        error?: string;
      };
      if (!orderRes.ok || !orderData.orderId || !orderData.keyId) {
        setError(orderData.error || "Could not start Razorpay Checkout.");
        return;
      }

      const rzp = new window.Razorpay({
        key: orderData.keyId,
        amount: orderData.amountPaise,
        currency: orderData.currency || "INR",
        name: storeName,
        description,
        order_id: orderData.orderId,
        prefill: {
          name: customerName || undefined,
          contact: customerPhone || undefined,
        },
        theme: { color: "#111111" },
        handler: async (resp: {
          razorpay_order_id?: string;
          razorpay_payment_id?: string;
          razorpay_signature?: string;
        }) => {
          const verifyRes = await fetch("/api/razorpay/verify-payment", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(resp),
          });
          const verifyData = (await verifyRes.json()) as {
            verified?: boolean;
            paymentId?: string;
            error?: string;
          };
          if (verifyRes.ok && verifyData.verified) {
            setPaidSuccess(true);
            await onPaymentConfirmed({
              method: "CARD",
              paymentRef: verifyData.paymentId || resp.razorpay_payment_id || orderData.orderId!,
            });
          } else {
            setError(verifyData.error || "Payment verification failed.");
          }
        },
      });
      rzp.open();
    } catch {
      setError("Could not launch Razorpay Checkout.");
    } finally {
      setConfirming(false);
    }
  };

  const handleSaveUpi = async () => {
    const cleaned = activeUpiId.trim();
    if (!cleaned || !cleaned.includes("@")) {
      setError("Enter a valid UPI ID (e.g. yourstore@okhdfcbank).");
      return;
    }
    setError(null);
    if (onSaveUpiId) await onSaveUpiId(cleaned);
    setEditingUpi(false);
    await generateLocalUpiQr(cleaned);
  };

  const handleConfirmManual = async () => {
    setConfirming(true);
    setError(null);
    try {
      const ref = manualRef.trim() || razorpayQrId || `UPI-${receiptRef}`;
      setPaidSuccess(true);
      await onPaymentConfirmed({
        method: "UPI",
        paymentRef: ref,
      });
    } catch (err) {
      setPaidSuccess(false);
      setError(err instanceof Error ? err.message : "Could not complete billing.");
    } finally {
      setConfirming(false);
    }
  };

  const handleCopyUpi = async () => {
    try {
      await navigator.clipboard.writeText(activeUpiId);
      setCopiedUpi(true);
      window.setTimeout(() => setCopiedUpi(false), 1800);
    } catch {
      // Ignore clipboard errors
    }
  };

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const ss = String(secondsLeft % 60).padStart(2, "0");

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Razorpay and UPI QR payment"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/60 p-3 backdrop-blur-xs sm:p-5"
        >
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.97 }}
            transition={{ type: "spring", bounce: 0, duration: 0.3 }}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[92dvh] w-full max-w-[440px] flex-col overflow-hidden rounded-3xl bg-[#f3f1ed] shadow-[0_24px_64px_rgba(0,0,0,0.34)]"
          >
            <div className="flex items-center justify-between border-b border-[#d9d4cd] px-5 py-3.5">
              <div className="flex items-center gap-2">
                <QrCode className="size-4 text-[#111111]" />
                <div>
                  <div className="font-display text-[15px] font-bold text-[#111111]">
                    {gatewayMode === "razorpay_live" ? "Razorpay UPI QR" : "UPI QR Payment"}
                  </div>
                  <div className="font-mono text-[11px] text-[#6f6a64]">Ref {receiptRef}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close payment QR"
                className="grid size-9 place-items-center rounded-xl text-[#6f6a64] hover:bg-black/[0.06] hover:text-[#111111]"
              >
                <X className="size-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5">
              <div className="text-center">
                <div className="text-[12px] font-medium text-[#6f6a64]">{storeName}</div>
                <div className="mt-0.5 font-mono text-[32px] font-bold tracking-[-0.02em] text-[#111111] tabular-nums">
                  {formatINR(amountInr, 2)}
                </div>
                <div className="mt-1 text-[12px] text-[#6f6a64]">{description}</div>
              </div>

              {error && (
                <div className="mt-3 rounded-xl border border-[#e7c4c4] bg-[#fdf2f2] px-3 py-2 text-[12px] text-[#991b1b]">
                  {error}
                </div>
              )}

              {/* Scannable QR Frame */}
              <div className="mx-auto mt-4 flex max-w-[270px] flex-col items-center rounded-2xl border border-[#d9d4cd] bg-white p-4">
                {paidSuccess ? (
                  <div className="grid h-[220px] w-[220px] place-items-center text-center">
                    <div>
                      <CheckCircle2 className="mx-auto size-12 text-[#15803d]" />
                      <div className="mt-2 font-display text-[17px] font-bold text-[#15803d]">
                        Payment Confirmed
                      </div>
                      <div className="mt-1 text-[12px] text-[#6f6a64]">
                        Generating your billing invoice...
                      </div>
                    </div>
                  </div>
                ) : loadingQr ? (
                  <div className="grid h-[220px] w-[220px] place-items-center">
                    <Loader2 className="size-7 animate-spin text-[#111111]" />
                  </div>
                ) : qrImageUrl && isSafeQrImageUrl(qrImageUrl) ? (
                  <img
                    src={qrImageUrl}
                    alt={`Payment QR code for ${formatINR(amountInr, 2)}`}
                    className="size-[220px] rounded-lg object-contain"
                  />
                ) : (
                  <div className="grid h-[220px] w-[220px] place-items-center text-[13px] text-[#6f6a64]">
                    Could not render QR code
                  </div>
                )}

                {!paidSuccess && (
                  <div className="mt-2 flex w-full items-center justify-between border-t border-[#ece8e1] pt-2 font-mono text-[11px] text-[#6f6a64] tabular-nums">
                    <span>
                      {gatewayMode === "razorpay_live" ? "Auto-checking payment..." : "Scan with GPay / PhonePe / Paytm"}
                    </span>
                    <span>
                      {mm}:{ss}
                    </span>
                  </div>
                )}
              </div>

              {/* Merchant UPI ID Row (for direct UPI QR mode) */}
              {gatewayMode === "upi_direct" && !paidSuccess && (
                <div className="mt-4 rounded-xl border border-[#d9d4cd] bg-white p-3">
                  {editingUpi ? (
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={activeUpiId}
                        onChange={(e) => setActiveUpiId(e.target.value)}
                        placeholder="yourstore@okhdfcbank"
                        className="h-9 w-full rounded-lg border border-[#d9d4cd] px-2.5 font-mono text-[12px] focus:border-[#111111] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => void handleSaveUpi()}
                        className="h-9 shrink-0 rounded-lg bg-[#111111] px-3 text-[12px] font-medium text-white"
                      >
                        Update
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-2 text-[12px]">
                      <div className="min-w-0">
                        <div className="text-[10px] uppercase tracking-[0.04em] text-[#6f6a64]">
                          Merchant UPI ID
                        </div>
                        <div className="truncate font-mono font-semibold text-[#111111]">
                          {activeUpiId}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleCopyUpi()}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#d9d4cd] px-2 text-[11px] font-medium text-[#111111] hover:border-[#111111]"
                        >
                          {copiedUpi ? <Check className="size-3 text-[#15803d]" /> : <Copy className="size-3" />}
                          {copiedUpi ? "Copied" : "Copy"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingUpi(true)}
                          className="h-8 rounded-lg px-2 text-[11px] font-medium text-[#6f6a64] underline underline-offset-2 hover:text-[#111111]"
                        >
                          Edit
                        </button>
                      </div>
                    </div>
                  )}
                  <p className="mt-2 text-[11px] leading-snug text-[#6f6a64]">
                    Add <span className="font-mono">RAZORPAY_KEY_ID</span> and{" "}
                    <span className="font-mono">RAZORPAY_KEY_SECRET</span> in server secrets to
                    switch from direct UPI QR to live Razorpay auto-verification.
                  </p>
                </div>
              )}

              {/* Actions */}
              {!paidSuccess && (
                <div className="mt-4 space-y-2.5">
                  {gatewayMode === "razorpay_live" && (
                    <button
                      type="button"
                      onClick={() => void handleRazorpayCheckout()}
                      disabled={confirming}
                      className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-[#111111] bg-white px-4 text-[13px] font-semibold text-[#111111] hover:bg-black/[0.03] disabled:opacity-50"
                    >
                      <CreditCard className="size-4" />
                      Pay via Razorpay Checkout (Card / UPI)
                    </button>
                  )}

                  <input
                    type="text"
                    value={manualRef}
                    onChange={(e) => setManualRef(e.target.value)}
                    placeholder="UTR / Transaction Ref (optional)"
                    className="h-10 w-full rounded-xl border border-[#d9d4cd] bg-white px-3 font-mono text-[12px] text-[#111111] placeholder:text-[#8f8982] focus:border-[#111111] focus:outline-none"
                  />

                  <button
                    type="button"
                    onClick={() => void handleConfirmManual()}
                    disabled={confirming}
                    className={cn(
                      "flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#111111] px-4 text-[14px] font-semibold text-white transition-transform active:scale-[0.98] disabled:opacity-50",
                    )}
                  >
                    {confirming ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <ShieldCheck className="size-4" />
                    )}
                    {confirming ? "Finalizing Bill..." : "Mark Paid & Issue Invoice"}
                  </button>

                  <button
                    type="button"
                    onClick={() => void initQrPayment()}
                    disabled={loadingQr}
                    className="flex h-9 w-full items-center justify-center gap-1.5 text-[12px] font-medium text-[#6f6a64] hover:text-[#111111]"
                  >
                    <RefreshCw className="size-3.5" />
                    Regenerate QR Code
                  </button>
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
