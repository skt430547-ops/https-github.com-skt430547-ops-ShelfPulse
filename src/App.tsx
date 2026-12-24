/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  BarChart3,
  Bell,
  Clock,
  LayoutGrid,
  ReceiptText,
  ScanBarcode,
  Settings,
  UserCircle2,
} from "lucide-react";
import { GroceryProductShelf } from "@/components/ui/grocery-product-shelf";
import { BarcodeScannerOverlay } from "@/components/BarcodeScannerOverlay";
import { ExpiryView } from "@/components/ExpiryView";
import { AnalyticsView } from "@/components/AnalyticsView";
import { SettingsView } from "@/components/SettingsView";
import { AlertsDrawer } from "@/components/AlertsDrawer";
import { InvoiceModal } from "@/components/InvoiceModal";
import { AddItemModal } from "@/components/AddItemModal";
import { BillingView } from "@/components/BillingView";
import { PaymentQrModal } from "@/components/PaymentQrModal";
import { PricingView } from "@/components/PricingView";
import { LoginVerificationScreen } from "@/components/LoginVerificationScreen";
import { AccountView } from "@/components/AccountView";
import { PackModeProvider } from "@/components/ProductArtwork";
import { useAuth } from "@/contexts/AuthContext";
import { formatFriendlyPhone } from "@/services/authProfileService";
import { createSeedSnapshot } from "@/data/seedData";
import { buildProductSummaries, enrichBatches } from "@/services/expiryEngine";
import { createInventoryRepository } from "@/services/repository";
import { cn, formatINR } from "@/lib/utils";
import type {
  AddBatchInput,
  AlertRules,
  BatchWithStatus,
  InventorySnapshot,
  Invoice,
  NavTab,
  NewProductInput,
  PaymentMethod,
  ScannerMode,
  StoreProfile,
} from "@/types/inventory";

interface ToastMessage {
  id: number;
  text: string;
  tone?: "default" | "error";
}

export default function App() {
  const { user, authReady, guestMode, profile, exitGuestMode } = useAuth();
  const repoRef = useRef(createInventoryRepository());
  const [snapshot, setSnapshot] = useState<InventorySnapshot>(() => createSeedSnapshot());
  const [hydrated, setHydrated] = useState(false);

  const [tab, setTab] = useState<NavTab>("shelves");
  const [showLoginScreen, setShowLoginScreen] = useState(false);
  const [selectedProductId, setSelectedProductId] = useState<string | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scannerMode, setScannerMode] = useState<ScannerMode>("RESTOCK");
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [addItemOpen, setAddItemOpen] = useState(false);
  const [activeInvoice, setActiveInvoice] = useState<Invoice | null>(null);
  const [qrInvoice, setQrInvoice] = useState<Invoice | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [notificationPermission, setNotificationPermission] = useState<
    NotificationPermission | "unsupported"
  >(() => {
    if (typeof window === "undefined" || !("Notification" in window)) return "unsupported";
    return Notification.permission;
  });

  const showToast = useCallback((text: string, tone: "default" | "error" = "default") => {
    const id = Date.now();
    setToast({ id, text, tone });
    window.setTimeout(() => {
      setToast((curr) => (curr?.id === id ? null : curr));
    }, 3200);
  }, []);

  const refresh = useCallback(async () => {
    const next = await repoRef.current.load();
    setSnapshot(next);
    setHydrated(true);
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const enrichedBatches = useMemo(
    () => enrichBatches(snapshot.batches, snapshot.products, snapshot.alertRules),
    [snapshot.batches, snapshot.products, snapshot.alertRules],
  );

  const summaries = useMemo(
    () =>
      buildProductSummaries(
        snapshot.products,
        snapshot.batches,
        snapshot.sales,
        snapshot.alertRules,
      ),
    [snapshot.products, snapshot.batches, snapshot.sales, snapshot.alertRules],
  );

  const urgentBatches = useMemo(
    () =>
      enrichedBatches.filter(
        (b) => b.expiryStatus === "EXPIRED" || b.expiryStatus === "EXPIRING_SOON",
      ),
    [enrichedBatches],
  );

  const expiredCount = useMemo(
    () => urgentBatches.filter((b) => b.expiryStatus === "EXPIRED").length,
    [urgentBatches],
  );
  const expiringSoonCount = urgentBatches.length - expiredCount;

  const restockItems = useMemo(() => summaries.filter((s) => s.needsRestock), [summaries]);

  const openScanner = (mode: ScannerMode = "RESTOCK") => {
    setScannerMode(mode);
    setScannerOpen(true);
  };

  const openProductOnShelf = (productId: string) => {
    setTab("shelves");
    setSelectedProductId(productId);
  };

  const handleSellFefo = async (
    productId: string,
    qty: number,
    options?: { extraDiscountPercent?: number; preferredBatchId?: string },
  ) => {
    try {
      const result = await repoRef.current.recordFefoSale(productId, qty, options);
      await refresh();
      setActiveInvoice(result.invoice);
      showToast(
        `Invoice ${result.invoice.invoiceNumber} created · ${formatINR(result.totalAmount)}`,
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not record sale", "error");
    }
  };

  const handleCreateItem = async (
    product: NewProductInput,
    initialBatch: Omit<AddBatchInput, "productId">,
  ) => {
    const created = await repoRef.current.createProduct(product);
    await repoRef.current.addBatch({ ...initialBatch, productId: created.id });
    await refresh();
    showToast(`Added ${created.name} with ${initialBatch.quantity} units.`);
  };

  const handleCompleteBilling = async (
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
  ) => {
    const invoice = await repoRef.current.recordMultiItemSale(cartItems, options);
    await refresh();
    setActiveInvoice(invoice);
    showToast(`Billing invoice ${invoice.invoiceNumber} created · ${formatINR(invoice.grandTotal)}`);
  };

  const handleUpdateInvoice = async (
    invoiceId: string,
    patch: Partial<Pick<Invoice, "customerName" | "customerPhone" | "paymentMethod" | "paymentStatus" | "paymentRef">>,
  ) => {
    if (invoiceId.startsWith("sub_inv_")) {
      setActiveInvoice((curr) => (curr?.id === invoiceId ? { ...curr, ...patch } : curr));
      return;
    }
    const updated = await repoRef.current.updateInvoice(invoiceId, patch);
    await refresh();
    setActiveInvoice((curr) => (curr?.id === updated.id ? updated : curr));
  };

  const handleSaveStoreProfile = async (patch: Partial<StoreProfile>) => {
    await repoRef.current.updateStoreProfile(patch);
    await refresh();
    showToast("Store invoice details saved.");
  };

  const handlePhoneSynced = async (phoneE164: string, verified: boolean) => {
    const friendly = formatFriendlyPhone(phoneE164);
    await repoRef.current.updateStoreProfile({ phone: friendly });
    await refresh();
    showToast(
      verified
        ? `Contact number ${friendly} verified and synced to invoices.`
        : `Contact number ${friendly} saved (pending SMS verification).`,
    );
  };

  const handleUpdateCostPrice = async (productId: string, costPrice: number) => {
    await repoRef.current.updateProduct(productId, { costPrice });
    await refresh();
    showToast("Buy price updated and profit margins recalculated.");
  };

  const handleAddBatch = async (input: AddBatchInput) => {
    try {
      await repoRef.current.addBatch(input);
      await refresh();
      showToast(`Added batch ${input.batchNumber} (${input.quantity} units).`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not add batch", "error");
    }
  };

  const handleRestockFromScanner = async (params: {
    existingProductId?: string;
    newProduct?: NewProductInput;
    batch: Omit<AddBatchInput, "productId">;
  }) => {
    let productId = params.existingProductId;
    if (!productId && params.newProduct) {
      const created = await repoRef.current.createProduct(params.newProduct);
      productId = created.id;
    }
    if (!productId) throw new Error("Missing product reference");
    await repoRef.current.addBatch({ ...params.batch, productId });
    await refresh();
    showToast(`Stocked ${params.batch.quantity} units into batch ${params.batch.batchNumber}.`);
  };

  const handleUpdateDiscount = async (batchId: string, discountPercent: number) => {
    await repoRef.current.updateBatchDiscount(batchId, discountPercent);
    await refresh();
    showToast(discountPercent > 0 ? `Applied ${discountPercent}% clearance discount.` : "Reset to full MRP.");
  };

  const handleClearanceSell = async (
    batch: BatchWithStatus,
    qty: number,
    discountPercent: number,
  ) => {
    await handleSellFefo(batch.productId, qty, {
      extraDiscountPercent: discountPercent,
      preferredBatchId: batch.id,
    });
  };

  const handleWriteOffBatch = async (batchId: string, reason: string) => {
    await repoRef.current.writeOffBatch(batchId, reason);
    await refresh();
    showToast("Batch written off and logged in stock movements.");
  };

  const handleUploadPhoto = async (productId: string, file: File) => {
    try {
      await repoRef.current.uploadProductImage(productId, file);
      await refresh();
      showToast("Product photo updated.");
    } catch {
      showToast("Could not upload photo.", "error");
    }
  };

  const handleClearPhoto = async (productId: string) => {
    await repoRef.current.updateProduct(productId, { imageUrl: undefined });
    await refresh();
    showToast("Switched back to studio packaging.");
  };

  const handleSaveRules = async (patch: Partial<AlertRules>) => {
    await repoRef.current.updateAlertRules(patch);
    await refresh();
    showToast("Alert rules updated.");
  };

  const handleResetDemo = async () => {
    await repoRef.current.resetDemoData();
    await refresh();
    setSelectedProductId(null);
    showToast("Starter catalog and sample sales restored.");
  };

  const sendReminderNotification = useCallback(() => {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    if (Notification.permission !== "granted") return;
    const summary =
      urgentBatches.length > 0
        ? `${expiredCount} expired and ${expiringSoonCount} expiring soon. Tap ShelfPulse to apply clearance markdowns.`
        : "All active grocery batches are currently safe.";
    new Notification("ShelfPulse Expiry Reminder", { body: summary });
    showToast("Reminder notification sent.");
  }, [urgentBatches.length, expiredCount, expiringSoonCount, showToast]);

  const handleEnableNotifications = async () => {
    if (typeof window === "undefined" || !("Notification" in window)) {
      showToast("Browser push alerts are unavailable here; using in-app reminders.");
      return;
    }
    const perm = await Notification.requestPermission();
    setNotificationPermission(perm);
    if (perm === "granted") {
      await handleSaveRules({ pushEnabled: true });
      sendReminderNotification();
    } else {
      showToast("Notifications denied. In-app reminders remain active.", "error");
    }
  };

  const navItems: { key: NavTab; label: string }[] = [
    { key: "shelves", label: "Shelves" },
    { key: "billing", label: "Billing" },
    { key: "expiry", label: "Expiry" },
    { key: "analytics", label: "Analytics" },
    { key: "plans", label: "Plans" },
    { key: "settings", label: "Settings" },
    { key: "account", label: "Account" },
  ];

  const userPhoto = user?.photoURL || profile?.photoURL;

  if (!authReady) {
    return (
      <div className="grid min-h-dvh place-items-center bg-[#f3f1ed] px-6 text-[#111111]">
        <div className="text-center">
          <div className="font-display text-[22px] font-bold tracking-[-0.03em]">ShelfPulse</div>
          <p className="mt-1.5 text-[13px] text-[#6f6a64]">Checking account session...</p>
        </div>
      </div>
    );
  }

  if ((!user && !guestMode) || showLoginScreen) {
    return (
      <PackModeProvider>
        <LoginVerificationScreen
          storeName={snapshot.storeProfile.storeName}
          onPhoneSynced={handlePhoneSynced}
          onContinueToApp={() => setShowLoginScreen(false)}
        />
      </PackModeProvider>
    );
  }

  return (
    <PackModeProvider>
    <div className="min-h-dvh bg-[#f3f1ed] text-[#111111]">
      {/* Desktop Top Bar — Strict 3-Zone Contract */}
      <header className="sticky top-0 z-30 hidden h-16 items-center justify-between gap-8 border-b border-[#d9d4cd]/80 bg-[#f3f1ed]/90 px-6 backdrop-blur-md md:flex">
        <button
          type="button"
          onClick={() => {
            setTab("shelves");
            setSelectedProductId(null);
          }}
          className="shrink-0 whitespace-nowrap font-display text-[19px] font-bold tracking-[-0.03em] text-[#111111] focus-visible:outline-2 focus-visible:outline-[#111111]"
        >
          ShelfPulse
        </button>

        <nav className="flex items-center gap-5 lg:gap-7" aria-label="Primary navigation">
          {navItems.map((item) => {
            const active = tab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key)}
                className={cn(
                  "shrink-0 whitespace-nowrap py-1 text-[14px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[#111111]",
                  active
                    ? "text-[#111111] underline decoration-[1.5px] underline-offset-[6px]"
                    : "text-[#6f6a64] hover:text-[#111111]",
                )}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <button
          type="button"
          onClick={() => openScanner("RESTOCK")}
          className="inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-xl bg-[#111111] px-4 text-[13px] font-medium text-white transition-[background-color,transform] hover:bg-black active:scale-[0.98]"
        >
          <ScanBarcode className="size-4" />
          Scan Item
        </button>
      </header>

      {/* Mobile Compact Top Bar (52px) */}
      <header className="sticky top-0 z-30 flex h-[52px] items-center justify-between border-b border-[#d9d4cd]/80 bg-[#f3f1ed]/92 px-4 backdrop-blur-md md:hidden">
        <button
          type="button"
          onClick={() => {
            setTab("shelves");
            setSelectedProductId(null);
          }}
          className="whitespace-nowrap font-display text-[17px] font-bold tracking-[-0.03em] text-[#111111]"
        >
          ShelfPulse
        </button>
        <div className="flex items-center">
          <button
            type="button"
            onClick={() => setTab("settings")}
            aria-label="Open settings"
            className="grid size-10 place-items-center rounded-xl text-[#111111] active:bg-black/[0.06]"
          >
            <Settings className="size-5" strokeWidth={1.8} />
          </button>
          <button
            type="button"
            onClick={() => setTab("account")}
            aria-label="Open account and verification"
            className="grid size-10 place-items-center rounded-xl text-[#111111] active:bg-black/[0.06]"
          >
            {userPhoto ? (
              <img
                src={userPhoto}
                alt=""
                referrerPolicy="no-referrer"
                className="size-7 rounded-full border border-[#d9d4cd] object-cover"
              />
            ) : (
              <UserCircle2 className="size-5" strokeWidth={1.8} />
            )}
          </button>
          <button
            type="button"
            onClick={() => setAlertsOpen(true)}
            aria-label={`Open reminders (${urgentBatches.length + restockItems.length})`}
            className="relative grid size-10 place-items-center rounded-xl text-[#111111] active:bg-black/[0.06]"
          >
            <Bell className="size-5" strokeWidth={1.8} />
            {urgentBatches.length > 0 && (
              <span className="absolute top-1 right-1 grid h-[17px] min-w-[17px] place-items-center rounded-full bg-[#b91c1c] px-1 font-mono text-[10px] font-semibold text-white tabular-nums">
                {urgentBatches.length}
              </span>
            )}
          </button>
        </div>
      </header>

      {/* Quiet actionable reminder strip (Shelves view) */}
      {hydrated && tab === "shelves" && urgentBatches.length > 0 && (
        <div className="mx-auto max-w-[1120px] px-4 pt-4 sm:px-6">
          <button
            type="button"
            onClick={() => setAlertsOpen(true)}
            className="flex w-full flex-wrap items-center justify-between gap-2 rounded-xl border border-[#d9d4cd] bg-white/75 px-4 py-2.5 text-left text-[13px] transition-colors hover:border-[#8f8982] hover:bg-white"
          >
            <span className="text-[#111111]">
              {expiredCount > 0 && (
                <span className="font-semibold text-[#b91c1c]">{expiredCount} expired</span>
              )}
              {expiredCount > 0 && expiringSoonCount > 0 && (
                <span className="mx-1.5 text-[#b8b2aa]">·</span>
              )}
              {expiringSoonCount > 0 && (
                <span className="font-semibold text-[#b45309]">
                  {expiringSoonCount} expiring within {snapshot.alertRules.expiringSoonDays} days
                </span>
              )}
              {restockItems.length > 0 && (
                <span className="text-[#6f6a64]">
                  {" "}
                  · {restockItems.length} low on stock
                </span>
              )}
            </span>
            <span className="font-medium text-[#111111] underline underline-offset-4">
              Review alerts
            </span>
          </button>
        </div>
      )}

      {/* Main Content */}
      <main className="pb-20 md:pb-8">
        {tab === "shelves" && (
          <GroceryProductShelf
            summaries={summaries}
            products={snapshot.products}
            batches={snapshot.batches}
            alertRules={snapshot.alertRules}
            selectedProductId={selectedProductId}
            onSelectProduct={setSelectedProductId}
            onSellFefo={handleSellFefo}
            onAddBatch={handleAddBatch}
            onUpdateBatchDiscount={handleUpdateDiscount}
            onWriteOffBatch={handleWriteOffBatch}
            onUploadPhoto={handleUploadPhoto}
            onClearPhoto={handleClearPhoto}
            onOpenScanner={openScanner}
            onOpenAddItem={() => setAddItemOpen(true)}
          />
        )}

        {tab === "billing" && (
          <BillingView
            summaries={summaries}
            storeProfile={snapshot.storeProfile}
            onOpenAddItem={() => setAddItemOpen(true)}
            onSaveUpiId={async (upiId) => handleSaveStoreProfile({ upiId })}
            onCompleteBilling={handleCompleteBilling}
          />
        )}

        {tab === "expiry" && (
          <ExpiryView
            enrichedBatches={enrichedBatches}
            alertRules={snapshot.alertRules}
            notificationPermission={notificationPermission}
            onEnableNotifications={handleEnableNotifications}
            onSendTestReminder={sendReminderNotification}
            onUpdateDiscount={handleUpdateDiscount}
            onClearanceSell={handleClearanceSell}
            onWriteOffBatch={handleWriteOffBatch}
            onOpenProduct={openProductOnShelf}
          />
        )}

        {tab === "analytics" && (
          <AnalyticsView
            products={snapshot.products}
            batches={snapshot.batches}
            sales={snapshot.sales}
            movements={snapshot.movements}
            invoices={snapshot.invoices}
            alertRules={snapshot.alertRules}
            onOpenProduct={openProductOnShelf}
            onOpenScanner={openScanner}
            onOpenInvoice={setActiveInvoice}
            onUpdateCostPrice={handleUpdateCostPrice}
          />
        )}

        {tab === "plans" && (
          <PricingView
            storeProfile={snapshot.storeProfile}
            customerName={profile?.displayName || user?.displayName || undefined}
            customerPhone={profile?.phoneNumber || user?.phoneNumber || snapshot.storeProfile.phone}
            onSaveUpiId={async (upiId) => handleSaveStoreProfile({ upiId })}
            onSubscriptionPaid={(sub, receipt) => {
              setActiveInvoice(receipt);
              showToast(`${sub.planName} active · Paid ${formatINR(sub.amountPaidInr)}.`);
            }}
          />
        )}

        {tab === "settings" && (
          <SettingsView
            repositoryMode={repoRef.current.mode}
            alertRules={snapshot.alertRules}
            storeProfile={snapshot.storeProfile}
            snapshot={snapshot}
            onSaveRules={handleSaveRules}
            onSaveStoreProfile={handleSaveStoreProfile}
            onResetDemo={handleResetDemo}
            onOpenAccount={() => setTab("account")}
            onOpenPlans={() => setTab("plans")}
          />
        )}

        {tab === "account" && (
          <AccountView
            storeName={snapshot.storeProfile.storeName}
            onPhoneSynced={handlePhoneSynced}
            onOpenPlans={() => setTab("plans")}
            onOpenFullLogin={() => {
              exitGuestMode();
              setShowLoginScreen(true);
            }}
          />
        )}
      </main>

      {/* Mobile Fixed Thumb-Zone Bottom Tab Bar (64px) */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 grid h-16 grid-cols-5 items-center border-t border-[#d9d4cd] bg-[#f3f1ed]/94 px-1 pb-safe backdrop-blur-md md:hidden"
      >
        <button
          type="button"
          onClick={() => setTab("shelves")}
          className={cn(
            "flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[10px] font-medium",
            tab === "shelves" ? "text-[#111111]" : "text-[#6f6a64]",
          )}
        >
          <LayoutGrid className="size-5" strokeWidth={tab === "shelves" ? 2.2 : 1.7} />
          <span>Shelves</span>
        </button>

        <button
          type="button"
          onClick={() => setTab("billing")}
          className={cn(
            "flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[10px] font-medium",
            tab === "billing" ? "text-[#111111]" : "text-[#6f6a64]",
          )}
        >
          <ReceiptText className="size-5" strokeWidth={tab === "billing" ? 2.2 : 1.7} />
          <span>Billing</span>
        </button>

        <button
          type="button"
          onClick={() => openScanner("CHECKOUT")}
          aria-label="Open barcode scanner"
          className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#111111] text-white shadow-[0_6px_16px_rgba(0,0,0,0.2)] active:scale-95"
        >
          <ScanBarcode className="size-5" />
        </button>

        <button
          type="button"
          onClick={() => setTab("expiry")}
          className={cn(
            "flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[10px] font-medium",
            tab === "expiry" ? "text-[#111111]" : "text-[#6f6a64]",
          )}
        >
          <Clock className="size-5" strokeWidth={tab === "expiry" ? 2.2 : 1.7} />
          <span>Expiry</span>
        </button>

        <button
          type="button"
          onClick={() => setTab("analytics")}
          className={cn(
            "flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[10px] font-medium",
            tab === "analytics" ? "text-[#111111]" : "text-[#6f6a64]",
          )}
        >
          <BarChart3 className="size-5" strokeWidth={tab === "analytics" ? 2.2 : 1.7} />
          <span>Analytics</span>
        </button>
      </nav>

      {/* Barcode / QR Scanner Overlay + Bottom-Sheet Entry */}
      <BarcodeScannerOverlay
        open={scannerOpen}
        initialMode={scannerMode}
        products={snapshot.products}
        batches={snapshot.batches}
        alertRules={snapshot.alertRules}
        onClose={() => setScannerOpen(false)}
        onRestockSubmit={handleRestockFromScanner}
        onCheckoutSubmit={async (productId, qty, discount) => {
          await handleSellFefo(productId, qty, { extraDiscountPercent: discount });
        }}
      />

      {/* In-App Alerts Drawer */}
      <AlertsDrawer
        open={alertsOpen}
        urgentBatches={urgentBatches}
        restockItems={restockItems}
        notificationPermission={notificationPermission}
        onClose={() => setAlertsOpen(false)}
        onEnableNotifications={handleEnableNotifications}
        onOpenProduct={openProductOnShelf}
        onOpenExpiryTab={() => setTab("expiry")}
      />

      {/* Add New Item Modal */}
      <AddItemModal
        open={addItemOpen}
        onClose={() => setAddItemOpen(false)}
        onCreateItem={handleCreateItem}
      />

      {/* Generated Retail Invoice Modal */}
      <InvoiceModal
        invoice={activeInvoice}
        onClose={() => setActiveInvoice(null)}
        onUpdateInvoice={handleUpdateInvoice}
        onPayWithQr={(inv) => setQrInvoice(inv)}
      />

      {/* Razorpay / UPI QR Modal for Existing Invoices */}
      <PaymentQrModal
        open={Boolean(qrInvoice)}
        amountInr={qrInvoice?.grandTotal ?? 0}
        storeName={qrInvoice?.storeSnapshot.storeName ?? snapshot.storeProfile.storeName}
        upiId={snapshot.storeProfile.upiId || "shelfpulse@upi"}
        description={qrInvoice ? `Invoice ${qrInvoice.invoiceNumber}` : "Invoice Payment"}
        receiptRef={qrInvoice?.invoiceNumber ?? "INV"}
        customerName={qrInvoice?.customerName}
        customerPhone={qrInvoice?.customerPhone}
        onSaveUpiId={async (upiId) => handleSaveStoreProfile({ upiId })}
        onPaymentConfirmed={async ({ method, paymentRef }) => {
          if (!qrInvoice) return;
          await handleUpdateInvoice(qrInvoice.id, {
            paymentMethod: method,
            paymentStatus: "PAID",
            paymentRef,
          });
          setQrInvoice(null);
          showToast(`Payment confirmed for ${qrInvoice.invoiceNumber}.`);
        }}
        onClose={() => setQrInvoice(null)}
      />

      {/* Toast Notification */}
      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast.id}
            role="status"
            aria-live="polite"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            transition={{ duration: 0.2 }}
            className={cn(
              "fixed bottom-20 left-1/2 z-[60] max-w-[90vw] -translate-x-1/2 rounded-xl px-4 py-2.5 text-[13px] font-medium text-white shadow-[0_10px_28px_rgba(0,0,0,0.22)] md:bottom-6",
              toast.tone === "error" ? "bg-[#b91c1c]" : "bg-[#111111]",
            )}
          >
            {toast.text}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
    </PackModeProvider>
  );
}
