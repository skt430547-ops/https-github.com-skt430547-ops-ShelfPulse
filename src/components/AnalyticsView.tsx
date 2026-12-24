import { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Download, FileText } from "lucide-react";
import { MostBoughtFlowSection } from "@/components/MostBoughtFlowSection";
import { ProfitSection } from "@/components/ProfitSection";
import { computeAnalytics } from "@/services/analyticsEngine";
import { cn, exportCsv, formatDateTime, formatINR } from "@/lib/utils";
import type {
  AlertRules,
  InventoryBatch,
  Invoice,
  Product,
  SaleLogEntry,
  StockMovement,
} from "@/types/inventory";

interface AnalyticsViewProps {
  products: Product[];
  batches: InventoryBatch[];
  sales: SaleLogEntry[];
  movements: StockMovement[];
  invoices: Invoice[];
  alertRules: AlertRules;
  onOpenProduct: (productId: string) => void;
  onOpenScanner: (mode: "RESTOCK" | "CHECKOUT") => void;
  onOpenInvoice: (invoice: Invoice) => void;
  onUpdateCostPrice: (productId: string, costPrice: number) => Promise<void>;
}

export function AnalyticsView({
  products,
  batches,
  sales,
  movements,
  invoices,
  alertRules,
  onOpenProduct,
  onOpenScanner,
  onOpenInvoice,
  onUpdateCostPrice,
}: AnalyticsViewProps) {
  const [rangeDays, setRangeDays] = useState<7 | 14 | 30>(30);
  const [viewMode, setViewMode] = useState<"flow" | "overview" | "profit" | "invoices">("profit");
  const [barMetric, setBarMetric] = useState<"unitsSold" | "revenue">("unitsSold");
  const [ledgerTab, setLedgerTab] = useState<"sales" | "invoices" | "movements">("invoices");

  const analytics = useMemo(
    () => computeAnalytics(products, batches, sales, alertRules, rangeDays),
    [products, batches, sales, alertRules, rangeDays],
  );

  const productMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  const handleExportCsv = () => {
    if (ledgerTab === "invoices") {
      exportCsv(
        `shelfpulse-invoices.csv`,
        ["invoice_number", "customer_name", "customer_phone", "payment_method", "total_units", "subtotal_mrp", "discount", "grand_total", "issued_at"],
        invoices.map((inv) => [
          inv.invoiceNumber,
          inv.customerName,
          inv.customerPhone,
          inv.paymentMethod,
          inv.totalUnits,
          inv.subtotalMrp,
          inv.totalDiscount,
          inv.grandTotal,
          inv.issuedAt,
        ]),
      );
    } else if (ledgerTab === "sales") {
      exportCsv(
        `shelfpulse-sales-${rangeDays}d.csv`,
        ["barcode", "product_name", "quantity_sold", "unit_price_inr", "total_amount_inr", "sold_at"],
        analytics.filteredSales.map((s) => [
          s.barcode,
          s.productName,
          s.quantitySold,
          s.unitPrice,
          s.totalAmount,
          s.soldAt,
        ]),
      );
    } else {
      exportCsv(
        `shelfpulse-stock-movements.csv`,
        ["product_name", "movement_type", "quantity_delta", "unit_price_inr", "reason", "created_at"],
        movements.map((m) => [
          productMap.get(m.productId)?.name ?? m.productId,
          m.movementType,
          m.quantityDelta,
          m.unitPrice,
          m.reason ?? "",
          m.createdAt,
        ]),
      );
    }
  };

  return (
    <div className="mx-auto w-full max-w-[1120px] px-4 pt-6 pb-20 sm:px-6">
      {/* Header + Date Range Control */}
      <div className="flex flex-col gap-4 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-[clamp(24px,3vw,32px)] font-bold tracking-[-0.025em] text-[#111111]">
            Demand &amp; Sales Analytics
          </h1>
          <p className="mt-1 text-[14px] text-[#6f6a64]">
            Live sales velocity, revenue trends, slow movers, and restock urgency.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start">
          <div className="flex max-w-full flex-wrap items-center gap-1 rounded-xl border border-[#d9d4cd] bg-white p-1">
            <button
              type="button"
              onClick={() => setViewMode("flow")}
              className={cn(
                "min-h-[36px] whitespace-nowrap rounded-lg px-3.5 text-[12px] font-medium transition-colors",
                viewMode === "flow" ? "bg-[#111111] text-white" : "text-[#6f6a64] hover:text-[#111111]",
              )}
            >
              Most Bought Flow
            </button>
            <button
              type="button"
              onClick={() => setViewMode("overview")}
              className={cn(
                "min-h-[36px] whitespace-nowrap rounded-lg px-3.5 text-[12px] font-medium transition-colors",
                viewMode === "overview" ? "bg-[#111111] text-white" : "text-[#6f6a64] hover:text-[#111111]",
              )}
            >
              Sales Overview
            </button>
            <button
              type="button"
              onClick={() => setViewMode("profit")}
              className={cn(
                "min-h-[36px] whitespace-nowrap rounded-lg px-3.5 text-[12px] font-medium transition-colors",
                viewMode === "profit" ? "bg-[#111111] text-white" : "text-[#6f6a64] hover:text-[#111111]",
              )}
            >
              Buy / Sell Profit
            </button>
            <button
              type="button"
              onClick={() => setViewMode("invoices")}
              className={cn(
                "min-h-[36px] whitespace-nowrap rounded-lg px-3.5 text-[12px] font-medium transition-colors",
                viewMode === "invoices" ? "bg-[#111111] text-white" : "text-[#6f6a64] hover:text-[#111111]",
              )}
            >
              Invoices ({invoices.length})
            </button>
          </div>

          <div className="flex items-center gap-1 rounded-xl border border-[#d9d4cd] bg-white p-1">
            {([7, 14, 30] as (7 | 14 | 30)[]).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setRangeDays(d)}
                className={cn(
                  "min-h-[36px] rounded-lg px-3 font-mono text-[12px] font-medium transition-colors",
                  rangeDays === d ? "bg-[#111111] text-white" : "text-[#6f6a64] hover:text-[#111111]",
                )}
              >
                {d}d
              </button>
            ))}
          </div>
        </div>
      </div>

      {viewMode === "profit" ? (
        <ProfitSection
          products={products}
          batches={batches}
          sales={sales}
          rangeDays={rangeDays}
          onOpenProduct={onOpenProduct}
          onUpdateCostPrice={onUpdateCostPrice}
        />
      ) : viewMode === "invoices" ? (
        <section className="rounded-2xl border border-[#d9d4cd] bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e4dfd8] pb-3.5">
            <div>
              <h2 className="font-display text-[18px] font-semibold text-[#111111]">
                Generated Invoices ({invoices.length})
              </h2>
              <p className="text-[12px] text-[#6f6a64]">
                Every checkout automatically issues a printable retail invoice with batch tracking.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                exportCsv(
                  "shelfpulse-invoices.csv",
                  ["invoice_number", "customer_name", "customer_phone", "payment_method", "total_units", "subtotal_mrp", "discount", "grand_total", "issued_at"],
                  invoices.map((inv) => [
                    inv.invoiceNumber,
                    inv.customerName,
                    inv.customerPhone,
                    inv.paymentMethod,
                    inv.totalUnits,
                    inv.subtotalMrp,
                    inv.totalDiscount,
                    inv.grandTotal,
                    inv.issuedAt,
                  ]),
                );
              }}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#d9d4cd] bg-white px-3.5 text-[13px] font-medium text-[#111111] hover:border-[#111111]"
            >
              <Download className="size-3.5" />
              Export CSV
            </button>
          </div>
          {invoices.length === 0 ? (
            <div className="py-12 text-center">
              <p className="text-[15px] font-medium text-[#111111]">No invoices created yet</p>
              <p className="mt-1 text-[13px] text-[#6f6a64]">
                Sell any product from Shelves, Expiry, or the Scanner to issue an invoice automatically.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-[13px]">
                <thead>
                  <tr className="border-b border-[#e4dfd8] text-[12px] text-[#6f6a64]">
                    <th className="py-3 pr-4 font-medium">Invoice #</th>
                    <th className="py-3 pr-4 font-medium">Customer</th>
                    <th className="py-3 pr-4 font-medium">Items</th>
                    <th className="py-3 pr-4 font-medium">Payment</th>
                    <th className="py-3 pr-4 text-right font-medium">Total</th>
                    <th className="py-3 pr-4 text-right font-medium">Issued</th>
                    <th className="py-3 text-right font-medium">Receipt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ece8e1]">
                  {invoices.map((inv) => (
                    <tr key={inv.id} className="hover:bg-black/[0.02]">
                      <td className="py-3 pr-4 font-mono text-[12px] font-semibold text-[#111111]">
                        {inv.invoiceNumber}
                      </td>
                      <td className="py-3 pr-4 text-[#111111]">{inv.customerName}</td>
                      <td className="py-3 pr-4 text-[#6f6a64] tabular-nums">
                        {inv.items[0]?.productName ?? "Item"}
                        {inv.totalUnits > 1 ? ` · ${inv.totalUnits} units` : ""}
                      </td>
                      <td className="py-3 pr-4 font-mono text-[12px] text-[#6f6a64]">
                        {inv.paymentMethod}
                      </td>
                      <td className="py-3 pr-4 text-right font-mono font-semibold text-[#111111] tabular-nums">
                        {formatINR(inv.grandTotal, 2)}
                      </td>
                      <td className="py-3 pr-4 text-right font-mono text-[12px] text-[#6f6a64] tabular-nums">
                        {formatDateTime(inv.issuedAt)}
                      </td>
                      <td className="py-3 text-right">
                        <button
                          type="button"
                          onClick={() => onOpenInvoice(inv)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#d9d4cd] bg-white px-2.5 py-1.5 text-[12px] font-medium text-[#111111] hover:border-[#111111]"
                        >
                          <FileText className="size-3.5" />
                          View
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : viewMode === "flow" ? (
        <MostBoughtFlowSection
          products={products}
          batches={batches}
          sales={sales}
          alertRules={alertRules}
          rangeDays={rangeDays}
          onOpenProduct={onOpenProduct}
          onOpenScanner={onOpenScanner}
        />
      ) : (
        <>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
        <div className="rounded-2xl border border-[#d9d4cd] bg-white p-4">
          <div className="text-[13px] font-medium text-[#6f6a64]">Revenue ({rangeDays}d)</div>
          <div className="mt-2 font-mono text-[24px] font-semibold text-[#111111] tabular-nums sm:text-[26px]">
            {formatINR(analytics.totalRevenue)}
          </div>
        </div>
        <div className="rounded-2xl border border-[#d9d4cd] bg-white p-4">
          <div className="text-[13px] font-medium text-[#6f6a64]">Units Sold</div>
          <div className="mt-2 font-mono text-[24px] font-semibold text-[#111111] tabular-nums sm:text-[26px]">
            {analytics.totalUnitsSold}
          </div>
        </div>
        <div className="rounded-2xl border border-[#d9d4cd] bg-white p-4">
          <div className="text-[13px] font-medium text-[#b45309]">At-Risk Value</div>
          <div className="mt-2 font-mono text-[24px] font-semibold text-[#111111] tabular-nums sm:text-[26px]">
            {formatINR(analytics.atRiskValue)}
          </div>
        </div>
        <div className="rounded-2xl border border-[#d9d4cd] bg-white p-4">
          <div className="text-[13px] font-medium text-[#0369a1]">Restock Needed</div>
          <div className="mt-2 font-mono text-[24px] font-semibold text-[#111111] tabular-nums sm:text-[26px]">
            {analytics.restockCount} SKUs
          </div>
        </div>
      </div>

      {/* Interactive Charts */}
      <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Top-Selling Products Bar Chart */}
        <section className="rounded-2xl border border-[#d9d4cd] bg-white p-5">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-[17px] font-semibold text-[#111111]">
                Top-Selling Products
              </h2>
              <p className="text-[12px] text-[#6f6a64]">
                Highest demand items over the last {rangeDays} days
              </p>
            </div>
            <div className="flex items-center gap-1 rounded-lg bg-[#f3f1ed] p-0.5">
              <button
                type="button"
                onClick={() => setBarMetric("unitsSold")}
                className={cn(
                  "rounded-md px-2.5 py-1 text-[12px] font-medium transition-colors",
                  barMetric === "unitsSold" ? "bg-white text-[#111111] shadow-xs" : "text-[#6f6a64]",
                )}
              >
                Units
              </button>
              <button
                type="button"
                onClick={() => setBarMetric("revenue")}
                className={cn(
                  "rounded-md px-2.5 py-1 text-[12px] font-medium transition-colors",
                  barMetric === "revenue" ? "bg-white text-[#111111] shadow-xs" : "text-[#6f6a64]",
                )}
              >
                ₹ Revenue
              </button>
            </div>
          </div>

          <div className="h-[260px] w-full">
            {analytics.topProducts.length === 0 ? (
              <div className="grid h-full place-items-center text-[14px] text-[#6f6a64]">
                Complete a sale to see top sellers.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={analytics.topProducts}
                  layout="vertical"
                  margin={{ top: 4, right: 16, left: 6, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#ece8e1" horizontal={false} />
                  <XAxis
                    type="number"
                    tick={{ fill: "#6f6a64", fontSize: 11, fontFamily: "JetBrains Mono" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={96}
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
                    formatter={(val) =>
                      barMetric === "revenue" ? [formatINR(Number(val)), "Revenue"] : [`${val} units`, "Sold"]
                    }
                  />
                  <Bar
                    dataKey={barMetric}
                    fill="#111111"
                    radius={[0, 6, 6, 0]}
                    barSize={18}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>

        {/* Daily Sales & Revenue Trend Line Chart */}
        <section className="rounded-2xl border border-[#d9d4cd] bg-white p-5">
          <div className="mb-4">
            <h2 className="font-display text-[17px] font-semibold text-[#111111]">
              Sales &amp; Revenue Trend
            </h2>
            <p className="text-[12px] text-[#6f6a64]">
              Daily checkout revenue (₹) across the selected window
            </p>
          </div>

          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={analytics.trendSeries} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#ece8e1" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: "#6f6a64", fontSize: 11, fontFamily: "JetBrains Mono" }}
                  axisLine={false}
                  tickLine={false}
                  minTickGap={18}
                />
                <YAxis
                  tick={{ fill: "#6f6a64", fontSize: 11, fontFamily: "JetBrains Mono" }}
                  axisLine={false}
                  tickLine={false}
                  width={50}
                  tickFormatter={(v) => `₹${v}`}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#111111",
                    border: "none",
                    borderRadius: "10px",
                    color: "#ffffff",
                    fontSize: "12px",
                    fontFamily: "JetBrains Mono",
                  }}
                  formatter={(value, name) =>
                    name === "revenue" ? [formatINR(Number(value)), "Revenue"] : [`${value} units`, "Units"]
                  }
                />
                <Line
                  type="monotone"
                  dataKey="revenue"
                  stroke="#111111"
                  strokeWidth={2.2}
                  dot={{ r: 3, fill: "#111111", strokeWidth: 0 }}
                  activeDot={{ r: 5, fill: "#111111" }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Restock Needed + Slow-Moving Stock */}
      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-2">
        <section>
          <div className="flex items-baseline justify-between border-b border-[#d9d4cd] pb-2.5">
            <h2 className="font-display text-[17px] font-semibold text-[#111111]">
              Restock Needed ({analytics.restockItems.length})
            </h2>
            <button
              type="button"
              onClick={() => onOpenScanner("RESTOCK")}
              className="text-[13px] font-medium text-[#111111] underline underline-offset-4"
            >
              Scan to restock
            </button>
          </div>
          {analytics.restockItems.length === 0 ? (
            <p className="py-6 text-[14px] text-[#6f6a64]">
              All stocked SKUs cover upcoming demand.
            </p>
          ) : (
            <div className="divide-y divide-[#e4dfd8]">
              {analytics.restockItems.map((item) => (
                <button
                  key={item.product.id}
                  type="button"
                  onClick={() => onOpenProduct(item.product.id)}
                  className="flex w-full items-center justify-between gap-4 py-3.5 text-left transition-colors hover:bg-black/[0.02]"
                >
                  <div className="min-w-0">
                    <div className="truncate text-[14px] font-semibold text-[#111111]">
                      {item.product.name}
                    </div>
                    <div className="mt-0.5 text-[12px] text-[#6f6a64] tabular-nums">
                      {item.recentUnitsSold14d} sold in {alertRules.slowMoverMinDays}d · Threshold{" "}
                      {item.product.reorderThreshold}
                    </div>
                  </div>
                  <div className="shrink-0 text-right font-mono tabular-nums">
                    <div className="text-[13px] font-semibold text-[#0369a1]">
                      {item.sellableQty} left
                    </div>
                    <div className="text-[11px] text-[#6f6a64]">
                      {item.daysOfCover !== null ? `~${item.daysOfCover}d cover` : "Low stock"}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>

        <section>
          <div className="flex items-baseline justify-between border-b border-[#d9d4cd] pb-2.5">
            <h2 className="font-display text-[17px] font-semibold text-[#111111]">
              Slow-Moving Stock ({analytics.slowMovers.length})
            </h2>
            <span className="text-[12px] text-[#6f6a64]">
              ≤ {alertRules.slowMoverMaxUnits} sold / {alertRules.slowMoverMinDays}d
            </span>
          </div>
          {analytics.slowMovers.length === 0 ? (
            <p className="py-6 text-[14px] text-[#6f6a64]">
              No slow-moving stock detected right now.
            </p>
          ) : (
            <div className="divide-y divide-[#e4dfd8]">
              {analytics.slowMovers.map((item) => (
                <button
                  key={item.product.id}
                  type="button"
                  onClick={() => onOpenProduct(item.product.id)}
                  className="flex w-full items-center justify-between gap-4 py-3.5 text-left transition-colors hover:bg-black/[0.02]"
                >
                  <div className="min-w-0">
                    <div className="truncate text-[14px] font-semibold text-[#111111]">
                      {item.product.name}
                    </div>
                    <div className="mt-0.5 text-[12px] text-[#6f6a64] tabular-nums">
                      {item.recentUnitsSold14d} sold in {alertRules.slowMoverMinDays}d · Consider
                      clearance bundle
                    </div>
                  </div>
                  <div className="shrink-0 text-right font-mono tabular-nums">
                    <div className="text-[13px] font-semibold text-[#b45309]">
                      {item.sellableQty} units
                    </div>
                    <div className="text-[11px] text-[#6f6a64]">
                      {formatINR(item.sellableQty * item.product.mrp)} tied up
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Sales Log & Stock Movements Ledger */}
      <section className="mt-10">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#d9d4cd] pb-3">
          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              onClick={() => setLedgerTab("invoices")}
              className={cn(
                "min-h-[38px] rounded-lg px-3.5 text-[13px] font-medium",
                ledgerTab === "invoices" ? "bg-[#111111] text-white" : "text-[#6f6a64] hover:text-[#111111]",
              )}
            >
              Invoices ({invoices.length})
            </button>
            <button
              type="button"
              onClick={() => setLedgerTab("sales")}
              className={cn(
                "min-h-[38px] rounded-lg px-3.5 text-[13px] font-medium",
                ledgerTab === "sales" ? "bg-[#111111] text-white" : "text-[#6f6a64] hover:text-[#111111]",
              )}
            >
              Sales Log ({analytics.filteredSales.length})
            </button>
            <button
              type="button"
              onClick={() => setLedgerTab("movements")}
              className={cn(
                "min-h-[38px] rounded-lg px-3.5 text-[13px] font-medium",
                ledgerTab === "movements"
                  ? "bg-[#111111] text-white"
                  : "text-[#6f6a64] hover:text-[#111111]",
              )}
            >
              Stock Movements ({movements.length})
            </button>
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#d9d4cd] bg-white px-3.5 text-[13px] font-medium text-[#111111] hover:border-[#111111]"
          >
            <Download className="size-3.5" />
            Export CSV
          </button>
        </div>

        <div className="overflow-x-auto">
          {ledgerTab === "invoices" ? (
            invoices.length === 0 ? (
              <div className="py-10 text-center text-[14px] text-[#6f6a64]">
                No invoices generated yet. Sell any product to create a printable invoice automatically.
              </div>
            ) : (
              <table className="w-full min-w-[640px] text-left text-[13px]">
                <thead>
                  <tr className="border-b border-[#e4dfd8] text-[12px] text-[#6f6a64]">
                    <th className="py-3 pr-4 font-medium">Invoice #</th>
                    <th className="py-3 pr-4 font-medium">Customer</th>
                    <th className="py-3 pr-4 font-medium">Items</th>
                    <th className="py-3 pr-4 font-medium">Payment</th>
                    <th className="py-3 pr-4 text-right font-medium">Total</th>
                    <th className="py-3 pr-4 text-right font-medium">Issued</th>
                    <th className="py-3 text-right font-medium">Receipt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ece8e1]">
                  {invoices.map((inv) => (
                    <tr key={inv.id} className="hover:bg-black/[0.02]">
                      <td className="py-3 pr-4 font-mono text-[12px] font-semibold text-[#111111]">
                        {inv.invoiceNumber}
                      </td>
                      <td className="py-3 pr-4 text-[#111111]">{inv.customerName}</td>
                      <td className="py-3 pr-4 text-[#6f6a64] tabular-nums">
                        {inv.items[0]?.productName ?? "Item"}
                        {inv.totalUnits > 1 ? ` · ${inv.totalUnits} units` : ""}
                      </td>
                      <td className="py-3 pr-4 font-mono text-[12px] text-[#6f6a64]">
                        {inv.paymentMethod}
                      </td>
                      <td className="py-3 pr-4 text-right font-mono font-semibold text-[#111111] tabular-nums">
                        {formatINR(inv.grandTotal, 2)}
                      </td>
                      <td className="py-3 pr-4 text-right font-mono text-[12px] text-[#6f6a64] tabular-nums">
                        {formatDateTime(inv.issuedAt)}
                      </td>
                      <td className="py-3 text-right">
                        <button
                          type="button"
                          onClick={() => onOpenInvoice(inv)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#d9d4cd] bg-white px-2.5 py-1.5 text-[12px] font-medium text-[#111111] hover:border-[#111111]"
                        >
                          <FileText className="size-3.5" />
                          View
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )
          ) : ledgerTab === "sales" ? (
            <table className="w-full min-w-[620px] text-left text-[13px]">
              <thead>
                <tr className="border-b border-[#e4dfd8] text-[12px] text-[#6f6a64]">
                  <th className="py-3 pr-4 font-medium">Product</th>
                  <th className="py-3 pr-4 font-medium">Barcode</th>
                  <th className="py-3 pr-4 text-right font-medium">Qty</th>
                  <th className="py-3 pr-4 text-right font-medium">Unit Price</th>
                  <th className="py-3 pr-4 text-right font-medium">Total</th>
                  <th className="py-3 text-right font-medium">Sold At</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ece8e1]">
                {analytics.filteredSales.slice(0, 30).map((s) => (
                  <tr key={s.id} className="hover:bg-black/[0.02]">
                    <td className="py-3 pr-4 font-medium text-[#111111]">{s.productName}</td>
                    <td className="py-3 pr-4 font-mono text-[12px] text-[#6f6a64]">{s.barcode}</td>
                    <td className="py-3 pr-4 text-right font-mono tabular-nums">
                      {s.quantitySold}
                    </td>
                    <td className="py-3 pr-4 text-right font-mono tabular-nums">
                      {formatINR(s.unitPrice)}
                    </td>
                    <td className="py-3 pr-4 text-right font-mono font-medium text-[#111111] tabular-nums">
                      {formatINR(s.totalAmount)}
                    </td>
                    <td className="py-3 text-right font-mono text-[12px] text-[#6f6a64] tabular-nums">
                      {formatDateTime(s.soldAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <table className="w-full min-w-[620px] text-left text-[13px]">
              <thead>
                <tr className="border-b border-[#e4dfd8] text-[12px] text-[#6f6a64]">
                  <th className="py-3 pr-4 font-medium">Product</th>
                  <th className="py-3 pr-4 font-medium">Type</th>
                  <th className="py-3 pr-4 text-right font-medium">Delta</th>
                  <th className="py-3 pr-4 font-medium">Note</th>
                  <th className="py-3 text-right font-medium">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ece8e1]">
                {movements.slice(0, 30).map((m) => (
                  <tr key={m.id} className="hover:bg-black/[0.02]">
                    <td className="py-3 pr-4 font-medium text-[#111111]">
                      {productMap.get(m.productId)?.name ?? m.productId}
                    </td>
                    <td className="py-3 pr-4 font-mono text-[12px] text-[#6f6a64]">
                      {m.movementType}
                    </td>
                    <td
                      className={cn(
                        "py-3 pr-4 text-right font-mono font-semibold tabular-nums",
                        m.quantityDelta >= 0 ? "text-[#15803d]" : "text-[#b91c1c]",
                      )}
                    >
                      {m.quantityDelta > 0 ? `+${m.quantityDelta}` : m.quantityDelta}
                    </td>
                    <td className="py-3 pr-4 text-[#6f6a64]">{m.reason || "—"}</td>
                    <td className="py-3 text-right font-mono text-[12px] text-[#6f6a64] tabular-nums">
                      {formatDateTime(m.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>
        </>
      )}
    </div>
  );
}
