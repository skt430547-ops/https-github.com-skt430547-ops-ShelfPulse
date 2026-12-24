import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import {
  buildSeedInvoices,
  createSeedSnapshot,
  DEFAULT_ALERT_RULES,
  DEFAULT_STORE_PROFILE,
  SEED_PRODUCTS,
} from "@/data/seedData";
import { generateId } from "@/lib/utils";
import { previewFefoAllocation } from "@/services/expiryEngine";
import type {
  AddBatchInput,
  AlertRules,
  FefoAllocation,
  FefoSaleResult,
  InventoryBatch,
  InventorySnapshot,
  Invoice,
  InvoiceLineItem,
  NewProductInput,
  PackagingKind,
  PaymentMethod,
  Product,
  SaleLogEntry,
  StockMovement,
  StoreProfile,
} from "@/types/inventory";

const STORAGE_KEY = "shelfpulse_inventory_v1";

export const SUPABASE_ENV = {
  url: import.meta.env.VITE_SUPABASE_URL as string | undefined,
  anonKey: import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined,
  bucket: (import.meta.env.VITE_SUPABASE_STORAGE_BUCKET as string | undefined) || "product-images",
};

export function isSupabaseConfigured(): boolean {
  return Boolean(
    SUPABASE_ENV.url &&
      SUPABASE_ENV.anonKey &&
      !SUPABASE_ENV.url.includes("YOUR_PROJECT_REF") &&
      !SUPABASE_ENV.anonKey.includes("YOUR_SUPABASE_ANON_KEY"),
  );
}

const DEFAULT_PALETTES: Record<
  string,
  { color: string; capColor: string; labelColor: string; inkColor: string; kind: PackagingKind }
> = {
  Dairy: { color: "#f4f6f8", capColor: "#1f5f99", labelColor: "#ffffff", inkColor: "#16324d", kind: "carton" },
  Beverages: { color: "#3d2f28", capColor: "#1a1715", labelColor: "#f5efe6", inkColor: "#241b15", kind: "bottle" },
  Breakfast: { color: "#e8dfd1", capColor: "#5c4936", labelColor: "#faf7f1", inkColor: "#2c2218", kind: "pouch" },
  Snacks: { color: "#ebe6dc", capColor: "#b8b3aa", labelColor: "#f7f5f0", inkColor: "#2b2620", kind: "can" },
  Pantry: { color: "#dfd7c6", capColor: "#2b2b2b", labelColor: "#faf8f3", inkColor: "#1b1b1b", kind: "box" },
};

export interface InventoryRepository {
  readonly mode: "local" | "supabase";
  load(): Promise<InventorySnapshot>;
  createProduct(input: NewProductInput): Promise<Product>;
  updateProduct(productId: string, patch: Partial<Product>): Promise<Product>;
  uploadProductImage(productId: string, file: File): Promise<string>;
  addBatch(input: AddBatchInput): Promise<InventoryBatch>;
  updateBatchDiscount(batchId: string, discountPercent: number): Promise<InventoryBatch>;
  writeOffBatch(batchId: string, reason: string): Promise<InventoryBatch>;
  recordFefoSale(
    productId: string,
    quantity: number,
    options?: {
      extraDiscountPercent?: number;
      preferredBatchId?: string;
      customerName?: string;
      customerPhone?: string;
      paymentMethod?: PaymentMethod;
    },
  ): Promise<FefoSaleResult>;
  recordMultiItemSale(
    cartItems: Array<{ productId: string; quantity: number; extraDiscountPercent?: number }>,
    options?: {
      customerName?: string;
      customerPhone?: string;
      paymentMethod?: PaymentMethod;
      paymentStatus?: "PAID" | "PENDING";
      paymentRef?: string;
      gstRate?: number;
      notes?: string;
    },
  ): Promise<Invoice>;
  updateInvoice(
    invoiceId: string,
    patch: Partial<Pick<Invoice, "customerName" | "customerPhone" | "paymentMethod" | "paymentStatus" | "paymentRef">>,
  ): Promise<Invoice>;
  updateStoreProfile(patch: Partial<StoreProfile>): Promise<StoreProfile>;
  updateAlertRules(patch: Partial<AlertRules>): Promise<AlertRules>;
  resetDemoData(): Promise<InventorySnapshot>;
}

function nextInvoiceNumber(existingInvoices: Invoice[], isoDate: string): string {
  const dateCompact = isoDate.slice(0, 10).replace(/-/g, "");
  const prefix = `INV-${dateCompact}-`;
  let maxSeq = 0;
  for (const inv of existingInvoices) {
    if (inv.invoiceNumber.startsWith(prefix)) {
      const seq = parseInt(inv.invoiceNumber.slice(prefix.length), 10);
      if (Number.isFinite(seq) && seq > maxSeq) maxSeq = seq;
    }
  }
  return `${prefix}${String(maxSeq + 1).padStart(4, "0")}`;
}

function buildInvoiceFromAllocations(params: {
  product: Product;
  allocations: FefoAllocation[];
  existingInvoices: Invoice[];
  storeProfile: StoreProfile;
  issuedAt: string;
  customerName?: string;
  customerPhone?: string;
  paymentMethod?: PaymentMethod;
}): Invoice {
  const items: InvoiceLineItem[] = params.allocations.map((alloc) => {
    const discountPercent =
      alloc.batch.mrp > 0
        ? Math.max(0, Math.round((1 - alloc.unitPrice / alloc.batch.mrp) * 100))
        : 0;
    return {
      id: generateId("item"),
      productId: params.product.id,
      productName: params.product.name,
      barcode: params.product.barcode,
      packSize: params.product.packSize,
      batchId: alloc.batch.id,
      batchNumber: alloc.batch.batchNumber,
      expiryDate: alloc.batch.expiryDate,
      quantity: alloc.takeQty,
      mrp: alloc.batch.mrp,
      discountPercent,
      unitPrice: alloc.unitPrice,
      lineTotal: Math.round(alloc.lineTotal * 100) / 100,
    };
  });

  const subtotalMrp =
    Math.round(items.reduce((sum, i) => sum + i.mrp * i.quantity, 0) * 100) / 100;
  const grandTotal =
    Math.round(items.reduce((sum, i) => sum + i.lineTotal, 0) * 100) / 100;
  const totalDiscount = Math.max(0, Math.round((subtotalMrp - grandTotal) * 100) / 100);
  const totalUnits = items.reduce((sum, i) => sum + i.quantity, 0);

  return {
    id: generateId("inv"),
    invoiceNumber: nextInvoiceNumber(params.existingInvoices, params.issuedAt),
    issuedAt: params.issuedAt,
    customerName: params.customerName?.trim() || "Walk-in Customer",
    customerPhone: params.customerPhone?.trim() || "",
    paymentMethod: params.paymentMethod ?? "CASH",
    items,
    subtotalMrp,
    totalDiscount,
    grandTotal,
    totalUnits,
    storeSnapshot: { ...params.storeProfile },
  };
}

function readLocalSnapshot(): InventorySnapshot {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seed = createSeedSnapshot();
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
    const parsed = JSON.parse(raw) as Partial<InventorySnapshot>;
    if (!Array.isArray(parsed.products) || !Array.isArray(parsed.batches)) {
      const seed = createSeedSnapshot();
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
    const seedImageMap = new Map(
      SEED_PRODUCTS.filter((p) => p.imageUrl).map((p) => [p.id, p.imageUrl!]),
    );
    const seedCostMap = new Map(SEED_PRODUCTS.map((p) => [p.id, p.costPrice]));
    const hydratedProducts = parsed.products.map((p) => ({
      ...p,
      imageUrl: p.imageUrl || seedImageMap.get(p.id),
      costPrice:
        typeof p.costPrice === "number" && Number.isFinite(p.costPrice)
          ? p.costPrice
          : seedCostMap.get(p.id) ?? Math.round(p.mrp * 0.78 * 100) / 100,
    }));
    const productCostMap = new Map(hydratedProducts.map((p) => [p.id, p.costPrice]));
    const rawSales = Array.isArray(parsed.sales) ? parsed.sales : [];
    const hydratedSales = rawSales.map((s) => {
      if (typeof s.costPrice === "number" && typeof s.profit === "number") return s;
      const costPrice = productCostMap.get(s.productId) ?? Math.round(s.unitPrice * 0.78 * 100) / 100;
      return {
        ...s,
        costPrice,
        profit: Math.round((s.totalAmount - costPrice * s.quantitySold) * 100) / 100,
      };
    });
    const storeProfile = parsed.storeProfile
      ? { ...DEFAULT_STORE_PROFILE, ...parsed.storeProfile }
      : DEFAULT_STORE_PROFILE;
    const hydratedInvoices =
      Array.isArray(parsed.invoices) && parsed.invoices.length > 0
        ? parsed.invoices
        : buildSeedInvoices(hydratedSales, parsed.batches, hydratedProducts, storeProfile);
    return {
      products: hydratedProducts,
      batches: parsed.batches,
      movements: Array.isArray(parsed.movements) ? parsed.movements : [],
      sales: hydratedSales,
      invoices: hydratedInvoices,
      storeProfile,
      alertRules: parsed.alertRules ? { ...DEFAULT_ALERT_RULES, ...parsed.alertRules } : DEFAULT_ALERT_RULES,
    };
  } catch {
    return createSeedSnapshot();
  }
}

function writeLocalSnapshot(snapshot: InventorySnapshot) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // Gracefully ignore storage quota issues in private browsing
  }
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read image file"));
    reader.readAsDataURL(file);
  });
}

function buildProductFromInput(input: NewProductInput): Product {
  const palette = DEFAULT_PALETTES[input.category] ?? DEFAULT_PALETTES.Pantry;
  const trimmedName = input.name.trim();
  const shortName =
    input.shortName?.trim() ||
    trimmedName.split(" ").slice(0, 2).join(" ").slice(0, 18);

  return {
    id: generateId("prod"),
    barcode: input.barcode.trim(),
    name: trimmedName,
    shortName,
    subLabel: input.subLabel?.trim() || input.packSize.trim(),
    brand: input.brand.trim() || "Store Brand",
    category: input.category || "Pantry",
    packSize: input.packSize.trim() || "1 unit",
    mrp: Math.max(0, Number(input.mrp) || 0),
    costPrice:
      input.costPrice !== undefined && Number.isFinite(Number(input.costPrice))
        ? Math.max(0, Number(input.costPrice))
        : Math.round(Math.max(0, Number(input.mrp) || 0) * 0.78 * 100) / 100,
    imageUrl: input.imageUrl?.trim() || undefined,
    packagingKind: input.packagingKind ?? palette.kind,
    color: palette.color,
    capColor: palette.capColor,
    labelColor: palette.labelColor,
    inkColor: palette.inkColor,
    ingredients: input.ingredients?.trim() || "Not specified.",
    storageNotes: input.storageNotes?.trim() || "Store in a cool, dry place.",
    reorderThreshold: input.reorderThreshold ?? 6,
    createdAt: new Date().toISOString(),
  };
}

export class LocalStorageRepository implements InventoryRepository {
  readonly mode = "local" as const;

  async load(): Promise<InventorySnapshot> {
    return readLocalSnapshot();
  }

  async createProduct(input: NewProductInput): Promise<Product> {
    const snap = readLocalSnapshot();
    const existing = snap.products.find((p) => p.barcode === input.barcode.trim());
    if (existing) {
      return existing;
    }
    const product = buildProductFromInput(input);
    snap.products = [product, ...snap.products];
    writeLocalSnapshot(snap);
    return product;
  }

  async updateProduct(productId: string, patch: Partial<Product>): Promise<Product> {
    const snap = readLocalSnapshot();
    const idx = snap.products.findIndex((p) => p.id === productId);
    if (idx === -1) throw new Error("Product not found");
    const updated: Product = { ...snap.products[idx], ...patch, id: productId };
    snap.products[idx] = updated;
    writeLocalSnapshot(snap);
    return updated;
  }

  async uploadProductImage(productId: string, file: File): Promise<string> {
    const dataUrl = await fileToDataUrl(file);
    await this.updateProduct(productId, { imageUrl: dataUrl });
    return dataUrl;
  }

  async addBatch(input: AddBatchInput): Promise<InventoryBatch> {
    const snap = readLocalSnapshot();
    const prod = snap.products.find((p) => p.id === input.productId);
    if (!prod) throw new Error("Product not found");

    const qty = Math.max(1, Math.floor(Number(input.quantity) || 1));
    const mrp = Math.max(0, Number(input.mrp) || prod.mrp);
    const costPrice =
      input.costPrice !== undefined && Number.isFinite(Number(input.costPrice))
        ? Math.max(0, Number(input.costPrice))
        : prod.costPrice;
    const now = new Date().toISOString();

    const batch: InventoryBatch = {
      id: generateId("batch"),
      productId: input.productId,
      batchNumber: input.batchNumber.trim() || `B-${Date.now().toString().slice(-4)}`,
      mrp,
      costPrice,
      discountPercent: Math.max(0, Math.min(95, Number(input.discountPercent) || 0)),
      initialQty: qty,
      remainingQty: qty,
      expiryDate: input.expiryDate,
      receivedAt: now,
      status: "ACTIVE",
    };

    const movement: StockMovement = {
      id: generateId("mov"),
      productId: input.productId,
      batchId: batch.id,
      movementType: "PURCHASE",
      quantityDelta: qty,
      unitPrice: costPrice,
      reason: `Batch ${batch.batchNumber} received`,
      createdAt: now,
    };

    snap.batches = [batch, ...snap.batches];
    snap.movements = [movement, ...snap.movements];
    if (mrp > 0 || input.costPrice !== undefined) {
      snap.products = snap.products.map((p) =>
        p.id === input.productId
          ? {
              ...p,
              mrp: mrp > 0 ? mrp : p.mrp,
              costPrice: input.costPrice !== undefined ? costPrice : p.costPrice,
            }
          : p,
      );
    }
    writeLocalSnapshot(snap);
    return batch;
  }

  async updateBatchDiscount(batchId: string, discountPercent: number): Promise<InventoryBatch> {
    const snap = readLocalSnapshot();
    const idx = snap.batches.findIndex((b) => b.id === batchId);
    if (idx === -1) throw new Error("Batch not found");
    const clamped = Math.max(0, Math.min(95, Math.round(discountPercent)));
    snap.batches[idx] = { ...snap.batches[idx], discountPercent: clamped };
    writeLocalSnapshot(snap);
    return snap.batches[idx];
  }

  async writeOffBatch(batchId: string, reason: string): Promise<InventoryBatch> {
    const snap = readLocalSnapshot();
    const idx = snap.batches.findIndex((b) => b.id === batchId);
    if (idx === -1) throw new Error("Batch not found");

    const batch = snap.batches[idx];
    const removedQty = batch.remainingQty;
    const updated: InventoryBatch = {
      ...batch,
      remainingQty: 0,
      status: "WRITTEN_OFF",
    };
    snap.batches[idx] = updated;

    const movement: StockMovement = {
      id: generateId("mov"),
      productId: batch.productId,
      batchId: batch.id,
      movementType: "WRITEOFF",
      quantityDelta: -removedQty,
      unitPrice: batch.mrp,
      reason: reason || "Expired stock write-off",
      createdAt: new Date().toISOString(),
    };
    snap.movements = [movement, ...snap.movements];
    writeLocalSnapshot(snap);
    return updated;
  }

  async recordFefoSale(
    productId: string,
    quantity: number,
    options?: {
      extraDiscountPercent?: number;
      preferredBatchId?: string;
      customerName?: string;
      customerPhone?: string;
      paymentMethod?: PaymentMethod;
    },
  ): Promise<FefoSaleResult> {
    const snap = readLocalSnapshot();
    const product = snap.products.find((p) => p.id === productId);
    if (!product) throw new Error("Product not found");

    const qty = Math.max(1, Math.floor(quantity));
    const { allocations, shortfall } = previewFefoAllocation(
      productId,
      qty,
      snap.batches,
      snap.products,
      snap.alertRules,
      options?.extraDiscountPercent ?? 0,
      options?.preferredBatchId,
    );

    if (shortfall > 0) {
      throw new Error(`Only ${qty - shortfall} non-expired unit(s) available for checkout.`);
    }

    const now = new Date().toISOString();
    const invoice = buildInvoiceFromAllocations({
      product,
      allocations,
      existingInvoices: snap.invoices,
      storeProfile: snap.storeProfile,
      issuedAt: now,
      customerName: options?.customerName,
      customerPhone: options?.customerPhone,
      paymentMethod: options?.paymentMethod,
    });

    const newMovements: StockMovement[] = [];
    const newSales: SaleLogEntry[] = [];
    let totalAmount = 0;

    for (const alloc of allocations) {
      const idx = snap.batches.findIndex((b) => b.id === alloc.batch.id);
      if (idx === -1) continue;
      const nextRemaining = snap.batches[idx].remainingQty - alloc.takeQty;
      snap.batches[idx] = {
        ...snap.batches[idx],
        remainingQty: nextRemaining,
        status: nextRemaining === 0 ? "DEPLETED" : "ACTIVE",
      };

      const isDiscounted = alloc.unitPrice < alloc.batch.mrp;
      newMovements.push({
        id: generateId("mov"),
        productId: product.id,
        batchId: alloc.batch.id,
        movementType: isDiscounted ? "DISCOUNT_SALE" : "SALE",
        quantityDelta: -alloc.takeQty,
        unitPrice: alloc.unitPrice,
        reason: isDiscounted
          ? `${invoice.invoiceNumber} · Clearance from ${alloc.batch.batchNumber}`
          : `${invoice.invoiceNumber} · FEFO from ${alloc.batch.batchNumber}`,
        createdAt: now,
      });

      const unitCost = alloc.batch.costPrice ?? product.costPrice;
      const lineProfit = Math.round((alloc.lineTotal - unitCost * alloc.takeQty) * 100) / 100;
      newSales.push({
        id: generateId("sale"),
        barcode: product.barcode,
        productId: product.id,
        productName: product.name,
        batchId: alloc.batch.id,
        quantitySold: alloc.takeQty,
        unitPrice: alloc.unitPrice,
        totalAmount: alloc.lineTotal,
        costPrice: unitCost,
        profit: lineProfit,
        soldAt: now,
      });

      totalAmount += alloc.lineTotal;
    }

    snap.movements = [...newMovements, ...snap.movements];
    snap.sales = [...newSales, ...snap.sales];
    snap.invoices = [invoice, ...snap.invoices];
    writeLocalSnapshot(snap);

    return {
      product,
      totalQty: qty,
      totalAmount: Math.round(totalAmount * 100) / 100,
      allocations,
      invoice,
    };
  }

  async recordMultiItemSale(
    cartItems: Array<{ productId: string; quantity: number; extraDiscountPercent?: number }>,
    options?: {
      customerName?: string;
      customerPhone?: string;
      paymentMethod?: PaymentMethod;
      paymentStatus?: "PAID" | "PENDING";
      paymentRef?: string;
      gstRate?: number;
      notes?: string;
    },
  ): Promise<Invoice> {
    if (!cartItems.length) throw new Error("Add at least one item to create a billing invoice.");
    const snap = readLocalSnapshot();
    const now = new Date().toISOString();
    const invoiceNumber = nextInvoiceNumber(snap.invoices, now);

    const invoiceItems: InvoiceLineItem[] = [];
    const newMovements: StockMovement[] = [];
    const newSales: SaleLogEntry[] = [];

    for (const cartLine of cartItems) {
      const product = snap.products.find((p) => p.id === cartLine.productId);
      if (!product) throw new Error("Selected product was not found.");
      const qty = Math.max(1, Math.floor(cartLine.quantity));
      const { allocations, shortfall } = previewFefoAllocation(
        cartLine.productId,
        qty,
        snap.batches,
        snap.products,
        snap.alertRules,
        cartLine.extraDiscountPercent ?? 0,
      );
      if (shortfall > 0) {
        throw new Error(
          `Only ${qty - shortfall} non-expired unit(s) available for ${product.name}.`,
        );
      }

      for (const alloc of allocations) {
        const idx = snap.batches.findIndex((b) => b.id === alloc.batch.id);
        if (idx === -1) continue;
        const nextRemaining = snap.batches[idx].remainingQty - alloc.takeQty;
        snap.batches[idx] = {
          ...snap.batches[idx],
          remainingQty: nextRemaining,
          status: nextRemaining === 0 ? "DEPLETED" : "ACTIVE",
        };

        const discountPercent =
          alloc.batch.mrp > 0
            ? Math.max(0, Math.round((1 - alloc.unitPrice / alloc.batch.mrp) * 100))
            : 0;
        const isDiscounted = alloc.unitPrice < alloc.batch.mrp;

        invoiceItems.push({
          id: generateId("item"),
          productId: product.id,
          productName: product.name,
          barcode: product.barcode,
          packSize: product.packSize,
          batchId: alloc.batch.id,
          batchNumber: alloc.batch.batchNumber,
          expiryDate: alloc.batch.expiryDate,
          quantity: alloc.takeQty,
          mrp: alloc.batch.mrp,
          discountPercent,
          unitPrice: alloc.unitPrice,
          lineTotal: alloc.lineTotal,
        });

        newMovements.push({
          id: generateId("mov"),
          productId: product.id,
          batchId: alloc.batch.id,
          movementType: isDiscounted ? "DISCOUNT_SALE" : "SALE",
          quantityDelta: -alloc.takeQty,
          unitPrice: alloc.unitPrice,
          reason: `${invoiceNumber} · Billing sale (${alloc.batch.batchNumber})`,
          createdAt: now,
        });

        const unitCost = alloc.batch.costPrice ?? product.costPrice;
        const lineProfit = Math.round((alloc.lineTotal - unitCost * alloc.takeQty) * 100) / 100;
        newSales.push({
          id: generateId("sale"),
          barcode: product.barcode,
          productId: product.id,
          productName: product.name,
          batchId: alloc.batch.id,
          quantitySold: alloc.takeQty,
          unitPrice: alloc.unitPrice,
          totalAmount: alloc.lineTotal,
          costPrice: unitCost,
          profit: lineProfit,
          soldAt: now,
        });
      }
    }

    const subtotalMrp =
      Math.round(invoiceItems.reduce((sum, i) => sum + i.mrp * i.quantity, 0) * 100) / 100;
    const netItemsTotal =
      Math.round(invoiceItems.reduce((sum, i) => sum + i.lineTotal, 0) * 100) / 100;
    const totalDiscount = Math.max(0, Math.round((subtotalMrp - netItemsTotal) * 100) / 100);
    const gstRate = Math.max(0, Math.min(28, Number(options?.gstRate) || 0));
    const gstAmount = gstRate > 0 ? Math.round(((netItemsTotal * gstRate) / 100) * 100) / 100 : 0;
    const grandTotal = Math.round((netItemsTotal + gstAmount) * 100) / 100;
    const totalUnits = invoiceItems.reduce((sum, i) => sum + i.quantity, 0);

    const invoice: Invoice = {
      id: generateId("inv"),
      invoiceNumber,
      issuedAt: now,
      customerName: options?.customerName?.trim() || "Walk-in Customer",
      customerPhone: options?.customerPhone?.trim() || "",
      paymentMethod: options?.paymentMethod ?? "UPI",
      paymentStatus: options?.paymentStatus ?? "PAID",
      paymentRef: options?.paymentRef?.trim() || undefined,
      gstRate: gstRate > 0 ? gstRate : undefined,
      gstAmount: gstAmount > 0 ? gstAmount : undefined,
      notes: options?.notes?.trim() || undefined,
      items: invoiceItems,
      subtotalMrp,
      totalDiscount,
      grandTotal,
      totalUnits,
      storeSnapshot: { ...snap.storeProfile },
    };

    snap.movements = [...newMovements, ...snap.movements];
    snap.sales = [...newSales, ...snap.sales];
    snap.invoices = [invoice, ...snap.invoices];
    writeLocalSnapshot(snap);

    return invoice;
  }

  async updateInvoice(
    invoiceId: string,
    patch: Partial<Pick<Invoice, "customerName" | "customerPhone" | "paymentMethod" | "paymentStatus" | "paymentRef">>,
  ): Promise<Invoice> {
    const snap = readLocalSnapshot();
    const idx = snap.invoices.findIndex((inv) => inv.id === invoiceId);
    if (idx === -1) throw new Error("Invoice not found");
    const updated: Invoice = {
      ...snap.invoices[idx],
      customerName:
        patch.customerName !== undefined
          ? patch.customerName.trim() || "Walk-in Customer"
          : snap.invoices[idx].customerName,
      customerPhone:
        patch.customerPhone !== undefined
          ? patch.customerPhone.trim()
          : snap.invoices[idx].customerPhone,
      paymentMethod: patch.paymentMethod ?? snap.invoices[idx].paymentMethod,
      paymentStatus: patch.paymentStatus ?? snap.invoices[idx].paymentStatus,
      paymentRef:
        patch.paymentRef !== undefined
          ? patch.paymentRef.trim() || undefined
          : snap.invoices[idx].paymentRef,
    };
    snap.invoices[idx] = updated;
    writeLocalSnapshot(snap);
    return updated;
  }

  async updateStoreProfile(patch: Partial<StoreProfile>): Promise<StoreProfile> {
    const snap = readLocalSnapshot();
    const updated: StoreProfile = {
      ...snap.storeProfile,
      ...patch,
      storeName: (patch.storeName ?? snap.storeProfile.storeName).trim() || DEFAULT_STORE_PROFILE.storeName,
    };
    snap.storeProfile = updated;
    writeLocalSnapshot(snap);
    return updated;
  }

  async updateAlertRules(patch: Partial<AlertRules>): Promise<AlertRules> {
    const snap = readLocalSnapshot();
    const updated: AlertRules = {
      ...snap.alertRules,
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    snap.alertRules = updated;
    writeLocalSnapshot(snap);
    return updated;
  }

  async resetDemoData(): Promise<InventorySnapshot> {
    const seed = createSeedSnapshot();
    writeLocalSnapshot(seed);
    return seed;
  }
}

/**
 * Supabase-ready Postgres + Storage + FEFO RPC adapter.
 * Activates automatically once VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are configured.
 * Also mirrors latest snapshot into localStorage for offline tolerance.
 */
export class SupabaseInventoryRepository implements InventoryRepository {
  readonly mode = "supabase" as const;
  private client: SupabaseClient;
  private localFallback = new LocalStorageRepository();

  constructor(url: string, anonKey: string) {
    this.client = createClient(url, anonKey);
  }

  async load(): Promise<InventorySnapshot> {
    try {
      const [productsRes, batchesRes, movementsRes, salesRes, rulesRes] = await Promise.all([
        this.client.from("products").select("*").order("created_at", { ascending: false }),
        this.client.from("inventory_batches").select("*").order("expiry_date", { ascending: true }),
        this.client.from("stock_movements").select("*").order("created_at", { ascending: false }).limit(200),
        this.client.from("sales_log").select("*").order("sold_at", { ascending: false }).limit(400),
        this.client.from("alert_rules").select("*").maybeSingle(),
      ]);

      if (productsRes.error) throw productsRes.error;

      const products: Product[] = (productsRes.data ?? []).map((r) => ({
        id: r.id,
        barcode: r.barcode,
        name: r.name,
        shortName: r.short_name,
        subLabel: r.sub_label ?? undefined,
        brand: r.brand,
        category: r.category,
        packSize: r.pack_size,
        mrp: Number(r.mrp),
        costPrice: Number(r.cost_price ?? Math.round(Number(r.mrp) * 0.78 * 100) / 100),
        imageUrl: r.image_url ?? undefined,
        packagingKind: r.packaging_kind,
        color: r.color,
        capColor: r.cap_color,
        labelColor: r.label_color,
        inkColor: r.ink_color,
        glass: Boolean(r.glass),
        liquidColor: r.liquid_color ?? undefined,
        ingredients: r.ingredients ?? "",
        storageNotes: r.storage_notes ?? "",
        reorderThreshold: Number(r.reorder_threshold ?? 6),
        createdAt: r.created_at,
      }));

      const batches: InventoryBatch[] = (batchesRes.data ?? []).map((r) => ({
        id: r.id,
        productId: r.product_id,
        batchNumber: r.batch_number,
        mrp: Number(r.mrp),
        discountPercent: Number(r.discount_percent ?? 0),
        initialQty: Number(r.initial_qty),
        remainingQty: Number(r.remaining_qty),
        expiryDate: r.expiry_date,
        receivedAt: r.received_at,
        status: r.status,
      }));

      const movements: StockMovement[] = (movementsRes.data ?? []).map((r) => ({
        id: r.id,
        productId: r.product_id,
        batchId: r.batch_id ?? undefined,
        movementType: r.movement_type,
        quantityDelta: Number(r.quantity_delta),
        unitPrice: Number(r.unit_price),
        reason: r.reason ?? undefined,
        createdAt: r.created_at,
      }));

      const sales: SaleLogEntry[] = (salesRes.data ?? []).map((r) => ({
        id: r.id,
        barcode: r.barcode,
        productId: r.product_id ?? "",
        productName: r.product_name,
        batchId: r.batch_id ?? undefined,
        quantitySold: Number(r.quantity_sold),
        unitPrice: Number(r.unit_price),
        totalAmount: Number(r.total_amount ?? r.quantity_sold * r.unit_price),
        soldAt: r.sold_at,
      }));

      const alertRules: AlertRules = rulesRes.data
        ? {
            id: rulesRes.data.id,
            expiringSoonDays: Number(rulesRes.data.expiring_soon_days),
            watchlistDays: Number(rulesRes.data.watchlist_days),
            restockCoverDays: Number(rulesRes.data.restock_cover_days),
            slowMoverMinDays: Number(rulesRes.data.slow_mover_min_days),
            slowMoverMaxUnits: Number(rulesRes.data.slow_mover_max_units),
            pushEnabled: Boolean(rulesRes.data.push_enabled),
            updatedAt: rulesRes.data.updated_at,
          }
        : DEFAULT_ALERT_RULES;

      const localCache = readLocalSnapshot();
      const snapshot: InventorySnapshot = {
        products,
        batches,
        movements,
        sales,
        invoices: localCache.invoices,
        storeProfile: localCache.storeProfile,
        alertRules,
      };
      writeLocalSnapshot(snapshot);
      return snapshot;
    } catch {
      return this.localFallback.load();
    }
  }

  async createProduct(input: NewProductInput): Promise<Product> {
    const built = buildProductFromInput(input);
    const { data, error } = await this.client
      .from("products")
      .insert({
        barcode: built.barcode,
        name: built.name,
        short_name: built.shortName,
        sub_label: built.subLabel,
        brand: built.brand,
        category: built.category,
        pack_size: built.packSize,
        mrp: built.mrp,
        image_url: built.imageUrl,
        packaging_kind: built.packagingKind,
        color: built.color,
        cap_color: built.capColor,
        label_color: built.labelColor,
        ink_color: built.inkColor,
        glass: Boolean(built.glass),
        liquid_color: built.liquidColor,
        ingredients: built.ingredients,
        storage_notes: built.storageNotes,
        reorder_threshold: built.reorderThreshold,
      })
      .select()
      .single();

    if (error) throw error;
    return { ...built, id: data.id, createdAt: data.created_at };
  }

  async updateProduct(productId: string, patch: Partial<Product>): Promise<Product> {
    const payload: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (patch.name !== undefined) payload.name = patch.name;
    if (patch.imageUrl !== undefined) payload.image_url = patch.imageUrl;
    if (patch.mrp !== undefined) payload.mrp = patch.mrp;
    if (patch.ingredients !== undefined) payload.ingredients = patch.ingredients;
    if (patch.storageNotes !== undefined) payload.storage_notes = patch.storageNotes;
    if (patch.reorderThreshold !== undefined) payload.reorder_threshold = patch.reorderThreshold;

    const { error } = await this.client.from("products").update(payload).eq("id", productId);
    if (error) throw error;
    return this.localFallback.updateProduct(productId, patch);
  }

  async uploadProductImage(productId: string, file: File): Promise<string> {
    const ext = file.name.split(".").pop() || "jpg";
    const path = `${productId}/${Date.now()}.${ext}`;
    const { error } = await this.client.storage.from(SUPABASE_ENV.bucket).upload(path, file, {
      upsert: true,
    });
    if (error) {
      return this.localFallback.uploadProductImage(productId, file);
    }
    const { data } = this.client.storage.from(SUPABASE_ENV.bucket).getPublicUrl(path);
    await this.updateProduct(productId, { imageUrl: data.publicUrl });
    return data.publicUrl;
  }

  async addBatch(input: AddBatchInput): Promise<InventoryBatch> {
    const { data, error } = await this.client
      .from("inventory_batches")
      .insert({
        product_id: input.productId,
        batch_number: input.batchNumber,
        mrp: input.mrp,
        discount_percent: input.discountPercent ?? 0,
        initial_qty: input.quantity,
        remaining_qty: input.quantity,
        expiry_date: input.expiryDate,
        status: "ACTIVE",
      })
      .select()
      .single();

    if (error) throw error;
    return {
      id: data.id,
      productId: data.product_id,
      batchNumber: data.batch_number,
      mrp: Number(data.mrp),
      discountPercent: Number(data.discount_percent),
      initialQty: Number(data.initial_qty),
      remainingQty: Number(data.remaining_qty),
      expiryDate: data.expiry_date,
      receivedAt: data.received_at,
      status: data.status,
    };
  }

  async updateBatchDiscount(batchId: string, discountPercent: number): Promise<InventoryBatch> {
    const { data, error } = await this.client
      .from("inventory_batches")
      .update({ discount_percent: discountPercent })
      .eq("id", batchId)
      .select()
      .single();
    if (error) throw error;
    return {
      id: data.id,
      productId: data.product_id,
      batchNumber: data.batch_number,
      mrp: Number(data.mrp),
      discountPercent: Number(data.discount_percent),
      initialQty: Number(data.initial_qty),
      remainingQty: Number(data.remaining_qty),
      expiryDate: data.expiry_date,
      receivedAt: data.received_at,
      status: data.status,
    };
  }

  async writeOffBatch(batchId: string, reason: string): Promise<InventoryBatch> {
    const { data: existing, error: fetchErr } = await this.client
      .from("inventory_batches")
      .select("*")
      .eq("id", batchId)
      .single();
    if (fetchErr) throw fetchErr;

    const { error } = await this.client
      .from("inventory_batches")
      .update({ remaining_qty: 0, status: "WRITTEN_OFF" })
      .eq("id", batchId);
    if (error) throw error;

    await this.client.from("stock_movements").insert({
      product_id: existing.product_id,
      batch_id: batchId,
      movement_type: "WRITEOFF",
      quantity_delta: -Number(existing.remaining_qty),
      unit_price: Number(existing.mrp),
      reason,
    });

    return {
      id: existing.id,
      productId: existing.product_id,
      batchNumber: existing.batch_number,
      mrp: Number(existing.mrp),
      discountPercent: Number(existing.discount_percent),
      initialQty: Number(existing.initial_qty),
      remainingQty: 0,
      expiryDate: existing.expiry_date,
      receivedAt: existing.received_at,
      status: "WRITTEN_OFF",
    };
  }

  async recordFefoSale(
    productId: string,
    quantity: number,
    options?: {
      extraDiscountPercent?: number;
      preferredBatchId?: string;
      customerName?: string;
      customerPhone?: string;
      paymentMethod?: PaymentMethod;
    },
  ): Promise<FefoSaleResult> {
    const snapshot = await this.load();
    const product = snapshot.products.find((p) => p.id === productId);
    if (!product) throw new Error("Product not found");

    const { error } = await this.client.rpc("record_fefo_sale", {
      p_product_id: productId,
      p_quantity: quantity,
      p_discount_percent: options?.extraDiscountPercent ?? 0,
    });
    if (error) throw error;

    const preview = previewFefoAllocation(
      productId,
      quantity,
      snapshot.batches,
      snapshot.products,
      snapshot.alertRules,
      options?.extraDiscountPercent ?? 0,
      options?.preferredBatchId,
    );
    const issuedAt = new Date().toISOString();
    const invoice = buildInvoiceFromAllocations({
      product,
      allocations: preview.allocations,
      existingInvoices: snapshot.invoices,
      storeProfile: snapshot.storeProfile,
      issuedAt,
      customerName: options?.customerName,
      customerPhone: options?.customerPhone,
      paymentMethod: options?.paymentMethod,
    });

    const localSnap = readLocalSnapshot();
    localSnap.invoices = [invoice, ...localSnap.invoices];
    writeLocalSnapshot(localSnap);

    // Best-effort sync to Supabase invoices table if migrated
    void this.client.from("invoices").insert({
      invoice_number: invoice.invoiceNumber,
      issued_at: invoice.issuedAt,
      customer_name: invoice.customerName,
      customer_phone: invoice.customerPhone,
      payment_method: invoice.paymentMethod,
      items: invoice.items,
      subtotal_mrp: invoice.subtotalMrp,
      total_discount: invoice.totalDiscount,
      grand_total: invoice.grandTotal,
      total_units: invoice.totalUnits,
      store_snapshot: invoice.storeSnapshot,
    });

    const totalAmount = preview.allocations.reduce((s, a) => s + a.lineTotal, 0);
    return {
      product,
      totalQty: quantity,
      totalAmount: Math.round(totalAmount * 100) / 100,
      allocations: preview.allocations,
      invoice,
    };
  }

  async recordMultiItemSale(
    cartItems: Array<{ productId: string; quantity: number; extraDiscountPercent?: number }>,
    options?: {
      customerName?: string;
      customerPhone?: string;
      paymentMethod?: PaymentMethod;
      paymentStatus?: "PAID" | "PENDING";
      paymentRef?: string;
      gstRate?: number;
      notes?: string;
    },
  ): Promise<Invoice> {
    return this.localFallback.recordMultiItemSale(cartItems, options);
  }

  async updateInvoice(
    invoiceId: string,
    patch: Partial<Pick<Invoice, "customerName" | "customerPhone" | "paymentMethod" | "paymentStatus" | "paymentRef">>,
  ): Promise<Invoice> {
    const updated = await this.localFallback.updateInvoice(invoiceId, patch);
    void this.client
      .from("invoices")
      .update({
        customer_name: updated.customerName,
        customer_phone: updated.customerPhone,
        payment_method: updated.paymentMethod,
      })
      .eq("invoice_number", updated.invoiceNumber);
    return updated;
  }

  async updateStoreProfile(patch: Partial<StoreProfile>): Promise<StoreProfile> {
    return this.localFallback.updateStoreProfile(patch);
  }

  async updateAlertRules(patch: Partial<AlertRules>): Promise<AlertRules> {
    const localUpdated = await this.localFallback.updateAlertRules(patch);
    await this.client.from("alert_rules").upsert({
      expiring_soon_days: localUpdated.expiringSoonDays,
      watchlist_days: localUpdated.watchlistDays,
      restock_cover_days: localUpdated.restockCoverDays,
      slow_mover_min_days: localUpdated.slowMoverMinDays,
      slow_mover_max_units: localUpdated.slowMoverMaxUnits,
      push_enabled: localUpdated.pushEnabled,
      updated_at: localUpdated.updatedAt,
    });
    return localUpdated;
  }

  async resetDemoData(): Promise<InventorySnapshot> {
    return this.localFallback.resetDemoData();
  }
}

export function createInventoryRepository(): InventoryRepository {
  if (isSupabaseConfigured() && SUPABASE_ENV.url && SUPABASE_ENV.anonKey) {
    return new SupabaseInventoryRepository(SUPABASE_ENV.url, SUPABASE_ENV.anonKey);
  }
  return new LocalStorageRepository();
}
