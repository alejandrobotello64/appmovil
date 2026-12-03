"use client";

import { useMemo, useState } from "react";
import { Pencil, RotateCcw, Search, X } from "lucide-react";
import type { InventoryItem } from "@/lib/inventory/types";
import {
  componentsMatchKit,
  kitLineToComponent,
  type QuoteKitComponent,
  type SupplyKit,
} from "@/lib/kits/types";
import { matchesSearch } from "@/lib/search";
import { cn } from "@/lib/utils";

const smallField =
  "h-8 rounded-md border border-input bg-background px-2 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring/40";

function formatQty(value: number) {
  return Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/\.?0+$/, "");
}

/** Marca, modelo y n.º de parte del producto en el catálogo; el SKU se muestra aparte. */
function catalogReference(item: Pick<InventoryItem, "brand" | "model" | "partNumber"> | undefined, model = "") {
  const brand = (item?.brand ?? "").trim();
  const modelName = (item?.model ?? model).trim();
  const partNumber = (item?.partNumber ?? "").trim();
  return [brand, modelName ? `Modelo ${modelName}` : "", partNumber ? `Ref. ${partNumber}` : ""]
    .filter(Boolean)
    .join(" · ");
}

/** Resumen de los componentes de un kit con las referencias de cada producto. */
export function QuoteKitComponentList({
  components,
  items,
  className,
}: {
  components: QuoteKitComponent[];
  items: InventoryItem[];
  className?: string;
}) {
  const itemsById = useMemo(() => new Map(items.map((item) => [item.id, item])), [items]);
  return (
    <ul className={cn("space-y-1 text-[11px] text-muted-foreground", className)}>
      {components.map((row) => {
        const item = itemsById.get(row.productId);
        const name = item?.name || row.name;
        const reference = catalogReference(item, row.model);
        return (
          <li key={row.productId} className="flex gap-x-1.5">
            <span className="w-7 shrink-0 text-right tabular-nums text-foreground">
              {formatQty(row.quantity)}×
            </span>
            <div className="min-w-0">
              <p className="text-foreground">
                {row.notes || name}
                {row.altGroup ? (
                  <span className="text-amber-700 dark:text-amber-300">
                    {" "}
                    · alternativa de {row.altGroup.toLocaleLowerCase("es")}
                  </span>
                ) : null}
              </p>
              <p>
                {row.notes ? `${name} · ` : ""}
                {reference ? `${reference} · ` : ""}
                <span className="font-mono">{row.sku}</span>
              </p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Componentes del kit dentro de una partida de cotización. Se pueden ajustar solo para
 * esa cotización: el kit registrado en el catálogo no cambia.
 */
export function QuoteKitComponents({
  kit,
  components,
  items,
  availableById,
  disabled,
  onChange,
}: {
  /** Kit tal como está registrado. */
  kit: SupplyKit;
  /** Ajuste de esta cotización; null usa el kit registrado. */
  components: QuoteKitComponent[] | null;
  items: InventoryItem[];
  availableById: Map<string, number>;
  disabled?: boolean;
  onChange: (components: QuoteKitComponent[] | null) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [query, setQuery] = useState("");
  /** Texto a medio escribir en las cantidades, para poder borrar el campo sin perder el componente. */
  const [qtyDraft, setQtyDraft] = useState<Record<string, string>>({});

  const current = useMemo(
    () => components ?? kit.lines.map(kitLineToComponent),
    [components, kit.lines]
  );
  const custom = components !== null;
  const itemsById = useMemo(() => new Map(items.map((item) => [item.id, item])), [items]);
  const groups = [...new Set(current.map((row) => row.altGroup.trim()).filter(Boolean))];
  const listId = `kit-alt-${kit.id}`;

  const matches = useMemo(() => {
    const term = query.trim();
    if (!term) return [];
    const used = new Set(current.map((row) => row.productId));
    const wanted = term.toLocaleUpperCase("es");
    // El SKU exacto va primero: «INS-20» no debe quedar detrás de INS-200, INS-201…
    const rank = (item: InventoryItem) => (item.sku.toLocaleUpperCase("es") === wanted ? 0 : 1);
    return items
      .filter(
        (item) =>
          item.isActive &&
          !used.has(item.id) &&
          matchesSearch(term, [
            item.sku,
            item.name,
            item.description,
            item.brand,
            item.model,
            item.partNumber,
          ])
      )
      .sort((a, b) => rank(a) - rank(b))
      .slice(0, 8);
  }, [items, current, query]);

  function commit(next: QuoteKitComponent[]) {
    onChange(componentsMatchKit(kit, next) ? null : next);
  }

  function patch(productId: string, change: Partial<QuoteKitComponent>) {
    commit(current.map((row) => (row.productId === productId ? { ...row, ...change } : row)));
  }

  function changeQty(productId: string, text: string) {
    setQtyDraft((draft) => ({ ...draft, [productId]: text }));
    const quantity = Number(text);
    if (quantity > 0) patch(productId, { quantity });
  }

  function add(item: InventoryItem) {
    commit([
      ...current,
      {
        productId: item.id,
        sku: item.sku,
        name: item.name,
        model: item.model,
        unit: item.unit || "pza",
        quantity: 1,
        notes: "",
        altGroup: "",
      },
    ]);
    setQuery("");
  }

  return (
    <div className="mt-2 space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        {custom ? (
          <span className="inline-flex rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-300">
            Modificado para esta cotización
          </span>
        ) : null}
        <button
          type="button"
          disabled={disabled}
          onClick={() => {
            setEditing((value) => !value);
            setQuery("");
            setQtyDraft({});
          }}
          className="inline-flex h-7 items-center gap-1 rounded-md border border-input px-2 text-[11px] font-medium text-foreground hover:bg-muted disabled:opacity-50"
        >
          <Pencil className="size-3" />
          {editing ? "Listo" : "Modificar componentes"}
        </button>
        {custom ? (
          <button
            type="button"
            disabled={disabled}
            onClick={() => {
              onChange(null);
              setQtyDraft({});
            }}
            className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-[11px] text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50"
          >
            <RotateCcw className="size-3" />
            Volver al kit registrado
          </button>
        ) : null}
      </div>

      {editing ? (
        <div className="space-y-2">
          <p className="text-[11px] text-muted-foreground">
            Los cambios aplican solo a esta cotización. El kit {kit.code} registrado en el catálogo no se modifica.
          </p>
          <ul className="divide-y divide-border rounded-lg border border-border bg-background">
            {current.map((row) => (
              <li key={row.productId} className="flex flex-wrap items-center gap-2 px-2 py-1.5">
                <input
                  type="number"
                  min={0.01}
                  step="0.01"
                  disabled={disabled}
                  value={qtyDraft[row.productId] ?? formatQty(row.quantity)}
                  onChange={(event) => changeQty(row.productId, event.target.value)}
                  onBlur={() =>
                    setQtyDraft((draft) => {
                      const next = { ...draft };
                      delete next[row.productId];
                      return next;
                    })
                  }
                  onKeyDown={(event) => {
                    if (event.key === "Enter") event.preventDefault();
                  }}
                  aria-label={`Cantidad por kit de ${row.name}`}
                  className={cn(smallField, "w-16 tabular-nums")}
                />
                <div className="min-w-0 flex-1 basis-40">
                  <p className="truncate text-xs">
                    <span className="font-mono text-muted-foreground">{row.sku}</span> {row.name}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {[row.notes, catalogReference(itemsById.get(row.productId), row.model)]
                      .filter(Boolean)
                      .map((text) => `${text} · `)
                      .join("")}
                    {formatQty(availableById.get(row.productId) ?? 0)} {row.unit} en existencia
                  </p>
                </div>
                <input
                  disabled={disabled}
                  value={row.altGroup}
                  onChange={(event) => patch(row.productId, { altGroup: event.target.value })}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") event.preventDefault();
                  }}
                  list={listId}
                  placeholder="Sin alternativas"
                  aria-label={`Grupo de alternativas de ${row.name}`}
                  title="Los componentes con el mismo grupo son alternativas: cada kit lleva uno de ellos."
                  className={cn(smallField, "w-36")}
                />
                <button
                  type="button"
                  disabled={disabled || current.length <= 1}
                  onClick={() => commit(current.filter((entry) => entry.productId !== row.productId))}
                  className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-destructive disabled:opacity-30"
                  aria-label={`Quitar ${row.name} del kit en esta cotización`}
                  title="Quitar de esta cotización"
                >
                  <X className="size-3.5" />
                </button>
              </li>
            ))}
          </ul>
          <datalist id={listId}>
            {groups.map((group) => (
              <option key={group} value={group} />
            ))}
          </datalist>
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <input
              value={query}
              disabled={disabled}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  if (matches[0]) add(matches[0]);
                }
                if (event.key === "Escape") setQuery("");
              }}
              placeholder="Agregar un producto al kit de esta cotización"
              aria-label="Agregar un producto al kit de esta cotización"
              className={cn(smallField, "h-9 w-full pl-8")}
            />
            {query.trim() ? (
              <ul className="absolute z-30 mt-1 max-h-72 w-full overflow-x-hidden overflow-y-auto rounded-xl border border-border bg-card shadow-xl ring-1 ring-black/10">
                {matches.length === 0 ? (
                  <li className="px-3 py-2 text-xs text-muted-foreground">
                    Sin coincidencias en el catálogo.
                  </li>
                ) : (
                  matches.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => add(item)}
                        className="flex w-full flex-col items-start px-3 py-1.5 text-left hover:bg-muted"
                      >
                        <span className="text-xs font-medium break-words">{item.name}</span>
                        <span className="text-[11px] text-muted-foreground">
                          <span className="font-mono text-foreground">{item.sku}</span> ·{" "}
                          {catalogReference(item) ? `${catalogReference(item)} · ` : ""}
                          {formatQty(availableById.get(item.id) ?? item.quantity)} {item.unit} en existencia
                        </span>
                      </button>
                    </li>
                  ))
                )}
              </ul>
            ) : null}
          </div>
        </div>
      ) : (
        <QuoteKitComponentList components={current} items={items} />
      )}
    </div>
  );
}
