export const REQUISITION_STATUSES = [
  { id: "solicitada", label: "Solicitada" },
  { id: "parcial", label: "Parcial" },
  { id: "surtida", label: "Surtida" },
  { id: "cancelada", label: "Cancelada" },
] as const;

export type RequisitionStatus = (typeof REQUISITION_STATUSES)[number]["id"];

export const REQUISITION_LINE_STATUSES = [
  { id: "pendiente", label: "Pendiente" },
  { id: "parcial", label: "Parcial" },
  { id: "surtido", label: "Surtido" },
  { id: "cancelado", label: "Cancelado" },
] as const;

export type RequisitionLineStatus =
  (typeof REQUISITION_LINE_STATUSES)[number]["id"];

export const REQUISITION_SOURCES = [
  { id: "orden_servicio", label: "Servicio técnico" },
  { id: "cotizacion", label: "Ventas" },
] as const;

export type RequisitionSource = (typeof REQUISITION_SOURCES)[number]["id"];

export type RequisitionPriority = "normal" | "urgente";

export type ServiceOrderRequisitionLine = {
  id: string;
  requisitionId: string;
  serviceOrderLineId: string | null;
  quoteLineId: string | null;
  /** Null en partidas fuera de catálogo: se compran y se entregan sin movimiento de inventario. */
  productId: string | null;
  productSku: string;
  productName: string;
  productBrand: string;
  /** Modelo del catálogo de almacén. */
  productModel: string;
  /** Número de parte del catálogo, o el capturado en la cotización si no hay producto. */
  partNumber: string;
  description: string;
  quantityRequested: number;
  quantityFulfilled: number;
  unit: string;
  lineStatus: RequisitionLineStatus;
  notes: string;
  /** Kit cotizado del que esta partida es componente. */
  kitId: string | null;
  kitCode: string;
  /** Kits que cubre esta solicitud; se repite en cada componente del mismo kit. */
  kitQuantity: number;
};

export type ServiceOrderRequisition = {
  id: string;
  folio: string;
  sourceType: RequisitionSource;
  serviceOrderId: string | null;
  serviceOrderFolio: string;
  quoteId: string | null;
  quoteFolio: string;
  clientName: string;
  equipmentName: string;
  priority: RequisitionPriority;
  neededBy: string;
  /** Fecha promesa de la orden de servicio, o fecha requerida de la cotización. */
  promisedAt: string;
  deliveryAddress: string;
  status: RequisitionStatus;
  requestedBy: string;
  requestedAt: string;
  fulfilledBy: string;
  fulfilledAt: string;
  notes: string;
  warehouseNotes: string;
  createdAt: string;
  updatedAt: string;
  lines: ServiceOrderRequisitionLine[];
};

export type RequisitionLineInput = {
  serviceOrderLineId?: string | null;
  quoteLineId?: string | null;
  productId: string | null;
  description: string;
  quantity: number;
  unit?: string;
  notes?: string;
  kitId?: string | null;
  kitCode?: string;
  kitQuantity?: number;
};

export type CreateRequisitionInput = {
  serviceOrderId: string;
  requestedBy: string;
  notes?: string;
  lines: RequisitionLineInput[];
};

export type CreateQuoteRequisitionInput = {
  quoteId: string;
  requestedBy: string;
  priority?: RequisitionPriority;
  neededBy?: string;
  deliveryAddress?: string;
  notes?: string;
  lines: RequisitionLineInput[];
};

export type FulfillLineInput = {
  lineId: string;
  quantity: number;
  /** Lote elegido en la solicitud. Vacío usa la caducidad más próxima. */
  lotNumber?: string;
  expiryDate?: string;
  lotSpecified?: boolean;
  /** Lotes que cubren la cantidad. Solo estos se descuentan y se imprimen. */
  lots?: { lotNumber: string; expiryDate: string; quantity: number }[];
};

export type RequisitionFulfillment = {
  id: string;
  requisitionId: string;
  lineId: string | null;
  quantity: number;
  fulfilledBy: string;
  notes: string;
  createdAt: string;
};

export function requisitionLinePending(
  line: Pick<ServiceOrderRequisitionLine, "quantityRequested" | "quantityFulfilled" | "lineStatus">
) {
  if (line.lineStatus === "cancelado") return 0;
  return Math.max(0, line.quantityRequested - line.quantityFulfilled);
}

export function isOffCatalogLine(line: Pick<ServiceOrderRequisitionLine, "productId">) {
  return !line.productId;
}

export function isRequisitionOpen(status: RequisitionStatus) {
  return status === "solicitada" || status === "parcial";
}

export function requisitionStatusLabel(status: string) {
  return REQUISITION_STATUSES.find((s) => s.id === status)?.label ?? status;
}

export function requisitionSourceLabel(source: string) {
  return REQUISITION_SOURCES.find((s) => s.id === source)?.label ?? source;
}

/** Folio del documento que originó la solicitud (OS o cotización). */
/** Dirección del cliente sin repetir la ciudad si ya viene escrita en el domicilio. */
export function formatClientAddress(address: string, city: string) {
  const line = address.trim();
  const town = city.trim();
  if (!line) return town;
  if (!town || line.toLocaleLowerCase("es").includes(town.toLocaleLowerCase("es"))) return line;
  return `${line}, ${town}`;
}

export function requisitionOriginFolio(
  requisition: Pick<ServiceOrderRequisition, "sourceType" | "serviceOrderFolio" | "quoteFolio">
) {
  return requisition.sourceType === "cotizacion"
    ? requisition.quoteFolio
    : requisition.serviceOrderFolio;
}

export function requisitionProgress(requisition: Pick<ServiceOrderRequisition, "lines">) {
  const active = requisition.lines.filter((line) => line.lineStatus !== "cancelado");
  const requested = active.reduce((sum, line) => sum + line.quantityRequested, 0);
  const fulfilled = active.reduce((sum, line) => sum + Math.min(line.quantityFulfilled, line.quantityRequested), 0);
  return { requested, fulfilled, percent: requested > 0 ? Math.round((fulfilled / requested) * 100) : 0 };
}

export function requisitionLineStatusLabel(status: string) {
  return (
    REQUISITION_LINE_STATUSES.find((s) => s.id === status)?.label ?? status
  );
}

/** Misma clave de producto aunque el código venga con guiones o espacios. */
export function requisitionLineProductKey(
  line: Pick<ServiceOrderRequisitionLine, "productId" | "productSku" | "description" | "unit">
) {
  if (line.productId) return `id:${line.productId}|${requesterKey(line.unit)}`;
  const sku = String(line.productSku ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[\s\-_/]/g, "")
    .toUpperCase();
  if (sku) return `sku:${sku}|${requesterKey(line.unit)}`;
  return `off:${requesterKey(line.description)}|${requesterKey(line.unit)}`;
}

export type GroupedRequisitionSource = {
  requisition: ServiceOrderRequisition;
  line: ServiceOrderRequisitionLine;
};

export type GroupedRequisitionLine = {
  key: string;
  productId: string | null;
  productSku: string;
  productName: string;
  productBrand: string;
  productModel: string;
  partNumber: string;
  description: string;
  unit: string;
  quantityRequested: number;
  quantityFulfilled: number;
  pending: number;
  lineStatus: RequisitionLineStatus;
  offCatalog: boolean;
  /** Claves de los kits cotizados que llevan este producto. */
  kitCodes: string[];
  sources: GroupedRequisitionSource[];
};

/** Avance de un kit cotizado: kits pedidos a almacén y kits ya surtidos completos o en proporción. */
export function kitFulfillmentProgress(
  requisitions: Pick<ServiceOrderRequisition, "status" | "lines">[],
  kitId: string
): { requested: number; fulfilled: number } {
  let requested = 0;
  let fulfilled = 0;
  for (const requisition of requisitions) {
    if (requisition.status === "cancelada") continue;
    // Cada partida cotizada del kit forma un bloque; todos sus componentes repiten los kits pedidos.
    const blocks = new Map<string, ServiceOrderRequisitionLine[]>();
    for (const line of requisition.lines) {
      if (line.kitId !== kitId || line.lineStatus === "cancelado") continue;
      const block = line.quoteLineId ?? "";
      blocks.set(block, [...(blocks.get(block) ?? []), line]);
    }
    for (const lines of blocks.values()) {
      const kits = Math.max(...lines.map((line) => line.kitQuantity));
      const units = lines.reduce((sum, line) => sum + line.quantityRequested, 0);
      const done = lines.reduce(
        (sum, line) => sum + Math.min(line.quantityFulfilled, line.quantityRequested),
        0
      );
      requested += kits;
      fulfilled += units > 0 ? (kits * done) / units : 0;
    }
  }
  return { requested, fulfilled: Number(fulfilled.toFixed(2)) };
}

function groupedLineStatus(lines: ServiceOrderRequisitionLine[]): RequisitionLineStatus {
  const active = lines.filter((line) => line.lineStatus !== "cancelado");
  if (!active.length) return "cancelado";
  if (active.every((line) => line.lineStatus === "surtido")) return "surtido";
  if (active.every((line) => line.lineStatus === "pendiente")) return "pendiente";
  return "parcial";
}

/** Junta el mismo código (SKU / producto) para que almacén recoja una sola cantidad. */
export function groupRequisitionLines(
  requisitions: ServiceOrderRequisition[]
): GroupedRequisitionLine[] {
  const order: string[] = [];
  const map = new Map<string, GroupedRequisitionLine>();
  for (const requisition of requisitions) {
    for (const line of requisition.lines) {
      const key = requisitionLineProductKey(line);
      const existing = map.get(key);
      if (existing) {
        existing.quantityRequested += line.quantityRequested;
        existing.quantityFulfilled += line.quantityFulfilled;
        existing.pending += requisitionLinePending(line);
        existing.sources.push({ requisition, line });
        if (line.kitCode && !existing.kitCodes.includes(line.kitCode)) {
          existing.kitCodes.push(line.kitCode);
        }
        existing.lineStatus = groupedLineStatus(existing.sources.map((source) => source.line));
        if (!existing.productSku && line.productSku) existing.productSku = line.productSku;
        if (!existing.productBrand && line.productBrand) existing.productBrand = line.productBrand;
        if (!existing.productModel && line.productModel) existing.productModel = line.productModel;
        if (!existing.partNumber && line.partNumber) existing.partNumber = line.partNumber;
        if (!existing.description && line.description) existing.description = line.description;
        continue;
      }
      order.push(key);
      map.set(key, {
        key,
        productId: line.productId,
        productSku: line.productSku,
        productName: line.productName,
        productBrand: line.productBrand,
        productModel: line.productModel,
        partNumber: line.partNumber,
        description: line.description,
        unit: line.unit,
        quantityRequested: line.quantityRequested,
        quantityFulfilled: line.quantityFulfilled,
        pending: requisitionLinePending(line),
        lineStatus: line.lineStatus,
        offCatalog: isOffCatalogLine(line),
        kitCodes: line.kitCode ? [line.kitCode] : [],
        sources: [{ requisition, line }],
      });
    }
  }
  return order.map((key) => map.get(key)!);
}

/** Reparte una cantidad total entre las partidas del mismo código, en el orden de las solicitudes. */
export function allocateFulfillmentQty(
  lines: Pick<
    ServiceOrderRequisitionLine,
    "id" | "quantityRequested" | "quantityFulfilled" | "lineStatus"
  >[],
  quantity: number
) {
  let remaining = Number.isFinite(quantity) ? Math.max(0, quantity) : 0;
  const allocated: Record<string, number> = {};
  for (const line of lines) {
    const take = Math.min(requisitionLinePending(line), remaining);
    allocated[line.id] = take;
    remaining -= take;
  }
  return allocated;
}

/** Agrupa solicitudes de surtimiento de la misma persona (técnico / vendedor). */
export function requesterKey(value: string | null | undefined) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

/** Usuario, correo o parte local del correo; sirve para reconocer a la misma persona. */
export function requesterTokens(value: string | null | undefined) {
  const raw = requesterKey(value);
  if (!raw) return [];
  const tokens = new Set<string>([raw]);
  if (raw.includes("@")) {
    const local = raw.slice(0, raw.indexOf("@"));
    if (local.length >= 4) tokens.add(local);
  }
  return [...tokens];
}

export type RequesterDirectoryEntry = {
  username: string;
  fullName: string;
};

export function canonicalRequester(
  value: string | null | undefined,
  directory: RequesterDirectoryEntry[] = []
) {
  const tokens = new Set(requesterTokens(value));
  if (!tokens.size) return "";
  const member = directory.find(
    (entry) =>
      requesterTokens(entry.username).some((token) => tokens.has(token)) ||
      requesterTokens(entry.fullName).some((token) => tokens.has(token))
  );
  return member ? requesterKey(member.username) : requesterKey(value);
}

export function sameRequester(
  left: string | null | undefined,
  right: string | null | undefined,
  directory: RequesterDirectoryEntry[] = []
) {
  if (directory.length) {
    const a = canonicalRequester(left, directory);
    const b = canonicalRequester(right, directory);
    return Boolean(a) && a === b;
  }
  const other = new Set(requesterTokens(right));
  return requesterTokens(left).some((token) => other.has(token));
}
