import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Camera, PackagePlus, RefreshCw, X } from "lucide-react";
import { formatINR, toDateInputValue } from "@/lib/utils";
import type { AddBatchInput, NewProductInput, PackagingKind } from "@/types/inventory";

interface AddItemModalProps {
  open: boolean;
  onClose: () => void;
  onCreateItem: (
    product: NewProductInput,
    initialBatch: Omit<AddBatchInput, "productId">,
  ) => Promise<void>;
}

const CATEGORIES = ["Dairy", "Pantry", "Beverages", "Breakfast", "Snacks", "Personal Care", "Household"];

const PACKAGING_OPTIONS: { value: PackagingKind; label: string }[] = [
  { value: "carton", label: "Carton" },
  { value: "bottle", label: "Bottle" },
  { value: "jar", label: "Jar" },
  { value: "pouch", label: "Pouch" },
  { value: "can", label: "Can" },
  { value: "box", label: "Box" },
  { value: "tub", label: "Tub" },
  { value: "tin", label: "Tin" },
];

function generateEan13(): string {
  const base = `890${Math.floor(100000000 + Math.random() * 899999999)}`;
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    sum += Number(base[i]) * (i % 2 === 0 ? 1 : 3);
  }
  const check = (10 - (sum % 10)) % 10;
  return `${base}${check}`;
}

function defaultExpiryDate(): string {
  return toDateInputValue(90);
}

export function AddItemModal({ open, onClose, onCreateItem }: AddItemModalProps) {
  const [name, setName] = useState("");
  const [brand, setBrand] = useState("");
  const [category, setCategory] = useState("Pantry");
  const [packSize, setPackSize] = useState("500 g");
  const [barcode, setBarcode] = useState(() => generateEan13());
  const [packagingKind, setPackagingKind] = useState<PackagingKind>("box");
  const [costPrice, setCostPrice] = useState("78");
  const [mrp, setMrp] = useState("100");
  const [quantity, setQuantity] = useState("20");
  const [expiryDate, setExpiryDate] = useState(() => defaultExpiryDate());
  const [batchNumber, setBatchNumber] = useState(() => `B-${new Date().getFullYear()}-${String(Math.floor(10 + Math.random() * 89))}`);
  const [reorderThreshold, setReorderThreshold] = useState("8");
  const [imagePreview, setImagePreview] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const resetForm = () => {
    setName("");
    setBrand("");
    setCategory("Pantry");
    setPackSize("500 g");
    setBarcode(generateEan13());
    setPackagingKind("box");
    setCostPrice("78");
    setMrp("100");
    setQuantity("20");
    setExpiryDate(defaultExpiryDate());
    setBatchNumber(`B-${new Date().getFullYear()}-${String(Math.floor(10 + Math.random() * 89))}`);
    setReorderThreshold("8");
    setImagePreview("");
    setError(null);
  };

  const handleImageFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Please select a valid image file.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setImagePreview(String(reader.result));
    reader.readAsDataURL(file);
  };

  const buyNum = Number(costPrice) || 0;
  const sellNum = Number(mrp) || 0;
  const unitProfit = sellNum - buyNum;
  const marginPct = sellNum > 0 ? Math.round((unitProfit / sellNum) * 100) : 0;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim()) {
      setError("Enter a product name.");
      return;
    }
    if (!barcode.trim()) {
      setError("Enter or generate a barcode.");
      return;
    }
    if (sellNum <= 0) {
      setError("Enter a valid selling MRP greater than ₹0.");
      return;
    }

    setSubmitting(true);
    try {
      await onCreateItem(
        {
          barcode: barcode.trim(),
          name: name.trim(),
          brand: brand.trim() || "Store Brand",
          category,
          packSize: packSize.trim() || "1 unit",
          mrp: sellNum,
          costPrice: Math.max(0, buyNum),
          packagingKind,
          imageUrl: imagePreview || undefined,
          reorderThreshold: Math.max(1, Math.floor(Number(reorderThreshold) || 6)),
        },
        {
          batchNumber: batchNumber.trim() || `B-${Date.now().toString().slice(-4)}`,
          mrp: sellNum,
          costPrice: Math.max(0, buyNum),
          quantity: Math.max(1, Math.floor(Number(quantity) || 1)),
          expiryDate,
        },
      );
      resetForm();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add item.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Add new grocery item"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={onClose}
          className="fixed inset-0 z-[75] flex items-center justify-center bg-black/50 p-3 backdrop-blur-xs sm:p-5"
        >
          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.97 }}
            transition={{ type: "spring", bounce: 0, duration: 0.3 }}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[92dvh] w-full max-w-[620px] flex-col overflow-hidden rounded-3xl bg-[#f3f1ed] shadow-[0_24px_60px_rgba(0,0,0,0.28)]"
          >
            <div className="flex items-center justify-between border-b border-[#d9d4cd] px-5 py-4">
              <div className="flex items-center gap-2.5">
                <div className="grid size-9 place-items-center rounded-xl bg-[#111111] text-white">
                  <PackagePlus className="size-4" />
                </div>
                <div>
                  <h2 className="font-display text-[17px] font-bold text-[#111111]">
                    Add New Item
                  </h2>
                  <p className="text-[12px] text-[#6f6a64]">
                    Adds the product to Shelves, Billing, and Profit tracking
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close add item modal"
                className="grid size-10 place-items-center rounded-xl text-[#6f6a64] hover:bg-black/[0.06] hover:text-[#111111]"
              >
                <X className="size-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5">
              {error && (
                <div className="mb-4 rounded-xl border border-[#e7c4c4] bg-[#fdf2f2] px-3.5 py-2.5 text-[13px] text-[#991b1b]">
                  {error}
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block sm:col-span-2">
                  <span className="text-[12px] font-medium text-[#111111]">Product Name *</span>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Aashirvaad Shudh Chakki Atta"
                    className="mt-1.5 h-11 w-full rounded-xl border border-[#d9d4cd] bg-white px-3 text-[14px] focus:border-[#111111] focus:outline-none"
                  />
                </label>

                <label className="block">
                  <span className="text-[12px] font-medium text-[#111111]">Brand</span>
                  <input
                    type="text"
                    value={brand}
                    onChange={(e) => setBrand(e.target.value)}
                    placeholder="e.g. Aashirvaad"
                    className="mt-1.5 h-11 w-full rounded-xl border border-[#d9d4cd] bg-white px-3 text-[14px] focus:border-[#111111] focus:outline-none"
                  />
                </label>

                <label className="block">
                  <span className="text-[12px] font-medium text-[#111111]">Category</span>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="mt-1.5 h-11 w-full rounded-xl border border-[#d9d4cd] bg-white px-3 text-[14px] focus:border-[#111111] focus:outline-none"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="text-[12px] font-medium text-[#111111]">Pack Size</span>
                  <input
                    type="text"
                    value={packSize}
                    onChange={(e) => setPackSize(e.target.value)}
                    placeholder="1 kg / 500 ml"
                    className="mt-1.5 h-11 w-full rounded-xl border border-[#d9d4cd] bg-white px-3 text-[14px] focus:border-[#111111] focus:outline-none"
                  />
                </label>

                <label className="block">
                  <span className="text-[12px] font-medium text-[#111111]">Studio Pack Style</span>
                  <select
                    value={packagingKind}
                    onChange={(e) => setPackagingKind(e.target.value as PackagingKind)}
                    className="mt-1.5 h-11 w-full rounded-xl border border-[#d9d4cd] bg-white px-3 text-[14px] focus:border-[#111111] focus:outline-none"
                  >
                    {PACKAGING_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="sm:col-span-2">
                  <span className="text-[12px] font-medium text-[#111111]">Barcode / SKU *</span>
                  <div className="mt-1.5 flex gap-2">
                    <input
                      type="text"
                      required
                      value={barcode}
                      onChange={(e) => setBarcode(e.target.value)}
                      className="h-11 w-full rounded-xl border border-[#d9d4cd] bg-white px-3 font-mono text-[13px] focus:border-[#111111] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setBarcode(generateEan13())}
                      className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl border border-[#d9d4cd] bg-white px-3.5 text-[12px] font-medium text-[#111111] hover:border-[#111111]"
                    >
                      <RefreshCw className="size-3.5" />
                      Generate
                    </button>
                  </div>
                </div>

                {/* Buy Price & Sell MRP + Live Profit Preview */}
                <label className="block">
                  <span className="text-[12px] font-medium text-[#111111]">Buy Price (₹)</span>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={costPrice}
                    onChange={(e) => setCostPrice(e.target.value)}
                    className="mt-1.5 h-11 w-full rounded-xl border border-[#d9d4cd] bg-white px-3 font-mono text-[14px] tabular-nums focus:border-[#111111] focus:outline-none"
                  />
                </label>

                <label className="block">
                  <span className="text-[12px] font-medium text-[#111111]">Sell MRP (₹) *</span>
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    required
                    value={mrp}
                    onChange={(e) => setMrp(e.target.value)}
                    className="mt-1.5 h-11 w-full rounded-xl border border-[#d9d4cd] bg-white px-3 font-mono text-[14px] tabular-nums focus:border-[#111111] focus:outline-none"
                  />
                </label>

                <div className="flex items-center justify-between rounded-xl border border-[#e4dfd8] bg-white px-4 py-2.5 text-[12px] sm:col-span-2">
                  <span className="text-[#6f6a64]">Estimated profit per unit</span>
                  <span
                    className={
                      unitProfit >= 0
                        ? "font-mono font-semibold text-[#15803d] tabular-nums"
                        : "font-mono font-semibold text-[#b91c1c] tabular-nums"
                    }
                  >
                    {formatINR(unitProfit, 2)} ({marginPct}%)
                  </span>
                </div>

                {/* Initial Batch */}
                <label className="block">
                  <span className="text-[12px] font-medium text-[#111111]">Initial Stock Qty *</span>
                  <input
                    type="number"
                    min="1"
                    required
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    className="mt-1.5 h-11 w-full rounded-xl border border-[#d9d4cd] bg-white px-3 font-mono text-[14px] tabular-nums focus:border-[#111111] focus:outline-none"
                  />
                </label>

                <label className="block">
                  <span className="text-[12px] font-medium text-[#111111]">Expiry Date *</span>
                  <input
                    type="date"
                    required
                    value={expiryDate}
                    onChange={(e) => setExpiryDate(e.target.value)}
                    className="mt-1.5 h-11 w-full rounded-xl border border-[#d9d4cd] bg-white px-3 font-mono text-[13px] focus:border-[#111111] focus:outline-none"
                  />
                </label>

                <label className="block">
                  <span className="text-[12px] font-medium text-[#111111]">Batch Number</span>
                  <input
                    type="text"
                    value={batchNumber}
                    onChange={(e) => setBatchNumber(e.target.value)}
                    className="mt-1.5 h-11 w-full rounded-xl border border-[#d9d4cd] bg-white px-3 font-mono text-[13px] focus:border-[#111111] focus:outline-none"
                  />
                </label>

                <label className="block">
                  <span className="text-[12px] font-medium text-[#111111]">Reorder Alert Qty</span>
                  <input
                    type="number"
                    min="1"
                    value={reorderThreshold}
                    onChange={(e) => setReorderThreshold(e.target.value)}
                    className="mt-1.5 h-11 w-full rounded-xl border border-[#d9d4cd] bg-white px-3 font-mono text-[14px] tabular-nums focus:border-[#111111] focus:outline-none"
                  />
                </label>

                {/* Optional Photo Upload */}
                <div className="flex items-center justify-between gap-3 rounded-xl border border-dashed border-[#c9c3ba] bg-white/70 p-3 sm:col-span-2">
                  <div className="flex items-center gap-3">
                    {imagePreview ? (
                      <img
                        src={imagePreview}
                        alt="Item preview"
                        className="size-12 rounded-lg border border-[#d9d4cd] object-cover"
                      />
                    ) : (
                      <div className="grid size-12 place-items-center rounded-lg bg-[#f3f1ed] text-[#6f6a64]">
                        <Camera className="size-5" />
                      </div>
                    )}
                    <div>
                      <div className="text-[12px] font-semibold text-[#111111]">
                        Product Photo (optional)
                      </div>
                      <div className="text-[11px] text-[#6f6a64]">
                        Uses studio packaging if skipped
                      </div>
                    </div>
                  </div>
                  <label className="inline-flex h-9 cursor-pointer items-center rounded-lg border border-[#d9d4cd] bg-white px-3 text-[12px] font-medium text-[#111111] hover:border-[#111111]">
                    <span>{imagePreview ? "Change" : "Upload"}</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleImageFile}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              <div className="mt-5 flex items-center justify-end gap-2 border-t border-[#d9d4cd] pt-4">
                <button
                  type="button"
                  onClick={onClose}
                  className="h-11 rounded-xl border border-[#d9d4cd] bg-white px-4 text-[13px] font-medium text-[#111111]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#111111] px-5 text-[13px] font-semibold text-white transition-transform active:scale-[0.98] disabled:opacity-50"
                >
                  <PackagePlus className="size-4" />
                  {submitting ? "Adding..." : "Add Item to Shelf"}
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
