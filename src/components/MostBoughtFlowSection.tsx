import { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ArrowDown, ArrowRight } from "lucide-react";
import { ProductArtwork } from "@/components/ProductArtwork";
import {
  computeMostBoughtAnalysis,
  computeProductDayRhythm,
  type DemandTier,
} from "@/services/analyticsEngine";
import { cn, formatINR, formatShortDate } from "@/lib/utils";
import type {
  AlertRules,
  InventoryBatch,
  Product,
  SaleLogEntry,
} from "@/types/inventory";

interface MostBoughtFlowSectionProps {
  products: Product[];
  batches: InventoryBatch[];
  sales: SaleLogEntry[];
  alertRules: AlertRules;
  rangeDays: 7 | 14 | 30;
  onOpenProduct: (productId: string) => void;
  onOpenScanner: (mode: "RESTOCK" | "CHECKOUT") => void;
}

const TIER_META: Record<
  DemandTier,
  { label: string; rule: string; action: string; accent: string; bar: string }
> = {
  MAXIMUM: {
    label: "Maximum Bought",
    rule: "≥ 65% of peak orders",
    action: "Restock Priority",
    accent: "text-[#111111]",
    bar: "#111111",
  },
  FREQUENT: {
    label: "Frequent Repeat",
    rule: "35–64% of peak orders",
    action: "Keep Shelf Full",
    accent: "text-[#15803d]",
    bar: "#15803d",
  },
  REGULAR: {
    label: "Regular Demand",
    rule: "1+ orders (< 35%)",
    action: "Monitor Stock",
    accent: "text-[#0369a1]",
    bar: "#0369a1",
  },
  LOW: {
    label: "Low / No Repeat",
    rule: "0 checkouts in window",
    action: "Discount / Clear",
    accent: "text-[#b45309]",
    bar: "#b45309",
  },
};

export function MostBoughtFlowSection({
  products,
  batches,
  sales,
  alertRules,
  rangeDays,
  onOpenProduct,
  onOpenScanner,
}: MostBoughtFlowSectionProps) {
  const [tierFilter, setTierFilter] = useState<DemandTier | "ALL">("ALL");
  const [chartMetric, setChartMetric] = useState<"timesBought" | "totalUnitsSold">("timesBought");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const analysis = useMemo(
    () => computeMostBoughtAnalysis(products, batches, sales, alertRules, rangeDays),
    [products, batches, sales, alertRules, rangeDays],
  );

  const focusedProduct = useMemo(() => {
    if (selectedId) {
      return analysis.rankedProducts.find((p) => p.product.id === selectedId) ?? null;
    }
    return analysis.maxBoughtProduct;
  }, [analysis, selectedId]);

  const rhythmData = useMemo(() => {
    if (focusedProduct && selectedId) {
      return computeProductDayRhythm(focusedProduct.orderDates);
    }
    return analysis.allDayOfWeek;
  }, [analysis.allDayOfWeek, focusedProduct, selectedId]);

  const visibleList = useMemo(() => {
    if (tierFilter === "ALL") return analysis.rankedProducts;
    return analysis.rankedProducts.filter((r) => r.demandTier === tierFilter);
  }, [analysis.rankedProducts, tierFilter]);

  const chartData = useMemo(
    () =>
      analysis.rankedProducts.slice(0, 10).map((item) => ({
        productId: item.product.id,
        name: item.product.shortName,
        timesBought: item.timesBought,
        totalUnitsSold: item.totalUnitsSold,
        tier: item.demandTier,
      })),
    [analysis.rankedProducts],
  );

  const maxOrderCount = analysis.maxBoughtProduct?.timesBought || 1;
  const maxBought = analysis.maxBoughtProduct;

  return (
    <div className="space-y-8">
      {/* #1 Maximum Bought Product Highlight */}
      {maxBought && (
        <section className="flex flex-col gap-5 rounded-2xl border border-[#d9d4cd] bg-white p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => onOpenProduct(maxBought.product.id)}
              aria-label={`Inspect ${maxBought.product.name}`}
              className="h-24 w-16 shrink-0 transition-transform hover:scale-[1.04]"
            >
              <ProductArtwork product={maxBought.product} className="size-full" />
            </button>

            <div className="min-w-0">
              <div className="text-[12px] font-medium text-[#6f6a64]">
                Most frequently bought · Last {rangeDays} days
              </div>
              <h2 className="mt-0.5 truncate font-display text-[22px] font-bold tracking-[-0.02em] text-[#111111]">
                {maxBought.product.name}
              </h2>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-[13px] text-[#6f6a64] tabular-nums">
                <span className="font-semibold text-[#111111]">
                  {maxBought.timesBought} checkouts
                </span>
                <span aria-hidden>·</span>
                <span>{maxBought.totalUnitsSold} units sold</span>
                <span aria-hidden>·</span>
                <span>{maxBought.shareOfOrdersPct}% of all orders</span>
                <span aria-hidden>·</span>
                <span>{formatINR(maxBought.revenue)}</span>
              </div>
              {maxBought.avgDaysBetweenBuys !== null && (
                <p className="mt-1 text-[12px] text-[#6f6a64]">
                  Re-bought roughly every {maxBought.avgDaysBetweenBuys} days ·{" "}
                  {maxBought.sellableQty} sellable units currently on shelf
                </p>
              )}
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenScanner("RESTOCK")}
              className="h-10 rounded-xl bg-[#111111] px-4 text-[13px] font-medium text-white transition-transform active:scale-[0.98]"
            >
              Restock Now
            </button>
            <button
              type="button"
              onClick={() => onOpenProduct(maxBought.product.id)}
              className="inline-flex h-10 items-center gap-1 rounded-xl border border-[#d9d4cd] px-4 text-[13px] font-medium text-[#111111] hover:border-[#111111]"
            >
              View Item
              <ArrowRight className="size-3.5" />
            </button>
          </div>
        </section>
      )}

      {/* Interactive Demand Flowchart */}
      <section className="rounded-2xl border border-[#d9d4cd] bg-white p-5 sm:p-6">
        <div className="mb-5 flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="font-display text-[17px] font-semibold text-[#111111]">
              Purchase Frequency Flowchart
            </h2>
            <p className="text-[12px] text-[#6f6a64]">
              Decision flow classifying every product by how many times it was bought. Tap any tier
              to filter the list below.
            </p>
          </div>
          {tierFilter !== "ALL" && (
            <button
              type="button"
              onClick={() => setTierFilter("ALL")}
              className="text-[12px] font-medium text-[#111111] underline underline-offset-4"
            >
              Show all tiers
            </button>
          )}
        </div>

        {/* Step 1: Total Catalog Node */}
        <div className="flex flex-col items-center">
          <div className="w-full max-w-[320px] rounded-xl border border-[#d9d4cd] bg-[#f8f6f2] px-4 py-3 text-center">
            <div className="text-[11px] font-medium text-[#6f6a64]">Step 1 · Catalog Input</div>
            <div className="mt-0.5 font-display text-[15px] font-semibold text-[#111111] tabular-nums">
              {products.length} Active Products
            </div>
          </div>

          <div className="flex h-7 flex-col items-center justify-center text-[#8f8982]" aria-hidden>
            <div className="h-3 w-px bg-[#c9c3ba]" />
            <ArrowDown className="size-3.5 -mt-1" />
          </div>

          {/* Step 2: Sales Log Aggregation Node */}
          <div className="w-full max-w-[360px] rounded-xl border border-[#111111] bg-[#111111] px-4 py-3 text-center text-white">
            <div className="text-[11px] text-white/70">Step 2 · Count Checkout Frequency</div>
            <div className="mt-0.5 font-mono text-[14px] font-semibold tabular-nums">
              {analysis.totalOrders} Checkouts · {analysis.totalUnits} Units ({rangeDays}d)
            </div>
          </div>

          {/* Connector Branch Lines */}
          <div className="relative mt-0 hidden h-6 w-full max-w-[920px] md:block" aria-hidden>
            <div className="absolute top-0 left-1/2 h-3 w-px -translate-x-1/2 bg-[#c9c3ba]" />
            <div className="absolute top-3 right-[12.5%] left-[12.5%] h-px bg-[#c9c3ba]" />
            <div className="absolute top-3 left-[12.5%] h-3 w-px bg-[#c9c3ba]" />
            <div className="absolute top-3 left-[37.5%] h-3 w-px bg-[#c9c3ba]" />
            <div className="absolute top-3 left-[62.5%] h-3 w-px bg-[#c9c3ba]" />
            <div className="absolute top-3 right-[12.5%] h-3 w-px bg-[#c9c3ba]" />
          </div>
          <div className="my-2 text-[#8f8982] md:hidden" aria-hidden>
            <ArrowDown className="size-4" />
          </div>

          {/* Step 3 -> Step 4: Four Demand Tier Branches */}
          <div className="grid w-full max-w-[960px] grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-4">
            {(["MAXIMUM", "FREQUENT", "REGULAR", "LOW"] as DemandTier[]).map((tier) => {
              const meta = TIER_META[tier];
              const items = analysis.tierBuckets[tier];
              const active = tierFilter === tier;
              return (
                <div key={tier} className="flex flex-col items-center">
                  <button
                    type="button"
                    onClick={() => setTierFilter(active ? "ALL" : tier)}
                    className={cn(
                      "w-full rounded-xl border p-3.5 text-left transition-[border-color,background-color] focus-visible:outline-2 focus-visible:outline-[#111111]",
                      active
                        ? "border-[#111111] bg-[#f8f6f2]"
                        : "border-[#d9d4cd] bg-white hover:border-[#8f8982]",
                    )}
                  >
                    <div className={cn("text-[12px] font-semibold", meta.accent)}>
                      {meta.label}
                    </div>
                    <div className="mt-1 font-mono text-[20px] font-semibold text-[#111111] tabular-nums">
                      {items.length} <span className="text-[12px] font-normal text-[#6f6a64]">SKUs</span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-[#6f6a64]">{meta.rule}</div>
                    <div className="mt-2 min-h-[32px] text-[12px] leading-snug text-[#111111]/85">
                      {items.length > 0
                        ? items
                            .slice(0, 2)
                            .map((i) => `${i.product.shortName} (${i.timesBought}×)`)
                            .join(", ") + (items.length > 2 ? ` +${items.length - 2}` : "")
                        : "No products in tier"}
                    </div>
                  </button>

                  <div className="my-1.5 text-[#8f8982]" aria-hidden>
                    <ArrowDown className="size-3.5" />
                  </div>

                  <div className="w-full rounded-lg bg-[#f3f1ed] px-3 py-2 text-center text-[12px] font-medium text-[#111111]">
                    {meta.action}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Interactive Frequency Graph + Day-of-Week Buying Rhythm */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <section className="rounded-2xl border border-[#d9d4cd] bg-white p-5">
          <div className="mb-4 flex items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-[17px] font-semibold text-[#111111]">
                Times Bought Comparison
              </h2>
              <p className="text-[12px] text-[#6f6a64]">
                Click any bar to inspect its weekly buying rhythm
              </p>
            </div>
            <div className="flex items-center gap-1 rounded-lg bg-[#f3f1ed] p-0.5">
              <button
                type="button"
                onClick={() => setChartMetric("timesBought")}
                className={cn(
                  "rounded-md px-2.5 py-1 text-[12px] font-medium transition-colors",
                  chartMetric === "timesBought"
                    ? "bg-white text-[#111111] shadow-xs"
                    : "text-[#6f6a64]",
                )}
              >
                Times
              </button>
              <button
                type="button"
                onClick={() => setChartMetric("totalUnitsSold")}
                className={cn(
                  "rounded-md px-2.5 py-1 text-[12px] font-medium transition-colors",
                  chartMetric === "totalUnitsSold"
                    ? "bg-white text-[#111111] shadow-xs"
                    : "text-[#6f6a64]",
                )}
              >
                Units
              </button>
            </div>
          </div>

          <div className="h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartData}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 6, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#ece8e1" horizontal={false} />
                <XAxis
                  type="number"
                  allowDecimals={false}
                  tick={{ fill: "#6f6a64", fontSize: 11, fontFamily: "JetBrains Mono" }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={98}
                  tick={{ fill: "#111111", fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: "rgba(17,17,17,0.04)" }}
                  contentStyle={{
                    backgroundColor: "#111111",
                    border: "none",
                    borderRadius: "10px",
                    color: "#ffffff",
                    fontSize: "12px",
                    fontFamily: "JetBrains Mono",
                  }}
                  formatter={(value) => [
                    chartMetric === "timesBought" ? `${value} checkouts` : `${value} units`,
                    chartMetric === "timesBought" ? "Frequency" : "Volume",
                  ]}
                />
                <Bar
                  dataKey={chartMetric}
                  radius={[0, 6, 6, 0]}
                  barSize={17}
                  cursor="pointer"
                  onClick={(data) => {
                    const pid = (data as unknown as { payload?: { productId?: string } })?.payload?.productId;
                    if (pid) {
                      setSelectedId((prev) => (prev === pid ? null : pid));
                    }
                  }}
                >
                  {chartData.map((entry) => {
                    const active = selectedId === entry.productId;
                    const dimmed = selectedId && !active;
                    return (
                      <Cell
                        key={entry.productId}
                        fill={TIER_META[entry.tier].bar}
                        fillOpacity={dimmed ? 0.3 : 1}
                      />
                    );
                  })}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="rounded-2xl border border-[#d9d4cd] bg-white p-5">
          <div className="mb-4 flex items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-[17px] font-semibold text-[#111111]">
                {selectedId && focusedProduct
                  ? `Peak Days · ${focusedProduct.product.shortName}`
                  : "Peak Buying Days (All Products)"}
              </h2>
              <p className="text-[12px] text-[#6f6a64]">
                Checkout frequency by day of week ({rangeDays}d window)
              </p>
            </div>
            {selectedId && (
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="shrink-0 text-[12px] font-medium text-[#111111] underline underline-offset-4"
              >
                All items
              </button>
            )}
          </div>

          <div className="h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={rhythmData} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#ece8e1" vertical={false} />
                <XAxis
                  dataKey="day"
                  tick={{ fill: "#111111", fontSize: 12, fontFamily: "JetBrains Mono" }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: "#6f6a64", fontSize: 11, fontFamily: "JetBrains Mono" }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: "rgba(17,17,17,0.04)" }}
                  contentStyle={{
                    backgroundColor: "#111111",
                    border: "none",
                    borderRadius: "10px",
                    color: "#ffffff",
                    fontSize: "12px",
                    fontFamily: "JetBrains Mono",
                  }}
                  formatter={(value) => [`${value} checkouts`, "Orders"]}
                />
                <Bar dataKey="orders" fill="#111111" radius={[6, 6, 0, 0]} barSize={30} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Complete Ranked Most-Bought List */}
      <section>
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#d9d4cd] pb-3">
          <div>
            <h2 className="font-display text-[18px] font-semibold text-[#111111]">
              Ranked Product Frequency List
            </h2>
            <p className="text-[12px] text-[#6f6a64]">
              Ordered by how many times each item was bought ({visibleList.length} shown)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1">
            {(["ALL", "MAXIMUM", "FREQUENT", "REGULAR", "LOW"] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTierFilter(t)}
                className={cn(
                  "min-h-[34px] rounded-lg px-2.5 text-[12px] font-medium transition-colors",
                  tierFilter === t
                    ? "bg-[#111111] text-white"
                    : "text-[#6f6a64] hover:bg-black/[0.05] hover:text-[#111111]",
                )}
              >
                {t === "ALL" ? "All" : TIER_META[t].label.split(" ")[0]}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] text-left text-[13px]">
            <thead>
              <tr className="border-b border-[#e4dfd8] text-[12px] text-[#6f6a64]">
                <th className="py-3 pr-3 font-medium">Rank</th>
                <th className="py-3 pr-4 font-medium">Product</th>
                <th className="py-3 pr-4 font-medium">Times Bought</th>
                <th className="py-3 pr-4 text-right font-medium">Units</th>
                <th className="py-3 pr-4 text-right font-medium">Order Share</th>
                <th className="py-3 pr-4 text-right font-medium">Avg Gap</th>
                <th className="py-3 pr-4 text-right font-medium">Revenue</th>
                <th className="py-3 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ece8e1]">
              {visibleList.map((item, idx) => {
                const rank = analysis.rankedProducts.findIndex(
                  (r) => r.product.id === item.product.id,
                ) + 1;
                const widthPct =
                  item.timesBought > 0 ? Math.max(8, (item.timesBought / maxOrderCount) * 100) : 0;
                const tier = TIER_META[item.demandTier];
                return (
                  <tr
                    key={item.product.id}
                    className={cn(
                      "transition-colors hover:bg-black/[0.02]",
                      selectedId === item.product.id && "bg-white",
                    )}
                  >
                    <td className="py-3 pr-3 font-mono text-[12px] text-[#6f6a64] tabular-nums">
                      #{rank || idx + 1}
                    </td>
                    <td className="py-3 pr-4">
                      <button
                        type="button"
                        onClick={() => setSelectedId(item.product.id)}
                        className="text-left"
                      >
                        <div className="font-semibold text-[#111111] hover:underline">
                          {item.product.name}
                        </div>
                        <div className="text-[12px] text-[#6f6a64]">
                          <span className={tier.accent}>{tier.label}</span>
                          <span aria-hidden> · </span>
                          <span>{item.sellableQty} left</span>
                          {item.lastBoughtAt && (
                            <>
                              <span aria-hidden> · </span>
                              <span>Last {formatShortDate(item.lastBoughtAt)}</span>
                            </>
                          )}
                        </div>
                      </button>
                    </td>
                    <td className="py-3 pr-4">
                      <div className="flex items-center gap-2.5">
                        <span className="w-8 font-mono font-semibold text-[#111111] tabular-nums">
                          {item.timesBought}×
                        </span>
                        <div className="h-2 w-24 overflow-hidden rounded-full bg-[#e4dfd8]">
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{ width: `${widthPct}%`, backgroundColor: tier.bar }}
                          />
                        </div>
                      </div>
                    </td>
                    <td className="py-3 pr-4 text-right font-mono tabular-nums">
                      {item.totalUnitsSold}
                    </td>
                    <td className="py-3 pr-4 text-right font-mono tabular-nums">
                      {item.shareOfOrdersPct}%
                    </td>
                    <td className="py-3 pr-4 text-right font-mono text-[12px] text-[#6f6a64] tabular-nums">
                      {item.avgDaysBetweenBuys !== null ? `${item.avgDaysBetweenBuys}d` : "—"}
                    </td>
                    <td className="py-3 pr-4 text-right font-mono font-medium text-[#111111] tabular-nums">
                      {formatINR(item.revenue)}
                    </td>
                    <td className="py-3 text-right">
                      <button
                        type="button"
                        onClick={() => onOpenProduct(item.product.id)}
                        className="font-medium text-[#111111] underline underline-offset-4 hover:text-black"
                      >
                        {item.nextAction}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
