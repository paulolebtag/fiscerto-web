"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { Icon } from "@/components/ui/icon";
import { Checkbox } from "@/components/ui/checkbox";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";

/* ============================================================
   DataTable genérico do DS Hubfiscal
   ------------------------------------------------------------
   - sort por coluna
   - paginação client-side
   - seleção múltipla com bulk actions
   - colunas sticky (left/right)
   - densidade compacta | confortável | espaçosa
   - empty + loading states
   - acessível
   ============================================================ */

export type ColumnAlign = "left" | "right" | "center";

export interface DataTableColumn<T> {
  key: string;
  header: React.ReactNode;
  /** Renderiza valor da célula. Receba o registro e o índice. */
  cell: (row: T, index: number) => React.ReactNode;
  /** Função usada na ordenação. Retorne string/number/Date. */
  sortValue?: (row: T) => string | number | Date | null;
  width?: number | string;
  align?: ColumnAlign;
  sticky?: "left" | "right";
  className?: string;
}

export type SortState = { key: string; dir: "asc" | "desc" } | null;

export interface DataTableProps<T> {
  data: T[];
  columns: DataTableColumn<T>[];
  rowKey: (row: T) => string | number;
  density?: "compact" | "comfortable" | "spacious";
  loading?: boolean;
  /** Páginação client-side. Se omitido, sem paginação. */
  pageSize?: number;
  /** Seleção. Se omitido, sem checkbox. */
  selection?: {
    selected: Set<string | number>;
    onChange: (next: Set<string | number>) => void;
  };
  /** Conteúdo extra do toolbar (esquerda) */
  toolbarLeft?: React.ReactNode;
  /** Conteúdo extra do toolbar (direita) */
  toolbarRight?: React.ReactNode;
  /** Conteúdo extra acima do toolbar (ex: bulk actions bar) */
  banner?: React.ReactNode;
  /** Estado vazio */
  empty?: React.ReactNode;
  /**
   * Ordenação inicial. Quando informada, a coluna correspondente alterna só entre desc e asc
   * (nunca volta para "sem ordenação") — evita a tabela cair num estado sem critério visível.
   */
  defaultSort?: SortState;
  className?: string;
}

export function DataTable<T>({
  data,
  columns,
  rowKey,
  density = "comfortable",
  loading = false,
  pageSize,
  selection,
  toolbarLeft,
  toolbarRight,
  banner,
  empty,
  defaultSort,
  className,
}: DataTableProps<T>) {
  const [sort, setSort] = React.useState<SortState>(defaultSort ?? null);
  const [page, setPage] = React.useState(1);

  const sorted = React.useMemo(() => {
    if (!sort) return data;
    const col = columns.find((c) => c.key === sort.key);
    if (!col?.sortValue) return data;
    const copy = [...data];
    copy.sort((a, b) => {
      const av = col.sortValue!(a);
      const bv = col.sortValue!(b);
      if (av == null) return 1;
      if (bv == null) return -1;
      if (av < bv) return sort.dir === "asc" ? -1 : 1;
      if (av > bv) return sort.dir === "asc" ? 1 : -1;
      return 0;
    });
    return copy;
  }, [data, sort, columns]);

  const totalPages = pageSize
    ? Math.max(1, Math.ceil(sorted.length / pageSize))
    : 1;

  const paged = React.useMemo(() => {
    if (!pageSize) return sorted;
    const start = (page - 1) * pageSize;
    return sorted.slice(start, start + pageSize);
  }, [sorted, page, pageSize]);

  React.useEffect(() => {
    if (page > totalPages) setPage(1);
  }, [page, totalPages]);

  const toggleSort = (key: string) =>
    setSort((s) => {
      if (s?.key !== key) return { key, dir: "asc" };
      if (s.dir === "asc") return { key, dir: "desc" };
      // Na coluna que define a ordenação padrão, alterna desc ⇄ asc em vez de zerar.
      return defaultSort?.key === key ? { key, dir: "asc" } : null;
    });

  const selectedSet = selection?.selected ?? new Set<string | number>();
  const allSelectedOnPage =
    paged.length > 0 && paged.every((r) => selectedSet.has(rowKey(r)));
  const someSelectedOnPage = paged.some((r) => selectedSet.has(rowKey(r)));

  const toggleSelectAll = () => {
    if (!selection) return;
    const next = new Set(selection.selected);
    if (allSelectedOnPage) paged.forEach((r) => next.delete(rowKey(r)));
    else paged.forEach((r) => next.add(rowKey(r)));
    selection.onChange(next);
  };

  const toggleRow = (id: string | number) => {
    if (!selection) return;
    const next = new Set(selection.selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    selection.onChange(next);
  };

  return (
    <div className={cn("hf-table-wrap", className)}>
      {(toolbarLeft || toolbarRight) && (
        <div className="hf-table-toolbar">
          <div className="flex flex-1 items-center gap-2 min-w-0">{toolbarLeft}</div>
          <div className="flex items-center gap-2">{toolbarRight}</div>
        </div>
      )}

      {banner}

      <div className="hf-table-scroll">
        <table
          className={cn(
            "hf-table",
            density === "compact" && "compact",
            density === "spacious" && "spacious"
          )}
        >
          <thead>
            <tr>
              {selection && (
                <th className="sticky-left" style={{ width: 36, paddingLeft: 12 }}>
                  <Checkbox
                    checked={
                      allSelectedOnPage
                        ? true
                        : someSelectedOnPage
                          ? "indeterminate"
                          : false
                    }
                    onCheckedChange={toggleSelectAll}
                  />
                </th>
              )}
              {columns.map((col) => {
                const sortable = !!col.sortValue;
                const isActive = sort?.key === col.key;
                return (
                  <th
                    key={col.key}
                    style={{ width: col.width, textAlign: col.align ?? "left", cursor: sortable ? "pointer" : undefined }}
                    className={cn(
                      col.sticky === "left" && "sticky-left",
                      col.sticky === "right" && "sticky-right",
                      isActive && "sorted",
                      col.className
                    )}
                    onClick={sortable ? () => toggleSort(col.key) : undefined}
                  >
                    <span className="inline-flex items-center gap-0.5">
                      {col.header}
                      {sortable && (
                        <span className="hf-table-sort">
                          <Icon
                            name={
                              isActive
                                ? sort?.dir === "asc"
                                  ? "arrowUp"
                                  : "arrowDown"
                                : "chevronsUpDown"
                            }
                            size={10}
                          />
                        </span>
                      )}
                    </span>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              Array.from({ length: pageSize ?? 5 }).map((_, i) => (
                <tr key={`sk-${i}`}>
                  {selection && (
                    <td className="sticky-left" style={{ paddingLeft: 12 }}>
                      <Skeleton width={14} height={14} />
                    </td>
                  )}
                  {columns.map((col) => (
                    <td key={col.key} style={{ textAlign: col.align ?? "left" }}>
                      <Skeleton width="80%" height={10} />
                    </td>
                  ))}
                </tr>
              ))
            ) : paged.length === 0 ? (
              <tr>
                <td colSpan={columns.length + (selection ? 1 : 0)}>
                  {empty ?? (
                    <EmptyState
                      icon={<Icon name="inbox" size={20} />}
                      title="Nenhum resultado"
                      description="Não há dados para exibir."
                    />
                  )}
                </td>
              </tr>
            ) : (
              paged.map((row, i) => {
                const id = rowKey(row);
                const isSelected = selectedSet.has(id);
                return (
                  <tr key={id} className={cn(isSelected && "selected")}>
                    {selection && (
                      <td className="sticky-left" style={{ paddingLeft: 12 }}>
                        <Checkbox
                          checked={isSelected}
                          onCheckedChange={() => toggleRow(id)}
                        />
                      </td>
                    )}
                    {columns.map((col) => (
                      <td
                        key={col.key}
                        style={{ textAlign: col.align ?? "left" }}
                        className={cn(
                          col.sticky === "left" && "sticky-left",
                          col.sticky === "right" && "sticky-right",
                          col.className
                        )}
                      >
                        {col.cell(row, i)}
                      </td>
                    ))}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {pageSize && (
        <div className="hf-table-footer">
          <span>
            {sorted.length === 0 ? 0 : (page - 1) * pageSize + 1}–
            {Math.min(page * pageSize, sorted.length)} de{" "}
            {sorted.length.toLocaleString("pt-BR")}
          </span>
          <div className="hf-pagination">
            <button
              type="button"
              className="hf-icon-btn"
              disabled={page === 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              aria-label="Anterior"
            >
              <Icon name="chevronLeft" size={11} />
            </button>
            <span className="hf-tabular px-2 text-[12px]">
              {page} / {totalPages}
            </span>
            <button
              type="button"
              className="hf-icon-btn"
              disabled={page === totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              aria-label="Próximo"
            >
              <Icon name="chevronRight" size={11} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
