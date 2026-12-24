import { toDateInputValue } from "@/lib/utils";
import type {
  AlertRules,
  InventoryBatch,
  InventorySnapshot,
  Invoice,
  PaymentMethod,
  Product,
  SaleLogEntry,
  StockMovement,
  StoreProfile,
} from "@/types/inventory";

function daysAgoIso(daysAgo: number, hour = 11, minute = 20): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

export const DEFAULT_ALERT_RULES: AlertRules = {
  id: "rules_default",
  expiringSoonDays: 7,
  watchlistDays: 30,
  restockCoverDays: 7,
  slowMoverMinDays: 14,
  slowMoverMaxUnits: 2,
  pushEnabled: false,
  updatedAt: new Date().toISOString(),
};

export const DEFAULT_STORE_PROFILE: StoreProfile = {
  storeName: "ShelfPulse Grocery Store",
  address: "12 Market Road, Bengaluru 560001",
  phone: "+91 98765 43210",
  gstin: "",
  upiId: "shelfpulse@upi",
  footerNote: "Thank you for shopping with us! Goods sold are inclusive of applicable taxes.",
};

export const SEED_PRODUCTS: Product[] = [
  {
    id: "prod_milk",
    barcode: "8901262010016",
    name: "Amul Taaza Toned Milk",
    shortName: "Taaza Milk",
    subLabel: "Toned 3% fat",
    brand: "Amul",
    category: "Dairy",
    packSize: "1 L",
    mrp: 72,
    costPrice: 60,
    imageUrl: "/src/assets/images/amul_taaza_milk_1798124912971.jpg",
    packagingKind: "carton",
    color: "#f7f9fb",
    capColor: "#1f5f99",
    labelColor: "#f7f9fb",
    inkColor: "#183b5d",
    ingredients: "Toned milk (min 3.0% milk fat, 8.5% SNF), pasteurized and UHT treated.",
    storageNotes: "Store unopened in a cool dry place. Refrigerate after opening and consume within 2 days.",
    reorderThreshold: 12,
    createdAt: daysAgoIso(45),
  },
  {
    id: "prod_curd",
    barcode: "8901262150125",
    name: "Fresh Classic Dahi",
    shortName: "Classic Dahi",
    subLabel: "Thick probiotic",
    brand: "Milky Mist",
    category: "Dairy",
    packSize: "400 g",
    mrp: 58,
    costPrice: 46,
    imageUrl: "/src/assets/images/milky_mist_curd_1798127042524.jpg",
    packagingKind: "tub",
    color: "#f4f2ec",
    capColor: "#2e5e4e",
    labelColor: "#f4f2ec",
    inkColor: "#1e3a30",
    ingredients: "Pasteurized toned milk, milk solids, active lactic cultures.",
    storageNotes: "Keep refrigerated below 5°C at all times.",
    reorderThreshold: 8,
    createdAt: daysAgoIso(40),
  },
  {
    id: "prod_ghee",
    barcode: "8901262070324",
    name: "Cow Desi Ghee",
    shortName: "Cow Ghee",
    subLabel: "Bilona clarified",
    brand: "Nandini",
    category: "Dairy",
    packSize: "500 ml",
    mrp: 365,
    costPrice: 305,
    imageUrl: "/src/assets/images/nandini_cow_ghee_1798127042881.jpg",
    packagingKind: "jar",
    color: "#e6c36a",
    capColor: "#2b2520",
    labelColor: "#faf6ec",
    inkColor: "#3a2e16",
    glass: true,
    liquidColor: "#e6b843",
    ingredients: "Pure clarified cow milk fat (99.7% min).",
    storageNotes: "Store airtight away from sunlight. Use a dry spoon.",
    reorderThreshold: 6,
    createdAt: daysAgoIso(60),
  },
  {
    id: "prod_oats",
    barcode: "8901491101837",
    name: "Rolled Wholegrain Oats",
    shortName: "Rolled Oats",
    subLabel: "High fibre",
    brand: "Quaker",
    category: "Breakfast",
    packSize: "1 kg",
    mrp: 215,
    costPrice: 162,
    imageUrl: "/src/assets/images/quaker_rolled_oats_1798127044247.jpg",
    packagingKind: "pouch",
    color: "#e8dfd1",
    capColor: "#5c4936",
    labelColor: "#f9f6f0",
    inkColor: "#2c2218",
    ingredients: "100% wholegrain rolled oats.",
    storageNotes: "Transfer to an airtight jar after opening to keep crisp.",
    reorderThreshold: 7,
    createdAt: daysAgoIso(52),
  },
  {
    id: "prod_honey",
    barcode: "8901207040023",
    name: "Wildflower Raw Honey",
    shortName: "Raw Honey",
    subLabel: "Unprocessed",
    brand: "Dabur",
    category: "Pantry",
    packSize: "500 g",
    mrp: 289,
    costPrice: 212,
    imageUrl: "/src/assets/images/dabur_raw_honey_1798127043960.jpg",
    packagingKind: "jar",
    color: "#b86b24",
    capColor: "#1d1a16",
    labelColor: "#fbf8f1",
    inkColor: "#2f1e0e",
    glass: true,
    liquidColor: "#cc7b22",
    ingredients: "100% pure multiflora wildflower honey.",
    storageNotes: "Store at room temperature. Natural crystallization can be reversed with warm water.",
    reorderThreshold: 5,
    createdAt: daysAgoIso(64),
  },
  {
    id: "prod_oil",
    barcode: "8901058852424",
    name: "Extra Virgin Olive Oil",
    shortName: "Olive Oil",
    subLabel: "Cold pressed",
    brand: "Borges",
    category: "Pantry",
    packSize: "500 ml",
    mrp: 690,
    costPrice: 525,
    imageUrl: "/src/assets/images/borges_olive_oil_1798127044020.jpg",
    packagingKind: "bottle",
    color: "#43532d",
    capColor: "#1a1a18",
    labelColor: "#f6f2e8",
    inkColor: "#1c2413",
    glass: true,
    liquidColor: "#8a9942",
    ingredients: "First cold-pressed extra virgin olive oil.",
    storageNotes: "Keep capped in a cool dark cupboard away from stove heat.",
    reorderThreshold: 5,
    createdAt: daysAgoIso(55),
  },
  {
    id: "prod_chai",
    barcode: "8901030705212",
    name: "Assam Masala Chai",
    shortName: "Masala Chai",
    subLabel: "Whole spice blend",
    brand: "Tata Tea",
    category: "Beverages",
    packSize: "250 g",
    mrp: 165,
    costPrice: 124,
    imageUrl: "/src/assets/images/tata_masala_chai_1798127043861.jpg",
    packagingKind: "box",
    color: "#3d2f28",
    capColor: "#241c18",
    labelColor: "#f5efe6",
    inkColor: "#281c14",
    ingredients: "Assam CTC tea leaves, cardamom, ginger, clove, cinnamon, black pepper.",
    storageNotes: "Store in an airtight tin to preserve aroma.",
    reorderThreshold: 9,
    createdAt: daysAgoIso(48),
  },
  {
    id: "prod_peanut",
    barcode: "8906067021145",
    name: "Roasted Peanut Butter",
    shortName: "Peanut Butter",
    subLabel: "Unsweetened",
    brand: "Pintola",
    category: "Breakfast",
    packSize: "350 g",
    mrp: 199,
    costPrice: 146,
    imageUrl: "/src/assets/images/pintola_peanut_butter_1798127226381.jpg",
    packagingKind: "jar",
    color: "#c29263",
    capColor: "#2a231e",
    labelColor: "#f7f3ed",
    inkColor: "#2c1f14",
    ingredients: "100% slow-roasted peanuts.",
    storageNotes: "Stir natural oil back in before use. Keep in a cool dry place.",
    reorderThreshold: 6,
    createdAt: daysAgoIso(42),
  },
  {
    id: "prod_pasta",
    barcode: "8901058847123",
    name: "Durum Wheat Penne",
    shortName: "Penne Rigate",
    subLabel: "Durum semolina",
    brand: "Disano",
    category: "Pantry",
    packSize: "500 g",
    mrp: 135,
    costPrice: 96,
    imageUrl: "/src/assets/images/disano_penne_pasta_1798127225327.jpg",
    packagingKind: "box",
    color: "#dfd7c6",
    capColor: "#1f324d",
    labelColor: "#faf8f3",
    inkColor: "#1b283b",
    ingredients: "100% durum wheat semolina.",
    storageNotes: "Keep dry and sealed after opening.",
    reorderThreshold: 8,
    createdAt: daysAgoIso(50),
  },
  {
    id: "prod_coffee",
    barcode: "8901058000511",
    name: "Filter Coffee Decoction",
    shortName: "Filter Coffee",
    subLabel: "80:20 chicory",
    brand: "Bru Gold",
    category: "Beverages",
    packSize: "200 g",
    mrp: 245,
    costPrice: 185,
    imageUrl: "/src/assets/images/bru_filter_coffee_1798127224986.jpg",
    packagingKind: "tin",
    color: "#2b2522",
    capColor: "#a88352",
    labelColor: "#f1ece3",
    inkColor: "#231c16",
    ingredients: "Roasted Arabica & Robusta coffee (80%), chicory (20%).",
    storageNotes: "Press lid tightly after scooping. Refrigerate if humid.",
    reorderThreshold: 5,
    createdAt: daysAgoIso(58),
  },
  {
    id: "prod_juice",
    barcode: "8902080000125",
    name: "Cold-Pressed Orange Juice",
    shortName: "Orange Juice",
    subLabel: "No added sugar",
    brand: "Raw Pressery",
    category: "Beverages",
    packSize: "1 L",
    mrp: 195,
    costPrice: 142,
    imageUrl: "/src/assets/images/raw_orange_juice_1798127227970.jpg",
    packagingKind: "bottle",
    color: "#e6943c",
    capColor: "#1a1a1a",
    labelColor: "#ffffff",
    inkColor: "#1e1a16",
    glass: true,
    liquidColor: "#f09d32",
    ingredients: "100% cold-pressed Valencia orange juice.",
    storageNotes: "Keep chilled at 2–4°C. Consume within 24 hours of opening.",
    reorderThreshold: 8,
    createdAt: daysAgoIso(36),
  },
  {
    id: "prod_coconut",
    barcode: "8901396123456",
    name: "Roasted Coconut Chips",
    shortName: "Coconut Chips",
    subLabel: "Lightly salted",
    brand: "Paper Boat",
    category: "Snacks",
    packSize: "120 g",
    mrp: 95,
    costPrice: 66,
    imageUrl: "/src/assets/images/paper_coconut_chips_1798127227381.jpg",
    packagingKind: "can",
    color: "#ebe6dc",
    capColor: "#c5c3bd",
    labelColor: "#f7f5f0",
    inkColor: "#2b2620",
    ingredients: "Oven-roasted coconut flakes, sea salt.",
    storageNotes: "Reseal cap tightly after snacking to stay crunchy.",
    reorderThreshold: 6,
    createdAt: daysAgoIso(38),
  },
];

export function createSeedSnapshot(): InventorySnapshot {
  const batches: InventoryBatch[] = [
    // Milk: 1 expired batch, 1 expiring soon, 1 safe
    {
      id: "batch_milk_1",
      productId: "prod_milk",
      batchNumber: "AM-2412A",
      mrp: 72,
      discountPercent: 0,
      initialQty: 18,
      remainingQty: 2,
      expiryDate: toDateInputValue(-1),
      receivedAt: daysAgoIso(21),
      status: "ACTIVE",
    },
    {
      id: "batch_milk_2",
      productId: "prod_milk",
      batchNumber: "AM-2418B",
      mrp: 72,
      discountPercent: 10,
      initialQty: 20,
      remainingQty: 4,
      expiryDate: toDateInputValue(3),
      receivedAt: daysAgoIso(12),
      status: "ACTIVE",
    },
    {
      id: "batch_milk_3",
      productId: "prod_milk",
      batchNumber: "AM-2422C",
      mrp: 72,
      discountPercent: 0,
      initialQty: 24,
      remainingQty: 6,
      expiryDate: toDateInputValue(19),
      receivedAt: daysAgoIso(3),
      status: "ACTIVE",
    },
    // Curd: expiring soon + expired unit to trigger immediate clearance alert
    {
      id: "batch_curd_1",
      productId: "prod_curd",
      batchNumber: "MM-908",
      mrp: 58,
      discountPercent: 20,
      initialQty: 14,
      remainingQty: 5,
      expiryDate: toDateInputValue(2),
      receivedAt: daysAgoIso(8),
      status: "ACTIVE",
    },
    {
      id: "batch_curd_2",
      productId: "prod_curd",
      batchNumber: "MM-914",
      mrp: 58,
      discountPercent: 0,
      initialQty: 10,
      remainingQty: 10,
      expiryDate: toDateInputValue(11),
      receivedAt: daysAgoIso(2),
      status: "ACTIVE",
    },
    // Ghee: safe
    {
      id: "batch_ghee_1",
      productId: "prod_ghee",
      batchNumber: "ND-5501",
      mrp: 365,
      discountPercent: 0,
      initialQty: 14,
      remainingQty: 9,
      expiryDate: toDateInputValue(140),
      receivedAt: daysAgoIso(32),
      status: "ACTIVE",
    },
    // Oats: watchlist
    {
      id: "batch_oats_1",
      productId: "prod_oats",
      batchNumber: "QK-782",
      mrp: 215,
      discountPercent: 0,
      initialQty: 16,
      remainingQty: 4,
      expiryDate: toDateInputValue(24),
      receivedAt: daysAgoIso(28),
      status: "ACTIVE",
    },
    // Honey: safe & slow mover candidate
    {
      id: "batch_honey_1",
      productId: "prod_honey",
      batchNumber: "DB-3011",
      mrp: 289,
      discountPercent: 0,
      initialQty: 16,
      remainingQty: 14,
      expiryDate: toDateInputValue(260),
      receivedAt: daysAgoIso(40),
      status: "ACTIVE",
    },
    // Olive Oil: slow mover + safe
    {
      id: "batch_oil_1",
      productId: "prod_oil",
      batchNumber: "BG-118",
      mrp: 690,
      discountPercent: 0,
      initialQty: 12,
      remainingQty: 11,
      expiryDate: toDateInputValue(185),
      receivedAt: daysAgoIso(45),
      status: "ACTIVE",
    },
    // Masala Chai: popular + low stock (restock needed)
    {
      id: "batch_chai_1",
      productId: "prod_chai",
      batchNumber: "TT-402",
      mrp: 165,
      discountPercent: 0,
      initialQty: 25,
      remainingQty: 5,
      expiryDate: toDateInputValue(92),
      receivedAt: daysAgoIso(19),
      status: "ACTIVE",
    },
    // Peanut Butter: expiring soon + safe
    {
      id: "batch_peanut_1",
      productId: "prod_peanut",
      batchNumber: "PN-220",
      mrp: 199,
      discountPercent: 15,
      initialQty: 10,
      remainingQty: 3,
      expiryDate: toDateInputValue(6),
      receivedAt: daysAgoIso(26),
      status: "ACTIVE",
    },
    {
      id: "batch_peanut_2",
      productId: "prod_peanut",
      batchNumber: "PN-229",
      mrp: 199,
      discountPercent: 0,
      initialQty: 12,
      remainingQty: 9,
      expiryDate: toDateInputValue(75),
      receivedAt: daysAgoIso(9),
      status: "ACTIVE",
    },
    // Pasta: safe + moderate stock
    {
      id: "batch_pasta_1",
      productId: "prod_pasta",
      batchNumber: "DS-190",
      mrp: 135,
      discountPercent: 0,
      initialQty: 20,
      remainingQty: 12,
      expiryDate: toDateInputValue(155),
      receivedAt: daysAgoIso(24),
      status: "ACTIVE",
    },
    // Filter Coffee: watchlist
    {
      id: "batch_coffee_1",
      productId: "prod_coffee",
      batchNumber: "BR-612",
      mrp: 245,
      discountPercent: 0,
      initialQty: 14,
      remainingQty: 6,
      expiryDate: toDateInputValue(18),
      receivedAt: daysAgoIso(22),
      status: "ACTIVE",
    },
    // Cold-pressed juice: 1 expired, 1 expiring soon, very high demand
    {
      id: "batch_juice_1",
      productId: "prod_juice",
      batchNumber: "RP-809",
      mrp: 195,
      discountPercent: 0,
      initialQty: 8,
      remainingQty: 1,
      expiryDate: toDateInputValue(-2),
      receivedAt: daysAgoIso(14),
      status: "ACTIVE",
    },
    {
      id: "batch_juice_2",
      productId: "prod_juice",
      batchNumber: "RP-814",
      mrp: 195,
      discountPercent: 0,
      initialQty: 18,
      remainingQty: 3,
      expiryDate: toDateInputValue(4),
      receivedAt: daysAgoIso(5),
      status: "ACTIVE",
    },
    // Coconut chips: slow mover + watchlist
    {
      id: "batch_coconut_1",
      productId: "prod_coconut",
      batchNumber: "PB-071",
      mrp: 95,
      discountPercent: 0,
      initialQty: 18,
      remainingQty: 16,
      expiryDate: toDateInputValue(28),
      receivedAt: daysAgoIso(30),
      status: "ACTIVE",
    },
  ];

  // Realistic 30-day sales history (heavier on Milk, Chai, Curd, Juice, Oats; light on Honey, Oil, Coconut Chips)
  const saleTemplates: {
    daysAgo: number;
    productId: string;
    batchId: string;
    qty: number;
    discount?: number;
    hour: number;
  }[] = [
    // Last 7 days — high frequency
    { daysAgo: 0, productId: "prod_milk", batchId: "batch_milk_2", qty: 5, hour: 9 },
    { daysAgo: 0, productId: "prod_curd", batchId: "batch_curd_1", qty: 4, discount: 20, hour: 10 },
    { daysAgo: 0, productId: "prod_chai", batchId: "batch_chai_1", qty: 3, hour: 12 },
    { daysAgo: 0, productId: "prod_juice", batchId: "batch_juice_2", qty: 3, hour: 15 },
    { daysAgo: 1, productId: "prod_milk", batchId: "batch_milk_2", qty: 6, hour: 8 },
    { daysAgo: 1, productId: "prod_chai", batchId: "batch_chai_1", qty: 4, hour: 11 },
    { daysAgo: 1, productId: "prod_oats", batchId: "batch_oats_1", qty: 3, hour: 14 },
    { daysAgo: 1, productId: "prod_pasta", batchId: "batch_pasta_1", qty: 2, hour: 18 },
    { daysAgo: 2, productId: "prod_milk", batchId: "batch_milk_2", qty: 4, hour: 9 },
    { daysAgo: 2, productId: "prod_juice", batchId: "batch_juice_2", qty: 4, hour: 13 },
    { daysAgo: 2, productId: "prod_curd", batchId: "batch_curd_1", qty: 3, hour: 16 },
    { daysAgo: 2, productId: "prod_ghee", batchId: "batch_ghee_1", qty: 1, hour: 19 },
    { daysAgo: 3, productId: "prod_chai", batchId: "batch_chai_1", qty: 3, hour: 10 },
    { daysAgo: 3, productId: "prod_milk", batchId: "batch_milk_2", qty: 5, hour: 11 },
    { daysAgo: 3, productId: "prod_peanut", batchId: "batch_peanut_1", qty: 2, discount: 15, hour: 15 },
    { daysAgo: 3, productId: "prod_coffee", batchId: "batch_coffee_1", qty: 2, hour: 17 },
    { daysAgo: 4, productId: "prod_juice", batchId: "batch_juice_2", qty: 3, hour: 9 },
    { daysAgo: 4, productId: "prod_curd", batchId: "batch_curd_1", qty: 4, hour: 12 },
    { daysAgo: 4, productId: "prod_milk", batchId: "batch_milk_2", qty: 4, hour: 18 },
    { daysAgo: 5, productId: "prod_oats", batchId: "batch_oats_1", qty: 3, hour: 10 },
    { daysAgo: 5, productId: "prod_chai", batchId: "batch_chai_1", qty: 4, hour: 14 },
    { daysAgo: 5, productId: "prod_ghee", batchId: "batch_ghee_1", qty: 2, hour: 17 },
    { daysAgo: 6, productId: "prod_milk", batchId: "batch_milk_1", qty: 5, hour: 8 },
    { daysAgo: 6, productId: "prod_juice", batchId: "batch_juice_1", qty: 3, hour: 13 },
    { daysAgo: 6, productId: "prod_pasta", batchId: "batch_pasta_1", qty: 2, hour: 19 },

    // Days 7–14
    { daysAgo: 8, productId: "prod_milk", batchId: "batch_milk_1", qty: 4, hour: 9 },
    { daysAgo: 8, productId: "prod_chai", batchId: "batch_chai_1", qty: 3, hour: 12 },
    { daysAgo: 9, productId: "prod_curd", batchId: "batch_curd_1", qty: 3, hour: 11 },
    { daysAgo: 9, productId: "prod_peanut", batchId: "batch_peanut_1", qty: 2, hour: 16 },
    { daysAgo: 10, productId: "prod_oats", batchId: "batch_oats_1", qty: 2, hour: 10 },
    { daysAgo: 10, productId: "prod_juice", batchId: "batch_juice_1", qty: 3, hour: 15 },
    { daysAgo: 11, productId: "prod_milk", batchId: "batch_milk_1", qty: 5, hour: 9 },
    { daysAgo: 11, productId: "prod_coffee", batchId: "batch_coffee_1", qty: 2, hour: 18 },
    { daysAgo: 12, productId: "prod_chai", batchId: "batch_chai_1", qty: 3, hour: 11 },
    { daysAgo: 13, productId: "prod_ghee", batchId: "batch_ghee_1", qty: 1, hour: 16 },
    { daysAgo: 13, productId: "prod_coconut", batchId: "batch_coconut_1", qty: 1, hour: 19 },

    // Days 15–29
    { daysAgo: 16, productId: "prod_milk", batchId: "batch_milk_1", qty: 4, hour: 9 },
    { daysAgo: 16, productId: "prod_honey", batchId: "batch_honey_1", qty: 1, hour: 15 },
    { daysAgo: 17, productId: "prod_pasta", batchId: "batch_pasta_1", qty: 3, hour: 18 },
    { daysAgo: 18, productId: "prod_chai", batchId: "batch_chai_1", qty: 4, hour: 11 },
    { daysAgo: 19, productId: "prod_oats", batchId: "batch_oats_1", qty: 2, hour: 10 },
    { daysAgo: 20, productId: "prod_oil", batchId: "batch_oil_1", qty: 1, hour: 14 },
    { daysAgo: 21, productId: "prod_milk", batchId: "batch_milk_1", qty: 5, hour: 9 },
    { daysAgo: 22, productId: "prod_curd", batchId: "batch_curd_1", qty: 3, hour: 12 },
    { daysAgo: 23, productId: "prod_coffee", batchId: "batch_coffee_1", qty: 2, hour: 16 },
    { daysAgo: 24, productId: "prod_ghee", batchId: "batch_ghee_1", qty: 1, hour: 17 },
    { daysAgo: 25, productId: "prod_juice", batchId: "batch_juice_1", qty: 2, hour: 13 },
    { daysAgo: 27, productId: "prod_peanut", batchId: "batch_peanut_1", qty: 2, hour: 15 },
    { daysAgo: 28, productId: "prod_coconut", batchId: "batch_coconut_1", qty: 1, hour: 18 },
  ];

  const productMap = new Map(SEED_PRODUCTS.map((p) => [p.id, p]));

  const sales: SaleLogEntry[] = saleTemplates.map((t, idx) => {
    const prod = productMap.get(t.productId)!;
    const discount = t.discount ?? 0;
    const unitPrice = Math.round(prod.mrp * (1 - discount / 100) * 100) / 100;
    const totalAmount = Math.round(unitPrice * t.qty * 100) / 100;
    const costPrice = prod.costPrice;
    const profit = Math.round((totalAmount - costPrice * t.qty) * 100) / 100;
    return {
      id: `sale_seed_${idx + 1}`,
      barcode: prod.barcode,
      productId: prod.id,
      productName: prod.name,
      batchId: t.batchId,
      quantitySold: t.qty,
      unitPrice,
      totalAmount,
      costPrice,
      profit,
      soldAt: daysAgoIso(t.daysAgo, t.hour, (idx * 7) % 55),
    };
  });

  const invoices = buildSeedInvoices(sales, batches, SEED_PRODUCTS, DEFAULT_STORE_PROFILE);

  const movements: StockMovement[] = [
    ...batches.slice(0, 8).map((b, i) => ({
      id: `mov_purchase_${i + 1}`,
      productId: b.productId,
      batchId: b.id,
      movementType: "PURCHASE" as const,
      quantityDelta: b.initialQty,
      unitPrice: productMap.get(b.productId)?.costPrice ?? b.mrp,
      reason: `Batch ${b.batchNumber} received`,
      createdAt: b.receivedAt,
    })),
    ...sales.slice(0, 20).map((s, i) => ({
      id: `mov_sale_${i + 1}`,
      productId: s.productId,
      batchId: s.batchId,
      movementType: s.unitPrice < (productMap.get(s.productId)?.mrp ?? s.unitPrice)
        ? ("DISCOUNT_SALE" as const)
        : ("SALE" as const),
      quantityDelta: -s.quantitySold,
      unitPrice: s.unitPrice,
      reason: "FEFO checkout",
      createdAt: s.soldAt,
    })),
  ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  return {
    products: SEED_PRODUCTS,
    batches,
    movements,
    sales,
    invoices,
    storeProfile: DEFAULT_STORE_PROFILE,
    alertRules: DEFAULT_ALERT_RULES,
  };
}

export function buildSeedInvoices(
  sales: SaleLogEntry[],
  batches: InventoryBatch[],
  products: Product[],
  storeProfile: StoreProfile,
): Invoice[] {
  const productMap = new Map(products.map((p) => [p.id, p]));
  const batchMap = new Map(batches.map((b) => [b.id, b]));
  const payments: PaymentMethod[] = ["UPI", "CASH", "UPI", "CARD", "CASH"];
  const customers = [
    "Walk-in Customer",
    "Ananya Rao",
    "Karthik Sharma",
    "Meera Nair",
    "Rohan Verma",
    "Priya Menon",
    "Walk-in Customer",
    "Vikram Joshi",
  ];

  // Pick one recent invoice per product first (so all 12 products have selling invoices),
  // plus remaining recent sales for a complete invoice register.
  const seenProducts = new Set<string>();
  const prioritized = [...sales]
    .sort((a, b) => new Date(b.soldAt).getTime() - new Date(a.soldAt).getTime());
  const selectedSales: SaleLogEntry[] = [];
  for (const s of prioritized) {
    if (!seenProducts.has(s.productId)) {
      seenProducts.add(s.productId);
      selectedSales.push(s);
    }
  }
  for (const s of prioritized) {
    if (selectedSales.length >= 24) break;
    if (!selectedSales.some((x) => x.id === s.id)) {
      selectedSales.push(s);
    }
  }

  selectedSales.sort((a, b) => new Date(b.soldAt).getTime() - new Date(a.soldAt).getTime());

  const dateCounters = new Map<string, number>();
  return selectedSales.map((s, idx) => {
    const prod = productMap.get(s.productId);
    const batch = s.batchId ? batchMap.get(s.batchId) : undefined;
    const dateCompact = s.soldAt.slice(0, 10).replace(/-/g, "");
    const seq = (dateCounters.get(dateCompact) ?? 0) + 1;
    dateCounters.set(dateCompact, seq);
    const mrp = batch?.mrp ?? prod?.mrp ?? s.unitPrice;
    const subtotalMrp = Math.round(mrp * s.quantitySold * 100) / 100;
    const discountPercent =
      mrp > 0 ? Math.max(0, Math.round((1 - s.unitPrice / mrp) * 100)) : 0;
    const totalDiscount = Math.max(0, Math.round((subtotalMrp - s.totalAmount) * 100) / 100);

    return {
      id: `inv_seed_${idx + 1}`,
      invoiceNumber: `INV-${dateCompact}-${String(seq).padStart(4, "0")}`,
      issuedAt: s.soldAt,
      customerName: customers[idx % customers.length],
      customerPhone: "",
      paymentMethod: payments[idx % payments.length],
      items: [
        {
          id: `item_seed_${idx + 1}`,
          productId: s.productId,
          productName: s.productName,
          barcode: s.barcode,
          packSize: prod?.packSize ?? "1 unit",
          batchId: batch?.id ?? s.batchId ?? "",
          batchNumber: batch?.batchNumber ?? "BATCH-01",
          expiryDate: batch?.expiryDate ?? toDateInputValue(30),
          quantity: s.quantitySold,
          mrp,
          discountPercent,
          unitPrice: s.unitPrice,
          lineTotal: s.totalAmount,
        },
      ],
      subtotalMrp,
      totalDiscount,
      grandTotal: s.totalAmount,
      totalUnits: s.quantitySold,
      storeSnapshot: { ...storeProfile },
    };
  });
}
