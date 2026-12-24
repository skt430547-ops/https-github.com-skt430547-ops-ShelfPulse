import type { InventoryBatch, Product } from "@/types/inventory";

export interface ParsedQrPayload {
  raw: string;
  isStructuredQr: boolean;
  barcode: string;
  name?: string;
  brand?: string;
  category?: string;
  packSize?: string;
  batchNumber?: string;
  mrp?: number;
  quantity?: number;
  expiryDate?: string;
}

function normalizeDate(val: unknown): string | undefined {
  if (typeof val !== "string") return undefined;
  const trimmed = val.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const d = new Date(trimmed);
  if (Number.isNaN(d.getTime())) return undefined;
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function toPosNumber(val: unknown): number | undefined {
  const n = typeof val === "number" ? val : typeof val === "string" ? parseFloat(val) : NaN;
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

/**
 * Parses grocery QR codes (JSON batch payloads, query/URL links, or pipe-separated labels)
 * as well as plain EAN-13 / UPC-A / Code 128 barcode strings.
 */
export function parseQrPayload(rawText: string): ParsedQrPayload {
  const raw = rawText.trim();
  if (!raw) return { raw: "", isStructuredQr: false, barcode: "" };

  // 1. JSON batch QR payload
  if (raw.startsWith("{") && raw.endsWith("}")) {
    try {
      const obj = JSON.parse(raw) as Record<string, unknown>;
      const barcode = String(obj.barcode ?? obj.code ?? obj.sku ?? obj.gtin ?? "").trim();
      if (barcode) {
        return {
          raw,
          isStructuredQr: true,
          barcode,
          name: typeof obj.name === "string" ? obj.name.trim() : undefined,
          brand: typeof obj.brand === "string" ? obj.brand.trim() : undefined,
          category: typeof obj.category === "string" ? obj.category.trim() : undefined,
          packSize: typeof obj.packSize === "string"
            ? obj.packSize.trim()
            : typeof obj.size === "string"
              ? obj.size.trim()
              : undefined,
          batchNumber: typeof obj.batch === "string"
            ? obj.batch.trim()
            : typeof obj.batchNumber === "string"
              ? obj.batchNumber.trim()
              : undefined,
          mrp: toPosNumber(obj.mrp ?? obj.price),
          quantity: toPosNumber(obj.qty ?? obj.quantity),
          expiryDate: normalizeDate(obj.expiry ?? obj.expiryDate ?? obj.exp),
        };
      }
    } catch {
      // Fall through to other formats
    }
  }

  // 2. URL / shelfpulse:// query string payload
  if (raw.includes("?") && (raw.includes("://") || raw.includes("barcode=") || raw.includes("code="))) {
    try {
      const queryPart = raw.split("?")[1] ?? "";
      const params = new URLSearchParams(queryPart);
      const barcode = (params.get("barcode") || params.get("code") || params.get("sku") || "").trim();
      if (barcode) {
        return {
          raw,
          isStructuredQr: true,
          barcode,
          name: params.get("name")?.trim() || undefined,
          brand: params.get("brand")?.trim() || undefined,
          batchNumber: params.get("batch")?.trim() || undefined,
          mrp: toPosNumber(params.get("mrp") ?? params.get("price")),
          quantity: toPosNumber(params.get("qty") ?? params.get("quantity")),
          expiryDate: normalizeDate(params.get("expiry") ?? params.get("exp")),
        };
      }
    } catch {
      // Fall through
    }
  }

  // 3. Pipe-delimited compact batch string: BARCODE|BATCH|MRP|QTY|EXPIRY
  if (raw.includes("|")) {
    const parts = raw.split("|").map((p) => p.trim());
    if (parts.length >= 2 && parts[0]) {
      return {
        raw,
        isStructuredQr: true,
        barcode: parts[0],
        batchNumber: parts[1] || undefined,
        mrp: toPosNumber(parts[2]),
        quantity: toPosNumber(parts[3]),
        expiryDate: normalizeDate(parts[4]),
      };
    }
  }

  // 4. Plain barcode / QR text
  return {
    raw,
    isStructuredQr: false,
    barcode: raw,
  };
}

export function buildBatchQrPayload(product: Product, batch?: InventoryBatch): string {
  const payload: Record<string, string | number> = {
    barcode: product.barcode,
    name: product.name,
    mrp: batch?.mrp ?? product.mrp,
  };
  if (batch) {
    payload.batch = batch.batchNumber;
    payload.expiry = batch.expiryDate;
    payload.qty = batch.remainingQty;
  }
  return JSON.stringify(payload);
}
