import { daysUntil } from "@/lib/utils";
import type {
  AlertRules,
  BatchWithStatus,
  ExpiryStatus,
  FefoAllocation,
  InventoryBatch,
  Product,
  ProductSummary,
  SaleLogEntry,
} from "@/types/inventory";

export function classifyExpiry(daysLeft: number, rules: AlertRules): ExpiryStatus {
  if (daysLeft < 0) return "EXPIRED";
  if (daysLeft <= rules.expiringSoonDays) return "EXPIRING_SOON";
  if (daysLeft <= rules.watchlistDays) return "WATCHLIST";
  return "SAFE";
}

export function getStatusLabel(status: ExpiryStatus | "OUT_OF_STOCK"): string {
  switch (status) {
    case "EXPIRED":
      return "Expired";
    case "EXPIRING_SOON":
      return "Expiring Soon";
    case "WATCHLIST":
      return "Watchlist";
    case "SAFE":
      return "Safe";
    case "OUT_OF_STOCK":
      return "Out of Stock";
  }
}

export function getStatusColorClass(status: ExpiryStatus | "OUT_OF_STOCK"): string {
  switch (status) {
    case "EXPIRED":
      return "text-[#b91c1c]";
    case "EXPIRING_SOON":
      return "text-[#b45309]";
    case "WATCHLIST":
      return "text-[#0369a1]";
    case "SAFE":
      return "text-[#15803d]";
    case "OUT_OF_STOCK":
      return "text-[#6f6a64]";
  }
}

export function getStatusSurfaceClass(status: ExpiryStatus | "OUT_OF_STOCK"): string {
  switch (status) {
    case "EXPIRED":
      return "bg-[#fef2f2] text-[#991b1b] border-[#fecaca]";
    case "EXPIRING_SOON":
      return "bg-[#fffbeb] text-[#92400e] border-[#fde68a]";
    case "WATCHLIST":
      return "bg-[#f0f9ff] text-[#075985] border-[#bae6fd]";
    case "SAFE":
      return "bg-[#f0fdf4] text-[#166534] border-[#bbf7d0]";
    case "OUT_OF_STOCK":
      return "bg-[#f3f1ed] text-[#6f6a64] border-[#d9d4cd]";
  }
}

export function enrichBatches(
  batches: InventoryBatch[],
  products: Product[],
  rules: AlertRules,
): BatchWithStatus[] {
  const productMap = new Map(products.map((p) => [p.id, p]));
  return batches
    .filter((b) => b.status === "ACTIVE" && b.remainingQty > 0)
    .map((b) => {
      const daysLeft = daysUntil(b.expiryDate);
      const expiryStatus = classifyExpiry(daysLeft, rules);
      const effectiveUnitPrice =
        Math.round(b.mrp * (1 - Math.max(0, Math.min(95, b.discountPercent)) / 100) * 100) / 100;
      return {
        ...b,
        product: productMap.get(b.productId),
        daysLeft,
        expiryStatus,
        effectiveUnitPrice,
        stockValue: Math.round(effectiveUnitPrice * b.remainingQty * 100) / 100,
      };
    })
    .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));
}

export function buildProductSummaries(
  products: Product[],
  batches: InventoryBatch[],
  sales: SaleLogEntry[],
  rules: AlertRules,
): ProductSummary[] {
  const enriched = enrichBatches(batches, products, rules);
  const now = Date.now();
  const windowMs = rules.slowMoverMinDays * 24 * 60 * 60 * 1000;

  const recentSalesByProduct = new Map<string, number>();
  for (const s of sales) {
    const t = new Date(s.soldAt).getTime();
    if (now - t <= windowMs) {
      recentSalesByProduct.set(
        s.productId,
        (recentSalesByProduct.get(s.productId) ?? 0) + s.quantitySold,
      );
    }
  }

  return products.map((product) => {
    const allProductBatches = enriched.filter((b) => b.productId === product.id);
    const activeBatches = allProductBatches.filter((b) => b.expiryStatus !== "EXPIRED");
    const expiredBatches = allProductBatches.filter((b) => b.expiryStatus === "EXPIRED");

    const sellableQty = activeBatches.reduce((sum, b) => sum + b.remainingQty, 0);
    const expiredQty = expiredBatches.reduce((sum, b) => sum + b.remainingQty, 0);
    const earliestExpiry = activeBatches[0] ?? expiredBatches[0];

    let worstStatus: ExpiryStatus | "OUT_OF_STOCK" = "OUT_OF_STOCK";
    if (expiredBatches.length > 0) worstStatus = "EXPIRED";
    else if (activeBatches.some((b) => b.expiryStatus === "EXPIRING_SOON"))
      worstStatus = "EXPIRING_SOON";
    else if (activeBatches.some((b) => b.expiryStatus === "WATCHLIST")) worstStatus = "WATCHLIST";
    else if (activeBatches.length > 0) worstStatus = "SAFE";

    const recentUnitsSold14d = recentSalesByProduct.get(product.id) ?? 0;
    const dailyVelocity = recentUnitsSold14d / Math.max(1, rules.slowMoverMinDays);
    const daysOfCover = dailyVelocity > 0 ? Math.round((sellableQty / dailyVelocity) * 10) / 10 : null;

    const needsRestock =
      sellableQty <= product.reorderThreshold ||
      (daysOfCover !== null && daysOfCover < rules.restockCoverDays);

    const isSlowMover =
      sellableQty >= Math.max(4, product.reorderThreshold) &&
      recentUnitsSold14d <= rules.slowMoverMaxUnits;

    return {
      product,
      activeBatches,
      expiredBatches,
      sellableQty,
      expiredQty,
      earliestExpiry,
      worstStatus,
      recentUnitsSold14d,
      dailyVelocity: Math.round(dailyVelocity * 100) / 100,
      daysOfCover,
      needsRestock,
      isSlowMover,
    };
  });
}

export function previewFefoAllocation(
  productId: string,
  requestedQty: number,
  batches: InventoryBatch[],
  products: Product[],
  rules: AlertRules,
  extraDiscountPercent = 0,
  preferredBatchId?: string,
): { allocations: FefoAllocation[]; shortfall: number } {
  const enriched = enrichBatches(batches, products, rules).filter(
    (b) => b.productId === productId && b.expiryStatus !== "EXPIRED",
  );

  // If a specific batch is selected (e.g., clearance from Expiry Center), prioritize it first
  const ordered = preferredBatchId
    ? [
        ...enriched.filter((b) => b.id === preferredBatchId),
        ...enriched.filter((b) => b.id !== preferredBatchId),
      ]
    : enriched;

  const allocations: FefoAllocation[] = [];
  let remaining = Math.max(0, requestedQty);

  for (const batch of ordered) {
    if (remaining <= 0) break;
    const takeQty = Math.min(batch.remainingQty, remaining);
    const effectiveDiscount = Math.max(batch.discountPercent, extraDiscountPercent);
    const unitPrice = Math.round(batch.mrp * (1 - Math.min(95, effectiveDiscount) / 100) * 100) / 100;
    allocations.push({
      batch,
      takeQty,
      unitPrice,
      lineTotal: Math.round(unitPrice * takeQty * 100) / 100,
    });
    remaining -= takeQty;
  }

  return { allocations, shortfall: remaining };
}

export function formatDaysLeft(daysLeft: number): string {
  if (daysLeft < 0) {
    const abs = Math.abs(daysLeft);
    return abs === 1 ? "Expired 1 day ago" : `Expired ${abs}d ago`;
  }
  if (daysLeft === 0) return "Expires today";
  if (daysLeft === 1) return "1 day left";
  return `${daysLeft}d left`;
}
