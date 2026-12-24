import { useMemo, useState } from "react";
import {
  CreditCard,
  Minus,
  PackagePlus,
  Plus,
  QrCode,
  ReceiptText,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { ProductArtwork } from "@/components/ProductArtwork";
import { PaymentQrModal } from "@/components/PaymentQrModal";
import { cn, formatINR } from "@/lib/utils";
import type { PaymentMethod, ProductSummary, StoreProfile } from "@/types/inventory";

export interface BillingCartLine {
  productId: string;
  quantity: number;
  discountPercent: number;
}

interface BillingViewProps {
  summaries: ProductSummary[];
  storeProfile: StoreProfile;
  onOpenAddItem: () => void;
  onSaveUpiId: (upiId: string) => Promise<void>;
  onCompleteBilling: (
    cartItems: Array<{ productId: string; quantity: number; extraDiscountPercent?: number }>,
    options: {
      customerName: string;
      customerPhone: string;
      paymentMethod: PaymentMethod;
      paymentStatus: "PAID" | "PENDING";
      paymentRef?: string;
      gstRate: number;
      notes?: string;
    },
  ) => Promise<void>;
}

const GST_OPTIONS = [0, 5, 12, 18] as const;

export function BillingView({
  summaries,
  storeProfile,
  onOpenAddItem,
  onSaveUpiId,
  onCompleteBilling,
}: BillingViewProps) {
  const [query, setQuery] = useState("");
  const [cart, setCart] = useState<BillingCartLine[]>([]);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("UPI");
  const [gstRate, setGstRate] = useState<number>(0);
  const [notes, setNotes] = useState("");
  const [qrOpen, setQrOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receiptRef, setReceiptRef] = useState(() => `BILL-${Date.now().toString().slice(-6)}`);

  const summaryMap = useMemo(() => new Map(summaries.map((s) => [s.product.id, s])), [summaries]);

  const filteredSummaries = useMemo(() => {
    const q = query.trim().toLowerCase();
    return summaries.filter((s) => {
      if (!q) return true;
      return (
        s.product.name.toLowerCase().includes(q) ||
        s.product.shortName.toLowerCase().includes(q) ||
        s.product.brand.toLowerCase().includes(q) ||
        s.product.barcode.toLowerCase().includes(q)
      );
    });
  }, [query, summaries]);

  const addToCart = (summary: ProductSummary) => {
    if (summary.sellableQty <= 0) return;
    setError(null);
    setCart((curr) => {
      const idx = curr.findIndex((c) => c.productId === summary.product.id);
      if (idx === -1) {
        return [...curr, { productId: summary.product.id, quantity: 1, discountPercent: 0 }];
      }
      const existing = curr[idx];
      if (existing.quantity >= summary.sellableQty) return curr;
      const next = [...curr];
      next[idx] = { ...existing, quantity: existing.quantity + 1 };
      return next;
    });
  };

  const updateQty = (productId: string, delta: number) => {
    const maxQty = summaryMap.get(productId)?.sellableQty ?? 0;
    setCart((curr) =>
      curr
        .map((line) => {
          if (line.productId !== productId) return line;
          const nextQty = Math.min(maxQty, line.quantity + delta);
          return nextQty <= 0 ? null : { ...line, quantity: nextQty };
        })
        .filter((item): item is BillingCartLine => item !== null),
    );
  };

  const updateLineDiscount = (productId: string, value: string) => {
    const disc = Math.max(0, Math.min(90, Number(value) || 0));
    setCart((curr) =>
      curr.map((line) => (line.productId === productId ? { ...line, discountPercent: disc } : line)),
    );
  };

  const removeLine = (productId: string) => {
    setCart((curr) => curr.filter((line) => line.productId !== productId));
  };

  const billSummary = useMemo(() => {
    let subtotalMrp = 0;
    let netItems = 0;
    let totalUnits = 0;

    for (const line of cart) {
      const summary = summaryMap.get(line.productId);
      if (!summary) continue;
      const baseUnit = summary.earliestExpiry?.effectiveUnitPrice ?? summary.product.mrp;
      const mrp = summary.product.mrp;
      const finalUnit = Math.round(baseUnit * (1 - line.discountPercent / 100) * 100) / 100;
      subtotalMrp += mrp * line.quantity;
      netItems += finalUnit * line.quantity;
      totalUnits += line.quantity;
    }

    subtotalMrp = Math.round(subtotalMrp * 100) / 100;
    netItems = Math.round(netItems * 100) / 100;
    const totalDiscount = Math.max(0, Math.round((subtotalMrp - netItems) * 100) / 100);
    const gstAmount = gstRate > 0 ? Math.round(((netItems * gstRate) / 100) * 100) / 100 : 0;
    const grandTotal = Math.round((netItems + gstAmount) * 100) / 100;

    return { subtotalMrp, netItems, totalDiscount, gstAmount, grandTotal, totalUnits };
  }, [cart, gstRate, summaryMap]);

  const finalizeBill = async (method: PaymentMethod, paymentRef?: string) => {
    if (!cart.length) {
      setError("Add at least one item to generate a billing invoice.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await onCompleteBilling(
        cart.map((c) => ({
          productId: c.productId,
          quantity: c.quantity,
          extraDiscountPercent: c.discountPercent,
        })),
        {
          customerName: customerName.trim() || "Walk-in Customer",
          customerPhone: customerPhone.trim(),
          paymentMethod: method,
          paymentStatus: "PAID",
          paymentRef,
          gstRate,
          notes: notes.trim() || undefined,
        },
      );
      setCart([]);
      setCustomerName("");
      setCustomerPhone("");
      setNotes("");
      setQrOpen(false);
      setReceiptRef(`BILL-${Date.now().toString().slice(-6)}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not complete billing invoice.");
    } finally {
      setSubmitting(false);
    }
  };

  const handlePrimaryCheckout = () => {
    if (!cart.length) {
      setError("Add at least one item from the left to start billing.");
      return;
    }
    setError(null);
    if (paymentMethod === "UPI") {
      setReceiptRef(`BILL-${Date.now().toString().slice(-6)}`);
      setQrOpen(true);
    } else {
      void finalizeBill(paymentMethod);
    }
  };

  const cartQtyMap = useMemo(() => new Map(cart.map((c) => [c.productId, c.quantity])), [cart]);

  return (
    <div className="mx-auto w-full max-w-[1160px] px-4 pt-6 pb-24 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-5">
        <div>
          <h1 className="font-display text-[clamp(24px,3vw,32px)] font-bold tracking-[-0.025em] text-[#111111]">
            Billing &amp; QR Checkout
          </h1>
          <p className="mt-1 text-[14px] text-[#6f6a64]">
            Add multiple items, collect payment via Razorpay / UPI QR, and issue an instant billing invoice.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenAddItem}
          className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#d9d4cd] bg-white px-4 text-[13px] font-medium text-[#111111] transition-colors hover:border-[#111111]"
        >
          <PackagePlus className="size-4" />
          Add New Item
        </button>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.2fr_0.8fr]">
        {/* Left: Product Picker */}
        <section>
          <div className="relative mb-4">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-[#6f6a64]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search products by name, brand, or barcode"
              className="h-11 w-full rounded-xl border border-[#d9d4cd] bg-white pr-9 pl-10 text-[14px] focus:border-[#111111] focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear search"
                className="absolute top-1/2 right-2 grid size-8 -translate-y-1/2 place-items-center text-[#6f6a64] hover:text-[#111111]"
              >
                <X className="size-4" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {filteredSummaries.map((s) => {
              const inCartQty = cartQtyMap.get(s.product.id) ?? 0;
              const unitPrice = s.earliestExpiry?.effectiveUnitPrice ?? s.product.mrp;
              const outOfStock = s.sellableQty <= 0;

              return (
                <div
                  key={s.product.id}
                  className={cn(
                    "flex flex-col rounded-2xl border bg-white p-3 transition-colors",
                    inCartQty > 0 ? "border-[#111111]" : "border-[#d9d4cd]",
                    outOfStock && "opacity-55",
                  )}
                >
                  <div className="mx-auto grid h-[108px] w-full place-items-center overflow-hidden rounded-xl bg-[#f3f1ed] p-2">
                    <div className="h-[92px] w-[72px]">
                      <ProductArtwork product={s.product} />
                    </div>
                  </div>
                  <div className="mt-2.5 flex-1">
                    <div className="line-clamp-2 text-[13px] leading-snug font-semibold text-[#111111]">
                      {s.product.name}
                    </div>
                    <div className="mt-0.5 text-[11px] text-[#6f6a64]">
                      {s.product.packSize} · {outOfStock ? "Out of stock" : `${s.sellableQty} left`}
                    </div>
                  </div>

                  <div className="mt-2.5 flex items-center justify-between gap-2">
                    <div className="font-mono text-[14px] font-bold text-[#111111] tabular-nums">
                      {formatINR(unitPrice)}
                    </div>
                    {inCartQty > 0 ? (
                      <div className="inline-flex items-center gap-1 rounded-lg bg-[#111111] px-1 py-0.5 text-white">
                        <button
                          type="button"
                          onClick={() => updateQty(s.product.id, -1)}
                          aria-label={`Remove one ${s.product.name}`}
                          className="grid size-6 place-items-center rounded hover:bg-white/15"
                        >
                          <Minus className="size-3" />
                        </button>
                        <span className="min-w-[16px] text-center font-mono text-[12px] font-semibold tabular-nums">
                          {inCartQty}
                        </span>
                        <button
                          type="button"
                          onClick={() => addToCart(s)}
                          disabled={inCartQty >= s.sellableQty}
                          aria-label={`Add one more ${s.product.name}`}
                          className="grid size-6 place-items-center rounded hover:bg-white/15 disabled:opacity-40"
                        >
                          <Plus className="size-3" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => addToCart(s)}
                        disabled={outOfStock}
                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#d9d4cd] bg-white px-2.5 text-[12px] font-semibold text-[#111111] transition-colors hover:border-[#111111] disabled:cursor-not-allowed"
                      >
                        <Plus className="size-3.5" />
                        Add
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Right: Active Billing Invoice Summary */}
        <aside className="lg:sticky lg:top-20 lg:self-start">
          <div className="rounded-2xl border border-[#d9d4cd] bg-white p-5">
            <div className="flex items-center justify-between border-b border-[#e4dfd8] pb-3">
              <div className="flex items-center gap-2">
                <ReceiptText className="size-4 text-[#111111]" />
                <h2 className="font-display text-[17px] font-bold text-[#111111]">
                  Billing Invoice
                </h2>
              </div>
              {cart.length > 0 && (
                <button
                  type="button"
                  onClick={() => setCart([])}
                  className="text-[12px] font-medium text-[#b91c1c] hover:underline"
                >
                  Clear all
                </button>
              )}
            </div>

            {error && (
              <div className="mt-3 rounded-xl border border-[#e7c4c4] bg-[#fdf2f2] px-3 py-2 text-[12px] text-[#991b1b]">
                {error}
              </div>
            )}

            {/* Cart Lines */}
            {cart.length === 0 ? (
              <div className="py-10 text-center">
                <p className="text-[14px] font-medium text-[#111111]">No items in this bill yet</p>
                <p className="mt-1 text-[12px] text-[#6f6a64]">
                  Tap <strong>Add</strong> on any product to build a customer billing invoice.
                </p>
              </div>
            ) : (
              <div className="mt-3 max-h-[260px] divide-y divide-[#ece8e1] overflow-y-auto pr-1">
                {cart.map((line) => {
                  const s = summaryMap.get(line.productId);
                  if (!s) return null;
                  const baseUnit = s.earliestExpiry?.effectiveUnitPrice ?? s.product.mrp;
                  const finalUnit = Math.round(baseUnit * (1 - line.discountPercent / 100) * 100) / 100;
                  const lineTotal = Math.round(finalUnit * line.quantity * 100) / 100;

                  return (
                    <div key={line.productId} className="py-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="truncate text-[13px] font-semibold text-[#111111]">
                            {s.product.shortName}
                          </div>
                          <div className="font-mono text-[11px] text-[#6f6a64] tabular-nums">
                            {formatINR(finalUnit, 2)} × {line.quantity}
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <span className="font-mono text-[13px] font-bold text-[#111111] tabular-nums">
                            {formatINR(lineTotal, 2)}
                          </span>
                          <button
                            type="button"
                            onClick={() => removeLine(line.productId)}
                            aria-label={`Remove ${s.product.name}`}
                            className="text-[#8f8982] hover:text-[#b91c1c]"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </div>
                      </div>
                      <div className="mt-2 flex items-center justify-between gap-3">
                        <div className="inline-flex items-center gap-1 rounded-lg border border-[#d9d4cd] p-0.5">
                          <button
                            type="button"
                            onClick={() => updateQty(line.productId, -1)}
                            className="grid size-6 place-items-center rounded hover:bg-black/[0.05]"
                          >
                            <Minus className="size-3" />
                          </button>
                          <span className="min-w-[20px] text-center font-mono text-[12px] font-semibold tabular-nums">
                            {line.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateQty(line.productId, 1)}
                            disabled={line.quantity >= s.sellableQty}
                            className="grid size-6 place-items-center rounded hover:bg-black/[0.05] disabled:opacity-40"
                          >
                            <Plus className="size-3" />
                          </button>
                        </div>

                        <label className="flex items-center gap-1.5 text-[11px] text-[#6f6a64]">
                          <span>Disc %</span>
                          <input
                            type="number"
                            min="0"
                            max="90"
                            value={line.discountPercent || ""}
                            onChange={(e) => updateLineDiscount(line.productId, e.target.value)}
                            placeholder="0"
                            className="h-7 w-14 rounded-lg border border-[#d9d4cd] px-2 text-right font-mono text-[12px] text-[#111111] focus:border-[#111111] focus:outline-none"
                          />
                        </label>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Customer & Tax Controls */}
            <div className="mt-4 space-y-2.5 border-t border-[#e4dfd8] pt-4">
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Customer name"
                  className="h-9 rounded-lg border border-[#d9d4cd] bg-[#faf9f6] px-2.5 text-[12px] focus:border-[#111111] focus:outline-none"
                />
                <input
                  type="tel"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="Phone (optional)"
                  className="h-9 rounded-lg border border-[#d9d4cd] bg-[#faf9f6] px-2.5 font-mono text-[12px] focus:border-[#111111] focus:outline-none"
                />
              </div>

              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Billing note (optional)"
                className="h-9 w-full rounded-lg border border-[#d9d4cd] bg-[#faf9f6] px-2.5 text-[12px] focus:border-[#111111] focus:outline-none"
              />

              <div className="flex items-center justify-between gap-2 text-[12px]">
                <span className="text-[#6f6a64]">GST Rate</span>
                <div className="inline-flex gap-1 rounded-lg bg-[#f3f1ed] p-0.5">
                  {GST_OPTIONS.map((rate) => (
                    <button
                      key={rate}
                      type="button"
                      onClick={() => setGstRate(rate)}
                      className={cn(
                        "rounded-md px-2 py-1 font-mono text-[11px] font-medium transition-colors",
                        gstRate === rate ? "bg-[#111111] text-white" : "text-[#6f6a64] hover:text-[#111111]",
                      )}
                    >
                      {rate}%
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 text-[12px]">
                <span className="text-[#6f6a64]">Payment</span>
                <div className="inline-flex gap-1 rounded-lg bg-[#f3f1ed] p-0.5">
                  {(["UPI", "CASH", "CARD"] as PaymentMethod[]).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setPaymentMethod(mode)}
                      className={cn(
                        "rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors",
                        paymentMethod === mode
                          ? "bg-[#111111] text-white"
                          : "text-[#6f6a64] hover:text-[#111111]",
                      )}
                    >
                      {mode === "UPI" ? "UPI / QR" : mode === "CASH" ? "Cash" : "Card"}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Totals Breakdown */}
            <div className="mt-4 space-y-1.5 border-t border-[#e4dfd8] pt-3.5 text-[13px]">
              <div className="flex justify-between text-[#6f6a64]">
                <span>MRP Subtotal ({billSummary.totalUnits} units)</span>
                <span className="font-mono tabular-nums">{formatINR(billSummary.subtotalMrp, 2)}</span>
              </div>
              {billSummary.totalDiscount > 0 && (
                <div className="flex justify-between text-[#15803d]">
                  <span>Discount Saved</span>
                  <span className="font-mono tabular-nums">
                    -{formatINR(billSummary.totalDiscount, 2)}
                  </span>
                </div>
              )}
              {gstRate > 0 && (
                <div className="flex justify-between text-[#6f6a64]">
                  <span>GST ({gstRate}%)</span>
                  <span className="font-mono tabular-nums">
                    +{formatINR(billSummary.gstAmount, 2)}
                  </span>
                </div>
              )}
              <div className="flex items-baseline justify-between border-t-2 border-[#111111] pt-2 text-[17px] font-bold text-[#111111]">
                <span>Total Bill</span>
                <span className="font-mono tabular-nums">{formatINR(billSummary.grandTotal, 2)}</span>
              </div>
            </div>

            {/* Primary Checkout Actions */}
            <div className="mt-4 space-y-2">
              <button
                type="button"
                disabled={cart.length === 0 || submitting}
                onClick={handlePrimaryCheckout}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#111111] px-4 text-[14px] font-semibold text-white transition-transform active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45"
              >
                {paymentMethod === "UPI" ? (
                  <>
                    <QrCode className="size-4" />
                    Pay via Razorpay / UPI QR
                  </>
                ) : (
                  <>
                    <CreditCard className="size-4" />
                    {submitting ? "Generating Invoice..." : `Issue ${paymentMethod} Invoice`}
                  </>
                )}
              </button>

              {paymentMethod === "UPI" && cart.length > 0 && (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void finalizeBill("CASH")}
                  className="h-9 w-full rounded-lg text-[12px] font-medium text-[#6f6a64] underline underline-offset-4 hover:text-[#111111]"
                >
                  Or mark paid in Cash &amp; issue invoice
                </button>
              )}
            </div>
          </div>
        </aside>
      </div>

      {/* Razorpay / UPI QR Modal */}
      <PaymentQrModal
        open={qrOpen}
        amountInr={billSummary.grandTotal}
        storeName={storeProfile.storeName}
        upiId={storeProfile.upiId || "shelfpulse@upi"}
        description={`${billSummary.totalUnits} item(s) · ShelfPulse Billing`}
        receiptRef={receiptRef}
        customerName={customerName}
        customerPhone={customerPhone}
        onSaveUpiId={onSaveUpiId}
        onPaymentConfirmed={async ({ method, paymentRef }) => {
          await finalizeBill(method, paymentRef);
        }}
        onClose={() => setQrOpen(false)}
      />
    </div>
  );
}
