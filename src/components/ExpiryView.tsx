import { useMemo, useState } from "react";
import { Bell, BellOff, Percent, ShoppingBag, Trash2 } from "lucide-react";
import { ProductArtwork } from "@/components/ProductArtwork";
import {
  formatDaysLeft,
  getStatusColorClass,
  getStatusLabel,
} from "@/services/expiryEngine";
import { cn, formatINR, formatShortDate } from "@/lib/utils";
import type { AlertRules, BatchWithStatus, ExpiryStatus } from "@/types/inventory";

interface ExpiryViewProps {
  enrichedBatches: BatchWithStatus[];
  alertRules: AlertRules;
  notificationPermission: NotificationPermission | "unsupported";
  onEnableNotifications: () => Promise<void>;
  onSendTestReminder: () => void;
  onUpdateDiscount: (batchId: string, discountPercent: number) => Promise<void>;
  onClearanceSell: (batch: BatchWithStatus, qty: number, discountPercent: number) => Promise<void>;
  onWriteOffBatch: (batchId: string, reason: string) => Promise<void>;
  onOpenProduct: (productId: string) => void;
}

type FilterKey = "ALL" | ExpiryStatus;

export function ExpiryView({
  enrichedBatches,
  alertRules,
  notificationPermission,
  onEnableNotifications,
  onSendTestReminder,
  onUpdateDiscount,
  onClearanceSell,
  onWriteOffBatch,
  onOpenProduct,
}: ExpiryViewProps) {
  const [filter, setFilter] = useState<FilterKey>("ALL");

  const stats = useMemo(() => {
    const groups: Record<ExpiryStatus, { count: number; units: number; value: number }> = {
      EXPIRED: { count: 0, units: 0, value: 0 },
      EXPIRING_SOON: { count: 0, units: 0, value: 0 },
      WATCHLIST: { count: 0, units: 0, value: 0 },
      SAFE: { count: 0, units: 0, value: 0 },
    };
    for (const b of enrichedBatches) {
      groups[b.expiryStatus].count += 1;
      groups[b.expiryStatus].units += b.remainingQty;
      groups[b.expiryStatus].value += b.stockValue;
    }
    return groups;
  }, [enrichedBatches]);

  const filtered = useMemo(() => {
    if (filter === "ALL") return enrichedBatches;
    return enrichedBatches.filter((b) => b.expiryStatus === filter);
  }, [enrichedBatches, filter]);

  const summaryCards: {
    key: ExpiryStatus;
    title: string;
    subtitle: string;
    color: string;
  }[] = [
    {
      key: "EXPIRED",
      title: "Expired",
      subtitle: "Remove from shelf",
      color: "text-[#b91c1c]",
    },
    {
      key: "EXPIRING_SOON",
      title: "Expiring Soon",
      subtitle: `≤ ${alertRules.expiringSoonDays} days left`,
      color: "text-[#b45309]",
    },
    {
      key: "WATCHLIST",
      title: "Watchlist",
      subtitle: `≤ ${alertRules.watchlistDays} days left`,
      color: "text-[#0369a1]",
    },
    {
      key: "SAFE",
      title: "Safe",
      subtitle: `> ${alertRules.watchlistDays} days left`,
      color: "text-[#15803d]",
    },
  ];

  return (
    <div className="mx-auto w-full max-w-[1120px] px-4 pt-6 pb-20 sm:px-6">
      {/* Header + reminder trigger */}
      <div className="flex flex-col gap-4 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-[clamp(24px,3vw,32px)] font-bold tracking-[-0.025em] text-[#111111]">
            Batch Expiry Tracker
          </h1>
          <p className="mt-1 text-[14px] text-[#6f6a64]">
            Discount or clear near-expiry batches before they turn into write-offs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {notificationPermission === "granted" ? (
            <button
              type="button"
              onClick={onSendTestReminder}
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#d9d4cd] bg-white px-4 text-[13px] font-medium text-[#111111] transition-colors hover:bg-black/[0.03]"
            >
              <Bell className="size-4" />
              Send Reminder Preview
            </button>
          ) : notificationPermission === "unsupported" ? (
            <span className="inline-flex items-center gap-1.5 text-[13px] text-[#6f6a64]">
              <BellOff className="size-4" />
              In-app reminders active
            </span>
          ) : (
            <button
              type="button"
              onClick={onEnableNotifications}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#111111] px-4 text-[13px] font-medium text-white transition-transform active:scale-[0.98]"
            >
              <Bell className="size-4" />
              Enable Push Reminders
            </button>
          )}
        </div>
      </div>

      {/* Summary metric cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
        {summaryCards.map((card) => {
          const s = stats[card.key];
          const active = filter === card.key;
          return (
            <button
              key={card.key}
              type="button"
              onClick={() => setFilter(active ? "ALL" : card.key)}
              className={cn(
                "rounded-2xl border p-4 text-left transition-[border-color,background-color] duration-150 focus-visible:outline-2 focus-visible:outline-[#111111]",
                active
                  ? "border-[#111111] bg-white"
                  : "border-[#d9d4cd] bg-white/80 hover:border-[#8f8982] hover:bg-white",
              )}
            >
              <div className={cn("text-[13px] font-semibold", card.color)}>{card.title}</div>
              <div className="mt-2 font-mono text-[28px] leading-none font-semibold text-[#111111] tabular-nums">
                {s.count}
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-x-1.5 text-[12px] text-[#6f6a64] tabular-nums">
                <span>{s.units} units</span>
                <span aria-hidden>·</span>
                <span className="font-mono">{formatINR(s.value)}</span>
              </div>
              <div className="mt-0.5 text-[11px] text-[#8f8982]">{card.subtitle}</div>
            </button>
          );
        })}
      </div>

      {/* Filter tabs */}
      <div className="mt-7 flex items-center gap-1 overflow-x-auto border-b border-[#d9d4cd] pb-3">
        {(
          [
            ["ALL", `All (${enrichedBatches.length})`],
            ["EXPIRED", `Expired (${stats.EXPIRED.count})`],
            ["EXPIRING_SOON", `Expiring Soon (${stats.EXPIRING_SOON.count})`],
            ["WATCHLIST", `Watchlist (${stats.WATCHLIST.count})`],
            ["SAFE", `Safe (${stats.SAFE.count})`],
          ] as [FilterKey, string][]
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setFilter(key)}
            className={cn(
              "min-h-[38px] shrink-0 whitespace-nowrap rounded-lg px-3.5 text-[13px] font-medium transition-colors",
              filter === key
                ? "bg-[#111111] text-white"
                : "text-[#6f6a64] hover:bg-black/[0.05] hover:text-[#111111]",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Batch List */}
      {filtered.length === 0 ? (
        <div className="py-16 text-center">
          <p className="font-display text-[17px] font-semibold text-[#111111]">
            No batches in this status
          </p>
          <p className="mt-1 text-[14px] text-[#6f6a64]">
            Every active batch looks healthy under this filter.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[#d9d4cd]">
          {filtered.map((batch) => {
            const product = batch.product;
            if (!product) return null;
            const isExpired = batch.expiryStatus === "EXPIRED";
            const isUrgent = batch.expiryStatus === "EXPIRING_SOON";
            return (
              <div
                key={batch.id}
                className="flex flex-col gap-4 py-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-center gap-4">
                  <button
                    type="button"
                    onClick={() => onOpenProduct(product.id)}
                    aria-label={`Inspect ${product.name}`}
                    className="h-20 w-14 shrink-0 cursor-pointer rounded-lg transition-transform hover:scale-[1.03]"
                  >
                    <ProductArtwork product={product} className="size-full" />
                  </button>

                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => onOpenProduct(product.id)}
                      className="truncate text-left font-display text-[16px] font-semibold text-[#111111] hover:underline"
                    >
                      {product.name}
                    </button>

                    {/* Zero-pill unboxed metadata */}
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] text-[#6f6a64] tabular-nums">
                      <span className="font-mono text-[#111111]">{batch.batchNumber}</span>
                      <span aria-hidden>·</span>
                      <span className={cn("font-medium", getStatusColorClass(batch.expiryStatus))}>
                        {getStatusLabel(batch.expiryStatus)}
                      </span>
                      <span aria-hidden>·</span>
                      <span>{formatDaysLeft(batch.daysLeft)}</span>
                    </div>

                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[12px] text-[#6f6a64] tabular-nums">
                      <span>Exp {formatShortDate(batch.expiryDate)}</span>
                      <span aria-hidden>·</span>
                      <span>{batch.remainingQty} units</span>
                      <span aria-hidden>·</span>
                      <span>
                        {formatINR(batch.effectiveUnitPrice)} each
                        {batch.discountPercent > 0 ? ` (${batch.discountPercent}% off)` : ""}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Contextual inline actions */}
                <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                  {!isExpired && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateDiscount(batch.id, batch.discountPercent >= 20 ? 0 : 20)
                        }
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#d9d4cd] bg-white px-3 text-[13px] font-medium text-[#111111] transition-colors hover:border-[#111111]"
                      >
                        <Percent className="size-3.5" />
                        {batch.discountPercent >= 20 ? "Reset Price" : "20% Off"}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onClearanceSell(
                            batch,
                            1,
                            isUrgent ? Math.max(batch.discountPercent, 15) : batch.discountPercent,
                          )
                        }
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#111111] px-3.5 text-[13px] font-medium text-white transition-transform active:scale-[0.98]"
                      >
                        <ShoppingBag className="size-3.5" />
                        Sell 1
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    onClick={() =>
                      onWriteOffBatch(
                        batch.id,
                        isExpired ? "Expired stock write-off" : "Damaged/clearance write-off",
                      )
                    }
                    className={cn(
                      "inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 text-[13px] font-medium transition-colors",
                      isExpired
                        ? "bg-[#b91c1c] text-white hover:bg-[#991b1b]"
                        : "text-[#b91c1c] hover:bg-[#fef2f2]",
                    )}
                  >
                    <Trash2 className="size-3.5" />
                    Write Off
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
