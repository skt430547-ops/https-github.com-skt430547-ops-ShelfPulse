import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import QRCode from "qrcode";
import { Download, X } from "lucide-react";
import { buildBatchQrPayload } from "@/services/qrParser";
import { formatINR, formatShortDate } from "@/lib/utils";
import type { InventoryBatch, Product } from "@/types/inventory";

interface QrLabelModalProps {
  open: boolean;
  product: Product;
  batch?: InventoryBatch;
  onClose: () => void;
}

export function QrLabelModal({ open, product, batch, onClose }: QrLabelModalProps) {
  const [dataUrl, setDataUrl] = useState<string>("");
  const payload = buildBatchQrPayload(product, batch);

  useEffect(() => {
    if (!open) return;
    let active = true;
    QRCode.toDataURL(payload, {
      width: 320,
      margin: 2,
      color: { dark: "#111111", light: "#ffffff" },
      errorCorrectionLevel: "M",
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setDataUrl("");
      });
    return () => {
      active = false;
    };
  }, [open, payload]);

  const handleDownload = () => {
    if (!dataUrl) return;
    const a = document.createElement("a");
    a.href = dataUrl;
    const suffix = batch ? `-${batch.batchNumber}` : "";
    a.download = `qr-${product.barcode}${suffix}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label={`QR Label for ${product.name}`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.94 }}
            transition={{ type: "spring", bounce: 0, duration: 0.35 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[360px] rounded-3xl bg-[#f3f1ed] p-6 text-center shadow-[0_20px_50px_rgba(0,0,0,0.28)]"
          >
            <div className="flex items-start justify-between text-left">
              <div>
                <div className="text-[12px] font-medium text-[#6f6a64]">Scannable QR Label</div>
                <h3 className="font-display text-[19px] font-bold text-[#111111]">
                  {product.shortName}
                </h3>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close QR label"
                className="grid size-9 place-items-center rounded-xl text-[#6f6a64] hover:bg-black/[0.06] hover:text-[#111111]"
              >
                <X className="size-5" />
              </button>
            </div>

            <div className="mt-5 flex justify-center rounded-2xl bg-white p-5 ring-1 ring-[#d9d4cd]">
              {dataUrl ? (
                <img
                  src={dataUrl}
                  alt={`QR code for ${product.name}`}
                  className="size-[220px] object-contain"
                />
              ) : (
                <div className="grid size-[220px] place-items-center text-[13px] text-[#6f6a64]">
                  Generating QR...
                </div>
              )}
            </div>

            <div className="mt-4 space-y-1 font-mono text-[12px] text-[#6f6a64] tabular-nums">
              <div className="font-semibold text-[#111111]">{product.barcode}</div>
              <div>
                MRP {formatINR(batch?.mrp ?? product.mrp)}
                {batch ? ` · Batch ${batch.batchNumber} · Exp ${formatShortDate(batch.expiryDate)}` : ""}
              </div>
            </div>

            <button
              type="button"
              onClick={handleDownload}
              disabled={!dataUrl}
              className="mt-5 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#111111] text-[14px] font-medium text-white transition-transform active:scale-[0.98] disabled:bg-[#a9a39b]"
            >
              <Download className="size-4" />
              Download QR Image (PNG)
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
