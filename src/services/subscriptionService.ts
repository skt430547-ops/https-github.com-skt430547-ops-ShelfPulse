export type SubscriptionCycle = "MONTHLY" | "ANNUAL";

export interface SubscriptionPlanConfig {
  cycle: SubscriptionCycle;
  name: string;
  basePriceInr: number;
  discountPercent: number;
  finalPriceInr: number;
  durationDays: number;
  offerCode?: string;
  monthlyEquivalentInr: number;
  savingsVsMonthlyInr: number;
  features: string[];
}

export interface ActiveSubscription {
  cycle: SubscriptionCycle;
  planName: string;
  amountPaidInr: number;
  basePriceInr: number;
  discountPercent: number;
  paymentMethod: "UPI" | "CARD";
  paymentRef: string;
  activatedAt: string;
  expiresAt: string;
}

export const SUBSCRIPTION_PLANS: Record<SubscriptionCycle, SubscriptionPlanConfig> = {
  MONTHLY: {
    cycle: "MONTHLY",
    name: "Premium Monthly",
    basePriceInr: 200,
    discountPercent: 0,
    finalPriceInr: 200,
    durationDays: 30,
    monthlyEquivalentInr: 200,
    savingsVsMonthlyInr: 0,
    features: [
      "Unlimited products, batches & FEFO expiry alerts",
      "Barcode & QR code camera scanner",
      "Multi-item Billing & printable GST invoices",
      "Buy / Sell profit tracking & CSV exports",
      "Razorpay / UPI QR payment generation",
    ],
  },
  ANNUAL: {
    cycle: "ANNUAL",
    name: "Premium Annual",
    basePriceInr: 2000,
    discountPercent: 20,
    finalPriceInr: 1600,
    durationDays: 365,
    offerCode: "SAVE20",
    monthlyEquivalentInr: 133,
    savingsVsMonthlyInr: 800,
    features: [
      "Everything in Premium Monthly",
      "20% off annual offer (₹1,600 instead of ₹2,000)",
      "Save ₹800/year vs ₹200/month billing",
      "Priority store backup & invoice archive",
      "Multi-batch clearance markdown tools",
    ],
  },
};

const STORAGE_KEY = "shelfpulse_subscription_v1";

export function loadActiveSubscription(): ActiveSubscription | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ActiveSubscription>;
    if (
      !parsed ||
      (parsed.cycle !== "MONTHLY" && parsed.cycle !== "ANNUAL") ||
      typeof parsed.expiresAt !== "string"
    ) {
      return null;
    }
    return parsed as ActiveSubscription;
  } catch {
    return null;
  }
}

export function saveActiveSubscription(params: {
  cycle: SubscriptionCycle;
  applyOffer: boolean;
  paymentMethod: "UPI" | "CARD";
  paymentRef: string;
}): ActiveSubscription {
  const plan = SUBSCRIPTION_PLANS[params.cycle];
  const discountPercent = params.cycle === "ANNUAL" && params.applyOffer ? plan.discountPercent : 0;
  const amountPaidInr =
    params.cycle === "ANNUAL"
      ? discountPercent > 0
        ? plan.finalPriceInr
        : plan.basePriceInr
      : plan.basePriceInr;

  const now = new Date();
  const expires = new Date(now.getTime() + plan.durationDays * 24 * 60 * 60 * 1000);

  const sub: ActiveSubscription = {
    cycle: params.cycle,
    planName: plan.name,
    amountPaidInr,
    basePriceInr: plan.basePriceInr,
    discountPercent,
    paymentMethod: params.paymentMethod,
    paymentRef: params.paymentRef,
    activatedAt: now.toISOString(),
    expiresAt: expires.toISOString(),
  };

  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(sub));
  } catch {
    // Ignore storage quota issues
  }

  return sub;
}

export function clearActiveSubscription(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function getSubscriptionDaysLeft(sub: ActiveSubscription | null): number {
  if (!sub) return 0;
  const diffMs = new Date(sub.expiresAt).getTime() - Date.now();
  return Math.max(0, Math.ceil(diffMs / (24 * 60 * 60 * 1000)));
}
