import type { OpenFoodFactsResult } from "@/types/inventory";

function mapCategory(rawCategories?: string): string {
  const lower = (rawCategories ?? "").toLowerCase();
  if (lower.includes("dairy") || lower.includes("milk") || lower.includes("yogurt") || lower.includes("cheese") || lower.includes("ghee") || lower.includes("curd")) {
    return "Dairy";
  }
  if (lower.includes("beverage") || lower.includes("drink") || lower.includes("juice") || lower.includes("tea") || lower.includes("coffee")) {
    return "Beverages";
  }
  if (lower.includes("breakfast") || lower.includes("cereal") || lower.includes("oat") || lower.includes("spread") || lower.includes("peanut")) {
    return "Breakfast";
  }
  if (lower.includes("snack") || lower.includes("chip") || lower.includes("biscuit") || lower.includes("cookie") || lower.includes("chocolate")) {
    return "Snacks";
  }
  return "Pantry";
}

export async function lookupBarcodeOpenFoodFacts(barcode: string): Promise<OpenFoodFactsResult> {
  const clean = barcode.trim().replace(/\s+/g, "");
  if (!clean) {
    return { found: false, barcode: clean, source: "manual" };
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 5000);

  try {
    const res = await fetch(
      `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(clean)}.json?fields=product_name,brands,quantity,categories,ingredients_text,image_front_url,image_url`,
      { signal: controller.signal },
    );

    if (!res.ok) {
      return { found: false, barcode: clean, source: "manual" };
    }

    const data = await res.json();
    if (!data || data.status !== 1 || !data.product) {
      return { found: false, barcode: clean, source: "manual" };
    }

    const p = data.product;
    const rawName = typeof p.product_name === "string" ? p.product_name.trim() : "";
    const brand =
      typeof p.brands === "string" ? p.brands.split(",")[0]?.trim() || "Store Brand" : "Store Brand";
    const imageUrl =
      typeof p.image_front_url === "string" && p.image_front_url
        ? p.image_front_url
        : typeof p.image_url === "string" && p.image_url
          ? p.image_url
          : undefined;

    return {
      found: Boolean(rawName),
      barcode: clean,
      name: rawName || undefined,
      brand,
      category: mapCategory(p.categories),
      packSize: typeof p.quantity === "string" && p.quantity.trim() ? p.quantity.trim() : "1 unit",
      ingredients:
        typeof p.ingredients_text === "string" ? p.ingredients_text.trim().slice(0, 420) : "",
      imageUrl,
      source: "openfoodfacts",
    };
  } catch {
    return { found: false, barcode: clean, source: "manual" };
  } finally {
    window.clearTimeout(timer);
  }
}
