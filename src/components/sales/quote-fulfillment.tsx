"use client";
import { Ui } from "@/components/ui/ui-text";
import { Th } from "@/components/ui/th";

import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Boxes,
  CalendarClock,
  FileDown,
  PackageCheck,
  RefreshCw,
  ShoppingCart,
  Truck,
  X,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ModalShell } from "@/components/ui/modal-shell";
import { PurchaseStatusBadge, formatQty } from "@/components/purchasing/purchasing-shared";
import { Notice, fieldClass, primaryButtonClass, textareaClass } from "@/components/tools/tools-shared";
import { useSessionAccess } from "@/lib/auth/use-permissions";
import { catalogModelLabel } from "@/lib/inventory/product-label";
import { getProductAvailableQty } from "@/lib/holds/storage";
import {
  kitAltGroupKey,
  kitBuildableQty,
  kitComponentPlan,
  kitWithComponents,
  type SupplyKit,
} from "@/lib/kits/types";
import { createPurchaseRequest, getPurchaseRequests } from "@/lib/purchasing/storage";
import type { PurchaseRequest } from "@/lib/purchasing/types";
import { quoteStatusLabel, type Quote, type QuoteLine } from "@/lib/quotes/types";
import {
  cancelServiceOrderRequisition,
  createQuoteRequisition,
  getServiceOrderRequisitions,
} from "@/lib/service-orders/requisition-storage";
import {
  kitFulfillmentProgress,
  requisitionLinePending,
  requisitionLineStatusLabel,
  requisitionProgress,
  requisitionStatusLabel,
  type RequisitionPriority,
  type RequisitionStatus,
  type ServiceOrderRequisition,
} from "@/lib/service-orders/requisitions";
import { cn } from "@/lib/utils";

const CLOSED_QUOTE_STATUSES = ["rechazada", "cancelada", "vencida"];

export function requisitionStatusTone(status: RequisitionStatus) {
  switch (status) {
    case "solicitada":
      return "bg-amber-500/15 text-amber-700 dark:text-amber-300";
    case "parcial":
      return "bg-sky-500/15 text-sky-700 dark:text-sky-300";
    case "surtida":
      return "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300";
    default:
      return "bg-muted text-muted-foreground";
  }
}

function formatDate(value: string) {
  if (!value) return "";
  const date = new Date(value.length <= 10 ? `${value}T12:00:00` : value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString("es-MX");
}

/**
 * Las partidas de la cotización se reescriben al editarla, así que se emparejan por producto
 * o, si están fuera de catálogo, por descripción.
 */
function matchKey(productId: string | null, description: string) {
  return productId ?? `libre:${description.trim().toLowerCase().replace(/\s+/g, " ")}`;
}

/**
 * Kit que respalda la partida cotizada, con los componentes ajustados para esa cotización
 * si los tiene. Sin kit la partida se trata como libre.
 */
function quoteLineKit(
  line: Pick<QuoteLine, "kitId" | "kitLines">,
  kitsById: Map<string, SupplyKit>
) {
  const registered = line.kitId ? kitsById.get(line.kitId) : undefined;
  if (!registered) return null;
  const kit = kitWithComponents(registered, line.kitLines);
  return kit.lines.length ? kit : null;
}

/**
 * Unidades pedidas y surtidas por partida, sin contar solicitudes o líneas canceladas.
 * Los componentes de kit se llevan aparte: su avance se mide en kits.
 */
function requestedByKey(requisitions: ServiceOrderRequisition[]) {
  const requested = new Map<string, number>();
  const fulfilled = new Map<string, number>();
  for (const req of requisitions) {
    if (req.status === "cancelada") continue;
    for (const line of req.lines) {
      if (line.lineStatus === "cancelado" || line.kitId) continue;
      const key = matchKey(line.productId, line.description);
      requested.set(key, (requested.get(key) ?? 0) + line.quantityRequested);
      fulfilled.set(key, (fulfilled.get(key) ?? 0) + line.quantityFulfilled);
    }
  }
  return { requested, fulfilled };
}

type DraftLine = {
  /** Única por renglón: un kit abre varios renglones de la misma partida cotizada. */
  key: string;
  quoteLineId: string;
  productId: string | null;
  sku: string;
  partNumber: string;
  model: string;
  description: string;
  unit: string;
  quoted: number;
  remaining: number;
  include: boolean;
  quantity: string;
  /** Solo en componentes de kit. */
  perKit: number;
  altGroup: string;
  altLabel: string;
  note: string;
};

type DraftKit = {
  id: string;
  code: string;
  name: string;
  quoted: number;
  remaining: number;
  include: boolean;
  /** Kits a pedir en esta solicitud. */
  count: string;
  /** La cotización trae componentes distintos a los del kit registrado. */
  custom: boolean;
};

/** Una partida cotizada: un renglón normal, o un kit con un renglón por componente. */
type DraftEntry = {
  quoteLineId: string;
  kit: DraftKit | null;
  lines: DraftLine[];
};

function kitDraftLines(quoteLineId: string, kit: SupplyKit, count: number): DraftLine[] {
  return kitComponentPlan(kit, count).map(({ line, quantity }) => ({
    key: `${quoteLineId}:${line.productId}`,
    quoteLineId,
    productId: line.productId,
    sku: line.productSku,
    partNumber: "",
    model: line.productModel,
    description: line.productName || line.notes || line.productSku,
    unit: line.unit || "pza",
    quoted: quantity,
    remaining: quantity,
    include: true,
    quantity: formatQty(quantity),
    perKit: line.quantity,
    altGroup: kitAltGroupKey(line),
    altLabel: line.altGroup.trim(),
    note: line.notes.trim(),
  }));
}

/** Grupos de alternativas cuyo reparto no cubre exactamente los kits pedidos. */
function kitAltIssues(entry: DraftEntry) {
  if (!entry.kit) return [];
  const count = Number(entry.kit.count) || 0;
  const groups = new Map<string, { label: string; covered: number }>();
  for (const line of entry.lines) {
    if (!line.altGroup || !(line.perKit > 0)) continue;
    const group = groups.get(line.altGroup) ?? { label: line.altLabel, covered: 0 };
    group.covered += (Number(line.quantity) || 0) / line.perKit;
    groups.set(line.altGroup, group);
  }
  return [...groups.values()].filter((group) => Math.abs(group.covered - count) > 0.0001);
}

function buildDraft(
  quote: Quote,
  requisitions: ServiceOrderRequisition[],
  kitsById: Map<string, SupplyKit>
): DraftEntry[] {
  const { requested } = requestedByKey(requisitions);
  const left = new Map(requested);
  const kitLeft = new Map<string, number>();
  return quote.lines
    .filter((line) => line.productId || line.kitId || line.description.trim())
    .map((line) => {
      const kit = quoteLineKit(line, kitsById);
      if (kit) {
        if (!kitLeft.has(kit.id)) {
          kitLeft.set(kit.id, kitFulfillmentProgress(requisitions, kit.id).requested);
        }
        const covered = Math.min(line.quantity, kitLeft.get(kit.id) ?? 0);
        kitLeft.set(kit.id, (kitLeft.get(kit.id) ?? 0) - covered);
        const remaining = Math.max(0, line.quantity - covered);
        return {
          quoteLineId: line.id,
          kit: {
            id: kit.id,
            code: kit.code,
            name: line.description || kit.name,
            quoted: line.quantity,
            remaining,
            include: remaining > 0,
            count: formatQty(remaining),
            custom: Boolean(line.kitLines?.length),
          },
          lines: kitDraftLines(line.id, kit, remaining),
        };
      }
      const description = line.description || line.productName;
      const key = matchKey(line.productId, description);
      const covered = Math.min(line.quantity, left.get(key) ?? 0);
      left.set(key, (left.get(key) ?? 0) - covered);
      const remaining = Math.max(0, line.quantity - covered);
      return {
        quoteLineId: line.id,
        kit: null,
        lines: [
          {
            key: line.id,
            quoteLineId: line.id,
            productId: line.productId,
            sku: line.productSku,
            partNumber: line.partNumber,
            model: line.model,
            description,
            unit: line.unit || "pza",
            quoted: line.quantity,
            remaining,
            include: remaining > 0,
            quantity: formatQty(remaining),
            perKit: 0,
            altGroup: "",
            altLabel: "",
            note: "",
          },
        ],
      };
    });
}

function KitTag({ code }: { code: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-[#3B46A5]/10 px-2 py-0.5 text-[11px] font-medium text-[#3B46A5] dark:bg-[#00BFFF]/15 dark:text-[#7fdcff]">
      <Boxes className="size-3" /> Kit {code}
    </span>
  );
}

function OffCatalogTag() {
  return (
    <span className="inline-flex rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-300">
      Fuera de catálogo
    </span>
  );
}

type LoadedState = {
  key: string;
  quoteId: string;
  requisitions: ServiceOrderRequisition[];
  purchases: PurchaseRequest[];
  error: string;
};

async function loadQuoteFulfillment(quoteId: string) {
  const requisitions = await getServiceOrderRequisitions({ quoteId });
  const purchases = (
    await Promise.all(
      requisitions.map((req) =>
        getPurchaseRequests({ requisitionId: req.id }).catch(() => [] as PurchaseRequest[])
      )
    )
  ).flat();
  return { requisitions, purchases };
}

export function QuoteFulfillmentSection({
  quote,
  kits = [],
  canWrite,
  onChanged,
}: {
  quote: Quote;
  /** Kits del catálogo: una partida de kit se pide a almacén por sus componentes. */
  kits?: SupplyKit[];
  canWrite: boolean;
  /** Se llama tras crear o cancelar para refrescar la bitácora de la cotización. */
  onChanged?: () => void;
}) {
  const { session } = useSessionAccess();
  const [reloadKey, setReloadKey] = useState(0);
  const [state, setState] = useState<LoadedState | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const key = `${quote.id}:${reloadKey}`;
  useEffect(() => {
    let active = true;
    loadQuoteFulfillment(quote.id)
      .then((result) => {
        if (active) setState({ key, quoteId: quote.id, ...result, error: "" });
      })
      .catch((err) => {
        if (active)
          setState({
            key,
            quoteId: quote.id,
            requisitions: [],
            purchases: [],
            error: err instanceof Error ? err.message : "No se pudo cargar el surtimiento.",
          });
      });
    return () => {
      active = false;
    };
  }, [quote.id, key]);

  const data = state?.quoteId === quote.id ? state : null;
  const loading = state?.key !== key;
  const requisitions = useMemo(() => data?.requisitions ?? [], [data]);
  const purchases = data?.purchases ?? [];
  const kitsById = useMemo(() => new Map(kits.map((kit) => [kit.id, kit])), [kits]);

  const summary = useMemo(() => {
    const { requested, fulfilled } = requestedByKey(requisitions);
    const requestable = quote.lines.filter(
      (line) => line.productId || line.kitId || line.description.trim()
    );
    const quoted = new Map<string, number>();
    const quotedKits = new Map<string, number>();
    for (const line of requestable) {
      const kit = quoteLineKit(line, kitsById);
      if (kit) {
        quotedKits.set(kit.id, (quotedKits.get(kit.id) ?? 0) + line.quantity);
        continue;
      }
      const key = matchKey(line.productId, line.description || line.productName);
      quoted.set(key, (quoted.get(key) ?? 0) + line.quantity);
    }
    let quotedTotal = 0;
    let requestedTotal = 0;
    let fulfilledTotal = 0;
    for (const [key, qty] of quoted) {
      quotedTotal += qty;
      requestedTotal += Math.min(qty, requested.get(key) ?? 0);
      fulfilledTotal += Math.min(qty, fulfilled.get(key) ?? 0);
    }
    // Un kit cuenta como una unidad cotizada, aunque almacén surta varios componentes.
    for (const [kitId, qty] of quotedKits) {
      const progress = kitFulfillmentProgress(requisitions, kitId);
      quotedTotal += qty;
      requestedTotal += Math.min(qty, progress.requested);
      fulfilledTotal += Math.min(qty, progress.fulfilled);
    }
    return {
      quotedTotal,
      requestedTotal,
      fulfilledTotal,
      pendingToRequest: Math.max(0, quotedTotal - requestedTotal),
      percent: quotedTotal > 0 ? Math.round((fulfilledTotal / quotedTotal) * 100) : 0,
      requestableLines: requestable.length,
    };
  }, [quote.lines, requisitions, kitsById]);

  const closed = CLOSED_QUOTE_STATUSES.includes(quote.status);
  const canRequest = canWrite && !closed && summary.requestableLines > 0;

  function reload(text = "") {
    setMessage(text);
    setReloadKey((value) => value + 1);
  }

  async function onPdf(requisition: ServiceOrderRequisition) {
    setError("");
    try {
      const { downloadRequisitionPdf } = await import("@/lib/service-orders/requisition-pdf");
      await downloadRequisitionPdf(requisition, {
        printedBy: session ? { username: session.username, fullName: session.fullName } : undefined,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo generar el PDF.");
    }
  }

  async function onCancel(requisition: ServiceOrderRequisition) {
    if (!window.confirm(`¿Cancelar la solicitud de surtimiento ${requisition.folio}?`)) return;
    setBusyId(requisition.id);
    setError("");
    try {
      await cancelServiceOrderRequisition(requisition.id, session?.username ?? "");
      reload(`Solicitud ${requisition.folio} cancelada.`);
      onChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo cancelar.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-3 rounded-xl border border-border p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h4 className="flex items-center gap-2 font-semibold">
            <Truck className="size-4 text-[#3B46A5]" /> Surtimiento
          </h4>
          <p className="text-xs text-muted-foreground">
            Material pedido a almacén para entregar esta venta.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Actualizar surtimiento"
            onClick={() => reload()}
            disabled={loading}
          >
            <RefreshCw className={cn("size-4", loading && "animate-spin")} />
          </Button>
          {canRequest ? (
            <Button
              type="button"
              className={primaryButtonClass}
              disabled={loading}
              onClick={() => {
                setError("");
                setMessage("");
                setDialogOpen(true);
              }}
            >
              <PackageCheck className="size-4" /> Solicitar surtimiento
            </Button>
          ) : null}
        </div>
      </div>

      <Notice tone="error">{error || data?.error}</Notice>
      <Notice tone="success">{message}</Notice>

      {closed ? (
        <p className="text-xs text-muted-foreground">
          La cotización está {quoteStatusLabel(quote.status).toLowerCase()}; ya no se pueden pedir surtimientos nuevos.
        </p>
      ) : summary.requestableLines === 0 ? (
        <p className="text-xs text-muted-foreground">La cotización no tiene partidas que surtir.</p>
      ) : null}

      {summary.quotedTotal > 0 ? (
        <div className="space-y-1.5">
          <div className="flex flex-wrap justify-between gap-2 text-xs text-muted-foreground">
            <span>
              Cotizado {formatQty(summary.quotedTotal)} · Solicitado {formatQty(summary.requestedTotal)} · Surtido{" "}
              {formatQty(summary.fulfilledTotal)}
            </span>
            <span className="font-medium text-foreground">{summary.percent}% entregado</span>
          </div>
          <ProgressBar percent={summary.percent} />
          {summary.pendingToRequest > 0 && requisitions.length > 0 && !closed ? (
            <p className="text-xs text-amber-700 dark:text-amber-300">
              Faltan {formatQty(summary.pendingToRequest)} unidad(es) por pedir a almacén.
            </p>
          ) : null}
        </div>
      ) : null}

      {loading && !data ? (
        <p className="text-sm text-muted-foreground">Cargando surtimiento…</p>
      ) : requisitions.length === 0 ? (
        <p className="text-sm text-muted-foreground">Aún no hay solicitudes de surtimiento.</p>
      ) : (
        <ul className="space-y-2">
          {requisitions.map((req) => (
            <RequisitionCard
              key={req.id}
              requisition={req}
              purchases={purchases.filter((purchase) => purchase.requisitionId === req.id)}
              canCancel={canWrite && req.status === "solicitada"}
              busy={busyId === req.id}
              onPdf={() => void onPdf(req)}
              onCancel={() => void onCancel(req)}
            />
          ))}
        </ul>
      )}

      {dialogOpen ? (
        <QuoteFulfillmentDialog
          quote={quote}
          kitsById={kitsById}
          requisitions={requisitions}
          requester={session ? { username: session.username, fullName: session.fullName } : null}
          onClose={() => setDialogOpen(false)}
          onCreated={({ requisition, purchase, purchaseError }) => {
            setDialogOpen(false);
            reload(
              `Solicitud ${requisition.folio} enviada a almacén${
                purchase ? ` y solicitud de compra ${purchase.folio} enviada a compras` : ""
              }. Aquí verás su avance.`
            );
            if (purchaseError) {
              setError(
                `La solicitud de surtimiento se creó, pero la compra no: ${purchaseError} Almacén puede pedirla desde su bandeja.`
              );
            }
            onChanged?.();
          }}
        />
      ) : null}
    </div>
  );
}

function ProgressBar({ percent }: { percent: number }) {
  return (
    <div className="h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
      <div
        className={cn(
          "h-full rounded-full transition-all",
          percent >= 100 ? "bg-emerald-500" : "bg-[linear-gradient(90deg,#00BFFF,#3B46A5)]"
        )}
        style={{ width: `${Math.min(100, percent)}%` }}
      />
    </div>
  );
}

function RequisitionCard({
  requisition,
  purchases,
  canCancel,
  busy,
  onPdf,
  onCancel,
}: {
  requisition: ServiceOrderRequisition;
  purchases: PurchaseRequest[];
  canCancel: boolean;
  busy: boolean;
  onPdf: () => void;
  onCancel: () => void;
}) {
  const progress = requisitionProgress(requisition);
  return (
    <li className="space-y-2 rounded-xl border border-border bg-background p-3 text-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold">{requisition.folio}</span>
            <span
              className={cn(
                "inline-flex rounded-full px-2 py-0.5 text-xs font-medium",
                requisitionStatusTone(requisition.status)
              )}
            >
              {requisitionStatusLabel(requisition.status)}
            </span>
            {requisition.priority === "urgente" ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-destructive/10 px-2 py-0.5 text-xs font-medium text-destructive">
                <AlertTriangle className="size-3" /> Urgente
              </span>
            ) : null}
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Pidió {requisition.requestedBy || "—"} ·{" "}
            {requisition.requestedAt ? new Date(requisition.requestedAt).toLocaleString("es-MX") : "—"}
            {requisition.fulfilledBy ? ` · Surtió ${requisition.fulfilledBy}` : ""}
          </p>
          {requisition.neededBy ? (
            <p className="flex items-center gap-1 text-xs text-muted-foreground">
              <CalendarClock className="size-3" /> Requerido para {formatDate(requisition.neededBy)}
            </p>
          ) : null}
        </div>
        <div className="flex gap-1">
          <Button type="button" variant="outline" size="sm" onClick={onPdf}>
            <FileDown className="size-3.5" /> PDF
          </Button>
          {canCancel ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="text-destructive"
              disabled={busy}
              onClick={onCancel}
            >
              <XCircle className="size-3.5" /> <Ui>Cancelar</Ui></Button>
          ) : null}
        </div>
      </div>

      {requisition.status !== "cancelada" ? (
        <div className="space-y-1">
          <div className="flex justify-between text-xs text-muted-foreground">
            <span>
              {formatQty(progress.fulfilled)} de {formatQty(progress.requested)} surtido
            </span>
            <span>{progress.percent}%</span>
          </div>
          <ProgressBar percent={progress.percent} />
        </div>
      ) : null}

      <ul className="divide-y divide-border rounded-lg border border-border">
        {requisition.lines.map((line) => {
          const pending = requisitionLinePending(line);
          return (
            <li key={line.id} className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 text-xs">
              <span className="min-w-0 flex-1">
                <span className="font-medium">{line.description}</span>
                {line.partNumber.trim() ? (
                  <span className="font-mono text-muted-foreground"> · N.º {line.partNumber.trim()}</span>
                ) : null}
                {line.productId ? (
                  <span className="text-muted-foreground"> · {catalogModelLabel(line.productModel)}</span>
                ) : null}
                {line.productSku ? <span className="text-muted-foreground"> · {line.productSku}</span> : null}
                {line.kitCode ? (
                  <span className="ml-1.5">
                    <KitTag code={line.kitCode} />
                  </span>
                ) : null}
                {!line.productId ? (
                  <span className="ml-1.5">
                    <OffCatalogTag />
                  </span>
                ) : null}
              </span>
              <span className="tabular-nums text-muted-foreground">
                Pedido {formatQty(line.quantityRequested)} {line.unit} · Surtido{" "}
                <span className={line.quantityFulfilled > 0 ? "text-emerald-700 dark:text-emerald-300" : ""}>
                  {formatQty(line.quantityFulfilled)}
                </span>{" "}
                · Pend.{" "}
                <span className={pending > 0 ? "font-medium text-amber-700 dark:text-amber-300" : ""}>
                  {formatQty(pending)}
                </span>
              </span>
              <span className="w-full text-[11px] text-muted-foreground sm:w-auto">
                {requisitionLineStatusLabel(line.lineStatus)}
              </span>
            </li>
          );
        })}
      </ul>

      {purchases.length ? (
        <div className="space-y-1 rounded-lg border border-violet-500/30 bg-violet-500/5 p-2 text-xs">
          <p className="flex items-center gap-1 font-semibold text-violet-700 dark:text-violet-300">
            <ShoppingCart className="size-3" /> Compras ligadas
          </p>
          {purchases.map((purchase) => (
            <div key={purchase.id} className="flex flex-wrap items-center gap-2">
              <span className="font-medium">{purchase.folio}</span>
              <PurchaseStatusBadge status={purchase.status} />
              {purchase.purchaseOrderNumber ? (
                <span className="text-muted-foreground">OC {purchase.purchaseOrderNumber}</span>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}

      {requisition.deliveryAddress ? (
        <p className="text-xs text-muted-foreground">Entrega en: {requisition.deliveryAddress}</p>
      ) : null}
      {requisition.notes ? <p className="text-xs text-muted-foreground">Notas: {requisition.notes}</p> : null}
      {requisition.warehouseNotes ? (
        <p className="text-xs text-muted-foreground">Almacén: {requisition.warehouseNotes}</p>
      ) : null}
    </li>
  );
}

type CreatedResult = { requisition: ServiceOrderRequisition; purchase: PurchaseRequest | null; purchaseError: string };

/** Lo que almacén no podrá surtir: partidas fuera de catálogo completas y lo que exceda la existencia. */
function purchaseQuantity(line: DraftLine, stock: Map<string, number> | null) {
  const qty = Number(line.quantity) || 0;
  if (!line.productId) return qty;
  const available = stock?.get(line.productId);
  return available === undefined ? 0 : Math.max(0, qty - Math.max(0, available));
}

/** Empareja el renglón pedido con la línea que quedó en la solicitud. */
function requisitionLineKey(quoteLineId: string | null, productId: string | null) {
  return `${quoteLineId ?? ""}|${productId ?? ""}`;
}

function QuoteFulfillmentDialog({
  quote,
  kitsById,
  requisitions,
  requester,
  onClose,
  onCreated,
}: {
  quote: Quote;
  kitsById: Map<string, SupplyKit>;
  requisitions: ServiceOrderRequisition[];
  requester: { username: string; fullName: string | null } | null;
  onClose: () => void;
  onCreated: (result: CreatedResult) => void;
}) {
  const [entries, setEntries] = useState<DraftEntry[]>(() => buildDraft(quote, requisitions, kitsById));
  /** Kit de cada partida, ya con los componentes de esta cotización. */
  const kitByLine = useMemo(() => {
    const map = new Map<string, SupplyKit>();
    for (const line of quote.lines) {
      const kit = quoteLineKit(line, kitsById);
      if (kit) map.set(line.id, kit);
    }
    return map;
  }, [quote.lines, kitsById]);
  const [stock, setStock] = useState<Map<string, number> | null>(null);
  const [priority, setPriority] = useState<RequisitionPriority>("normal");
  const [neededBy, setNeededBy] = useState("");
  const [deliveryAddress, setDeliveryAddress] = useState(() =>
    [quote.city, quote.state].filter(Boolean).join(", ")
  );
  const [notes, setNotes] = useState("");
  const [sendToPurchasing, setSendToPurchasing] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const ids = [
      ...new Set(
        quote.lines.flatMap((line) => {
          const kit = quoteLineKit(line, kitsById);
          if (kit) return kit.lines.map((component) => component.productId);
          return line.productId ? [line.productId] : [];
        })
      ),
    ];
    Promise.all(ids.map(async (id) => [id, await getProductAvailableQty(id).catch(() => 0)] as const)).then(
      (rows) => {
        if (active) setStock(new Map(rows));
      }
    );
    return () => {
      active = false;
    };
  }, [quote.lines, kitsById]);

  const selected = entries.flatMap((entry) => {
    const kit = entry.kit;
    if (kit && !(kit.include && Number(kit.count) > 0)) return [];
    return entry.lines
      .filter((line) => line.include && Number(line.quantity) > 0)
      .map((line) => ({ line, kit }));
  });
  const units = selected.reduce((sum, { line }) => sum + Number(line.quantity), 0);
  const toPurchase = selected
    .map(({ line }) => ({ line, quantity: purchaseQuantity(line, stock) }))
    .filter((item) => item.quantity > 0);
  const offCatalogCount = selected.filter(({ line }) => !line.productId).length;
  const altIssues = entries
    .filter((entry) => entry.kit?.include)
    .flatMap((entry) => kitAltIssues(entry).map((issue) => ({ ...issue, code: entry.kit?.code ?? "" })));

  function updateLine(key: string, patch: Partial<DraftLine>) {
    setEntries((current) =>
      current.map((entry) =>
        entry.lines.some((line) => line.key === key)
          ? { ...entry, lines: entry.lines.map((line) => (line.key === key ? { ...line, ...patch } : line)) }
          : entry
      )
    );
  }

  function updateKit(quoteLineId: string, patch: Partial<DraftKit>) {
    setEntries((current) =>
      current.map((entry) => {
        if (entry.quoteLineId !== quoteLineId || !entry.kit) return entry;
        const kit = { ...entry.kit, ...patch };
        const source = kitByLine.get(quoteLineId);
        // Cambiar los kits a pedir vuelve a calcular lo que lleva cada componente.
        const lines =
          patch.count !== undefined && source
            ? kitDraftLines(quoteLineId, source, Number(kit.count) || 0)
            : entry.lines;
        return { ...entry, kit, lines };
      })
    );
  }

  async function onSubmit() {
    if (!selected.length) {
      setError("Selecciona al menos una partida con cantidad mayor a 0.");
      return;
    }
    if (altIssues.length) {
      const issue = altIssues[0];
      setError(
        `Kit ${issue.code}: reparte las alternativas de ${issue.label.toLocaleLowerCase("es")} para que cubran los kits pedidos.`
      );
      return;
    }
    if (!requester?.username) {
      setError("Tu sesión expiró. Vuelve a iniciar sesión.");
      return;
    }
    setSaving(true);
    setError("");
    let requisition: ServiceOrderRequisition;
    try {
      requisition = await createQuoteRequisition({
        quoteId: quote.id,
        requestedBy: requester.username,
        priority,
        neededBy,
        deliveryAddress,
        notes,
        lines: selected.map(({ line, kit }) => ({
          quoteLineId: line.quoteLineId,
          productId: line.productId,
          description: line.description,
          quantity: Number(line.quantity),
          unit: line.unit,
          ...(kit
            ? {
                kitId: kit.id,
                kitCode: kit.code,
                kitQuantity: Number(kit.count),
                notes: [`Kit ${kit.code}`, line.note].filter(Boolean).join(" · "),
              }
            : {}),
        })),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo enviar la solicitud.");
      setSaving(false);
      return;
    }

    let purchase: PurchaseRequest | null = null;
    let purchaseError = "";
    if (sendToPurchasing && toPurchase.length) {
      const byQuoteLine = new Map(
        requisition.lines.map((line) => [requisitionLineKey(line.quoteLineId, line.productId), line])
      );
      try {
        purchase = await createPurchaseRequest({
          requisitionId: requisition.id,
          priority,
          neededBy,
          justification: `Material para surtir la venta ${quote.folio}${quote.clientName ? ` (${quote.clientName})` : ""}: partidas fuera de catálogo o sin existencia suficiente.`,
          notes,
          requester,
          lines: toPurchase.map(({ line, quantity }) => ({
            requisitionLineId:
              byQuoteLine.get(requisitionLineKey(line.quoteLineId, line.productId))?.id ?? null,
            productId: line.productId,
            productSku: line.sku,
            productName: line.productId ? line.description : "",
            description: line.description,
            unit: line.unit,
            quantity,
            stockAtRequest: line.productId ? Math.max(0, stock?.get(line.productId) ?? 0) : 0,
          })),
        });
      } catch (err) {
        purchaseError = err instanceof Error ? err.message : "No se pudo crear la solicitud de compra.";
      }
    }
    setSaving(false);
    onCreated({ requisition, purchase, purchaseError });
  }

  return (
    <ModalShell
      title="Solicitar surtimiento a almacén"
      description={`${quote.folio} · ${quote.clientName || "Sin cliente"}`}
      className="max-w-4xl"
      headerAction={
        <Button type="button" variant="ghost" size="icon" onClick={onClose} aria-label="Cerrar">
          <X className="size-4" />
        </Button>
      }
    >
      <div className="space-y-4">
        <Notice tone="error">{error}</Notice>

        <p className="rounded-lg border border-border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
          Almacén recibirá la solicitud en su bandeja de surtimiento. La cantidad sugerida es lo cotizado menos lo que
          ya se pidió en solicitudes anteriores. Las partidas fuera de catálogo también se piden: se compran y almacén
          las entrega directo, sin pasar por inventario.
          {entries.some((entry) => entry.kit)
            ? " Los kits se piden por sus componentes: indica cuántos kits quieres y, donde hay alternativas, reparte cuántas piezas van de cada una."
            : ""}
        </p>

        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="min-w-full text-sm">
            <thead className="bg-muted/40 text-left text-xs text-muted-foreground">
              <tr>
                <th className="w-10 px-3 py-2" />
                <th className="px-3 py-2">Partida</th>
                <th className="px-3 py-2 text-center">Cotizado</th>
                <th className="px-3 py-2 text-center">Por pedir</th>
                <Th className="px-3 py-2 text-center">Disponible</Th>
                <th className="px-3 py-2">Solicitar</th>
              </tr>
            </thead>
            <tbody>
              {entries.flatMap((entry) => {
                const kit = entry.kit;
                const kitOn = !kit || kit.include;
                const kitCount = kit ? Number(kit.count) || 0 : 0;
                const source = kit ? kitByLine.get(entry.quoteLineId) : undefined;
                const buildable = source && stock ? kitBuildableQty(source, stock) : undefined;
                const issues = kit && kit.include ? kitAltIssues(entry) : [];
                const rows = entry.lines.map((line) => {
                  const qty = Number(line.quantity) || 0;
                  const active = kit ? kitOn : line.include;
                  const available = line.productId ? stock?.get(line.productId) : undefined;
                  const overQuote = !kit && active && qty > line.remaining + 0.0001;
                  const overStock = active && available !== undefined && qty > available;
                  const offPlan =
                    Boolean(kit) && active && !line.altGroup && Math.abs(qty - line.quoted) > 0.0001;
                  return (
                    <tr
                      key={line.key}
                      className={cn(
                        "border-t border-border align-top",
                        kit && "border-dashed bg-muted/20",
                        !active && "opacity-60"
                      )}
                    >
                      <td className="px-3 py-2">
                        {kit ? null : (
                          <input
                            type="checkbox"
                            className="mt-2 size-4 accent-[#3B46A5]"
                            checked={line.include}
                            onChange={(e) => updateLine(line.key, { include: e.target.checked })}
                            aria-label={`Incluir ${line.description}`}
                          />
                        )}
                      </td>
                      <td className={cn("min-w-56 px-3 py-2", kit && "pl-6")}>
                        <p className={kit ? "text-sm" : "font-medium"}>{line.description}</p>
                        {line.partNumber.trim() ? (
                          <p className="font-mono text-xs text-muted-foreground">N.º de parte {line.partNumber.trim()}</p>
                        ) : null}
                        {line.productId ? (
                          <p className="text-xs text-muted-foreground">
                            {line.sku || "Sin SKU"} · {catalogModelLabel(line.model)}
                          </p>
                        ) : (
                          <OffCatalogTag />
                        )}
                        {kit ? (
                          <p className="text-xs text-muted-foreground">
                            {line.note ? `${line.note} · ` : ""}
                            {formatQty(line.perKit)} {line.unit} por kit
                            {line.altLabel ? (
                              <span className="text-amber-700 dark:text-amber-300">
                                {" "}
                                · alternativa de {line.altLabel.toLocaleLowerCase("es")}
                              </span>
                            ) : null}
                          </p>
                        ) : null}
                      </td>
                      <td className="px-3 py-2 text-center tabular-nums">
                        {kit ? (
                          <span className="text-muted-foreground">
                            {line.altGroup ? "—" : `${formatQty(line.quoted)} ${line.unit}`}
                          </span>
                        ) : (
                          `${formatQty(line.quoted)} ${line.unit}`
                        )}
                      </td>
                      <td className="px-3 py-2 text-center tabular-nums">
                        {kit ? (
                          <span className="text-muted-foreground">—</span>
                        ) : line.remaining > 0 ? (
                          formatQty(line.remaining)
                        ) : (
                          <span className="text-emerald-700 dark:text-emerald-300">Ya pedido</span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-center tabular-nums">
                        {!line.productId ? (
                          <span className="text-muted-foreground">Por comprar</span>
                        ) : available === undefined ? (
                          "…"
                        ) : (
                          formatQty(available)
                        )}
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          className={cn(fieldClass, "h-9 w-24")}
                          value={line.quantity}
                          disabled={!active}
                          aria-label={`Cantidad de ${line.description}`}
                          onChange={(e) => updateLine(line.key, { quantity: e.target.value })}
                        />
                        {overQuote ? (
                          <p className="mt-1 text-[11px] text-amber-700 dark:text-amber-300">Excede lo cotizado</p>
                        ) : null}
                        {offPlan ? (
                          <p className="mt-1 text-[11px] text-amber-700 dark:text-amber-300">
                            {formatQty(kitCount)} kit(s) llevan {formatQty(line.quoted)}
                          </p>
                        ) : null}
                        {overStock ? (
                          <p className="mt-1 text-[11px] text-rose-700 dark:text-rose-300">Sin existencia suficiente</p>
                        ) : null}
                      </td>
                    </tr>
                  );
                });
                if (!kit) return rows;
                return [
                  <tr
                    key={`kit-${entry.quoteLineId}`}
                    className={cn("border-t border-border align-top", !kit.include && "opacity-60")}
                  >
                    <td className="px-3 py-2">
                      <input
                        type="checkbox"
                        className="mt-2 size-4 accent-[#3B46A5]"
                        checked={kit.include}
                        onChange={(e) => updateKit(entry.quoteLineId, { include: e.target.checked })}
                        aria-label={`Incluir kit ${kit.code}`}
                      />
                    </td>
                    <td className="min-w-56 px-3 py-2">
                      <p className="font-medium">{kit.name}</p>
                      <p className="mt-0.5">
                        <KitTag code={kit.code} />
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        Almacén surte y descuenta cada componente.
                      </p>
                      {kit.custom ? (
                        <p className="mt-0.5 text-xs text-amber-700 dark:text-amber-300">
                          Componentes modificados para esta cotización.
                        </p>
                      ) : null}
                    </td>
                    <td className="px-3 py-2 text-center tabular-nums">{formatQty(kit.quoted)} kit</td>
                    <td className="px-3 py-2 text-center tabular-nums">
                      {kit.remaining > 0 ? (
                        formatQty(kit.remaining)
                      ) : (
                        <span className="text-emerald-700 dark:text-emerald-300">Ya pedido</span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-center tabular-nums">
                      {buildable === undefined ? "…" : `${formatQty(buildable)} armables`}
                    </td>
                    <td className="px-3 py-2">
                      <input
                        type="number"
                        min={0}
                        step="1"
                        className={cn(fieldClass, "h-9 w-24")}
                        value={kit.count}
                        disabled={!kit.include}
                        aria-label={`Kits ${kit.code} a solicitar`}
                        onChange={(e) => updateKit(entry.quoteLineId, { count: e.target.value })}
                      />
                      {kit.include && kitCount > kit.remaining + 0.0001 ? (
                        <p className="mt-1 text-[11px] text-amber-700 dark:text-amber-300">Excede lo cotizado</p>
                      ) : null}
                      {issues.map((issue) => (
                        <p key={issue.label} className="mt-1 max-w-40 text-[11px] text-amber-700 dark:text-amber-300">
                          {issue.label}: las alternativas cubren {formatQty(Number(issue.covered.toFixed(2)))} de{" "}
                          {formatQty(kitCount)} kit(s)
                        </p>
                      ))}
                    </td>
                  </tr>,
                  ...rows,
                ];
              })}
            </tbody>
          </table>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-sm">
            <span className="mb-1 block text-muted-foreground">Prioridad</span>
            <select
              className={fieldClass}
              value={priority}
              onChange={(e) => setPriority(e.target.value as RequisitionPriority)}
            >
              <option value="normal">Normal</option>
              <option value="urgente">Urgente</option>
            </select>
          </label>
          <label className="block text-sm">
            <span className="mb-1 block text-muted-foreground">Se necesita para (opcional)</span>
            <input type="date" className={fieldClass} value={neededBy} onChange={(e) => setNeededBy(e.target.value)} />
          </label>
        </div>
        <label className="block text-sm">
          <span className="mb-1 block text-muted-foreground">Lugar de entrega</span>
          <input
            className={fieldClass}
            value={deliveryAddress}
            onChange={(e) => setDeliveryAddress(e.target.value)}
            placeholder="Hospital, dirección o “recoge en almacén”"
          />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block text-muted-foreground">Notas para almacén</span>
          <textarea className={textareaClass} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </label>

        {toPurchase.length ? (
          <div className="space-y-2 rounded-xl border border-violet-500/30 bg-violet-500/5 p-3 text-sm">
            <label className="flex items-start gap-2">
              <input
                type="checkbox"
                className="mt-0.5 size-4 accent-[#3B46A5]"
                checked={sendToPurchasing}
                onChange={(e) => setSendToPurchasing(e.target.checked)}
              />
              <span>
                <span className="flex items-center gap-1 font-medium text-violet-700 dark:text-violet-300">
                  <ShoppingCart className="size-3.5" /> Enviar también a compras para generar la orden de compra
                </span>
                <span className="block text-xs text-muted-foreground">
                  {offCatalogCount ? `${offCatalogCount} partida(s) fuera de catálogo` : ""}
                  {offCatalogCount && toPurchase.length > offCatalogCount ? " y " : ""}
                  {toPurchase.length > offCatalogCount
                    ? `${toPurchase.length - offCatalogCount} sin existencia suficiente`
                    : ""}
                  . Se crea una solicitud de compra ligada a este surtimiento; compras la convierte en orden de compra.
                </span>
              </span>
            </label>
            {sendToPurchasing ? (
              <ul className="ml-6 list-disc text-xs text-muted-foreground">
                {toPurchase.map(({ line, quantity }) => (
                  <li key={line.key}>
                    {formatQty(quantity)} {line.unit} · {line.description}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-3">
          <span className="mr-auto text-xs text-muted-foreground">
            {selected.length} partida(s) · {formatQty(units)} unidad(es)
          </span>
          <Button type="button" variant="outline" onClick={onClose}><Ui>Cancelar</Ui></Button>
          <Button
            type="button"
            className={primaryButtonClass}
            disabled={saving || !selected.length}
            onClick={() => void onSubmit()}
          >
            <PackageCheck className="size-4" />
            {saving ? "Enviando…" : sendToPurchasing && toPurchase.length ? "Enviar a almacén y compras" : "Enviar a almacén"}
          </Button>
        </div>
      </div>
    </ModalShell>
  );
}
