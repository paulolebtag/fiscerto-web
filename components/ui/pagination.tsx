'use client'

import { cn } from '@/lib/utils'
import { Icon } from '@/components/ui/icon'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

export type PaginationProps = {
  /** Página atual (1-based). */
  page: number
  /** Itens por página. */
  pageSize: number
  /** Total de itens (todas as páginas). */
  total: number
  onPageChange: (page: number) => void
  /** Se informado, mostra o seletor "por página". */
  onPageSizeChange?: (pageSize: number) => void
  pageSizeOptions?: number[]
  className?: string
}

/** Janela de páginas com reticências: [1 … 4 5 (6) 7 8 … 52]. */
function pageList(current: number, totalPages: number): (number | 'gap')[] {
  if (totalPages <= 7) return Array.from({ length: totalPages }, (_, i) => i + 1)
  const wanted = new Set<number>([1, totalPages, current, current - 1, current + 1])
  const sorted = [...wanted].filter((p) => p >= 1 && p <= totalPages).sort((a, b) => a - b)
  const out: (number | 'gap')[] = []
  let prev = 0
  for (const p of sorted) {
    if (prev && p - prev > 1) out.push('gap')
    out.push(p)
    prev = p
  }
  return out
}

export function Pagination({
  page,
  pageSize,
  total,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [15, 25, 50, 100, 200],
  className,
}: PaginationProps) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  const current = Math.min(Math.max(1, page), totalPages)
  const from = total === 0 ? 0 : (current - 1) * pageSize + 1
  const to = Math.min(current * pageSize, total)
  const pages = pageList(current, totalPages)

  return (
    <div className={cn('hf-table-footer flex-wrap gap-y-2', className)}>
      <div className="flex items-center gap-3">
        <span className="hf-tabular text-[12px] text-[var(--text-secondary)]">
          {from.toLocaleString('pt-BR')}–{to.toLocaleString('pt-BR')} de {total.toLocaleString('pt-BR')}
        </span>
        {onPageSizeChange && (
          <div className="flex items-center gap-1.5 text-[12px] text-[var(--text-tertiary)]">
            <span>por página</span>
            <Select value={String(pageSize)} onValueChange={(v) => onPageSizeChange(Number(v))}>
              <SelectTrigger className="h-7 w-[68px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {pageSizeOptions.map((n) => (
                  <SelectItem key={n} value={String(n)}>
                    {n}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
      </div>

      <div className="hf-pagination">
        <button
          type="button"
          className="hf-icon-btn"
          disabled={current === 1}
          onClick={() => onPageChange(current - 1)}
          aria-label="Página anterior"
        >
          <Icon name="chevronLeft" size={11} />
        </button>
        {pages.map((p, i) =>
          p === 'gap' ? (
            <span key={`gap-${i}`} className="px-1 text-[12px] text-[var(--text-tertiary)]">
              …
            </span>
          ) : (
            <button
              key={p}
              type="button"
              className={cn('hf-page-btn', p === current && 'hf-page-btn-active')}
              aria-current={p === current ? 'page' : undefined}
              onClick={() => onPageChange(p)}
            >
              {p}
            </button>
          ),
        )}
        <button
          type="button"
          className="hf-icon-btn"
          disabled={current === totalPages}
          onClick={() => onPageChange(current + 1)}
          aria-label="Próxima página"
        >
          <Icon name="chevronRight" size={11} />
        </button>
      </div>
    </div>
  )
}
