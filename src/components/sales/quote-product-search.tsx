"use client";
import { Ui } from "@/components/ui/ui-text";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Boxes, Search, X } from "lucide-react";
import { ScanCameraButton } from "@/components/scan/scan-camera-button";
import { ServiceStockBadge } from "@/components/service-orders/service-catalog-picker";
import { catalogModelLabel } from "@/lib/inventory/product-label";
import { INVENTORY_CATEGORIES, type InventoryItem } from "@/lib/inventory/types";
import {
  kitBuildableQty,
  kitWithComponents,
  type QuoteKitComponent,
  type SupplyKit,
} from "@/lib/kits/types";
import type { ScanMatch, ScanResult } from "@/lib/scan/lookup";
import { useScanResolved } from "@/lib/scan/use-scan-resolved";
import { matchesSearch } from "@/lib/search";
import { cn } from "@/lib/utils";

/** Kits que se listan por búsqueda; el resto se avisa para que se afine con la talla o la clave. */
const KIT_RESULTS = 6;

function formatQty(value: number) {
  return Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/\.?0+$/, "");
}

function categoryLabel(category: string) {
  return INVENTORY_CATEGORIES.find((item) => item.id === category)?.label ?? category;
}

function withQty(item: InventoryItem, qty: number): InventoryItem {
  return item.quantity === qty ? item : { ...item, quantity: qty };
}

function KitTag() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-[#3B46A5]/10 px-2 py-0.5 text-[11px] font-medium text-[#3B46A5] dark:bg-[#00BFFF]/15 dark:text-[#7fdcff]">
      <Boxes className="size-3" /> Kit
    </span>
  );
}

function KitBuildableBadge({ buildable }: { buildable: number }) {
  return (
    <span
      className={cn(
        "inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium tabular-nums",
        buildable > 0
          ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
          : "bg-destructive/10 text-destructive"
      )}
    >
      {buildable > 0 ? `${formatQty(buildable)} kit(s) armables` : "Sin existencia para armar"}
    </span>
  );
}

export function QuoteProductSearch({
  items,
  kits = [],
  availableById,
  selectedId,
  selectedKitId = null,
  kitComponents = null,
  kitDetail,
  disabled,
  onSelect,
  onSelectKit,
}: {
  items: InventoryItem[];
  /** Kits que se cotizan como un solo producto con su clave. */
  kits?: SupplyKit[];
  availableById: Map<string, number>;
  selectedId: string | null;
  selectedKitId?: string | null;
  /** Componentes ajustados solo para esta partida; null usa el kit registrado. */
  kitComponents?: QuoteKitComponent[] | null;
  /** Sustituye la lista de componentes del kit elegido (p. ej. por un editor). */
  kitDetail?: ReactNode;
  disabled?: boolean;
  onSelect: (item: InventoryItem | null) => void;
  onSelectKit?: (kit: SupplyKit | null) => void;
}) {
  const registeredKit = selectedKitId
    ? (kits.find((kit) => kit.id === selectedKitId) ?? null)
    : null;
  const selectedKit = registeredKit ? kitWithComponents(registeredKit, kitComponents) : null;
  const selected = selectedKitId
    ? null
    : (items.find((item) => item.id === selectedId) ?? null);
  const selectedQty = selected
    ? (availableById.get(selected.id) ?? selected.quantity)
    : 0;
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handlePointer(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", handlePointer);
    return () => document.removeEventListener("mousedown", handlePointer);
  }, []);

  const matches = useMemo(() => {
    const term = query.trim();
    if (!term) return [];
    return items
      .filter(
        (item) =>
          item.isActive &&
          matchesSearch(term, [
            item.sku,
            item.name,
            item.description,
            item.brand,
            item.model,
            item.partNumber,
            item.manufacturer,
          ])
      )
      .slice(0, 12);
  }, [items, query]);

  const kitSearch = useMemo(() => {
    const term = query.trim();
    if (!term || !onSelectKit) return { shown: [] as SupplyKit[], hidden: 0, first: false };
    const found = kits.filter(
      (kit) =>
        kit.isActive &&
        kit.lines.length > 0 &&
        matchesSearch(term, [kit.code, kit.name, kit.description, kit.brand])
    );
    // Hay un kit por cada combinación de tallas, así que casi cualquier búsqueda de producto
    // («mascarilla», «tubo»…) coincide con decenas de kits. Solo van antes que los productos
    // cuando se busca un kit: con la palabra «kit» o con su clave.
    const first =
      /(^|\s)kits?(\s|$)/i.test(term) || found.some((kit) => matchesSearch(term, [kit.code]));
    return {
      shown: found.slice(0, KIT_RESULTS),
      hidden: Math.max(0, found.length - KIT_RESULTS),
      first,
    };
  }, [kits, query, onSelectKit]);
  const kitMatches = kitSearch.shown;
  const kitsFirst = kitSearch.first || matches.length === 0;

  function pick(item: InventoryItem) {
    onSelect(item);
    setQuery("");
    setOpen(false);
  }

  function pickKit(kit: SupplyKit) {
    onSelectKit?.(kit);
    setQuery("");
    setOpen(false);
  }

  function clear() {
    if (selectedKitId) onSelectKit?.(null);
    else onSelect(null);
    setQuery("");
    setOpen(false);
  }

  const onScan = useCallback(
    ({ match }: { match: ScanMatch | null; result: ScanResult }) => {
      if (disabled || selectedId || selectedKitId || !match) return;
      const local = items.find((item) => item.id === match.item.id) ?? match.item;
      if (!local.isActive) return;
      onSelect(local);
      setQuery("");
      setOpen(false);
    },
    [disabled, selectedId, selectedKitId, items, onSelect]
  );
  useScanResolved(onScan, { enabled: !disabled && !selectedId && !selectedKitId });

  const kitRows = (
    <>
      {kitMatches.map((kit) => (
        <li key={`kit-${kit.id}`}>
          <button
            type="button"
            onClick={() => pickKit(kit)}
            className="flex w-full flex-col items-start gap-1 px-3 py-2 text-left hover:bg-muted"
          >
            <span className="text-sm font-medium break-words">{kit.name}</span>
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted-foreground">
              <KitTag />
              <span className="font-mono text-foreground">{kit.code}</span>
              {kit.brand ? <span>{kit.brand}</span> : null}
              <span>{kit.lines.length} componente(s)</span>
              <KitBuildableBadge buildable={kitBuildableQty(kit, availableById)} />
            </span>
          </button>
        </li>
      ))}
      {kitSearch.hidden > 0 ? (
        <li className="px-3 py-2 text-[11px] text-muted-foreground">
          {kitSearch.hidden} kit(s) más. Escribe la talla o la clave para afinar, p. ej. «kit
          pediátrico tubo 4.5 cánula 70».
        </li>
      ) : null}
    </>
  );

  return (
    <div ref={rootRef} className="space-y-1.5">
      <span className="text-xs text-muted-foreground"><Ui>Producto</Ui></span>
      {selectedKitId ? (
        <div className="rounded-lg border border-[#3B46A5]/30 bg-[#3B46A5]/5 px-3 py-2">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">
                {selectedKit?.name ?? "Kit que ya no existe en el catálogo"}
              </p>
              <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted-foreground">
                <KitTag />
                {selectedKit ? (
                  <>
                    <span className="font-mono text-foreground">{selectedKit.code}</span>
                    {selectedKit.brand ? <span>{selectedKit.brand}</span> : null}
                    <span>{selectedKit.lines.length} componente(s)</span>
                  </>
                ) : null}
              </p>
            </div>
            <button
              type="button"
              disabled={disabled}
              onClick={clear}
              className="inline-flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
              aria-label="Quitar kit de la partida"
            >
              <X className="size-3.5" />
            </button>
          </div>
          {selectedKit ? (
            <>
              {kitDetail ?? (
              <ul className="mt-2 space-y-0.5 text-[11px] text-muted-foreground">
                {selectedKit.lines.map((line) => (
                  <li key={line.id} className="flex flex-wrap gap-x-1.5">
                    <span className="tabular-nums text-foreground">{formatQty(line.quantity)}×</span>
                    <span className="font-mono">{line.productSku}</span>
                    <span className="min-w-0 truncate">{line.notes || line.productName}</span>
                    {line.altGroup ? (
                      <span className="text-amber-700 dark:text-amber-300">
                        · alternativa de {line.altGroup.toLocaleLowerCase("es")}
                      </span>
                    ) : null}
                  </li>
                ))}
              </ul>
              )}
              <div className="mt-2">
                <KitBuildableBadge buildable={kitBuildableQty(selectedKit, availableById)} />
              </div>
            </>
          ) : null}
        </div>
      ) : selected ? (
        <div className="rounded-lg border border-input bg-background px-3 py-2">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{selected.name}</p>
              <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted-foreground">
                <span className="font-mono text-foreground">{selected.sku}</span>
                <span>{categoryLabel(selected.category)}</span>
                {selected.brand ? <span>{selected.brand}</span> : null}
                <span>{catalogModelLabel(selected.model)}</span>
                {selected.partNumber ? <span>Ref. {selected.partNumber}</span> : null}
              </p>
            </div>
            <button
              type="button"
              disabled={disabled}
              onClick={clear}
              className="inline-flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
              aria-label="Quitar producto del catálogo"
            >
              <X className="size-3.5" />
            </button>
          </div>
          <div className="mt-2">
            <ServiceStockBadge item={withQty(selected, selectedQty)} />
          </div>
        </div>
      ) : (
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={query}
            disabled={disabled}
            onChange={(event) => {
              setQuery(event.target.value);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && (kitMatches[0] || matches[0])) {
                event.preventDefault();
                // Enter elige el primer resultado tal como se muestra en la lista.
                if (kitMatches[0] && (kitsFirst || !matches[0])) pickKit(kitMatches[0]);
                else pick(matches[0]);
              }
              if (event.key === "Escape") setOpen(false);
            }}
            placeholder="SKU, nombre, marca, n.º de parte o clave de kit"
            data-scan-search="true"
            aria-label="Buscar producto del catálogo"
            className="h-10 w-full rounded-lg border border-input bg-background pr-11 pl-9 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
          />
          <ScanCameraButton disabled={disabled} />
          {open && query.trim() ? (
            <ul className="absolute z-30 mt-1 max-h-80 w-full overflow-x-hidden overflow-y-auto rounded-xl border border-border bg-card shadow-xl ring-1 ring-black/10">
              {kitsFirst ? kitRows : null}
              {matches.length === 0 ? (
                kitMatches.length === 0 ? (
                  <li className="px-3 py-2 text-xs text-muted-foreground">
                    Sin coincidencias. Puedes dejar la partida libre y escribir la descripción.
                  </li>
                ) : null
              ) : (
                matches.map((item) => {
                  const qty = availableById.get(item.id) ?? item.quantity;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => pick(item)}
                        className="flex w-full flex-col items-start gap-1 px-3 py-2 text-left hover:bg-muted"
                      >
                        <span className="text-sm font-medium break-words">{item.name}</span>
                        <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted-foreground">
                          <span className="font-mono text-foreground">{item.sku}</span>
                          {item.brand ? <span>{item.brand}</span> : null}
                          <span>{catalogModelLabel(item.model)}</span>
                          {item.partNumber ? <span>Ref. {item.partNumber}</span> : null}
                          <ServiceStockBadge item={withQty(item, qty)} />
                        </span>
                      </button>
                    </li>
                  );
                })
              )}
              {kitsFirst ? null : kitRows}
            </ul>
          ) : null}
        </div>
      )}
      {!selected && !selectedKitId ? (
        <p className="text-[11px] text-muted-foreground">
          Escribe para buscar en el catálogo. Para un kit escribe «kit» y su talla, o su clave. Si no está, deja este campo vacío y llena la descripción.
        </p>
      ) : null}
    </div>
  );
}

export function QuoteKitStockHint({
  kit,
  availableById,
  requested,
}: {
  kit: SupplyKit | null;
  availableById: Map<string, number>;
  requested: number;
}) {
  if (!kit) return null;
  const buildable = kitBuildableQty(kit, availableById);
  const short = requested > 0 && buildable < requested;
  return (
    <p
      className={cn(
        "text-[11px] tabular-nums",
        short ? "font-medium text-destructive" : "text-muted-foreground"
      )}
    >
      {formatQty(buildable)} kit(s) armables
      {short ? ` · cotizas ${formatQty(requested)}, no alcanza` : ""}
    </p>
  );
}

export function QuoteLineStockHint({
  item,
  available,
  requested,
}: {
  item: InventoryItem | null;
  available: number;
  requested: number;
}) {
  if (!item) return null;
  const short = requested > 0 && available < requested;
  return (
    <p
      className={cn(
        "text-[11px] tabular-nums",
        short ? "font-medium text-destructive" : "text-muted-foreground"
      )}
    >
      {formatQty(available)} {item.unit} en existencia
      {short ? ` · cotizas ${formatQty(requested)}, no alcanza` : ""}
    </p>
  );
}
