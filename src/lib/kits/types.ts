import type { ServiceLineKind, ServiceType } from "@/lib/service-orders/types";
import {
  EQUIPMENT_KINDS,
  SERVICE_TYPES,
  equipmentKindLabel,
  serviceTypeLabel,
} from "@/lib/service-orders/types";

export type SupplyKitServiceType = ServiceType | "";

export type SupplyKitLine = {
  id: string;
  kitId: string;
  productId: string;
  productSku: string;
  productName: string;
  productModel: string;
  productCategory: string;
  unit: string;
  unitPrice: number;
  quantity: number;
  sortOrder: number;
  notes: string;
  /** Partidas con el mismo grupo son alternativas: el kit lleva una de ellas. */
  altGroup: string;
};

export type SupplyKit = {
  id: string;
  /** Clave con la que se cotiza y se surte (p. ej. la clave del contrato del cliente). */
  code: string;
  name: string;
  description: string;
  brand: string;
  /** Precio de venta sugerido del kit completo. */
  unitPrice: number;
  serviceType: SupplyKitServiceType;
  equipmentKind: string;
  isActive: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  lines: SupplyKitLine[];
};

export type SupplyKitLineInput = {
  productId: string;
  quantity: number;
  notes?: string;
  altGroup?: string;
};

export type SupplyKitInput = {
  /** Vacío asigna un folio KIT-000000 automático. */
  code?: string;
  name: string;
  description?: string;
  brand?: string;
  unitPrice?: number;
  serviceType?: SupplyKitServiceType;
  equipmentKind?: string;
  isActive?: boolean;
  createdBy?: string;
  lines: SupplyKitLineInput[];
};

export const KIT_SERVICE_TYPE_OPTIONS: {
  id: SupplyKitServiceType;
  label: string;
}[] = [
  { id: "", label: "Cualquier tipo de servicio" },
  ...SERVICE_TYPES,
];

export const KIT_EQUIPMENT_KIND_OPTIONS: { id: string; label: string }[] = [
  { id: "", label: "Cualquier equipo" },
  ...EQUIPMENT_KINDS,
];

export function kitServiceTypeLabel(type: string) {
  if (!type) return "Cualquier servicio";
  return serviceTypeLabel(type);
}

export function kitEquipmentKindLabel(kind: string) {
  if (!kind) return "Cualquier equipo";
  return equipmentKindLabel(kind);
}

export function normalizeKitCode(value: string) {
  return value.trim().replace(/\s+/g, "-").toUpperCase();
}

function altGroupKey(value: string) {
  return value.trim().toLocaleLowerCase("es");
}

export type KitComponentPlan = {
  line: SupplyKitLine;
  /** Piezas sugeridas para surtir los kits pedidos. */
  quantity: number;
};

/**
 * Componentes a pedir para `kits` kits. En un grupo de alternativas la cantidad
 * completa se sugiere en la primera partida; quien solicita la reparte entre las demás.
 */
export function kitComponentPlan(
  kit: Pick<SupplyKit, "lines">,
  kits: number
): KitComponentPlan[] {
  const count = Number.isFinite(kits) ? Math.max(0, kits) : 0;
  const seenGroups = new Set<string>();
  return kit.lines
    .filter((line) => line.productId && line.quantity > 0)
    .map((line) => {
      const group = altGroupKey(line.altGroup);
      const total = Number((count * line.quantity).toFixed(2));
      if (!group) return { line, quantity: total };
      const first = !seenGroups.has(group);
      seenGroups.add(group);
      return { line, quantity: first ? total : 0 };
    });
}

export function kitAltGroupKey(line: Pick<SupplyKitLine, "altGroup">) {
  return altGroupKey(line.altGroup);
}

/** Kits completos que se pueden armar con la existencia disponible. */
export function kitBuildableQty(
  kit: Pick<SupplyKit, "lines">,
  availableById: Map<string, number>
) {
  const lines = kit.lines.filter((line) => line.productId && line.quantity > 0);
  if (!lines.length) return 0;
  const groups = new Map<string, number>();
  let buildable = Number.POSITIVE_INFINITY;
  for (const line of lines) {
    const fits = Math.floor(
      Math.max(0, availableById.get(line.productId) ?? 0) / line.quantity
    );
    const group = altGroupKey(line.altGroup);
    if (group) groups.set(group, (groups.get(group) ?? 0) + fits);
    else buildable = Math.min(buildable, fits);
  }
  for (const fits of groups.values()) buildable = Math.min(buildable, fits);
  return Number.isFinite(buildable) ? buildable : 0;
}

/**
 * Componente de un kit ajustado para una sola cotización. Lleva los datos del producto
 * para poder pedirlo a almacén sin volver a consultar el catálogo.
 */
export type QuoteKitComponent = {
  productId: string;
  sku: string;
  name: string;
  model: string;
  unit: string;
  quantity: number;
  notes: string;
  altGroup: string;
};

export function kitLineToComponent(line: SupplyKitLine): QuoteKitComponent {
  return {
    productId: line.productId,
    sku: line.productSku,
    name: line.productName,
    model: line.productModel,
    unit: line.unit || "pza",
    quantity: line.quantity,
    notes: line.notes,
    altGroup: line.altGroup,
  };
}

/** Lee los componentes guardados en la cotización; vacío o inválido significa «usa el kit registrado». */
export function parseQuoteKitComponents(value: unknown): QuoteKitComponent[] | null {
  if (!Array.isArray(value)) return null;
  const components = value
    .map((entry) => {
      const row = (entry ?? {}) as Record<string, unknown>;
      return {
        productId: String(row.productId ?? ""),
        sku: String(row.sku ?? ""),
        name: String(row.name ?? ""),
        model: String(row.model ?? ""),
        unit: String(row.unit ?? "") || "pza",
        quantity: Number(row.quantity ?? 0),
        notes: String(row.notes ?? ""),
        altGroup: String(row.altGroup ?? "").trim(),
      };
    })
    .filter((component) => component.productId && component.quantity > 0);
  return components.length ? components : null;
}

/** True si los componentes son los mismos que tiene registrados el kit. */
export function componentsMatchKit(
  kit: Pick<SupplyKit, "lines">,
  components: QuoteKitComponent[]
) {
  if (kit.lines.length !== components.length) return false;
  return kit.lines.every((line, index) => {
    const component = components[index];
    return (
      component.productId === line.productId &&
      Math.abs(component.quantity - line.quantity) < 0.0001 &&
      altGroupKey(component.altGroup) === altGroupKey(line.altGroup) &&
      component.notes.trim() === line.notes.trim()
    );
  });
}

/** El kit tal como se usa en una cotización: con sus componentes ajustados, si los tiene. */
export function kitWithComponents(
  kit: SupplyKit,
  components: QuoteKitComponent[] | null | undefined
): SupplyKit {
  if (!components?.length) return kit;
  return {
    ...kit,
    lines: components.map((component, index) => ({
      id: `cotizacion-${component.productId}`,
      kitId: kit.id,
      productId: component.productId,
      productSku: component.sku,
      productName: component.name,
      productModel: component.model,
      productCategory: "",
      unit: component.unit || "pza",
      unitPrice: 0,
      quantity: component.quantity,
      sortOrder: index,
      notes: component.notes,
      altGroup: component.altGroup,
    })),
  };
}

export function serviceLineKindForCategory(category: string): ServiceLineKind {
  if (category === "medicamentos") return "medicamentos";
  if (category === "refacciones") return "refacciones";
  if (category === "accesorios") return "accesorios";
  return "insumos";
}

export function kitMatchesOrder(
  kit: Pick<SupplyKit, "serviceType" | "equipmentKind">,
  order: {
    serviceType?: string;
    equipmentKind?: string;
    equipmentName?: string;
    equipmentBrand?: string;
    equipmentModel?: string;
  }
) {
  if (kit.serviceType && order.serviceType && kit.serviceType !== order.serviceType) {
    return false;
  }
  if (kit.equipmentKind && order.equipmentKind && kit.equipmentKind !== order.equipmentKind) {
    return false;
  }
  return true;
}
