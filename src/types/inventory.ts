export type PackagingKind =
  | "bottle"
  | "jar"
  | "carton"
  | "can"
  | "pouch"
  | "box"
  | "tub"
  | "tin";

export type ExpiryStatus = "EXPIRED" | "EXPIRING_SOON" | "WATCHLIST" | "SAFE";

export type MovementType =
  | "PURCHASE"
  | "SALE"
  | "DISCOUNT_SALE"
  | "WRITEOFF"
  | "ADJUSTMENT";

export type BatchStatus = "ACTIVE" | "DEPLETED" | "WRITTEN_OFF";

export type NavTab = "shelves" | "billing" | "expiry" | "analytics" | "plans" | "settings" | "account";

export type ScannerMode = "RESTOCK" | "CHECKOUT";

export interface Product {
  id: string;
  barcode: string;
  name: string;
  shortName: string;
  subLabel?: string;
  brand: string;
  category: string;
  packSize: string;
  mrp: number;
  costPrice: number;
  imageUrl?: string;
  packagingKind: PackagingKind;
  color: string;
  capColor: string;
  labelColor: string;
  inkColor: string;
  glass?: boolean;
  liquidColor?: string;
  ingredients: string;
  storageNotes: string;
  reorderThreshold: number;
  createdAt: string;
}

export interface InventoryBatch {
  id: string;
  productId: string;
  batchNumber: string;
  mrp: number;
  costPrice?: number;
  discountPercent: number;
  initialQty: number;
  remainingQty: number;
  expiryDate: string; // YYYY-MM-DD
  receivedAt: string;
  status: BatchStatus;
}

export interface StockMovement {
  id: string;
  productId: string;
  batchId?: string;
  movementType: MovementType;
  quantityDelta: number;
  unitPrice: number;
  reason?: string;
  createdAt: string;
}

export interface SaleLogEntry {
  id: string;
  barcode: string;
  productId: string;
  productName: string;
  batchId?: string;
  quantitySold: number;
  unitPrice: number;
  totalAmount: number;
  costPrice?: number;
  profit?: number;
  soldAt: string;
}

export interface AlertRules {
  id: string;
  expiringSoonDays: number;
  watchlistDays: number;
  restockCoverDays: number;
  slowMoverMinDays: number;
  slowMoverMaxUnits: number;
  pushEnabled: boolean;
  updatedAt: string;
}

export interface BatchWithStatus extends InventoryBatch {
  product?: Product;
  daysLeft: number;
  expiryStatus: ExpiryStatus;
  effectiveUnitPrice: number;
  stockValue: number;
}

export interface ProductSummary {
  product: Product;
  activeBatches: BatchWithStatus[];
  expiredBatches: BatchWithStatus[];
  sellableQty: number;
  expiredQty: number;
  earliestExpiry?: BatchWithStatus;
  worstStatus: ExpiryStatus | "OUT_OF_STOCK";
  recentUnitsSold14d: number;
  dailyVelocity: number;
  daysOfCover: number | null;
  needsRestock: boolean;
  isSlowMover: boolean;
}

export interface FefoAllocation {
  batch: BatchWithStatus;
  takeQty: number;
  unitPrice: number;
  lineTotal: number;
}

export interface OpenFoodFactsResult {
  found: boolean;
  barcode: string;
  name?: string;
  brand?: string;
  category?: string;
  packSize?: string;
  ingredients?: string;
  imageUrl?: string;
  source: "openfoodfacts" | "manual";
}

export type PaymentMethod = "CASH" | "UPI" | "CARD";

export interface StoreProfile {
  storeName: string;
  address: string;
  phone: string;
  gstin: string;
  upiId?: string;
  footerNote: string;
}

export interface InvoiceLineItem {
  id: string;
  productId: string;
  productName: string;
  barcode: string;
  packSize: string;
  batchId: string;
  batchNumber: string;
  expiryDate: string;
  quantity: number;
  mrp: number;
  discountPercent: number;
  unitPrice: number;
  lineTotal: number;
}

export interface Invoice {
  id: string;
  invoiceNumber: string;
  issuedAt: string;
  customerName: string;
  customerPhone: string;
  paymentMethod: PaymentMethod;
  paymentStatus?: "PAID" | "PENDING";
  paymentRef?: string;
  gstRate?: number;
  gstAmount?: number;
  notes?: string;
  items: InvoiceLineItem[];
  subtotalMrp: number;
  totalDiscount: number;
  grandTotal: number;
  totalUnits: number;
  storeSnapshot: StoreProfile;
}

export interface InventorySnapshot {
  products: Product[];
  batches: InventoryBatch[];
  movements: StockMovement[];
  sales: SaleLogEntry[];
  invoices: Invoice[];
  storeProfile: StoreProfile;
  alertRules: AlertRules;
}

export interface NewProductInput {
  barcode: string;
  name: string;
  shortName?: string;
  subLabel?: string;
  brand: string;
  category: string;
  packSize: string;
  mrp: number;
  costPrice?: number;
  imageUrl?: string;
  packagingKind?: PackagingKind;
  ingredients?: string;
  storageNotes?: string;
  reorderThreshold?: number;
}

export interface AddBatchInput {
  productId: string;
  batchNumber: string;
  mrp: number;
  costPrice?: number;
  quantity: number;
  expiryDate: string;
  discountPercent?: number;
}

export interface FefoSaleResult {
  product: Product;
  totalQty: number;
  totalAmount: number;
  allocations: FefoAllocation[];
  invoice: Invoice;
}
