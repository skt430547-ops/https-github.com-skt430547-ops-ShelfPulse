import { formatDayMonth } from "@/lib/utils";
import type {
  AlertRules,
  InventoryBatch,
  Product,
  ProductSummary,
  SaleLogEntry,
} from "@/types/inventory";
import { buildProductSummaries, enrichBatches } from "@/services/expiryEngine";

export interface TopProductPoint {
  productId: string;
  name: string;
  unitsSold: number;
  revenue: number;
}

export interface TrendPoint {
  dateKey: string;
  label: string;
  revenue: number;
  units: number;
}

export interface AnalyticsSnapshot {
  totalRevenue: number;
  totalUnitsSold: number;
  atRiskValue: number;
  restockCount: number;
  slowMoverCount: number;
  topProducts: TopProductPoint[];
  trendSeries: TrendPoint[];
  restockItems: ProductSummary[];
  slowMovers: ProductSummary[];
  filteredSales: SaleLogEntry[];
}

export function computeAnalytics(
  products: Product[],
  batches: InventoryBatch[],
  sales: SaleLogEntry[],
  rules: AlertRules,
  rangeDays: 7 | 14 | 30,
): AnalyticsSnapshot {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const cutoff = new Date(startOfToday);
  cutoff.setDate(cutoff.getDate() - (rangeDays - 1));

  const filteredSales = sales
    .filter((s) => new Date(s.soldAt).getTime() >= cutoff.getTime())
    .sort((a, b) => new Date(b.soldAt).getTime() - new Date(a.soldAt).getTime());

  const totalRevenue =
    Math.round(filteredSales.reduce((sum, s) => sum + s.totalAmount, 0) * 100) / 100;
  const totalUnitsSold = filteredSales.reduce((sum, s) => sum + s.quantitySold, 0);

  // Top-selling products
  const byProduct = new Map<string, TopProductPoint>();
  const productMap = new Map(products.map((p) => [p.id, p]));
  for (const s of filteredSales) {
    const prod = productMap.get(s.productId);
    const shortName = prod?.shortName ?? s.productName;
    const prev = byProduct.get(s.productId) ?? {
      productId: s.productId,
      name: shortName,
      unitsSold: 0,
      revenue: 0,
    };
    prev.unitsSold += s.quantitySold;
    prev.revenue = Math.round((prev.revenue + s.totalAmount) * 100) / 100;
    byProduct.set(s.productId, prev);
  }
  const topProducts = Array.from(byProduct.values())
    .sort((a, b) => b.unitsSold - a.unitsSold || b.revenue - a.revenue)
    .slice(0, 7);

  // Daily trend series
  const trendMap = new Map<string, TrendPoint>();
  for (let i = rangeDays - 1; i >= 0; i--) {
    const d = new Date(startOfToday);
    d.setDate(d.getDate() - i);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    trendMap.set(key, {
      dateKey: key,
      label: formatDayMonth(key + "T00:00:00"),
      revenue: 0,
      units: 0,
    });
  }

  for (const s of filteredSales) {
    const d = new Date(s.soldAt);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const point = trendMap.get(key);
    if (point) {
      point.revenue = Math.round((point.revenue + s.totalAmount) * 100) / 100;
      point.units += s.quantitySold;
    }
  }
  const trendSeries = Array.from(trendMap.values());

  // At-risk inventory value (Expired + Expiring Soon)
  const enriched = enrichBatches(batches, products, rules);
  const atRiskValue =
    Math.round(
      enriched
        .filter((b) => b.expiryStatus === "EXPIRED" || b.expiryStatus === "EXPIRING_SOON")
        .reduce((sum, b) => sum + b.stockValue, 0) * 100,
    ) / 100;

  // Restock needed & slow movers
  const summaries = buildProductSummaries(products, batches, sales, rules);
  const restockItems = summaries
    .filter((s) => s.needsRestock)
    .sort((a, b) => (a.daysOfCover ?? 0) - (b.daysOfCover ?? 0));
  const slowMovers = summaries
    .filter((s) => s.isSlowMover)
    .sort((a, b) => b.sellableQty - a.sellableQty);

  return {
    totalRevenue,
    totalUnitsSold,
    atRiskValue,
    restockCount: restockItems.length,
    slowMoverCount: slowMovers.length,
    topProducts,
    trendSeries,
    restockItems,
    slowMovers,
    filteredSales,
  };
}

export type DemandTier = "MAXIMUM" | "FREQUENT" | "REGULAR" | "LOW";

export interface ProductFrequencyMetric {
  product: Product;
  timesBought: number;
  totalUnitsSold: number;
  revenue: number;
  avgUnitsPerBuy: number;
  shareOfOrdersPct: number;
  avgDaysBetweenBuys: number | null;
  lastBoughtAt: string | null;
  sellableQty: number;
  needsRestock: boolean;
  isSlowMover: boolean;
  demandTier: DemandTier;
  nextAction: "Restock Now" | "Keep Stocked" | "Monitor" | "Run Clearance";
  orderDates: string[];
}

export interface DayFrequencyPoint {
  day: string;
  orders: number;
  units: number;
}

export interface MostBoughtAnalysis {
  rankedProducts: ProductFrequencyMetric[];
  maxBoughtProduct: ProductFrequencyMetric | null;
  totalOrders: number;
  totalUnits: number;
  tierBuckets: Record<DemandTier, ProductFrequencyMetric[]>;
  allDayOfWeek: DayFrequencyPoint[];
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function computeMostBoughtAnalysis(
  products: Product[],
  batches: InventoryBatch[],
  sales: SaleLogEntry[],
  rules: AlertRules,
  rangeDays: 7 | 14 | 30,
): MostBoughtAnalysis {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const cutoff = new Date(startOfToday);
  cutoff.setDate(cutoff.getDate() - (rangeDays - 1));

  const filteredSales = sales.filter(
    (s) => new Date(s.soldAt).getTime() >= cutoff.getTime(),
  );

  const summaries = buildProductSummaries(products, batches, sales, rules);
  const summaryMap = new Map(summaries.map((s) => [s.product.id, s]));

  const salesByProduct = new Map<string, SaleLogEntry[]>();
  const allDayCounts = WEEKDAYS.map((day) => ({ day, orders: 0, units: 0 }));

  for (const s of filteredSales) {
    const list = salesByProduct.get(s.productId) ?? [];
    list.push(s);
    salesByProduct.set(s.productId, list);

    const dow = new Date(s.soldAt).getDay();
    if (allDayCounts[dow]) {
      allDayCounts[dow].orders += 1;
      allDayCounts[dow].units += s.quantitySold;
    }
  }

  const totalOrders = filteredSales.length;
  const totalUnits = filteredSales.reduce((sum, s) => sum + s.quantitySold, 0);

  const prelim = products.map((product) => {
    const entries = (salesByProduct.get(product.id) ?? []).sort(
      (a, b) => new Date(a.soldAt).getTime() - new Date(b.soldAt).getTime(),
    );
    const timesBought = entries.length;
    const totalUnitsSold = entries.reduce((sum, e) => sum + e.quantitySold, 0);
    const revenue =
      Math.round(entries.reduce((sum, e) => sum + e.totalAmount, 0) * 100) / 100;
    const avgUnitsPerBuy =
      timesBought > 0 ? Math.round((totalUnitsSold / timesBought) * 10) / 10 : 0;
    const shareOfOrdersPct =
      totalOrders > 0 ? Math.round((timesBought / totalOrders) * 1000) / 10 : 0;

    let avgDaysBetweenBuys: number | null = null;
    if (entries.length >= 2) {
      const firstMs = new Date(entries[0].soldAt).getTime();
      const lastMs = new Date(entries[entries.length - 1].soldAt).getTime();
      const diffDays = (lastMs - firstMs) / (1000 * 60 * 60 * 24);
      avgDaysBetweenBuys =
        Math.round(Math.max(0.1, diffDays / (entries.length - 1)) * 10) / 10;
    }

    const summary = summaryMap.get(product.id);
    return {
      product,
      timesBought,
      totalUnitsSold,
      revenue,
      avgUnitsPerBuy,
      shareOfOrdersPct,
      avgDaysBetweenBuys,
      lastBoughtAt: entries.length > 0 ? entries[entries.length - 1].soldAt : null,
      sellableQty: summary?.sellableQty ?? 0,
      needsRestock: summary?.needsRestock ?? false,
      isSlowMover: summary?.isSlowMover ?? false,
      orderDates: entries.map((e) => e.soldAt),
    };
  });

  const sorted = prelim.sort(
    (a, b) =>
      b.timesBought - a.timesBought ||
      b.totalUnitsSold - a.totalUnitsSold ||
      b.revenue - a.revenue,
  );

  const maxTimes = sorted[0]?.timesBought ?? 0;

  const rankedProducts: ProductFrequencyMetric[] = sorted.map((item) => {
    const ratio = maxTimes > 0 ? item.timesBought / maxTimes : 0;
    let demandTier: DemandTier = "LOW";
    if (item.timesBought > 0 && ratio >= 0.65) demandTier = "MAXIMUM";
    else if (item.timesBought > 0 && ratio >= 0.35) demandTier = "FREQUENT";
    else if (item.timesBought > 0) demandTier = "REGULAR";

    let nextAction: ProductFrequencyMetric["nextAction"] = "Monitor";
    if (demandTier === "MAXIMUM" || item.needsRestock) nextAction = "Restock Now";
    else if (demandTier === "FREQUENT") nextAction = "Keep Stocked";
    else if (demandTier === "LOW" && item.sellableQty >= item.product.reorderThreshold)
      nextAction = "Run Clearance";

    return {
      ...item,
      demandTier,
      nextAction,
    };
  });

  const tierBuckets: Record<DemandTier, ProductFrequencyMetric[]> = {
    MAXIMUM: rankedProducts.filter((r) => r.demandTier === "MAXIMUM"),
    FREQUENT: rankedProducts.filter((r) => r.demandTier === "FREQUENT"),
    REGULAR: rankedProducts.filter((r) => r.demandTier === "REGULAR"),
    LOW: rankedProducts.filter((r) => r.demandTier === "LOW"),
  };

  // Order Mon -> Sun for readability
  const monToSun = [
    ...allDayCounts.slice(1),
    allDayCounts[0],
  ];

  return {
    rankedProducts,
    maxBoughtProduct: rankedProducts.find((p) => p.timesBought > 0) ?? null,
    totalOrders,
    totalUnits,
    tierBuckets,
    allDayOfWeek: monToSun,
  };
}

export function computeProductDayRhythm(orderDates: string[]): DayFrequencyPoint[] {
  const counts = WEEKDAYS.map((day) => ({ day, orders: 0, units: 0 }));
  for (const iso of orderDates) {
    const dow = new Date(iso).getDay();
    if (counts[dow]) {
      counts[dow].orders += 1;
      counts[dow].units += 1;
    }
  }
  return [...counts.slice(1), counts[0]];
}

export interface ProductProfitRow {
  product: Product;
  buyPrice: number;
  sellPrice: number;
  unitProfit: number;
  unitsSold: number;
  totalBuyCost: number;
  totalSellRevenue: number;
  grossProfit: number;
  marginPercent: number;
  stockQty: number;
  stockBuyValue: number;
  potentialProfit: number;
}

export interface ProfitAnalysisSnapshot {
  totalBuyCost: number;
  totalSellRevenue: number;
  totalProfit: number;
  marginPercent: number;
  inventoryBuyValue: number;
  inventorySellValue: number;
  inventoryPotentialProfit: number;
  rows: ProductProfitRow[];
}

export function computeProfitAnalysis(
  products: Product[],
  batches: InventoryBatch[],
  sales: SaleLogEntry[],
  rangeDays: 7 | 14 | 30,
): ProfitAnalysisSnapshot {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const cutoff = new Date(startOfToday);
  cutoff.setDate(cutoff.getDate() - (rangeDays - 1));

  const filteredSales = sales.filter((s) => new Date(s.soldAt).getTime() >= cutoff.getTime());

  const activeStockByProduct = new Map<string, number>();
  for (const b of batches) {
    if (b.status === "ACTIVE" && b.remainingQty > 0) {
      activeStockByProduct.set(
        b.productId,
        (activeStockByProduct.get(b.productId) ?? 0) + b.remainingQty,
      );
    }
  }

  const salesByProduct = new Map<string, { units: number; revenue: number; buyCost: number }>();
  for (const s of filteredSales) {
    const prod = products.find((p) => p.id === s.productId);
    const unitCost = s.costPrice ?? prod?.costPrice ?? Math.round(s.unitPrice * 0.78 * 100) / 100;
    const prev = salesByProduct.get(s.productId) ?? { units: 0, revenue: 0, buyCost: 0 };
    prev.units += s.quantitySold;
    prev.revenue += s.totalAmount;
    prev.buyCost += unitCost * s.quantitySold;
    salesByProduct.set(s.productId, prev);
  }

  const rows: ProductProfitRow[] = products
    .map((product) => {
      const agg = salesByProduct.get(product.id) ?? { units: 0, revenue: 0, buyCost: 0 };
      const buyPrice = Number.isFinite(product.costPrice) && product.costPrice >= 0
        ? product.costPrice
        : Math.round(product.mrp * 0.78 * 100) / 100;
      const sellPrice = product.mrp;
      const unitProfit = Math.round((sellPrice - buyPrice) * 100) / 100;
      const totalBuyCost = Math.round(agg.buyCost * 100) / 100;
      const totalSellRevenue = Math.round(agg.revenue * 100) / 100;
      const grossProfit = Math.round((totalSellRevenue - totalBuyCost) * 100) / 100;
      const marginPercent =
        totalSellRevenue > 0
          ? Math.round((grossProfit / totalSellRevenue) * 1000) / 10
          : sellPrice > 0
            ? Math.round((unitProfit / sellPrice) * 1000) / 10
            : 0;
      const stockQty = activeStockByProduct.get(product.id) ?? 0;
      const stockBuyValue = Math.round(stockQty * buyPrice * 100) / 100;
      const potentialProfit = Math.round(stockQty * Math.max(0, unitProfit) * 100) / 100;

      return {
        product,
        buyPrice,
        sellPrice,
        unitProfit,
        unitsSold: agg.units,
        totalBuyCost,
        totalSellRevenue,
        grossProfit,
        marginPercent,
        stockQty,
        stockBuyValue,
        potentialProfit,
      };
    })
    .sort((a, b) => b.grossProfit - a.grossProfit || b.totalSellRevenue - a.totalSellRevenue);

  const totalBuyCost = Math.round(rows.reduce((sum, r) => sum + r.totalBuyCost, 0) * 100) / 100;
  const totalSellRevenue = Math.round(rows.reduce((sum, r) => sum + r.totalSellRevenue, 0) * 100) / 100;
  const totalProfit = Math.round((totalSellRevenue - totalBuyCost) * 100) / 100;
  const marginPercent =
    totalSellRevenue > 0 ? Math.round((totalProfit / totalSellRevenue) * 1000) / 10 : 0;
  const inventoryBuyValue = Math.round(rows.reduce((sum, r) => sum + r.stockBuyValue, 0) * 100) / 100;
  const inventorySellValue =
    Math.round(rows.reduce((sum, r) => sum + r.stockQty * r.sellPrice, 0) * 100) / 100;
  const inventoryPotentialProfit =
    Math.round(rows.reduce((sum, r) => sum + r.potentialProfit, 0) * 100) / 100;

  return {
    totalBuyCost,
    totalSellRevenue,
    totalProfit,
    marginPercent,
    inventoryBuyValue,
    inventorySellValue,
    inventoryPotentialProfit,
    rows,
  };
}
