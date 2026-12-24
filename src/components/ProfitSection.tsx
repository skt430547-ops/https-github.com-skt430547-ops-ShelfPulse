import { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Check, Download, Pencil } from "lucide-react";
import { ProductArtwork } from "@/components/ProductArtwork";
import { computeProfitAnalysis } from "@/services/analyticsEngine";
import { cn, exportCsv, formatINR } from "@/lib/utils";
import type { InventoryBatch, Product, SaleLogEntry } from "@/types/inventory";

interface ProfitSectionProps {
  products: Product[];
  batches: InventoryBatch[];
  sales: SaleLogEntry[];
  rangeDays: 7 | 14 | 30;
  onOpenProduct: (productId: string) => void;
  onUpdateCostPrice: (productId: string, costPrice: number) => Promise<void>;
}

export function ProfitSection({
  products,
  batches,
  sales,
  rangeDays,
  onOpenProduct,
  onUpdateCostPrice,
}: ProfitSectionProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftCost, setDraftCost] = useState("");

  const profit = useMemo(
    () => computeProfitAnalysis(products, batches, sales, rangeDays),
    [products, batches, sales, rangeDays],
  );

  const chartData = useMemo(
    () =>
      profit.rows.slice(0, 8).map((r) => ({
        productId: r.product.id,
        name: r.product.shortName,
        buy: Math.round(r.totalBuyCost),
        sell: Math.round(r.totalSellRevenue),
        profit: Math.round(r.grossProfit),
      })),
    [profit.rows],
  );

  const startEdit = (productId: string, currentCost: number) => {
    setEditingId(productId);
    setDraftCost(String(currentCost));
  };

  const commitEdit = async (productId: string) => {
    const val = parseFloat(draftCost);
    if (Number.isFinite(val) && val >= 0) {
      await onUpdateCostPrice(productId, Math.round(val * 100) / 100);
    }
    setEditingId(null);
  };

  const handleExport = () => {
    exportCsv(
      `shelfpulse-profit-${rangeDays}d.csv`,
      [
        "product_name",
        "barcode",
        "buy_price_inr",
        "sell_mrp_inr",
        "unit_profit_inr",
        "units_sold",
        "total_buy_cost_inr",
        "total_sell_revenue_inr",
        "gross_profit_inr",
        "margin_percent",
        "stock_qty",
        "stock_buy_value_inr",
        "potential_stock_profit_inr",
      ],
      profit.rows.map((r) => [
        r.product.name,
        r.product.barcode,
        r.buyPrice,
        r.sellPrice,
        r.unitProfit,
        r.unitsSold,
        r.totalBuyCost,
        r.totalSellRevenue,
        r.grossProfit,
        r.marginPercent,
        r.stockQty,
        r.stockBuyValue,
        r.potentialProfit,
      ]),
    );
  };

  return (
    <div className="space-y-6">
      {/* Store-wide Buy / Sell / Profit KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
        <div className="rounded-2xl border border-[#d9d4cd] bg-white p-4">
          <div className="text-[13px] font-medium text-[#6f6a64]">Total Buy ({rangeDays}d)</div>
          <div className="mt-2 font-mono text-[24px] font-semibold text-[#111111] tabular-nums sm:text-[26px]">
            {formatINR(profit.totalBuyCost)}
          </div>
          <div className="mt-1 text-[11px] text-[#8f8982] tabular-nums">
            Stock cost {formatINR(profit.inventoryBuyValue)}
          </div>
        </div>
        <div className="rounded-2xl border border-[#d9d4cd] bg-white p-4">
          <div className="text-[13px] font-medium text-[#6f6a64]">Total Sell ({rangeDays}d)</div>
          <div className="mt-2 font-mono text-[24px] font-semibold text-[#111111] tabular-nums sm:text-[26px]">
            {formatINR(profit.totalSellRevenue)}
          </div>
          <div className="mt-1 text-[11px] text-[#8f8982] tabular-nums">
            Stock MRP {formatINR(profit.inventorySellValue)}
          </div>
        </div>
        <div className="rounded-2xl border border-[#d9d4cd] bg-white p-4">
          <div className="text-[13px] font-medium text-[#15803d]">Net Profit ({rangeDays}d)</div>
          <div
            className={cn(
              "mt-2 font-mono text-[24px] font-semibold tabular-nums sm:text-[26px]",
              profit.totalProfit >= 0 ? "text-[#15803d]" : "text-[#b91c1c]",
            )}
          >
            {formatINR(profit.totalProfit)}
          </div>
          <div className="mt-1 text-[11px] text-[#8f8982] tabular-nums">
            Potential {formatINR(profit.inventoryPotentialProfit)} in stock
          </div>
        </div>
        <div className="rounded-2xl border border-[#d9d4cd] bg-white p-4">
          <div className="text-[13px] font-medium text-[#6f6a64]">Profit Margin</div>
          <div className="mt-2 font-mono text-[24px] font-semibold text-[#111111] tabular-nums sm:text-[26px]">
            {profit.marginPercent.toFixed(1)}%
          </div>
          <div className="mt-1 text-[11px] text-[#8f8982]">
            Across {products.length} products
          </div>
        </div>
      </div>

      {/* Buy Cost vs Sell Revenue vs Profit Comparison Chart */}
      <section className="rounded-2xl border border-[#d9d4cd] bg-white p-5">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="font-display text-[17px] font-semibold text-[#111111]">
              Buy vs Sell vs Profit by Product
            </h2>
            <p className="text-[12px] text-[#6f6a64]">
              Wholesale purchase cost, retail selling revenue, and earned profit ({rangeDays} days)
            </p>
          </div>
        </div>
        <div className="h-[290px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 20 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#ece8e1" vertical={false} />
              <XAxis
                dataKey="name"
                tick={{ fill: "#111111", fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                interval={0}
                angle={-18}
                textAnchor="end"
              />
              <YAxis
                tick={{ fill: "#6f6a64", fontSize: 11, fontFamily: "JetBrains Mono" }}
                axisLine={false}
                tickLine={false}
                width={52}
                tickFormatter={(v) => `₹${v}`}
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
                formatter={(val, name) => [
                  formatINR(Number(val)),
                  name === "buy" ? "Buy Cost" : name === "sell" ? "Sell Revenue" : "Profit",
                ]}
              />
              <Legend
                wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }}
                formatter={(v) => (v === "buy" ? "Buy Cost" : v === "sell" ? "Sell Revenue" : "Profit")}
              />
              <Bar dataKey="buy" fill="#a8a299" radius={[4, 4, 0, 0]} maxBarSize={22} />
              <Bar dataKey="sell" fill="#111111" radius={[4, 4, 0, 0]} maxBarSize={22} />
              <Bar dataKey="profit" fill="#15803d" radius={[4, 4, 0, 0]} maxBarSize={22} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* All-Products Buy / Sell / Profit Table */}
      <section className="rounded-2xl border border-[#d9d4cd] bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e4dfd8] pb-3.5">
          <div>
            <h2 className="font-display text-[17px] font-semibold text-[#111111]">
              All Products — Buy, Sell &amp; Profit ({profit.rows.length})
            </h2>
            <p className="text-[12px] text-[#6f6a64]">
              Tap any buy price to edit wholesale cost and recalculate margins instantly.
            </p>
          </div>
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#d9d4cd] bg-white px-3.5 text-[13px] font-medium text-[#111111] hover:border-[#111111]"
          >
            <Download className="size-3.5" />
            Export CSV
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-left text-[13px]">
            <thead>
              <tr className="border-b border-[#e4dfd8] text-[12px] text-[#6f6a64]">
                <th className="py-3 pr-4 font-medium">Product</th>
                <th className="py-3 pr-4 text-right font-medium">Buy Price</th>
                <th className="py-3 pr-4 text-right font-medium">Sell MRP</th>
                <th className="py-3 pr-4 text-right font-medium">Profit / Unit</th>
                <th className="py-3 pr-4 text-right font-medium">Sold</th>
                <th className="py-3 pr-4 text-right font-medium">Total Buy</th>
                <th className="py-3 pr-4 text-right font-medium">Total Sell</th>
                <th className="py-3 pr-4 text-right font-medium">Net Profit</th>
                <th className="py-3 text-right font-medium">Margin</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ece8e1]">
              {profit.rows.map((r) => {
                const isEditing = editingId === r.product.id;
                return (
                  <tr key={r.product.id} className="hover:bg-black/[0.02]">
                    <td className="py-3 pr-4">
                      <button
                        type="button"
                        onClick={() => onOpenProduct(r.product.id)}
                        className="flex items-center gap-3 text-left"
                      >
                        <div className="h-12 w-9 shrink-0">
                          <ProductArtwork product={r.product} className="size-full" />
                        </div>
                        <div className="min-w-0">
                          <div className="truncate font-semibold text-[#111111] hover:underline">
                            {r.product.name}
                          </div>
                          <div className="font-mono text-[11px] text-[#6f6a64] tabular-nums">
                            {r.product.packSize} · {r.stockQty} in stock
                          </div>
                        </div>
                      </button>
                    </td>
                    <td className="py-3 pr-4 text-right font-mono tabular-nums">
                      {isEditing ? (
                        <div className="inline-flex items-center gap-1">
                          <input
                            type="number"
                            min="0"
                            step="0.5"
                            value={draftCost}
                            onChange={(e) => setDraftCost(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") void commitEdit(r.product.id);
                              if (e.key === "Escape") setEditingId(null);
                            }}
                            autoFocus
                            aria-label={`Buy price for ${r.product.name}`}
                            className="h-8 w-20 rounded-lg border border-[#111111] bg-white px-2 text-right font-mono text-[12px] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => void commitEdit(r.product.id)}
                            aria-label="Save buy price"
                            className="grid size-7 place-items-center rounded-lg bg-[#111111] text-white"
                          >
                            <Check className="size-3.5" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => startEdit(r.product.id, r.buyPrice)}
                          title="Click to edit buy price"
                          className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[#111111] hover:bg-black/[0.06]"
                        >
                          <span>{formatINR(r.buyPrice, 2)}</span>
                          <Pencil className="size-3 text-[#8f8982]" />
                        </button>
                      )}
                    </td>
                    <td className="py-3 pr-4 text-right font-mono text-[#111111] tabular-nums">
                      {formatINR(r.sellPrice, 2)}
                    </td>
                    <td
                      className={cn(
                        "py-3 pr-4 text-right font-mono font-medium tabular-nums",
                        r.unitProfit >= 0 ? "text-[#15803d]" : "text-[#b91c1c]",
                      )}
                    >
                      {formatINR(r.unitProfit, 2)}
                    </td>
                    <td className="py-3 pr-4 text-right font-mono text-[#6f6a64] tabular-nums">
                      {r.unitsSold}
                    </td>
                    <td className="py-3 pr-4 text-right font-mono text-[#6f6a64] tabular-nums">
                      {formatINR(r.totalBuyCost)}
                    </td>
                    <td className="py-3 pr-4 text-right font-mono text-[#111111] tabular-nums">
                      {formatINR(r.totalSellRevenue)}
                    </td>
                    <td
                      className={cn(
                        "py-3 pr-4 text-right font-mono font-semibold tabular-nums",
                        r.grossProfit >= 0 ? "text-[#15803d]" : "text-[#b91c1c]",
                      )}
                    >
                      {formatINR(r.grossProfit)}
                    </td>
                    <td className="py-3 text-right font-mono text-[#111111] tabular-nums">
                      {r.marginPercent.toFixed(1)}%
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
