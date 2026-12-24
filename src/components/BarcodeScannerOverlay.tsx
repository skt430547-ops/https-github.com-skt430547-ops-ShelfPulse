import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  Html5Qrcode,
  Html5QrcodeScannerState,
  Html5QrcodeSupportedFormats,
} from "html5-qrcode";
import {
  Camera,
  CameraOff,
  Flashlight,
  FlashlightOff,
  ImagePlus,
  Loader2,
  Minus,
  Plus,
  QrCode,
  ScanBarcode,
  SwitchCamera,
  X,
} from "lucide-react";
import { ProductArtwork } from "@/components/ProductArtwork";
import { lookupBarcodeOpenFoodFacts } from "@/services/openFoodFacts";
import { parseQrPayload } from "@/services/qrParser";
import { formatDaysLeft, previewFefoAllocation } from "@/services/expiryEngine";
import { cn, formatINR, toDateInputValue } from "@/lib/utils";
import type {
  AddBatchInput,
  AlertRules,
  InventoryBatch,
  NewProductInput,
  PackagingKind,
  Product,
  ScannerMode,
} from "@/types/inventory";

interface BarcodeScannerOverlayProps {
  open: boolean;
  initialMode: ScannerMode;
  products: Product[];
  batches: InventoryBatch[];
  alertRules: AlertRules;
  onClose: () => void;
  onRestockSubmit: (params: {
    existingProductId?: string;
    newProduct?: NewProductInput;
    batch: Omit<AddBatchInput, "productId">;
  }) => Promise<void>;
  onCheckoutSubmit: (
    productId: string,
    qty: number,
    discountPercent: number,
  ) => Promise<void>;
}

const SUPPORTED_FORMATS = [
  Html5QrcodeSupportedFormats.EAN_13,
  Html5QrcodeSupportedFormats.EAN_8,
  Html5QrcodeSupportedFormats.UPC_A,
  Html5QrcodeSupportedFormats.UPC_E,
  Html5QrcodeSupportedFormats.CODE_128,
  Html5QrcodeSupportedFormats.CODE_39,
  Html5QrcodeSupportedFormats.ITF,
  Html5QrcodeSupportedFormats.CODABAR,
  Html5QrcodeSupportedFormats.DATA_MATRIX,
  Html5QrcodeSupportedFormats.QR_CODE,
];

const NATIVE_DETECTOR_FORMATS = [
  "ean_13",
  "ean_8",
  "upc_a",
  "upc_e",
  "code_128",
  "code_39",
  "itf",
  "codabar",
  "data_matrix",
  "qr_code",
];

type NativeBarcodeResult = { rawValue?: string };
type NativeBarcodeDetectorInstance = {
  detect: (source: ImageBitmapSource) => Promise<NativeBarcodeResult[]>;
};
type NativeBarcodeDetectorCtor = new (options?: {
  formats?: string[];
}) => NativeBarcodeDetectorInstance;

async function detectWithNativeBarcodeDetector(
  source: ImageBitmapSource,
): Promise<string | null> {
  const Ctor = (window as unknown as { BarcodeDetector?: NativeBarcodeDetectorCtor })
    .BarcodeDetector;
  if (!Ctor) return null;
  try {
    const detector = new Ctor({ formats: NATIVE_DETECTOR_FORMATS });
    const hits = await detector.detect(source);
    const val = hits.find((h) => h.rawValue && h.rawValue.trim())?.rawValue?.trim();
    return val ?? null;
  } catch {
    return null;
  }
}

const PACKAGING_OPTIONS: PackagingKind[] = [
  "carton",
  "bottle",
  "jar",
  "tub",
  "pouch",
  "box",
  "can",
  "tin",
];

const CATEGORY_OPTIONS = ["Dairy", "Pantry", "Beverages", "Breakfast", "Snacks"];

export function BarcodeScannerOverlay({
  open,
  initialMode,
  products,
  batches,
  alertRules,
  onClose,
  onRestockSubmit,
  onCheckoutSubmit,
}: BarcodeScannerOverlayProps) {
  const [mode, setMode] = useState<ScannerMode>(initialMode);
  const [reticleMode, setReticleMode] = useState<"QR" | "BARCODE">("QR");
  const [cameraState, setCameraState] = useState<"starting" | "active" | "unavailable">("starting");
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [zoomRange, setZoomRange] = useState<{ min: number; max: number } | null>(null);
  const [zoomLevel, setZoomLevel] = useState(1);
  const [availableCameras, setAvailableCameras] = useState<{ id: string; label: string }[]>([]);
  const [selectedCameraId, setSelectedCameraId] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  const [manualCode, setManualCode] = useState("");
  const [activeBarcode, setActiveBarcode] = useState<string | null>(null);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupNote, setLookupNote] = useState<string | null>(null);
  const [imageScanError, setImageScanError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Restock form state
  const [restockForm, setRestockForm] = useState({
    name: "",
    brand: "",
    category: "Pantry",
    packSize: "500 g",
    mrp: "",
    packagingKind: "box" as PackagingKind,
    ingredients: "",
    imageUrl: "",
    batchNumber: "",
    quantity: "12",
    expiryDate: toDateInputValue(30),
  });

  // Checkout form state
  const [checkoutQty, setCheckoutQty] = useState(1);
  const [checkoutDiscount, setCheckoutDiscount] = useState(0);

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const lastScanRef = useRef<{ code: string; at: number }>({ code: "", at: 0 });
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      setActiveBarcode(null);
      setManualCode("");
      setLookupNote(null);
      setFormError(null);
      setTorchOn(false);
      setCheckoutQty(1);
      setCheckoutDiscount(0);
    }
  }, [open, initialMode]);

  const matchedProduct = useMemo(() => {
    if (!activeBarcode) return null;
    return products.find((p) => p.barcode === activeBarcode) ?? null;
  }, [activeBarcode, products]);

  const fefoPreview = useMemo(() => {
    if (!matchedProduct) return { allocations: [], shortfall: 0 };
    return previewFefoAllocation(
      matchedProduct.id,
      checkoutQty,
      batches,
      products,
      alertRules,
      checkoutDiscount,
    );
  }, [matchedProduct, checkoutQty, batches, products, alertRules, checkoutDiscount]);

  const sellableStock = useMemo(() => {
    if (!matchedProduct) return 0;
    return previewFefoAllocation(matchedProduct.id, 99999, batches, products, alertRules).allocations.reduce(
      (sum, a) => sum + a.takeQty,
      0,
    );
  }, [matchedProduct, batches, products, alertRules]);

  const triggerHaptic = () => {
    try {
      navigator.vibrate?.([40, 20, 40]);
    } catch {
      // Ignore unsupported vibrate
    }
  };

  const handleBarcodeDetected = useCallback(
    async (rawCode: string, force = false) => {
      const trimmed = rawCode.trim();
      if (!trimmed) return;

      const parsed = parseQrPayload(trimmed);
      const code = parsed.barcode;
      if (!code) return;

      const now = Date.now();
      if (!force && lastScanRef.current.code === trimmed && now - lastScanRef.current.at < 1800) {
        return; // Duplicate-scan debounce
      }
      lastScanRef.current = { code: trimmed, at: now };
      triggerHaptic();

      setActiveBarcode(code);
      setFormError(null);
      setImageScanError(null);
      setLookupNote(null);
      setCheckoutQty(parsed.quantity ? Math.max(1, Math.round(parsed.quantity)) : 1);
      setCheckoutDiscount(0);

      const existing = products.find((p) => p.barcode === code);
      const defaultBatch =
        parsed.batchNumber || `B-${new Date().toISOString().slice(5, 10).replace("-", "")}-${code.slice(-3)}`;

      if (existing) {
        setRestockForm({
          name: existing.name,
          brand: existing.brand,
          category: existing.category,
          packSize: existing.packSize,
          mrp: String(parsed.mrp ?? existing.mrp),
          packagingKind: existing.packagingKind,
          ingredients: existing.ingredients,
          imageUrl: existing.imageUrl ?? "",
          batchNumber: defaultBatch,
          quantity: String(parsed.quantity ? Math.round(parsed.quantity) : 12),
          expiryDate: parsed.expiryDate || toDateInputValue(30),
        });
        setLookupNote(
          parsed.isStructuredQr
            ? "QR batch data auto-filled from label and matched to your shelf."
            : "Matched from your shelf catalog.",
        );
        return;
      }

      if (mode === "RESTOCK") {
        setRestockForm((prev) => ({
          ...prev,
          name: parsed.name ?? "",
          brand: parsed.brand ?? "",
          category: parsed.category ?? "Pantry",
          packSize: parsed.packSize ?? "500 g",
          mrp: parsed.mrp ? String(parsed.mrp) : "",
          imageUrl: "",
          ingredients: "",
          batchNumber: defaultBatch,
          quantity: String(parsed.quantity ? Math.round(parsed.quantity) : 12),
          expiryDate: parsed.expiryDate || toDateInputValue(30),
        }));

        if (parsed.isStructuredQr && parsed.name) {
          setLookupNote("QR product and batch details auto-filled. Verify and save.");
          return;
        }

        setLookupLoading(true);
        const off = await lookupBarcodeOpenFoodFacts(code);
        if (!mountedRef.current) return;
        setLookupLoading(false);
        if (off.found) {
          setRestockForm((prev) => ({
            ...prev,
            name: prev.name || off.name || "",
            brand: prev.brand || off.brand || "Store Brand",
            category: off.category ?? prev.category,
            packSize: off.packSize ?? prev.packSize,
            ingredients: off.ingredients ?? "",
            imageUrl: off.imageUrl ?? "",
          }));
          setLookupNote("Auto-filled from Open Food Facts. Verify MRP and expiry date.");
        } else {
          setLookupNote(
            parsed.isStructuredQr
              ? "QR batch fields loaded. Enter product name to finish."
              : "Not found on Open Food Facts. Enter product details manually.",
          );
        }
      }
    },
    [products, mode],
  );

  const onScanRef = useRef(handleBarcodeDetected);
  useEffect(() => {
    onScanRef.current = handleBarcodeDetected;
  }, [handleBarcodeDetected]);

  const sheetOpenRef = useRef(false);
  useEffect(() => {
    sheetOpenRef.current = Boolean(activeBarcode);
  }, [activeBarcode]);

  // Manage camera lifecycle cleanly
  useEffect(() => {
    if (!open) return;

    let cancelled = false;
    const readerId = "shelfpulse-qr-reader";

    const safeStopAndClear = (instance: Html5Qrcode) => {
      try {
        const state = instance.getState();
        if (
          state === Html5QrcodeScannerState.SCANNING ||
          state === Html5QrcodeScannerState.PAUSED
        ) {
          Promise.resolve(instance.stop())
            .then(() => {
              try {
                instance.clear();
              } catch {
                // ignore clear error
              }
            })
            .catch(() => {
              try {
                instance.clear();
              } catch {
                // ignore clear error
              }
            });
        } else {
          instance.clear();
        }
      } catch {
        try {
          instance.clear();
        } catch {
          // ignore uninitialized scanner error
        }
      }
    };

    async function startScanner() {
      setCameraState("starting");
      setCameraError(null);
      setTorchSupported(false);
      setZoomRange(null);
      setZoomLevel(1);

      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraState("unavailable");
        setCameraError("Camera access is unavailable in this browser. Use manual barcode entry below.");
        return;
      }

      try {
        const instance = new Html5Qrcode(readerId, {
          formatsToSupport: SUPPORTED_FORMATS,
          experimentalFeatures: { useBarCodeDetectorIfSupported: true },
          verbose: false,
        });
        scannerRef.current = instance;

        const scanConfig = {
          fps: 15,
          disableFlip: false,
        };

        const onDecoded = (decodedText: string) => {
          if (!cancelled && !sheetOpenRef.current) {
            void onScanRef.current(decodedText);
          }
        };

        const onMiss = () => {
          // Frame scan miss is expected
        };

        // Try selected camera first, then rear camera with HD constraints, then any available camera
        const cameraTarget = selectedCameraId
          ? selectedCameraId
          : { facingMode: "environment" };

        try {
          await instance.start(
            cameraTarget,
            {
              ...scanConfig,
              videoConstraints: selectedCameraId
                ? {
                    deviceId: { exact: selectedCameraId },
                    width: { ideal: 1920, min: 640 },
                    height: { ideal: 1080, min: 480 },
                  }
                : {
                    facingMode: "environment",
                    width: { ideal: 1920, min: 640 },
                    height: { ideal: 1080, min: 480 },
                  },
            },
            onDecoded,
            onMiss,
          );
        } catch (firstErr) {
          // Do not fall back blindly if permission itself was explicitly blocked
          const errName = firstErr instanceof Error ? firstErr.name : "";
          const errMsg = firstErr instanceof Error ? firstErr.message.toLowerCase() : String(firstErr).toLowerCase();
          if (errName === "NotAllowedError" || errMsg.includes("permission") || errMsg.includes("denied")) {
            throw firstErr;
          }

          // Fallback: enumerate any available camera (e.g. front laptop webcam)
          const cams = await Html5Qrcode.getCameras().catch(() => []);
          if (cams.length > 0) {
            setAvailableCameras(cams.map((c) => ({ id: c.id, label: c.label || "Camera" })));
            await instance.start(cams[0].id, scanConfig, onDecoded, onMiss);
          } else {
            await instance.start({ facingMode: "user" }, scanConfig, onDecoded, onMiss);
          }
        }

        if (cancelled) {
          safeStopAndClear(instance);
          return;
        }

        setCameraState("active");

        // Populate camera list once permission is granted so users can toggle rear/front
        Html5Qrcode.getCameras()
          .then((cams) => {
            if (!cancelled && cams.length > 0) {
              setAvailableCameras(cams.map((c) => ({ id: c.id, label: c.label || "Camera" })));
            }
          })
          .catch(() => {});

        // Try enabling continuous autofocus for crisp barcode bars
        try {
          await instance.applyVideoConstraints({
            advanced: [{ focusMode: "continuous" } as MediaTrackConstraintSet],
          });
        } catch {
          // Focus mode constraint is optional across devices
        }

        try {
          const caps = instance.getRunningTrackCameraCapabilities() as {
            torchFeature?: () => { isSupported?: () => boolean };
            zoomFeature?: () => {
              isSupported?: () => boolean;
              min?: () => number;
              max?: () => number;
            };
          };
          if (caps?.torchFeature?.()?.isSupported?.()) {
            setTorchSupported(true);
          }
          const z = caps?.zoomFeature?.();
          if (z?.isSupported?.()) {
            const min = z.min?.() ?? 1;
            const max = Math.min(4, z.max?.() ?? 1);
            if (max > min) {
              setZoomRange({ min, max });
              setZoomLevel(min);
            }
          }
        } catch {
          setTorchSupported(false);
        }
      } catch (err) {
        if (!cancelled) {
          const name = err instanceof Error ? err.name : "";
          const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
          setCameraState("unavailable");
          if (name === "NotAllowedError" || msg.includes("permission") || msg.includes("denied")) {
            setCameraError(
              "Camera permission is blocked. Tap Allow Camera below—or enable Camera in your browser site settings (lock icon in the address bar).",
            );
          } else if (name === "NotReadableError" || msg.includes("in use")) {
            setCameraError(
              "Your camera is currently in use by another app or tab. Close it and tap Allow Camera again.",
            );
          } else {
            setCameraError(
              "No camera stream could be started. Tap Allow Camera to retry, upload a photo, or enter the code manually below.",
            );
          }
        }
      }
    }

    // Wait one tick for modal DOM element to mount
    const t = window.setTimeout(() => void startScanner(), 120);

    return () => {
      cancelled = true;
      window.clearTimeout(t);
      const instance = scannerRef.current;
      scannerRef.current = null;
      if (instance) {
        safeStopAndClear(instance);
      }
    };
  }, [open, selectedCameraId, retryKey]);

  const handleRequestCamera = async () => {
    setCameraState("starting");
    setCameraError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraState("unavailable");
      setCameraError("Camera API is not supported in this browser.");
      return;
    }
    try {
      // Trigger permission directly inside user click gesture for Safari / Chrome / iframe compatibility
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      stream.getTracks().forEach((t) => t.stop());
      setRetryKey((k) => k + 1);
    } catch (err) {
      const name = err instanceof Error ? err.name : "";
      setCameraState("unavailable");
      if (name === "NotAllowedError") {
        setCameraError(
          "Camera access is still blocked by your browser or preview permissions. Allow Camera in browser settings (lock icon near the URL), then tap Retry.",
        );
      } else {
        setCameraError(
          "Could not access a camera on this device. You can still upload a barcode/QR photo or enter the code manually.",
        );
      }
    }
  };

  const handleSwitchCamera = () => {
    if (availableCameras.length < 2) return;
    const idx = availableCameras.findIndex((c) => c.id === selectedCameraId);
    const nextCam = availableCameras[(idx + 1) % availableCameras.length];
    setSelectedCameraId(nextCam.id);
  };

  const toggleTorch = async () => {
    const instance = scannerRef.current;
    if (!instance || !torchSupported) return;
    try {
      const next = !torchOn;
      await instance.applyVideoConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      setTorchSupported(false);
    }
  };

  const applyZoom = async (target: number) => {
    const instance = scannerRef.current;
    if (!instance || !zoomRange) return;
    const clamped = Math.max(zoomRange.min, Math.min(zoomRange.max, target));
    try {
      await instance.applyVideoConstraints({
        advanced: [{ zoom: clamped } as MediaTrackConstraintSet],
      });
      setZoomLevel(clamped);
    } catch {
      // Ignore unsupported zoom updates
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualCode.trim()) return;
    void handleBarcodeDetected(manualCode.trim(), true);
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setImageScanError(null);

    // 1. Try hardware-accelerated native BarcodeDetector first (best for 1D retail barcodes)
    try {
      const bitmap = await createImageBitmap(file);
      const nativeResult = await detectWithNativeBarcodeDetector(bitmap);
      bitmap.close();
      if (nativeResult) {
        void handleBarcodeDetected(nativeResult, true);
        return;
      }
    } catch {
      // Fall through to html5-qrcode decoder
    }

    // 2. Fallback to html5-qrcode software ZXing decoder
    const fileScanner = new Html5Qrcode("shelfpulse-qr-file-reader", {
      formatsToSupport: SUPPORTED_FORMATS,
      experimentalFeatures: { useBarCodeDetectorIfSupported: true },
      verbose: false,
    });
    try {
      const decoded = await fileScanner.scanFile(file, false);
      void handleBarcodeDetected(decoded, true);
    } catch {
      setImageScanError(
        "Could not read a barcode or QR code in that photo. Hold the camera steady in bright light or crop closer to the bars.",
      );
    } finally {
      try {
        fileScanner.clear();
      } catch {
        // ignore cleanup error
      }
    }
  };

  const handleSaveRestock = async () => {
    if (!activeBarcode || submitting) return;
    const qty = parseInt(restockForm.quantity, 10);
    const mrp = parseFloat(restockForm.mrp);

    if (!matchedProduct && !restockForm.name.trim()) {
      setFormError("Enter a product name.");
      return;
    }
    if (!Number.isFinite(mrp) || mrp <= 0) {
      setFormError("Enter a valid MRP in ₹.");
      return;
    }
    if (!Number.isFinite(qty) || qty <= 0) {
      setFormError("Enter a quantity of at least 1.");
      return;
    }
    if (!restockForm.expiryDate) {
      setFormError("Select an expiry date.");
      return;
    }

    setSubmitting(true);
    setFormError(null);
    try {
      await onRestockSubmit({
        existingProductId: matchedProduct?.id,
        newProduct: matchedProduct
          ? undefined
          : {
              barcode: activeBarcode,
              name: restockForm.name.trim(),
              brand: restockForm.brand.trim() || "Store Brand",
              category: restockForm.category,
              packSize: restockForm.packSize.trim() || "1 unit",
              mrp,
              packagingKind: restockForm.packagingKind,
              ingredients: restockForm.ingredients,
              imageUrl: restockForm.imageUrl || undefined,
            },
        batch: {
          batchNumber: restockForm.batchNumber.trim() || `B-${Date.now().toString().slice(-4)}`,
          mrp,
          quantity: qty,
          expiryDate: restockForm.expiryDate,
        },
      });
      setActiveBarcode(null);
      setManualCode("");
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not save batch.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCompleteCheckout = async () => {
    if (!matchedProduct || submitting) return;
    if (sellableStock < checkoutQty) {
      setFormError("Insufficient non-expired stock for this quantity.");
      return;
    }
    setSubmitting(true);
    setFormError(null);
    try {
      await onCheckoutSubmit(matchedProduct.id, checkoutQty, checkoutDiscount);
      setActiveBarcode(null);
      setManualCode("");
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not complete checkout.");
    } finally {
      setSubmitting(false);
    }
  };

  const sampleBarcodes = useMemo(() => {
    const milk = products[0];
    const juice = products.find((p) => p.id === "prod_juice") ?? products[1];
    return [
      milk ? { label: milk.shortName, code: milk.barcode } : null,
      juice ? { label: juice.shortName, code: juice.barcode } : null,
      { label: "Open Food Facts Demo", code: "3017620422003" },
    ].filter(Boolean) as { label: string; code: string }[];
  }, [products]);

  const previewTotal = fefoPreview.allocations.reduce((sum, a) => sum + a.lineTotal, 0);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Barcode and QR Scanner"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 flex flex-col bg-[#111111] text-white"
        >
          {/* Top scanner controls */}
          <div className="relative z-20 flex items-center justify-between gap-2 px-4 pt-4 pb-3 sm:px-6">
            <div className="flex items-center gap-1 rounded-xl bg-white/10 p-1 backdrop-blur-md">
              {(["RESTOCK", "CHECKOUT"] as ScannerMode[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    setMode(m);
                    setFormError(null);
                  }}
                  className={cn(
                    "min-h-[38px] whitespace-nowrap rounded-lg px-3.5 text-[13px] font-medium transition-colors",
                    mode === m ? "bg-white text-[#111111]" : "text-white/80 hover:text-white",
                  )}
                >
                  {m === "RESTOCK" ? "Restock" : "FEFO Sell"}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleImageUpload}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                aria-label="Scan QR or barcode from image"
                title="Scan from photo / screenshot"
                className="grid size-11 place-items-center rounded-xl bg-white/10 text-white backdrop-blur-md transition-colors hover:bg-white/20"
              >
                <ImagePlus className="size-5" />
              </button>
              {availableCameras.length > 1 && (
                <button
                  type="button"
                  onClick={handleSwitchCamera}
                  aria-label="Switch camera"
                  title="Switch camera"
                  className="grid size-11 place-items-center rounded-xl bg-white/10 text-white backdrop-blur-md transition-colors hover:bg-white/20"
                >
                  <SwitchCamera className="size-5" />
                </button>
              )}
              <button
                type="button"
                onClick={toggleTorch}
                disabled={!torchSupported}
                aria-label={torchOn ? "Turn torch off" : "Turn torch on"}
                title={torchSupported ? "Toggle flashlight" : "Torch unavailable on this camera"}
                className="grid size-11 place-items-center rounded-xl bg-white/10 text-white backdrop-blur-md transition-colors hover:bg-white/20 disabled:opacity-40"
              >
                {torchOn ? <FlashlightOff className="size-5" /> : <Flashlight className="size-5" />}
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close scanner"
                className="grid size-11 place-items-center rounded-xl bg-white/10 text-white backdrop-blur-md transition-colors hover:bg-white/20"
              >
                <X className="size-5" />
              </button>
            </div>
          </div>

          {/* Camera viewport + custom viewfinder overlay */}
          <div className="relative flex flex-1 flex-col items-center justify-center overflow-hidden px-6">
            <div id="shelfpulse-qr-reader" className="absolute inset-0" />
            <div id="shelfpulse-qr-file-reader" className="hidden" />

            {/* Reticle shape switch: QR Code (square) vs Barcode (wide) */}
            <div className="relative z-20 mb-5 flex items-center gap-1 rounded-xl bg-black/50 p-1 backdrop-blur-md">
              <button
                type="button"
                onClick={() => setReticleMode("QR")}
                className={cn(
                  "inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3 text-[12px] font-medium transition-colors",
                  reticleMode === "QR" ? "bg-white text-[#111111]" : "text-white/80 hover:text-white",
                )}
              >
                <QrCode className="size-3.5" />
                QR Code
              </button>
              <button
                type="button"
                onClick={() => setReticleMode("BARCODE")}
                className={cn(
                  "inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3 text-[12px] font-medium transition-colors",
                  reticleMode === "BARCODE"
                    ? "bg-white text-[#111111]"
                    : "text-white/80 hover:text-white",
                )}
              >
                <ScanBarcode className="size-3.5" />
                Barcode
              </button>
            </div>

            {/* Dark scrim around viewfinder */}
            {cameraState === "active" && (
              <div
                aria-hidden
                className={cn(
                  "pointer-events-none relative z-10 flex items-center justify-center rounded-2xl shadow-[0_0_0_9999px_rgba(17,17,17,0.48)] transition-all duration-300",
                  reticleMode === "QR" ? "h-[224px] w-[224px]" : "h-[168px] w-[min(90vw,360px)]",
                )}
              >
                <span className="absolute top-0 left-0 h-8 w-8 rounded-tl-xl border-t-[3px] border-l-[3px] border-white" />
                <span className="absolute top-0 right-0 h-8 w-8 rounded-tr-xl border-t-[3px] border-r-[3px] border-white" />
                <span className="absolute bottom-0 left-0 h-8 w-8 rounded-bl-xl border-b-[3px] border-l-[3px] border-white" />
                <span className="absolute right-0 bottom-0 h-8 w-8 rounded-br-xl border-r-[3px] border-b-[3px] border-white" />
                <div
                  className={cn(
                    "animate-scan-beam h-[2px] rounded-full bg-white/90",
                    reticleMode === "QR" ? "w-[180px]" : "w-[85%]",
                  )}
                />
              </div>
            )}

            {/* Live zoom presets for sharp close-up barcodes */}
            {cameraState === "active" && zoomRange && (
              <div className="relative z-20 mt-4 flex items-center gap-1 rounded-xl bg-black/55 p-1 backdrop-blur-md">
                {[1, 1.5, 2].filter((z) => z <= zoomRange.max + 0.05).map((z) => (
                  <button
                    key={z}
                    type="button"
                    onClick={() => void applyZoom(z)}
                    className={cn(
                      "min-h-[32px] rounded-lg px-2.5 font-mono text-[12px] font-medium transition-colors",
                      Math.abs(zoomLevel - z) < 0.2
                        ? "bg-white text-[#111111]"
                        : "text-white/80 hover:text-white",
                    )}
                  >
                    {z}×
                  </button>
                ))}
              </div>
            )}

            {cameraState !== "active" && (
              <div className="relative z-10 flex max-w-[360px] flex-col items-center rounded-2xl bg-white/10 px-6 py-7 text-center backdrop-blur-md">
                {cameraState === "starting" ? (
                  <>
                    <Loader2 className="size-7 animate-spin text-white/80" />
                    <p className="mt-3 text-[14px] text-white/85">Starting QR &amp; barcode camera...</p>
                  </>
                ) : (
                  <>
                    <CameraOff className="size-7 text-white/75" />
                    <p className="mt-3 text-[14px] leading-relaxed text-white/85">{cameraError}</p>
                    <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleRequestCamera()}
                        className="inline-flex h-10 items-center gap-2 rounded-xl bg-white px-4 text-[13px] font-semibold text-[#111111] transition-transform active:scale-[0.98]"
                      >
                        <Camera className="size-4" />
                        Allow Camera
                      </button>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex h-10 items-center gap-2 rounded-xl bg-white/15 px-4 text-[13px] font-medium text-white hover:bg-white/25"
                      >
                        <ImagePlus className="size-4" />
                        Upload Photo
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}

            {imageScanError && (
              <p className="relative z-20 mt-4 rounded-xl bg-[#b91c1c]/90 px-4 py-2 text-center text-[13px] text-white">
                {imageScanError}
              </p>
            )}

            <p className="relative z-10 mt-5 text-center text-[13px] text-white/75">
              Point at a QR code or barcode · Supports JSON batch QR, EAN-13, UPC-A, Code 128
            </p>
          </div>

          {/* Manual QR / barcode input + quick sample tests */}
          <div className="relative z-20 border-t border-white/12 bg-[#161616] px-4 pt-4 pb-6 pb-safe sm:px-6">
            <form onSubmit={handleManualSubmit} className="mx-auto flex max-w-[540px] gap-2">
              <div className="relative flex-1">
                <QrCode className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-white/50" />
                <input
                  type="text"
                  value={manualCode}
                  onChange={(e) => setManualCode(e.target.value)}
                  placeholder="Paste QR payload or enter barcode"
                  aria-label="Manual QR or barcode entry"
                  className="h-12 w-full rounded-xl border border-white/20 bg-white/10 pr-3 pl-10 font-mono text-[14px] text-white placeholder:text-white/45 focus:border-white focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="h-12 whitespace-nowrap rounded-xl bg-white px-5 text-[14px] font-semibold text-[#111111] transition-transform active:scale-[0.98]"
              >
                Decode
              </button>
            </form>

            <div className="mx-auto mt-3 flex max-w-[540px] flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-white/65">
              <span>Quick test:</span>
              <button
                type="button"
                onClick={() =>
                  void handleBarcodeDetected(
                    JSON.stringify({
                      barcode: "8901262010016",
                      batch: "QR-2501",
                      mrp: 72,
                      qty: 12,
                      expiry: toDateInputValue(21),
                    }),
                    true,
                  )
                }
                className="font-mono text-white underline underline-offset-4 hover:text-white/80"
              >
                Sample QR Label
              </button>
              {sampleBarcodes.map((sample) => (
                <button
                  key={sample.code}
                  type="button"
                  onClick={() => void handleBarcodeDetected(sample.code, true)}
                  className="font-mono text-white/85 underline underline-offset-4 hover:text-white"
                >
                  {sample.label}
                </button>
              ))}
            </div>
          </div>

          {/* Slide-up Bottom Sheet for Batch Entry / FEFO Checkout */}
          <AnimatePresence>
            {activeBarcode && (
              <>
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  onClick={() => setActiveBarcode(null)}
                  className="fixed inset-0 z-30 bg-black/55 backdrop-blur-xs"
                />
                <motion.div
                  initial={{ y: "100%" }}
                  animate={{ y: 0 }}
                  exit={{ y: "100%" }}
                  transition={{ type: "spring", bounce: 0, duration: 0.42 }}
                  className="fixed inset-x-0 bottom-0 z-40 mx-auto max-h-[84dvh] w-full max-w-[580px] overflow-y-auto rounded-t-3xl bg-[#f3f1ed] px-5 pt-3 pb-7 pb-safe text-[#111111] shadow-[0_-12px_40px_rgba(0,0,0,0.28)]"
                >
                  <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-[#c9c3ba]" />

                  <div className="flex items-start justify-between gap-4 border-b border-[#d9d4cd] pb-3.5">
                    <div>
                      <div className="font-mono text-[12px] text-[#6f6a64]">
                        {activeBarcode} · {mode === "RESTOCK" ? "Add Stock Batch" : "FEFO Checkout"}
                      </div>
                      <h3 className="mt-0.5 font-display text-[20px] font-bold text-[#111111]">
                        {matchedProduct
                          ? matchedProduct.name
                          : lookupLoading
                            ? "Searching Open Food Facts..."
                            : restockForm.name || "New Product Entry"}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveBarcode(null)}
                      aria-label="Dismiss entry sheet"
                      className="grid size-10 place-items-center rounded-xl text-[#6f6a64] hover:bg-black/[0.06] hover:text-[#111111]"
                    >
                      <X className="size-5" />
                    </button>
                  </div>

                  {lookupNote && (
                    <p className="mt-3 text-[13px] text-[#6f6a64]">{lookupNote}</p>
                  )}

                  {mode === "CHECKOUT" ? (
                    <div className="mt-4 space-y-4">
                      {!matchedProduct ? (
                        <div className="py-6 text-center">
                          <p className="text-[15px] font-medium text-[#111111]">
                            This barcode is not stocked on your shelves yet.
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              setMode("RESTOCK");
                              void handleBarcodeDetected(activeBarcode, true);
                            }}
                            className="mt-4 h-11 rounded-xl bg-[#111111] px-5 text-[14px] font-medium text-white"
                          >
                            Switch to Restock &amp; Add It
                          </button>
                        </div>
                      ) : (
                        <>
                          <div className="flex items-center gap-4">
                            <div className="h-24 w-16 shrink-0">
                              <ProductArtwork product={matchedProduct} className="size-full" />
                            </div>
                            <div className="flex-1">
                              <div className="text-[13px] text-[#6f6a64]">
                                {matchedProduct.brand} · {matchedProduct.packSize}
                              </div>
                              <div className="mt-1 font-mono text-[18px] font-semibold tabular-nums">
                                {formatINR(matchedProduct.mrp)} MRP
                              </div>
                              <div className="mt-0.5 text-[13px] text-[#6f6a64] tabular-nums">
                                {sellableStock} sellable unit(s) available
                              </div>
                            </div>
                          </div>

                          {fefoPreview.allocations.length > 0 ? (
                            <div className="border-t border-b border-[#d9d4cd] py-3">
                              <div className="mb-1.5 text-[12px] font-semibold text-[#6f6a64]">
                                Earliest-Expiring Batch Deduction (FEFO)
                              </div>
                              {fefoPreview.allocations.map((a) => (
                                <div
                                  key={a.batch.id}
                                  className="flex items-center justify-between py-1 font-mono text-[13px] tabular-nums"
                                >
                                  <span>
                                    {a.batch.batchNumber} · {formatDaysLeft(a.batch.daysLeft)}
                                  </span>
                                  <span>
                                    -{a.takeQty} × {formatINR(a.unitPrice)}
                                  </span>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <p className="text-[13px] font-medium text-[#b91c1c]">
                              All batches are expired or out of stock.
                            </p>
                          )}

                          <div className="flex items-center justify-between gap-3">
                            <div className="flex items-center rounded-xl border border-[#d9d4cd] bg-white">
                              <button
                                type="button"
                                aria-label="Decrease checkout quantity"
                                disabled={checkoutQty <= 1}
                                onClick={() => setCheckoutQty((q) => Math.max(1, q - 1))}
                                className="grid h-12 w-11 place-items-center disabled:opacity-40"
                              >
                                <Minus className="size-4" />
                              </button>
                              <span className="w-8 text-center font-mono text-[16px] font-medium tabular-nums">
                                {sellableStock === 0 ? 0 : checkoutQty}
                              </span>
                              <button
                                type="button"
                                aria-label="Increase checkout quantity"
                                disabled={checkoutQty >= sellableStock}
                                onClick={() =>
                                  setCheckoutQty((q) => Math.min(sellableStock, q + 1))
                                }
                                className="grid h-12 w-11 place-items-center disabled:opacity-40"
                              >
                                <Plus className="size-4" />
                              </button>
                            </div>

                            <div className="flex items-center gap-1">
                              {[0, 10, 20].map((pct) => (
                                <button
                                  key={pct}
                                  type="button"
                                  onClick={() => setCheckoutDiscount(pct)}
                                  className={cn(
                                    "min-h-[40px] rounded-lg px-3 font-mono text-[12px] font-medium",
                                    checkoutDiscount === pct
                                      ? "bg-[#111111] text-white"
                                      : "bg-white text-[#6f6a64] ring-1 ring-[#d9d4cd]",
                                  )}
                                >
                                  {pct === 0 ? "MRP" : `-${pct}%`}
                                </button>
                              ))}
                            </div>
                          </div>

                          {formError && (
                            <p className="text-[13px] font-medium text-[#b91c1c]">{formError}</p>
                          )}

                          <button
                            type="button"
                            disabled={sellableStock === 0 || submitting}
                            onClick={handleCompleteCheckout}
                            className="h-12 w-full rounded-xl bg-[#111111] text-[15px] font-semibold text-white transition-transform active:scale-[0.98] disabled:bg-[#a9a39b]"
                          >
                            {submitting
                              ? "Recording Sale..."
                              : `Complete FEFO Sale · ${formatINR(previewTotal)}`}
                          </button>
                        </>
                      )}
                    </div>
                  ) : (
                    <div className="mt-4 space-y-3.5">
                      {lookupLoading ? (
                        <div className="flex items-center gap-2 py-8 text-[14px] text-[#6f6a64]">
                          <Loader2 className="size-4 animate-spin" />
                          Checking Open Food Facts database...
                        </div>
                      ) : (
                        <>
                          {!matchedProduct && (
                            <div className="grid grid-cols-2 gap-3">
                              <label className="col-span-2 block">
                                <span className="text-[12px] font-medium text-[#6f6a64]">
                                  Product Name
                                </span>
                                <input
                                  type="text"
                                  value={restockForm.name}
                                  onChange={(e) =>
                                    setRestockForm((f) => ({ ...f, name: e.target.value }))
                                  }
                                  placeholder="e.g. Organic Rolled Oats"
                                  className="mt-1 h-11 w-full rounded-xl border border-[#d9d4cd] bg-white px-3 text-[14px] focus:border-[#111111] focus:outline-none"
                                />
                              </label>
                              <label className="block">
                                <span className="text-[12px] font-medium text-[#6f6a64]">Brand</span>
                                <input
                                  type="text"
                                  value={restockForm.brand}
                                  onChange={(e) =>
                                    setRestockForm((f) => ({ ...f, brand: e.target.value }))
                                  }
                                  className="mt-1 h-11 w-full rounded-xl border border-[#d9d4cd] bg-white px-3 text-[14px] focus:border-[#111111] focus:outline-none"
                                />
                              </label>
                              <label className="block">
                                <span className="text-[12px] font-medium text-[#6f6a64]">
                                  Pack Size
                                </span>
                                <input
                                  type="text"
                                  value={restockForm.packSize}
                                  onChange={(e) =>
                                    setRestockForm((f) => ({ ...f, packSize: e.target.value }))
                                  }
                                  placeholder="500 g / 1 L"
                                  className="mt-1 h-11 w-full rounded-xl border border-[#d9d4cd] bg-white px-3 text-[14px] focus:border-[#111111] focus:outline-none"
                                />
                              </label>
                              <label className="block">
                                <span className="text-[12px] font-medium text-[#6f6a64]">
                                  Category
                                </span>
                                <select
                                  value={restockForm.category}
                                  onChange={(e) =>
                                    setRestockForm((f) => ({ ...f, category: e.target.value }))
                                  }
                                  className="mt-1 h-11 w-full rounded-xl border border-[#d9d4cd] bg-white px-3 text-[14px] focus:border-[#111111] focus:outline-none"
                                >
                                  {CATEGORY_OPTIONS.map((c) => (
                                    <option key={c} value={c}>
                                      {c}
                                    </option>
                                  ))}
                                </select>
                              </label>
                              <label className="block">
                                <span className="text-[12px] font-medium text-[#6f6a64]">
                                  Shelf Pack Style
                                </span>
                                <select
                                  value={restockForm.packagingKind}
                                  onChange={(e) =>
                                    setRestockForm((f) => ({
                                      ...f,
                                      packagingKind: e.target.value as PackagingKind,
                                    }))
                                  }
                                  className="mt-1 h-11 w-full rounded-xl border border-[#d9d4cd] bg-white px-3 text-[14px] capitalize focus:border-[#111111] focus:outline-none"
                                >
                                  {PACKAGING_OPTIONS.map((k) => (
                                    <option key={k} value={k}>
                                      {k}
                                    </option>
                                  ))}
                                </select>
                              </label>
                              {restockForm.imageUrl && (
                                <div className="col-span-2 flex items-center gap-3 rounded-xl bg-white p-2.5 ring-1 ring-[#d9d4cd]">
                                  <img
                                    src={restockForm.imageUrl}
                                    alt={restockForm.name || "Product preview"}
                                    referrerPolicy="no-referrer"
                                    className="size-12 rounded-lg object-contain"
                                  />
                                  <div className="min-w-0 flex-1 text-[12px] text-[#6f6a64]">
                                    Photo fetched from Open Food Facts
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => setRestockForm((f) => ({ ...f, imageUrl: "" }))}
                                    className="text-[12px] font-medium text-[#111111] underline"
                                  >
                                    Remove
                                  </button>
                                </div>
                              )}
                            </div>
                          )}

                          <div className="grid grid-cols-2 gap-3 border-t border-[#d9d4cd] pt-3.5">
                            <label className="block">
                              <span className="text-[12px] font-medium text-[#6f6a64]">
                                Batch Number
                              </span>
                              <input
                                type="text"
                                value={restockForm.batchNumber}
                                onChange={(e) =>
                                  setRestockForm((f) => ({ ...f, batchNumber: e.target.value }))
                                }
                                className="mt-1 h-11 w-full rounded-xl border border-[#d9d4cd] bg-white px-3 font-mono text-[13px] focus:border-[#111111] focus:outline-none"
                              />
                            </label>
                            <label className="block">
                              <span className="text-[12px] font-medium text-[#6f6a64]">
                                MRP (₹)
                              </span>
                              <input
                                type="number"
                                min="0"
                                step="0.5"
                                value={restockForm.mrp}
                                onChange={(e) =>
                                  setRestockForm((f) => ({ ...f, mrp: e.target.value }))
                                }
                                placeholder="0.00"
                                className="mt-1 h-11 w-full rounded-xl border border-[#d9d4cd] bg-white px-3 font-mono text-[14px] focus:border-[#111111] focus:outline-none"
                              />
                            </label>
                            <label className="block">
                              <span className="text-[12px] font-medium text-[#6f6a64]">
                                Quantity
                              </span>
                              <input
                                type="number"
                                min="1"
                                value={restockForm.quantity}
                                onChange={(e) =>
                                  setRestockForm((f) => ({ ...f, quantity: e.target.value }))
                                }
                                className="mt-1 h-11 w-full rounded-xl border border-[#d9d4cd] bg-white px-3 font-mono text-[14px] focus:border-[#111111] focus:outline-none"
                              />
                            </label>
                            <label className="block">
                              <span className="text-[12px] font-medium text-[#6f6a64]">
                                Expiry Date
                              </span>
                              <input
                                type="date"
                                value={restockForm.expiryDate}
                                onChange={(e) =>
                                  setRestockForm((f) => ({ ...f, expiryDate: e.target.value }))
                                }
                                className="mt-1 h-11 w-full rounded-xl border border-[#d9d4cd] bg-white px-3 font-mono text-[13px] focus:border-[#111111] focus:outline-none"
                              />
                            </label>
                          </div>

                          {formError && (
                            <p className="text-[13px] font-medium text-[#b91c1c]">{formError}</p>
                          )}

                          <button
                            type="button"
                            disabled={submitting}
                            onClick={handleSaveRestock}
                            className="h-12 w-full rounded-xl bg-[#111111] text-[15px] font-semibold text-white transition-transform active:scale-[0.98] disabled:bg-[#a9a39b]"
                          >
                            {submitting ? "Saving Batch..." : "Add Stock Batch"}
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </motion.div>
              </>
            )}
          </AnimatePresence>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
