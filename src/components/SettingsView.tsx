import { useEffect, useState } from "react";
import { Check, Copy, Database, Download, ReceiptText, RotateCcw } from "lucide-react";
import schemaSql from "../../supabase/schema.sql?raw";
import type { AlertRules, InventorySnapshot, StoreProfile } from "@/types/inventory";

interface SettingsViewProps {
  repositoryMode: "local" | "supabase";
  alertRules: AlertRules;
  storeProfile: StoreProfile;
  snapshot: InventorySnapshot;
  onSaveRules: (patch: Partial<AlertRules>) => Promise<void>;
  onSaveStoreProfile: (patch: Partial<StoreProfile>) => Promise<void>;
  onResetDemo: () => Promise<void>;
  onOpenAccount?: () => void;
  onOpenPlans?: () => void;
}

export function SettingsView({
  repositoryMode,
  alertRules,
  storeProfile,
  snapshot,
  onSaveRules,
  onSaveStoreProfile,
  onResetDemo,
  onOpenAccount,
  onOpenPlans,
}: SettingsViewProps) {
  const [form, setForm] = useState({
    expiringSoonDays: String(alertRules.expiringSoonDays),
    watchlistDays: String(alertRules.watchlistDays),
    restockCoverDays: String(alertRules.restockCoverDays),
    slowMoverMinDays: String(alertRules.slowMoverMinDays),
    slowMoverMaxUnits: String(alertRules.slowMoverMaxUnits),
  });
  const [storeForm, setStoreForm] = useState<StoreProfile>(storeProfile);
  const [savedStore, setSavedStore] = useState(false);

  useEffect(() => {
    setStoreForm(storeProfile);
  }, [storeProfile]);
  const [copiedSql, setCopiedSql] = useState(false);
  const [savedRules, setSavedRules] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  const handleSaveRules = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSaveRules({
      expiringSoonDays: Math.max(1, Math.min(60, Number(form.expiringSoonDays) || 7)),
      watchlistDays: Math.max(7, Math.min(180, Number(form.watchlistDays) || 30)),
      restockCoverDays: Math.max(1, Math.min(60, Number(form.restockCoverDays) || 7)),
      slowMoverMinDays: Math.max(3, Math.min(90, Number(form.slowMoverMinDays) || 14)),
      slowMoverMaxUnits: Math.max(0, Number(form.slowMoverMaxUnits) || 2),
    });
    setSavedRules(true);
    window.setTimeout(() => setSavedRules(false), 1800);
  };

  const handleSaveStore = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSaveStoreProfile(storeForm);
    setSavedStore(true);
    window.setTimeout(() => setSavedStore(false), 1800);
  };

  const handleCopySql = async () => {
    await navigator.clipboard.writeText(schemaSql);
    setCopiedSql(true);
    window.setTimeout(() => setCopiedSql(false), 1800);
  };

  const handleDownloadSql = () => {
    const blob = new Blob([schemaSql], { type: "text/sql;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "shelfpulse-supabase-schema.sql";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleExportBackup = () => {
    const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `shelfpulse-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="mx-auto w-full max-w-[920px] px-4 pt-6 pb-20 sm:px-6">
      <div className="pb-6">
        <h1 className="font-display text-[clamp(24px,3vw,32px)] font-bold tracking-[-0.025em] text-[#111111]">
          Settings &amp; Supabase Setup
        </h1>
        <p className="mt-1 text-[14px] text-[#6f6a64]">
          Configure alert rules, export offline backups, or connect your Supabase project.
        </p>
      </div>

      {onOpenAccount && (
        <section className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#d9d4cd] bg-white p-5 sm:p-6">
          <div>
            <h2 className="font-display text-[17px] font-semibold text-[#111111]">
              Login, Gmail &amp; Contact Verification
            </h2>
            <p className="mt-1 text-[13px] text-[#6f6a64]">
              Sign in with Google and verify your store contact number via SMS OTP.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {onOpenPlans && (
              <button
                type="button"
                onClick={onOpenPlans}
                className="inline-flex h-10 shrink-0 items-center rounded-xl border border-[#111111] bg-white px-4 text-[13px] font-medium text-[#111111] transition-colors hover:bg-black/[0.04]"
              >
                Premium Plans
              </button>
            )}
            <button
              type="button"
              onClick={onOpenAccount}
              className="inline-flex h-10 shrink-0 items-center rounded-xl bg-[#111111] px-4 text-[13px] font-medium text-white transition-transform active:scale-[0.98]"
            >
              Manage Account
            </button>
          </div>
        </section>
      )}

      {/* Alert Rules */}
      <section className="rounded-2xl border border-[#d9d4cd] bg-white p-5 sm:p-6">
        <h2 className="font-display text-[17px] font-semibold text-[#111111]">
          Expiry &amp; Demand Alert Rules
        </h2>
        <p className="mt-1 text-[13px] text-[#6f6a64]">
          Updating these thresholds recalculates statuses across Shelves, Expiry, and Analytics.
        </p>

        <form onSubmit={handleSaveRules} className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="text-[13px] font-medium text-[#111111]">
              Expiring Soon threshold (days)
            </span>
            <input
              type="number"
              min="1"
              max="60"
              value={form.expiringSoonDays}
              onChange={(e) => setForm((f) => ({ ...f, expiringSoonDays: e.target.value }))}
              className="mt-1.5 h-11 w-full rounded-xl border border-[#d9d4cd] px-3 font-mono text-[14px] focus:border-[#111111] focus:outline-none"
            />
          </label>
          <label className="block">
            <span className="text-[13px] font-medium text-[#111111]">
              Watchlist threshold (days)
            </span>
            <input
              type="number"
              min="7"
              max="180"
              value={form.watchlistDays}
              onChange={(e) => setForm((f) => ({ ...f, watchlistDays: e.target.value }))}
              className="mt-1.5 h-11 w-full rounded-xl border border-[#d9d4cd] px-3 font-mono text-[14px] focus:border-[#111111] focus:outline-none"
            />
          </label>
          <label className="block">
            <span className="text-[13px] font-medium text-[#111111]">
              Restock cover target (days)
            </span>
            <input
              type="number"
              min="1"
              max="60"
              value={form.restockCoverDays}
              onChange={(e) => setForm((f) => ({ ...f, restockCoverDays: e.target.value }))}
              className="mt-1.5 h-11 w-full rounded-xl border border-[#d9d4cd] px-3 font-mono text-[14px] focus:border-[#111111] focus:outline-none"
            />
          </label>
          <label className="block">
            <span className="text-[13px] font-medium text-[#111111]">
              Slow-mover max sales ({form.slowMoverMinDays}d window)
            </span>
            <input
              type="number"
              min="0"
              max="50"
              value={form.slowMoverMaxUnits}
              onChange={(e) => setForm((f) => ({ ...f, slowMoverMaxUnits: e.target.value }))}
              className="mt-1.5 h-11 w-full rounded-xl border border-[#d9d4cd] px-3 font-mono text-[14px] focus:border-[#111111] focus:outline-none"
            />
          </label>
          <div className="sm:col-span-2">
            <button
              type="submit"
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#111111] px-5 text-[14px] font-medium text-white transition-transform active:scale-[0.98]"
            >
              {savedRules ? <Check className="size-4" /> : null}
              {savedRules ? "Rules Updated" : "Save Alert Rules"}
            </button>
          </div>
        </form>
      </section>

      {/* Store & Invoice Details */}
      <section className="mt-6 rounded-2xl border border-[#d9d4cd] bg-white p-5 sm:p-6">
        <h2 className="flex items-center gap-2 font-display text-[17px] font-semibold text-[#111111]">
          <ReceiptText className="size-4" />
          Store &amp; Invoice Details
        </h2>
        <p className="mt-1 text-[13px] text-[#6f6a64]">
          Printed on every retail invoice generated when selling products.
        </p>

        <form onSubmit={handleSaveStore} className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="text-[13px] font-medium text-[#111111]">Store Name</span>
            <input
              type="text"
              value={storeForm.storeName}
              onChange={(e) => setStoreForm((s) => ({ ...s, storeName: e.target.value }))}
              placeholder="ShelfPulse Grocery Store"
              className="mt-1.5 h-11 w-full rounded-xl border border-[#d9d4cd] px-3 text-[14px] focus:border-[#111111] focus:outline-none"
            />
          </label>
          <label className="block">
            <span className="text-[13px] font-medium text-[#111111]">Phone Number</span>
            <input
              type="tel"
              value={storeForm.phone}
              onChange={(e) => setStoreForm((s) => ({ ...s, phone: e.target.value }))}
              placeholder="+91 98765 43210"
              className="mt-1.5 h-11 w-full rounded-xl border border-[#d9d4cd] px-3 font-mono text-[14px] focus:border-[#111111] focus:outline-none"
            />
          </label>
          <label className="block sm:col-span-2">
            <span className="text-[13px] font-medium text-[#111111]">Store Address</span>
            <input
              type="text"
              value={storeForm.address}
              onChange={(e) => setStoreForm((s) => ({ ...s, address: e.target.value }))}
              placeholder="12 Market Road, Bengaluru"
              className="mt-1.5 h-11 w-full rounded-xl border border-[#d9d4cd] px-3 text-[14px] focus:border-[#111111] focus:outline-none"
            />
          </label>
          <label className="block">
            <span className="text-[13px] font-medium text-[#111111]">GSTIN (optional)</span>
            <input
              type="text"
              value={storeForm.gstin}
              onChange={(e) => setStoreForm((s) => ({ ...s, gstin: e.target.value }))}
              placeholder="29ABCDE1234F1Z5"
              className="mt-1.5 h-11 w-full rounded-xl border border-[#d9d4cd] px-3 font-mono text-[14px] focus:border-[#111111] focus:outline-none"
            />
          </label>
          <label className="block">
            <span className="text-[13px] font-medium text-[#111111]">
              Store UPI ID (for Payment QR)
            </span>
            <input
              type="text"
              value={storeForm.upiId ?? ""}
              onChange={(e) => setStoreForm((s) => ({ ...s, upiId: e.target.value }))}
              placeholder="yourstore@okhdfcbank"
              className="mt-1.5 h-11 w-full rounded-xl border border-[#d9d4cd] px-3 font-mono text-[14px] focus:border-[#111111] focus:outline-none"
            />
          </label>
          <label className="block sm:col-span-2">
            <span className="text-[13px] font-medium text-[#111111]">Invoice Footer Note</span>
            <input
              type="text"
              value={storeForm.footerNote}
              onChange={(e) => setStoreForm((s) => ({ ...s, footerNote: e.target.value }))}
              placeholder="Thank you for shopping with us!"
              className="mt-1.5 h-11 w-full rounded-xl border border-[#d9d4cd] px-3 text-[14px] focus:border-[#111111] focus:outline-none"
            />
          </label>
          <div className="sm:col-span-2">
            <button
              type="submit"
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#111111] px-5 text-[14px] font-medium text-white transition-transform active:scale-[0.98]"
            >
              {savedStore ? <Check className="size-4" /> : null}
              {savedStore ? "Store Details Saved" : "Save Store Details"}
            </button>
          </div>
        </form>
      </section>

      {/* Supabase Connection & Environment Placeholders */}
      <section className="mt-6 rounded-2xl border border-[#d9d4cd] bg-white p-5 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="flex items-center gap-2 font-display text-[17px] font-semibold text-[#111111]">
              <Database className="size-4" />
              Storage &amp; Supabase Adapter
            </h2>
            <p className="mt-1 text-[13px] text-[#6f6a64]">
              Active mode:{" "}
              <span className="font-semibold text-[#111111]">
                {repositoryMode === "supabase"
                  ? "Supabase Connected (with offline fallback cache)"
                  : "Offline Local Cache (Supabase-ready)"}
              </span>
            </p>
          </div>
        </div>

        <p className="mt-4 text-[13px] leading-relaxed text-[#6f6a64]">
          Add these variables to your environment configuration to activate live Supabase Postgres,
          Storage image uploads, and the atomic FEFO deduction function. Keys are never entered in
          the UI or hardcoded in source files.
        </p>

        <pre className="mt-3 overflow-x-auto rounded-xl bg-[#111111] p-4 font-mono text-[12px] leading-relaxed text-[#f3f1ed]">
{`VITE_SUPABASE_URL="https://YOUR_PROJECT_REF.supabase.co"
VITE_SUPABASE_ANON_KEY="YOUR_SUPABASE_ANON_KEY"
VITE_SUPABASE_STORAGE_BUCKET="product-images"`}
        </pre>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#e4dfd8] pt-5">
          <div>
            <h3 className="text-[14px] font-semibold text-[#111111]">
              PostgreSQL Schema (5 tables + FEFO RPC)
            </h3>
            <p className="text-[12px] text-[#6f6a64]">
              Includes products, inventory_batches, stock_movements, sales_log, and alert_rules.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopySql}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#d9d4cd] bg-white px-3.5 text-[13px] font-medium text-[#111111] hover:border-[#111111]"
            >
              {copiedSql ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
              {copiedSql ? "Copied" : "Copy SQL"}
            </button>
            <button
              type="button"
              onClick={handleDownloadSql}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#111111] px-3.5 text-[13px] font-medium text-white"
            >
              <Download className="size-3.5" />
              Download .sql
            </button>
          </div>
        </div>

        <pre className="mt-3 max-h-[260px] overflow-auto rounded-xl border border-[#d9d4cd] bg-[#f8f6f2] p-4 font-mono text-[11px] leading-relaxed text-[#2c2824]">
          {schemaSql}
        </pre>
      </section>

      {/* Data Backup & Reset */}
      <section className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-[#d9d4cd] pt-6">
        <div>
          <h2 className="font-display text-[16px] font-semibold text-[#111111]">
            Offline Data Tools
          </h2>
          <p className="text-[13px] text-[#6f6a64]">
            {snapshot.products.length} products · {snapshot.batches.length} batches ·{" "}
            {snapshot.sales.length} logged sales · {snapshot.invoices.length} invoices
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportBackup}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#d9d4cd] bg-white px-4 text-[13px] font-medium text-[#111111] hover:border-[#111111]"
          >
            <Download className="size-3.5" />
            Export JSON Backup
          </button>

          {confirmReset ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  await onResetDemo();
                  setConfirmReset(false);
                }}
                className="h-10 rounded-xl bg-[#b91c1c] px-4 text-[13px] font-medium text-white"
              >
                Confirm Reset
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="h-10 rounded-xl px-3 text-[13px] font-medium text-[#6f6a64]"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#d9d4cd] bg-white px-4 text-[13px] font-medium text-[#b91c1c] hover:border-[#b91c1c]"
            >
              <RotateCcw className="size-3.5" />
              Reset Starter Data
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
