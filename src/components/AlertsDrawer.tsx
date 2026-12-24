import { AnimatePresence, motion } from "motion/react";
import { Bell, X } from "lucide-react";
import { formatDaysLeft, getStatusColorClass, getStatusLabel } from "@/services/expiryEngine";
import { cn, formatINR, formatShortDate } from "@/lib/utils";
import type { BatchWithStatus, ProductSummary } from "@/types/inventory";

interface AlertsDrawerProps {
  open: boolean;
  urgentBatches: BatchWithStatus[];
  restockItems: ProductSummary[];
  notificationPermission: NotificationPermission | "unsupported";
  onClose: () => void;
  onEnableNotifications: () => Promise<void>;
  onOpenProduct: (productId: string) => void;
  onOpenExpiryTab: () => void;
}

export function AlertsDrawer({
  open,
  urgentBatches,
  restockItems,
  notificationPermission,
  onClose,
  onEnableNotifications,
  onOpenProduct,
  onOpenExpiryTab,
}: AlertsDrawerProps) {
  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs"
          />
          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-label="In-app Reminders"
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", bounce: 0, duration: 0.42 }}
            className="fixed top-0 right-0 bottom-0 z-50 flex w-full max-w-[400px] flex-col bg-[#f3f1ed] shadow-[-12px_0_40px_rgba(0,0,0,0.16)]"
          >
            <div className="flex items-center justify-between border-b border-[#d9d4cd] px-5 py-4">
              <div>
                <h2 className="font-display text-[18px] font-bold text-[#111111]">Reminders</h2>
                <p className="text-[12px] text-[#6f6a64]">
                  {urgentBatches.length} expiry · {restockItems.length} restock alerts
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close reminders"
                className="grid size-10 place-items-center rounded-xl text-[#6f6a64] hover:bg-black/[0.06] hover:text-[#111111]"
              >
                <X className="size-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4">
              {notificationPermission !== "granted" && notificationPermission !== "unsupported" && (
                <div className="mb-5 rounded-2xl border border-[#d9d4cd] bg-white p-4">
                  <p className="text-[13px] font-medium text-[#111111]">
                    Receive browser push alerts when batches approach expiry.
                  </p>
                  <button
                    type="button"
                    onClick={onEnableNotifications}
                    className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#111111] px-3.5 text-[12px] font-medium text-white"
                  >
                    <Bell className="size-3.5" />
                    Enable Push Alerts
                  </button>
                </div>
              )}

              <section>
                <div className="flex items-baseline justify-between border-b border-[#d9d4cd] pb-2">
                  <h3 className="text-[13px] font-semibold text-[#111111]">
                    Expired &amp; Expiring Soon
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenExpiryTab();
                    }}
                    className="text-[12px] font-medium text-[#111111] underline underline-offset-4"
                  >
                    Manage all
                  </button>
                </div>

                {urgentBatches.length === 0 ? (
                  <p className="py-5 text-[13px] text-[#6f6a64]">No urgent expiry reminders.</p>
                ) : (
                  <div className="divide-y divide-[#e4dfd8]">
                    {urgentBatches.map((b) => (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenProduct(b.productId);
                        }}
                        className="w-full py-3.5 text-left transition-colors hover:bg-black/[0.02]"
                      >
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="truncate text-[14px] font-semibold text-[#111111]">
                            {b.product?.name ?? "Item"}
                          </span>
                          <span
                            className={cn(
                              "shrink-0 text-[12px] font-medium",
                              getStatusColorClass(b.expiryStatus),
                            )}
                          >
                            {getStatusLabel(b.expiryStatus)}
                          </span>
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 font-mono text-[12px] text-[#6f6a64] tabular-nums">
                          <span>{b.batchNumber}</span>
                          <span aria-hidden>·</span>
                          <span>{b.remainingQty} units</span>
                          <span aria-hidden>·</span>
                          <span>{formatDaysLeft(b.daysLeft)}</span>
                          <span aria-hidden>·</span>
                          <span>{formatINR(b.stockValue)}</span>
                        </div>
                        <div className="mt-0.5 text-[11px] text-[#8f8982]">
                          Exp {formatShortDate(b.expiryDate)}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </section>

              <section className="mt-6">
                <div className="border-b border-[#d9d4cd] pb-2">
                  <h3 className="text-[13px] font-semibold text-[#111111]">Restock Needed</h3>
                </div>
                {restockItems.length === 0 ? (
                  <p className="py-5 text-[13px] text-[#6f6a64]">Stock levels look healthy.</p>
                ) : (
                  <div className="divide-y divide-[#e4dfd8]">
                    {restockItems.map((item) => (
                      <button
                        key={item.product.id}
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenProduct(item.product.id);
                        }}
                        className="flex w-full items-center justify-between gap-3 py-3 text-left hover:bg-black/[0.02]"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-[14px] font-semibold text-[#111111]">
                            {item.product.name}
                          </div>
                          <div className="text-[12px] text-[#6f6a64]">
                            {item.sellableQty} left · threshold {item.product.reorderThreshold}
                          </div>
                        </div>
                        <span className="shrink-0 font-mono text-[12px] font-medium text-[#0369a1]">
                          {item.daysOfCover !== null ? `~${item.daysOfCover}d` : "Low"}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
