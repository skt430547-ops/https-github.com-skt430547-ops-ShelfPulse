import { useState } from "react";
import { Check, Crown, QrCode, ReceiptText, ShieldCheck, Tag } from "lucide-react";
import { PaymentQrModal } from "@/components/PaymentQrModal";
import {
  clearActiveSubscription,
  getSubscriptionDaysLeft,
  loadActiveSubscription,
  saveActiveSubscription,
  SUBSCRIPTION_PLANS,
  type ActiveSubscription,
  type SubscriptionCycle,
} from "@/services/subscriptionService";
import { cn, formatDateTime, formatINR } from "@/lib/utils";
import type { Invoice, StoreProfile } from "@/types/inventory";

interface PricingViewProps {
  storeProfile: StoreProfile;
  customerName?: string;
  customerPhone?: string;
  onSaveUpiId: (upiId: string) => Promise<void>;
  onSubscriptionPaid: (sub: ActiveSubscription, receipt: Invoice) => void;
}

export function PricingView({
  storeProfile,
  customerName,
  customerPhone,
  onSaveUpiId,
  onSubscriptionPaid,
}: PricingViewProps) {
  const [activeSub, setActiveSub] = useState<ActiveSubscription | null>(() =>
    loadActiveSubscription(),
  );
  const [applyAnnualOffer, setApplyAnnualOffer] = useState(true);
  const [checkoutCycle, setCheckoutCycle] = useState<SubscriptionCycle | null>(null);
  const [receiptRef, setReceiptRef] = useState(() => `SUB-${Date.now().toString().slice(-6)}`);

  const monthly = SUBSCRIPTION_PLANS.MONTHLY;
  const annual = SUBSCRIPTION_PLANS.ANNUAL;
  const annualCharge = applyAnnualOffer ? annual.finalPriceInr : annual.basePriceInr;
  const annualMonthlyEq = Math.round(annualCharge / 12);
  const annualDiscountAmount = applyAnnualOffer ? annual.basePriceInr - annual.finalPriceInr : 0;

  const daysLeft = getSubscriptionDaysLeft(activeSub);
  const isCurrentActive = Boolean(activeSub && daysLeft > 0);

  const selectedPlan = checkoutCycle ? SUBSCRIPTION_PLANS[checkoutCycle] : null;
  const checkoutAmount =
    checkoutCycle === "ANNUAL" ? annualCharge : checkoutCycle === "MONTHLY" ? monthly.finalPriceInr : 0;

  const startCheckout = (cycle: SubscriptionCycle) => {
    setReceiptRef(`SUB-${cycle === "ANNUAL" ? "YR" : "MO"}-${Date.now().toString().slice(-6)}`);
    setCheckoutCycle(cycle);
  };

  const buildSubscriptionReceipt = (sub: ActiveSubscription): Invoice => {
    const now = sub.activatedAt;
    const expiryDate = sub.expiresAt.slice(0, 10);
    return {
      id: `sub_inv_${Date.now()}`,
      invoiceNumber: receiptRef,
      issuedAt: now,
      customerName: customerName?.trim() || storeProfile.storeName,
      customerPhone: customerPhone?.trim() || storeProfile.phone,
      paymentMethod: sub.paymentMethod,
      paymentStatus: "PAID",
      paymentRef: sub.paymentRef,
      notes:
        sub.discountPercent > 0
          ? `${sub.discountPercent}% off annual offer (SAVE20) applied. Valid until ${expiryDate}.`
          : `Valid until ${expiryDate}.`,
      items: [
        {
          id: `sub_item_${Date.now()}`,
          productId: sub.cycle === "ANNUAL" ? "plan_annual" : "plan_monthly",
          productName: `ShelfPulse ${sub.planName} Subscription`,
          barcode: sub.cycle === "ANNUAL" ? "PLAN-ANNUAL-20" : "PLAN-MONTHLY",
          packSize: sub.cycle === "ANNUAL" ? "12 Months" : "1 Month",
          batchId: sub.cycle,
          batchNumber: sub.cycle === "ANNUAL" ? "365-DAY" : "30-DAY",
          expiryDate,
          quantity: 1,
          mrp: sub.basePriceInr,
          discountPercent: sub.discountPercent,
          unitPrice: sub.amountPaidInr,
          lineTotal: sub.amountPaidInr,
        },
      ],
      subtotalMrp: sub.basePriceInr,
      totalDiscount: Math.max(0, sub.basePriceInr - sub.amountPaidInr),
      grandTotal: sub.amountPaidInr,
      totalUnits: 1,
      storeSnapshot: {
        ...storeProfile,
        footerNote: "ShelfPulse Premium Subscription Receipt. Thank you for upgrading!",
      },
    };
  };

  return (
    <div className="mx-auto w-full max-w-[960px] px-4 pt-6 pb-24 sm:px-6">
      <div className="pb-6 text-center sm:text-left">
        <div className="inline-flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-[0.06em] text-[#6f6a64]">
          <Crown className="size-3.5 text-[#111111]" />
          Premium Only Pricing
        </div>
        <h1 className="mt-2 font-display text-[clamp(26px,3.4vw,36px)] leading-[1.1] font-bold tracking-[-0.03em] text-[#111111]">
          Simple Premium Plans
        </h1>
        <p className="mt-2 max-w-[540px] text-[14px] leading-relaxed text-[#6f6a64]">
          Choose Monthly at <strong>₹200</strong> or Annual at <strong>₹2,000</strong> with a{" "}
          <strong>20% off offer</strong>. Pay securely via Razorpay / UPI QR right inside the app.
        </p>
      </div>

      {/* Active Subscription Banner */}
      {isCurrentActive && activeSub && (
        <section className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#15803d]/35 bg-white p-5">
          <div className="flex items-start gap-3">
            <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#15803d]/12 text-[#15803d]">
              <ShieldCheck className="size-5" />
            </div>
            <div>
              <div className="font-display text-[16px] font-bold text-[#111111]">
                {activeSub.planName} Active
              </div>
              <div className="mt-0.5 text-[12px] text-[#6f6a64]">
                Paid {formatINR(activeSub.amountPaidInr)} · Ref{" "}
                <span className="font-mono font-medium text-[#111111]">{activeSub.paymentRef}</span>{" "}
                · {daysLeft} day(s) remaining (renew after {formatDateTime(activeSub.expiresAt)})
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onSubscriptionPaid(activeSub, buildSubscriptionReceipt(activeSub))}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#d9d4cd] bg-white px-3 text-[12px] font-medium text-[#111111] hover:border-[#111111]"
            >
              <ReceiptText className="size-3.5" />
              Receipt
            </button>
            <button
              type="button"
              onClick={() => {
                clearActiveSubscription();
                setActiveSub(null);
              }}
              className="h-9 rounded-lg px-2.5 text-[12px] font-medium text-[#6f6a64] hover:text-[#b91c1c]"
            >
              Reset
            </button>
          </div>
        </section>
      )}

      {/* 20% Off Offer Toggle */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#d9d4cd] bg-white px-5 py-3.5">
        <div className="flex items-center gap-2.5">
          <Tag className="size-4 text-[#15803d]" />
          <div>
            <div className="text-[13px] font-semibold text-[#111111]">
              Annual 20% Off Offer (<span className="font-mono">SAVE20</span>)
            </div>
            <div className="text-[12px] text-[#6f6a64]">
              Save {formatINR(annual.basePriceInr - annual.finalPriceInr)} off the ₹2,000 annual charge
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setApplyAnnualOffer((v) => !v)}
          className={cn(
            "h-9 rounded-xl px-4 text-[12px] font-semibold transition-colors",
            applyAnnualOffer
              ? "bg-[#15803d] text-white"
              : "border border-[#d9d4cd] bg-[#f8f6f2] text-[#111111] hover:border-[#111111]",
          )}
        >
          {applyAnnualOffer ? "20% Off Applied" : "Apply 20% Off"}
        </button>
      </div>

      {/* Two Premium Plan Cards ONLY */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        {/* Monthly Premium Plan */}
        <article className="flex flex-col rounded-3xl border border-[#d9d4cd] bg-white p-6">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="font-display text-[20px] font-bold text-[#111111]">{monthly.name}</h2>
            <span className="text-[12px] font-medium text-[#6f6a64]">30 days</span>
          </div>

          <div className="mt-5 flex items-baseline gap-1.5">
            <span className="font-mono text-[42px] leading-none font-bold tracking-[-0.03em] text-[#111111] tabular-nums">
              ₹200
            </span>
            <span className="text-[14px] text-[#6f6a64]">/ month</span>
          </div>
          <p className="mt-2 text-[13px] text-[#6f6a64]">
            Flexible monthly billing. Renew anytime via UPI QR or Razorpay.
          </p>

          <ul className="mt-6 flex-1 space-y-2.5 border-t border-[#e4dfd8] pt-5 text-[13px] text-[#2c2824]">
            {monthly.features.map((feat) => (
              <li key={feat} className="flex items-start gap-2.5">
                <Check className="mt-0.5 size-4 shrink-0 text-[#111111]" strokeWidth={2.2} />
                <span>{feat}</span>
              </li>
            ))}
          </ul>

          <button
            type="button"
            onClick={() => startCheckout("MONTHLY")}
            className="mt-6 flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-[#111111] bg-white px-4 text-[14px] font-semibold text-[#111111] transition-colors hover:bg-[#111111] hover:text-white active:scale-[0.99]"
          >
            <QrCode className="size-4" />
            Pay ₹200 Monthly
          </button>
        </article>

        {/* Annual Premium Plan (Best Value — ₹2,000 with 20% Off Offer) */}
        <article className="flex flex-col rounded-3xl border-2 border-[#111111] bg-[#111111] p-6 text-white">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="font-display text-[20px] font-bold text-white">{annual.name}</h2>
            <span className="font-mono text-[12px] font-semibold text-[#86efac]">
              {applyAnnualOffer ? "20% OFF" : "365 days"}
            </span>
          </div>

          <div className="mt-5 flex flex-wrap items-baseline gap-2">
            <span className="font-mono text-[42px] leading-none font-bold tracking-[-0.03em] text-white tabular-nums">
              {formatINR(annualCharge)}
            </span>
            <span className="text-[14px] text-white/65">/ year</span>
            {applyAnnualOffer && (
              <span className="font-mono text-[16px] text-white/50 line-through tabular-nums">
                {formatINR(annual.basePriceInr)}
              </span>
            )}
          </div>

          <p className="mt-2 text-[13px] text-white/75 tabular-nums">
            {applyAnnualOffer ? (
              <>
                Just <strong className="text-white">₹{annualMonthlyEq}/month</strong> · Save{" "}
                <strong className="text-[#86efac]">{formatINR(annualDiscountAmount)}</strong> (20% off
                ₹2,000) &amp;{" "}
                <strong className="text-[#86efac]">
                  {formatINR(monthly.basePriceInr * 12 - annualCharge)}
                </strong>{" "}
                vs monthly billing.
              </>
            ) : (
              <>
                Regular annual charge ₹2,000 (saves ₹400 vs ₹200 × 12). Enable{" "}
                <strong className="text-white">SAVE20</strong> above to pay ₹1,600.
              </>
            )}
          </p>

          <ul className="mt-6 flex-1 space-y-2.5 border-t border-white/15 pt-5 text-[13px] text-white/90">
            {annual.features.map((feat) => (
              <li key={feat} className="flex items-start gap-2.5">
                <Check className="mt-0.5 size-4 shrink-0 text-[#86efac]" strokeWidth={2.2} />
                <span>{feat}</span>
              </li>
            ))}
          </ul>

          <button
            type="button"
            onClick={() => startCheckout("ANNUAL")}
            className="mt-6 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-white px-4 text-[14px] font-semibold text-[#111111] transition-transform hover:bg-[#f3f1ed] active:scale-[0.99]"
          >
            <QrCode className="size-4" />
            Pay {formatINR(annualCharge)} Annually
          </button>
        </article>
      </div>

      {/* Pricing Transparency Summary Line */}
      <p className="mt-5 text-center text-[12px] text-[#6f6a64]">
        Only two premium plans: Monthly ₹200/- and Annual ₹2,000/- (₹1,600/- with 20% off offer). No
        hidden tiers or surprise charges.
      </p>

      {/* Razorpay / UPI QR Payment Modal */}
      <PaymentQrModal
        open={Boolean(checkoutCycle && selectedPlan)}
        amountInr={checkoutAmount}
        storeName={storeProfile.storeName}
        upiId={storeProfile.upiId || "shelfpulse@upi"}
        description={
          checkoutCycle === "ANNUAL"
            ? applyAnnualOffer
              ? "Premium Annual (20% Off Offer SAVE20)"
              : "Premium Annual (365 days)"
            : "Premium Monthly (30 days)"
        }
        receiptRef={receiptRef}
        customerName={customerName}
        customerPhone={customerPhone}
        onSaveUpiId={onSaveUpiId}
        onPaymentConfirmed={async ({ method, paymentRef }) => {
          if (!checkoutCycle) return;
          const saved = saveActiveSubscription({
            cycle: checkoutCycle,
            applyOffer: checkoutCycle === "ANNUAL" && applyAnnualOffer,
            paymentMethod: method,
            paymentRef,
          });
          setActiveSub(saved);
          const receipt = buildSubscriptionReceipt(saved);
          setCheckoutCycle(null);
          onSubscriptionPaid(saved, receipt);
        }}
        onClose={() => setCheckoutCycle(null)}
      />
    </div>
  );
}
