import { getSupplyKits } from "@/lib/kits/storage";
import { kitAltGroupKey, kitWithComponents } from "@/lib/kits/types";
import { supabase } from "@/lib/supabase/client";
import type { QuoteLine } from "./types";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;

/** Componente de un kit cotizado, con las referencias del producto en el catálogo. */
export type QuoteKitContentItem = {
  productId: string;
  sku: string;
  name: string;
  model: string;
  brand: string;
  partNumber: string;
  unit: string;
  /** Piezas por cada kit. */
  quantity: number;
  note: string;
  /** Con valor, el kit lleva solo una de las partidas que comparten el grupo. */
  altGroup: string;
};

export type QuoteKitContentBlock =
  | { kind: "item"; item: QuoteKitContentItem }
  | { kind: "options"; label: string; items: QuoteKitContentItem[] };

/**
 * Contenido de cada partida de kit de una cotización, por id de partida: los componentes
 * ajustados en la cotización o, si no los tiene, los del kit registrado.
 */
export async function loadQuoteKitContents(
  lines: Pick<QuoteLine, "id" | "kitId" | "kitLines">[]
): Promise<Map<string, QuoteKitContentItem[]>> {
  const contents = new Map<string, QuoteKitContentItem[]>();
  const kitLines = lines.filter((line) => line.kitId);
  if (!kitLines.length) return contents;

  const kits = await getSupplyKits({ includeInactive: true });
  const kitsById = new Map(kits.map((kit) => [kit.id, kit]));

  const pending: { lineId: string; items: QuoteKitContentItem[] }[] = [];
  for (const line of kitLines) {
    const registered = kitsById.get(String(line.kitId));
    if (!registered) continue;
    const kit = kitWithComponents(registered, line.kitLines);
    const items = kit.lines
      .filter((component) => component.productId && component.quantity > 0)
      .map((component) => ({
        productId: component.productId,
        sku: component.productSku,
        name: component.productName,
        model: component.productModel,
        brand: "",
        partNumber: "",
        unit: component.unit || "pieza",
        quantity: component.quantity,
        note: component.notes.trim(),
        altGroup: component.altGroup.trim(),
      }));
    if (items.length) pending.push({ lineId: line.id, items });
  }
  if (!pending.length) return contents;

  const productIds = [
    ...new Set(pending.flatMap((entry) => entry.items.map((item) => item.productId))),
  ];
  const { data, error } = await db
    .from("inventory_items")
    .select("id, sku, name, model, brand, part_number, unit")
    .in("id", productIds);
  if (error) throw new Error(error.message);
  const products = new Map<string, Record<string, unknown>>();
  for (const row of (data ?? []) as Record<string, unknown>[]) {
    products.set(String(row.id), row);
  }

  for (const entry of pending) {
    contents.set(
      entry.lineId,
      entry.items.map((item) => {
        const product = products.get(item.productId);
        if (!product) return item;
        return {
          ...item,
          sku: String(product.sku ?? "") || item.sku,
          name: String(product.name ?? "") || item.name,
          model: String(product.model ?? "") || item.model,
          brand: String(product.brand ?? ""),
          partNumber: String(product.part_number ?? ""),
          unit: String(product.unit ?? "") || item.unit,
        };
      })
    );
  }
  return contents;
}

/** Agrupa las alternativas: un grupo con una sola partida es un componente fijo. */
export function quoteKitContentBlocks(items: QuoteKitContentItem[]): QuoteKitContentBlock[] {
  const groups = new Map<string, QuoteKitContentItem[]>();
  for (const item of items) {
    const key = kitAltGroupKey(item);
    if (!key) continue;
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  const blocks: QuoteKitContentBlock[] = [];
  const placed = new Set<string>();
  for (const item of items) {
    const key = kitAltGroupKey(item);
    const members = key ? groups.get(key) ?? [] : [];
    if (members.length < 2) {
      blocks.push({ kind: "item", item });
      continue;
    }
    if (placed.has(key)) continue;
    placed.add(key);
    blocks.push({ kind: "options", label: item.altGroup, items: members });
  }
  return blocks;
}

/** Referencias del producto como se imprimen: marca, modelo, n.º de parte y código interno. */
export function quoteKitItemReference(item: QuoteKitContentItem) {
  const parts: string[] = [];
  const brand = item.brand.trim();
  const model = item.model.trim();
  const partNumber = item.partNumber.trim();
  const sku = item.sku.trim();
  if (brand) parts.push(`Marca ${brand}`);
  if (model) parts.push(`Modelo ${model}`);
  if (partNumber) parts.push(`Ref. ${partNumber}`);
  if (sku) parts.push(sku);
  return parts.join(" · ");
}
