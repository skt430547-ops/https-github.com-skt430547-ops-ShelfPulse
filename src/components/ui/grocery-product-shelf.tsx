import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import {
  AnimatePresence,
  LayoutGroup,
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
} from "motion/react";
import {
  Camera,
  ChevronDown,
  ChevronLeft,
  Minus,
  Plus,
  QrCode,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { ProductArtwork, pageZoomForKind, usePackMode } from "@/components/ProductArtwork";
import { QrLabelModal } from "@/components/QrLabelModal";
import {
  formatDaysLeft,
  getStatusColorClass,
  getStatusLabel,
  previewFefoAllocation,
} from "@/services/expiryEngine";
import { cn, formatINR, formatShortDate, toDateInputValue } from "@/lib/utils";
import type {
  AddBatchInput,
  AlertRules,
  InventoryBatch,
  Product,
  ProductSummary,
} from "@/types/inventory";

const SPRING = { type: "spring" as const, bounce: 0, duration: 0.55 };

export interface GroceryProductShelfProps {
  summaries: ProductSummary[];
  products: Product[];
  batches: InventoryBatch[];
  alertRules: AlertRules;
  selectedProductId: string | null;
  onSelectProduct: (productId: string | null) => void;
  onSellFefo: (
    productId: string,
    qty: number,
    options?: { extraDiscountPercent?: number; preferredBatchId?: string },
  ) => Promise<void>;
  onAddBatch: (input: AddBatchInput) => Promise<void>;
  onUpdateBatchDiscount: (batchId: string, discountPercent: number) => Promise<void>;
  onWriteOffBatch: (batchId: string, reason: string) => Promise<void>;
  onUploadPhoto: (productId: string, file: File) => Promise<void>;
  onClearPhoto: (productId: string) => Promise<void>;
  onOpenScanner: (mode: "RESTOCK" | "CHECKOUT") => void;
  onOpenAddItem?: () => void;
}

const CATEGORIES = ["All", "Dairy", "Pantry", "Beverages", "Breakfast", "Snacks"];

function chunkIntoRows<T>(items: T[], perRow: number): T[][] {
  const rows: T[][] = [];
  for (let i = 0; i < items.length; i += perRow) {
    rows.push(items.slice(i, i + perRow));
  }
  return rows;
}

export function GroceryProductShelf({
  summaries,
  products,
  batches,
  alertRules,
  selectedProductId,
  onSelectProduct,
  onSellFefo,
  onAddBatch,
  onUpdateBatchDiscount,
  onWriteOffBatch,
  onUploadPhoto,
  onClearPhoto,
  onOpenScanner,
  onOpenAddItem,
}: GroceryProductShelfProps) {
  const [category, setCategory] = useState("All");
  const [query, setQuery] = useState("");
  const { packMode, setPackMode: updatePackMode } = usePackMode();
  const [perRow, setPerRow] = useState(() => (typeof window !== "undefined" && window.innerWidth < 640 ? 2 : 4));

  useEffect(() => {
    const onResize = () => setPerRow(window.innerWidth < 640 ? 2 : 4);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const categories = useMemo(() => {
    const extras = Array.from(new Set(summaries.map((s) => s.product.category))).filter(
      (c) => !CATEGORIES.includes(c),
    );
    return [...CATEGORIES, ...extras];
  }, [summaries]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return summaries.filter((s) => {
      if (category !== "All" && s.product.category !== category) return false;
      if (!q) return true;
      return (
        s.product.name.toLowerCase().includes(q) ||
        s.product.shortName.toLowerCase().includes(q) ||
        s.product.brand.toLowerCase().includes(q) ||
        s.product.barcode.toLowerCase().includes(q)
      );
    });
  }, [summaries, category, query]);

  const rows = useMemo(() => chunkIntoRows(filtered, perRow), [filtered, perRow]);
  const openSummary = useMemo(
    () => summaries.find((s) => s.product.id === selectedProductId) ?? null,
    [summaries, selectedProductId],
  );

  useEffect(() => {
    if (!selectedProductId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onSelectProduct(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectedProductId, onSelectProduct]);

  return (
    <div className="w-full">
      {/* Calm Workspace Toolbar */}
      <div className="mx-auto flex w-full max-w-[1120px] flex-col gap-4 px-4 pt-5 pb-6 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-1 overflow-x-auto pb-1 lg:pb-0">
          {categories.map((cat) => {
            const active = category === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={cn(
                  "min-h-[38px] shrink-0 whitespace-nowrap rounded-lg px-3.5 text-[13px] font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-[#111111]",
                  active
                    ? "bg-[#111111] text-white"
                    : "text-[#6f6a64] hover:bg-black/[0.05] hover:text-[#111111]",
                )}
              >
                {cat}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 lg:shrink-0">
          <div
            role="group"
            aria-label="Product display style"
            className="flex items-center gap-0.5 rounded-xl border border-[#d9d4cd] bg-white/85 p-1"
          >
            <button
              type="button"
              onClick={() => updatePackMode("studio")}
              className={cn(
                "min-h-[34px] whitespace-nowrap rounded-lg px-3 text-[12px] font-medium transition-colors",
                packMode === "studio"
                  ? "bg-[#111111] text-white"
                  : "text-[#6f6a64] hover:text-[#111111]",
              )}
            >
              Studio Pack
            </button>
            <button
              type="button"
              onClick={() => updatePackMode("photos")}
              className={cn(
                "min-h-[34px] whitespace-nowrap rounded-lg px-3 text-[12px] font-medium transition-colors",
                packMode === "photos"
                  ? "bg-[#111111] text-white"
                  : "text-[#6f6a64] hover:text-[#111111]",
              )}
            >
              Photos
            </button>
          </div>

          <div className="relative min-w-[200px] flex-1 lg:w-[240px] lg:flex-none">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[#6f6a64]"
              strokeWidth={1.8}
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search item, brand, barcode"
              aria-label="Search inventory"
              className="h-11 w-full rounded-xl border border-[#d9d4cd] bg-white/85 pr-9 pl-9 text-[14px] text-[#111111] placeholder:text-[#8f8982] focus:border-[#111111] focus:bg-white focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear search"
                className="absolute top-1/2 right-1.5 grid size-8 -translate-y-1/2 place-items-center rounded-lg text-[#6f6a64] hover:text-[#111111]"
              >
                <X className="size-4" />
              </button>
            )}
          </div>

          {onOpenAddItem && (
            <button
              type="button"
              onClick={onOpenAddItem}
              className="inline-flex h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#111111] px-4 text-[13px] font-medium text-white transition-transform active:scale-[0.98]"
            >
              <Plus className="size-4" />
              Add Item
            </button>
          )}
        </div>
      </div>

      {/* Floating Studio Shelves */}
      <LayoutGroup>
        <div className="mx-auto w-full max-w-[1120px] px-4 pb-16 sm:px-6">
          {rows.length === 0 ? (
            <div className="flex flex-col items-center justify-center border-t border-[#d9d4cd] py-20 text-center">
              <p className="font-display text-[19px] font-semibold text-[#111111]">
                No items match this view
              </p>
              <p className="mt-1.5 max-w-[40ch] text-[14px] text-[#6f6a64]">
                Try clearing your filter or scan a barcode to stock a new product onto the shelves.
              </p>
              <button
                type="button"
                onClick={() => onOpenScanner("RESTOCK")}
                className="mt-5 h-11 rounded-xl bg-[#111111] px-5 text-[14px] font-medium text-white transition-transform active:scale-[0.98]"
              >
                Scan New Item
              </button>
            </div>
          ) : (
            rows.map((row, rowIndex) => (
              <section
                key={`shelf-${rowIndex}-${category}`}
                aria-label={`Shelf ${rowIndex + 1}`}
                className="relative mb-12 sm:mb-14"
              >
                <div
                  className={cn(
                    "relative z-10 grid items-end gap-4 px-2 sm:gap-8 sm:px-8",
                    perRow === 2 ? "grid-cols-2" : "grid-cols-4",
                  )}
                >
                  {row.map((summary) => {
                    const { product } = summary;
                    const isOpen = selectedProductId === product.id;
                    return (
                      <div key={product.id} className="flex flex-col items-center">
                        {isOpen ? (
                          <div className="aspect-[2/3] w-full max-w-[162px]" />
                        ) : (
                          <motion.button
                            layoutId={`product-${product.id}`}
                            type="button"
                            onClick={() => onSelectProduct(product.id)}
                            aria-label={`${product.name}, ${formatINR(product.mrp)}, ${summary.sellableQty} in stock`}
                            transition={SPRING}
                            className="group relative aspect-[2/3] w-full max-w-[162px] cursor-pointer rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-[#111111]"
                          >
                            <ProductArtwork
                              product={product}
                              forceSvg={packMode === "studio"}
                              className="size-full transition-transform duration-200 group-hover:-translate-y-1"
                            />
                          </motion.button>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Floating white shelf: lit top, crisp front edge, soft shadow on the wall */}
                <div aria-hidden className="relative -mt-[6px] h-[16px]">
                  <div className="absolute inset-x-0 top-0 h-[8px] bg-[linear-gradient(to_bottom,#e6e6ea,#fbfbfd)]" />
                  <div className="absolute inset-x-0 top-[8px] h-[8px] bg-[linear-gradient(to_bottom,#ffffff,#ececf0)] shadow-[0_1px_0_rgba(0,0,0,0.04)]" />
                  <div className="absolute inset-x-[2%] top-[16px] h-[34px] bg-[radial-gradient(50%_100%_at_50%_0%,rgba(0,0,0,0.13),transparent)]" />
                </div>

                {/* Unboxed clean metadata beneath each item (Zero-Pill Discipline) */}
                <div
                  className={cn(
                    "mt-4 grid gap-4 px-2 sm:gap-8 sm:px-8",
                    perRow === 2 ? "grid-cols-2" : "grid-cols-4",
                  )}
                >
                  {row.map((summary) => {
                    const { product, sellableQty, worstStatus, needsRestock } = summary;
                    return (
                      <button
                        key={product.id}
                        type="button"
                        onClick={() => onSelectProduct(product.id)}
                        className="group text-center outline-none focus-visible:underline"
                      >
                        <div className="truncate font-display text-[13px] leading-tight font-semibold text-[#111111] group-hover:underline sm:text-[14px]">
                          {product.shortName}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center justify-center gap-x-1.5 font-mono text-[12px] text-[#6f6a64] tabular-nums">
                          <span>{formatINR(product.mrp)}</span>
                          <span aria-hidden>·</span>
                          <span>{sellableQty} left</span>
                        </div>
                        {(worstStatus === "EXPIRED" ||
                          worstStatus === "EXPIRING_SOON" ||
                          needsRestock) && (
                          <div
                            className={cn(
                              "mt-0.5 text-[11px] font-medium",
                              worstStatus === "EXPIRED"
                                ? "text-[#b91c1c]"
                                : worstStatus === "EXPIRING_SOON"
                                  ? "text-[#b45309]"
                                  : "text-[#0369a1]",
                            )}
                          >
                            {worstStatus === "EXPIRED"
                              ? `${summary.expiredQty} expired`
                              : worstStatus === "EXPIRING_SOON" && summary.earliestExpiry
                                ? formatDaysLeft(summary.earliestExpiry.daysLeft)
                                : "Restock needed"}
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </section>
            ))
          )}
        </div>

        <AnimatePresence>
          {openSummary && (
            <GroceryProductDetail
              key={openSummary.product.id}
              summary={openSummary}
              products={products}
              batches={batches}
              alertRules={alertRules}
              packMode={packMode}
              onTogglePackMode={() => updatePackMode(packMode === "studio" ? "photos" : "studio")}
              onClose={() => onSelectProduct(null)}
              onSellFefo={onSellFefo}
              onAddBatch={onAddBatch}
              onUpdateBatchDiscount={onUpdateBatchDiscount}
              onWriteOffBatch={onWriteOffBatch}
              onUploadPhoto={onUploadPhoto}
              onClearPhoto={onClearPhoto}
            />
          )}
        </AnimatePresence>
      </LayoutGroup>
    </div>
  );
}

interface DetailProps {
  summary: ProductSummary;
  products: Product[];
  batches: InventoryBatch[];
  alertRules: AlertRules;
  packMode: "studio" | "photos";
  onTogglePackMode: () => void;
  onClose: () => void;
  onSellFefo: GroceryProductShelfProps["onSellFefo"];
  onAddBatch: GroceryProductShelfProps["onAddBatch"];
  onUpdateBatchDiscount: GroceryProductShelfProps["onUpdateBatchDiscount"];
  onWriteOffBatch: GroceryProductShelfProps["onWriteOffBatch"];
  onUploadPhoto: GroceryProductShelfProps["onUploadPhoto"];
  onClearPhoto: GroceryProductShelfProps["onClearPhoto"];
}

function GroceryProductDetail({
  summary,
  products,
  batches,
  alertRules,
  packMode,
  onTogglePackMode,
  onClose,
  onSellFefo,
  onAddBatch,
  onUpdateBatchDiscount,
  onWriteOffBatch,
  onUploadPhoto,
  onClearPhoto,
}: DetailProps) {
  const showStudioPack = packMode === "studio" || !summary.product.imageUrl;
  const { product, activeBatches, expiredBatches, sellableQty, needsRestock, isSlowMover } = summary;
  const reduce = useReducedMotion();
  const spin = useMotionValue(0);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const drag = useRef<{ x: number; v: number; samples: { x: number; t: number }[] } | null>(null);

  const [qty, setQty] = useState(1);
  const [discountPct, setDiscountPct] = useState(0);
  const [selling, setSelling] = useState(false);
  const [openSection, setOpenSection] = useState<string | null>("Batches");
  const [showAddBatch, setShowAddBatch] = useState(false);
  const [batchForm, setBatchForm] = useState({
    batchNumber: `B-${new Date().toISOString().slice(5, 10).replace("-", "")}`,
    mrp: String(product.mrp),
    costPrice: String(product.costPrice),
    quantity: "10",
    expiryDate: toDateInputValue(30),
  });
  const [batchError, setBatchError] = useState<string | null>(null);
  const [qrOpen, setQrOpen] = useState(false);

  useEffect(() => {
    closeRef.current?.focus({ preventScroll: true });
    if (reduce || !showStudioPack) return;
    const controls = animate(spin, 1, {
      duration: 1.05,
      ease: [0.25, 0.1, 0.25, 1],
      delay: 0.1,
    });
    return () => controls.stop();
  }, [spin, reduce, showStudioPack]);

  useEffect(() => {
    setQty((q) => Math.max(1, Math.min(q, Math.max(1, sellableQty))));
  }, [sellableQty]);

  const fefoPreview = useMemo(
    () =>
      previewFefoAllocation(
        product.id,
        qty,
        batches,
        products,
        alertRules,
        discountPct,
      ),
    [product.id, qty, batches, products, alertRules, discountPct],
  );

  const previewTotal = fefoPreview.allocations.reduce((sum, a) => sum + a.lineTotal, 0);

  const onDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!showStudioPack) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    spin.stop();
    drag.current = { x: e.clientX, v: spin.get(), samples: [{ x: e.clientX, t: e.timeStamp }] };
  };
  const onMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    spin.set(d.v - (e.clientX - d.x) / 380);
    d.samples.push({ x: e.clientX, t: e.timeStamp });
    if (d.samples.length > 5) d.samples.shift();
  };
  const onUp = () => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    const first = d.samples[0];
    const last = d.samples[d.samples.length - 1];
    const vx = last.t > first.t ? ((last.x - first.x) / (last.t - first.t)) * 1000 : 0;
    const velocity = -vx / 380;
    const projected = spin.get() + ((velocity / 1000) * 0.998) / (1 - 0.998);
    animate(spin, Math.round(projected), {
      type: "spring",
      bounce: 0,
      duration: 0.9,
      velocity,
    });
  };

  const handleCheckout = async () => {
    if (sellableQty < qty || selling) return;
    setSelling(true);
    try {
      await onSellFefo(product.id, qty, { extraDiscountPercent: discountPct });
      setQty(1);
    } finally {
      setSelling(false);
    }
  };

  const handleAddBatchSubmit = async () => {
    const q = parseInt(batchForm.quantity, 10);
    const mrp = parseFloat(batchForm.mrp);
    const costPrice = parseFloat(batchForm.costPrice);
    if (!batchForm.expiryDate) {
      setBatchError("Choose an expiry date.");
      return;
    }
    if (!Number.isFinite(q) || q <= 0) {
      setBatchError("Quantity must be at least 1.");
      return;
    }
    if (!Number.isFinite(mrp) || mrp <= 0) {
      setBatchError("Enter a valid MRP in ₹.");
      return;
    }
    setBatchError(null);
    await onAddBatch({
      productId: product.id,
      batchNumber: batchForm.batchNumber.trim() || `B-${Date.now().toString().slice(-4)}`,
      mrp,
      costPrice: Number.isFinite(costPrice) && costPrice >= 0 ? costPrice : product.costPrice,
      quantity: q,
      expiryDate: batchForm.expiryDate,
    });
    setShowAddBatch(false);
    setOpenSection("Batches");
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await onUploadPhoto(product.id, file);
    e.target.value = "";
  };

  const allBatches = [...expiredBatches, ...activeBatches];

  const accordions: [string, ReactNode][] = [
    [
      "Batches",
      <div key="batches" className="space-y-3">
        {allBatches.length === 0 ? (
          <p className="text-[14px] text-[#6f6a64]">No active batches yet. Add stock above.</p>
        ) : (
          <div className="divide-y divide-[#e4dfd8]">
            {allBatches.map((b) => (
              <div key={b.id} className="py-3 first:pt-0">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-x-2 text-[13px]">
                    <span className="font-mono font-semibold text-[#111111]">{b.batchNumber}</span>
                    <span aria-hidden className="text-[#b8b2aa]">·</span>
                    <span className={cn("font-medium", getStatusColorClass(b.expiryStatus))}>
                      {getStatusLabel(b.expiryStatus)}
                    </span>
                    <span aria-hidden className="text-[#b8b2aa]">·</span>
                    <span className="text-[#6f6a64]">{formatDaysLeft(b.daysLeft)}</span>
                  </div>
                  <div className="font-mono text-[13px] font-medium text-[#111111] tabular-nums">
                    {b.remainingQty} units · {formatINR(b.effectiveUnitPrice)}
                  </div>
                </div>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#6f6a64]">
                  <span>
                    Exp {formatShortDate(b.expiryDate)}
                    {b.discountPercent > 0 ? ` · ${b.discountPercent}% off MRP ${formatINR(b.mrp)}` : ""}
                  </span>
                  <div className="flex items-center gap-3">
                    {b.expiryStatus !== "EXPIRED" ? (
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateBatchDiscount(b.id, b.discountPercent >= 20 ? 0 : 20)
                        }
                        className="font-medium text-[#111111] underline-offset-4 hover:underline"
                      >
                        {b.discountPercent >= 20 ? "Remove 20% off" : "Mark 20% clearance"}
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() =>
                        onWriteOffBatch(
                          b.id,
                          b.expiryStatus === "EXPIRED"
                            ? "Expired stock written off"
                            : "Manual batch write-off",
                        )
                      }
                      className="inline-flex items-center gap-1 font-medium text-[#b91c1c] underline-offset-4 hover:underline"
                    >
                      <Trash2 className="size-3.5" />
                      Write off
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>,
    ],
    ["Ingredients", <p key="ing">{product.ingredients || "No ingredients recorded."}</p>],
    ["Storage & Notes", <p key="st">{product.storageNotes || "Store in a cool, dry place."}</p>],
  ];

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label={product.name}
      className="fixed inset-0 z-50 overflow-y-auto"
    >
      <motion.div
        className="fixed inset-0 bg-[#f3f1ed]"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.28 }}
      />

      <div className="relative mx-auto grid min-h-full max-w-[1080px] grid-cols-1 items-start gap-8 px-5 pt-6 pb-20 md:grid-cols-[1fr_1.08fr] md:items-center md:gap-14 md:pt-10">
        {/* Left: product lifted from shelf onto lit pedestal */}
        <div className="relative flex flex-col items-center justify-center md:sticky md:top-16 md:h-[calc(100dvh-9rem)]">
          <div className="mb-4 flex w-full justify-start md:hidden">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex min-h-[44px] items-center gap-1 text-[15px] font-medium text-[#111111]"
            >
              <ChevronLeft className="size-4" strokeWidth={2.2} />
              Back to Shelf
            </button>
          </div>

          <motion.div
            layoutId={`product-${product.id}`}
            transition={SPRING}
            className={cn(
              "relative z-10 aspect-[2/3] h-[34vh] touch-none select-none md:h-[52vh]",
              showStudioPack && "cursor-grab active:cursor-grabbing",
            )}
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
          >
            <motion.div
              className="pointer-events-none size-full"
              style={{ transformOrigin: "50% 96.7%" }}
              initial={{ scale: 1 }}
              animate={{ scale: showStudioPack ? pageZoomForKind(product.packagingKind) : 1 }}
              exit={{ scale: 1 }}
              transition={SPRING}
            >
              <ProductArtwork
                product={product}
                spin={spin}
                forceSvg={packMode === "studio"}
                className="size-full"
              />
            </motion.div>
          </motion.div>

          <motion.div
            aria-hidden
            className="relative -mt-[1.5%] h-[18px] w-[82%] rounded-[3px] bg-[linear-gradient(to_bottom,#ffffff,#ececf0)] shadow-[0_18px_40px_-12px_rgba(0,0,0,0.18)]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.28 }}
          />

          <div className="mt-5 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-[12px] text-[#6f6a64]">
            {showStudioPack && <span>Drag packaging to turn</span>}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleFileChange}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex min-h-[36px] items-center gap-1.5 font-medium text-[#111111] underline-offset-4 hover:underline"
            >
              <Camera className="size-3.5" />
              {product.imageUrl ? "Replace photo" : "Upload photo"}
            </button>
            {product.imageUrl && (
              <button
                type="button"
                onClick={onTogglePackMode}
                className="min-h-[36px] font-medium text-[#111111] underline-offset-4 hover:underline"
              >
                {packMode === "studio" ? "View saved photo" : "Use studio pack"}
              </button>
            )}
            {product.imageUrl && packMode === "photos" && (
              <button
                type="button"
                onClick={() => onClearPhoto(product.id)}
                className="min-h-[36px] font-medium text-[#6f6a64] underline-offset-4 hover:text-[#b91c1c] hover:underline"
              >
                Remove photo
              </button>
            )}
            <button
              type="button"
              onClick={() => setQrOpen(true)}
              className="inline-flex min-h-[36px] items-center gap-1.5 font-medium text-[#111111] underline-offset-4 hover:underline"
            >
              <QrCode className="size-3.5" />
              QR Label
            </button>
          </div>
        </div>

        {/* Right: grocery inventory & FEFO checkout panel */}
        <motion.div
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: 20 }}
          transition={{ ...SPRING, delay: 0.04 }}
          className="relative z-20"
        >
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            className="mb-5 hidden min-h-[40px] items-center gap-1 -ml-1.5 rounded-md px-1.5 text-[14px] font-medium text-[#111111] underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-[#111111] md:inline-flex"
          >
            <ChevronLeft className="size-4" strokeWidth={2.2} />
            Back to Shelf
          </button>

          {/* Zero-pill metadata line */}
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-[#6f6a64]">
            <span>{product.category}</span>
            <span aria-hidden>·</span>
            <span>{product.brand}</span>
            <span aria-hidden>·</span>
            <span className="font-mono">{product.barcode}</span>
          </div>

          <h2 className="mt-1.5 font-display text-[clamp(28px,3.6vw,38px)] leading-[1.1] font-bold tracking-[-0.025em] text-[#111111] [text-wrap:balance]">
            {product.name}
          </h2>

          <div className="mt-4 flex flex-wrap items-baseline gap-x-3 gap-y-1 tabular-nums">
            <span className="font-mono text-[24px] font-semibold text-[#111111]">
              {formatINR(product.mrp)}
            </span>
            <span className="text-[14px] text-[#6f6a64]">MRP · {product.packSize}</span>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 text-[12px] font-mono tabular-nums text-[#6f6a64]">
            <span>Buy {formatINR(product.costPrice)}</span>
            <span aria-hidden>·</span>
            <span className={product.mrp - product.costPrice >= 0 ? "font-semibold text-[#15803d]" : "font-semibold text-[#b91c1c]"}>
              Profit {formatINR(product.mrp - product.costPrice)} / unit
            </span>
          </div>

          {/* Unboxed status summary line */}
          <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[13px] tabular-nums">
            <span className="font-medium text-[#111111]">{sellableQty} sellable units</span>
            {summary.expiredQty > 0 && (
              <>
                <span aria-hidden className="text-[#b8b2aa]">·</span>
                <span className="font-medium text-[#b91c1c]">{summary.expiredQty} expired</span>
              </>
            )}
            {needsRestock && (
              <>
                <span aria-hidden className="text-[#b8b2aa]">·</span>
                <span className="font-medium text-[#0369a1]">Restock needed</span>
              </>
            )}
            {isSlowMover && (
              <>
                <span aria-hidden className="text-[#b8b2aa]">·</span>
                <span className="font-medium text-[#b45309]">Slow moving</span>
              </>
            )}
          </div>

          {/* FEFO Checkout Controls */}
          <div className="mt-7 border-t border-[#d9d4cd] pt-6">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-[14px] font-semibold text-[#111111]">Quick FEFO Checkout</span>
              <div className="flex items-center gap-1">
                {[0, 10, 20].map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => setDiscountPct(pct)}
                    className={cn(
                      "rounded-md px-2.5 py-1 font-mono text-[12px] font-medium transition-colors",
                      discountPct === pct
                        ? "bg-[#111111] text-white"
                        : "text-[#6f6a64] hover:bg-black/[0.06] hover:text-[#111111]",
                    )}
                  >
                    {pct === 0 ? "MRP" : `-${pct}%`}
                  </button>
                ))}
              </div>
            </div>

            {fefoPreview.allocations.length > 0 ? (
              <p className="mb-4 text-[13px] text-[#6f6a64]">
                Deducts from{" "}
                <span className="font-mono font-medium text-[#111111]">
                  {fefoPreview.allocations
                    .map((a) => `${a.batch.batchNumber} (${a.takeQty})`)
                    .join(" → ")}
                </span>{" "}
                first.
              </p>
            ) : (
              <p className="mb-4 text-[13px] text-[#b91c1c]">
                No non-expired stock available. Add a fresh batch to resume checkout.
              </p>
            )}

            <div className="flex items-stretch gap-3">
              <div className="flex items-center rounded-xl border border-[#d9d4cd] bg-white">
                <button
                  type="button"
                  aria-label="Decrease quantity"
                  disabled={qty <= 1 || sellableQty === 0}
                  onClick={() => setQty((q) => Math.max(1, q - 1))}
                  className="grid h-12 w-11 place-items-center rounded-l-xl text-[#111111] transition-colors active:bg-black/[0.06] disabled:text-[#c7c2ba]"
                >
                  <Minus className="size-4" />
                </button>
                <span className="w-8 text-center font-mono text-[16px] font-medium tabular-nums">
                  {sellableQty === 0 ? 0 : qty}
                </span>
                <button
                  type="button"
                  aria-label="Increase quantity"
                  disabled={qty >= sellableQty}
                  onClick={() => setQty((q) => Math.min(sellableQty, q + 1))}
                  className="grid h-12 w-11 place-items-center rounded-r-xl text-[#111111] transition-colors active:bg-black/[0.06] disabled:text-[#c7c2ba]"
                >
                  <Plus className="size-4" />
                </button>
              </div>
              <button
                type="button"
                disabled={sellableQty === 0 || selling}
                onClick={handleCheckout}
                className="h-12 flex-1 rounded-xl bg-[#111111] px-4 text-[15px] font-medium text-white transition-[background-color,transform] hover:bg-black active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-[#a9a39b]"
              >
                {selling
                  ? "Recording..."
                  : sellableQty === 0
                    ? "Out of Stock"
                    : `Complete Sale · ${formatINR(previewTotal)}`}
              </button>
            </div>

            {/* Restock / Add Batch Toggle */}
            <div className="mt-4">
              <button
                type="button"
                onClick={() => setShowAddBatch((v) => !v)}
                className="min-h-[40px] text-[14px] font-medium text-[#111111] underline underline-offset-4"
              >
                {showAddBatch ? "Cancel batch entry" : "Add new stock batch"}
              </button>

              <AnimatePresence initial={false}>
                {showAddBatch && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={SPRING}
                    className="overflow-hidden"
                  >
                    <div className="mt-3 grid grid-cols-2 gap-3 rounded-2xl border border-[#d9d4cd] bg-white p-4">
                      <label className="block">
                        <span className="text-[12px] font-medium text-[#6f6a64]">Batch No.</span>
                        <input
                          type="text"
                          value={batchForm.batchNumber}
                          onChange={(e) =>
                            setBatchForm((f) => ({ ...f, batchNumber: e.target.value }))
                          }
                          className="mt-1 h-10 w-full rounded-lg border border-[#d9d4cd] px-3 font-mono text-[13px] focus:border-[#111111] focus:outline-none"
                        />
                      </label>
                      <label className="block">
                        <span className="text-[12px] font-medium text-[#6f6a64]">MRP (₹)</span>
                        <input
                          type="number"
                          min="0"
                          step="0.5"
                          value={batchForm.mrp}
                          onChange={(e) => setBatchForm((f) => ({ ...f, mrp: e.target.value }))}
                          className="mt-1 h-10 w-full rounded-lg border border-[#d9d4cd] px-3 font-mono text-[13px] focus:border-[#111111] focus:outline-none"
                        />
                      </label>
                      <label className="block">
                        <span className="text-[12px] font-medium text-[#6f6a64]">Buy Price (₹)</span>
                        <input
                          type="number"
                          min="0"
                          step="0.5"
                          value={batchForm.costPrice}
                          onChange={(e) => setBatchForm((f) => ({ ...f, costPrice: e.target.value }))}
                          className="mt-1 h-10 w-full rounded-lg border border-[#d9d4cd] px-3 font-mono text-[13px] focus:border-[#111111] focus:outline-none"
                        />
                      </label>
                      <label className="block">
                        <span className="text-[12px] font-medium text-[#6f6a64]">Quantity</span>
                        <input
                          type="number"
                          min="1"
                          value={batchForm.quantity}
                          onChange={(e) =>
                            setBatchForm((f) => ({ ...f, quantity: e.target.value }))
                          }
                          className="mt-1 h-10 w-full rounded-lg border border-[#d9d4cd] px-3 font-mono text-[13px] focus:border-[#111111] focus:outline-none"
                        />
                      </label>
                      <label className="col-span-2 block">
                        <span className="text-[12px] font-medium text-[#6f6a64]">Expiry Date</span>
                        <input
                          type="date"
                          value={batchForm.expiryDate}
                          onChange={(e) =>
                            setBatchForm((f) => ({ ...f, expiryDate: e.target.value }))
                          }
                          className="mt-1 h-10 w-full rounded-lg border border-[#d9d4cd] px-3 font-mono text-[13px] focus:border-[#111111] focus:outline-none"
                        />
                      </label>
                      {batchError && (
                        <p className="col-span-2 text-[12px] font-medium text-[#b91c1c]">
                          {batchError}
                        </p>
                      )}
                      <button
                        type="button"
                        onClick={handleAddBatchSubmit}
                        className="col-span-2 h-11 rounded-xl bg-[#111111] text-[14px] font-medium text-white active:scale-[0.98]"
                      >
                        Save Batch
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>

          {/* Accordion Details */}
          <div className="mt-7 border-t border-[#d9d4cd]">
            {accordions.map(([title, body]) => {
              const isOpen = openSection === title;
              return (
                <div key={title} className="border-b border-[#d9d4cd]">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenSection(isOpen ? null : title)}
                    className="flex min-h-[52px] w-full items-center justify-between py-3.5 text-left font-display text-[16px] font-semibold text-[#111111] focus-visible:outline-2 focus-visible:outline-[#111111]"
                  >
                    <span>
                      {title}
                      {title === "Batches" ? ` (${allBatches.length})` : ""}
                    </span>
                    <ChevronDown
                      className={cn(
                        "size-[18px] text-[#6f6a64] transition-transform duration-300",
                        isOpen && "rotate-180",
                      )}
                    />
                  </button>
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={SPRING}
                        className="overflow-hidden"
                      >
                        <div className="pb-5 text-[14px] leading-relaxed text-[#111111]/85">
                          {body}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </motion.div>
      </div>

      <QrLabelModal
        open={qrOpen}
        product={product}
        batch={activeBatches[0]}
        onClose={() => setQrOpen(false)}
      />
    </motion.div>
  );
}
