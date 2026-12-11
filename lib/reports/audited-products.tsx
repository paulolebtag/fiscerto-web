import type { ReactNode } from 'react'
import { Badge } from '@/components/ui/badge'
import { formatBRL } from '@/lib/masks'
import type { AuditedProduct } from '@/lib/types'
import { ESTADUAL_GROUPS, FEDERAL_GROUPS, fmtTaxValue } from '@/components/fiscal-audit/ReviewView'

/** Rótulos de origem do NCM (item_ncm_source). */
export const NCM_SOURCE_LABEL: Record<string, string> = {
  master_gtin: 'GTIN',
  master_name: 'Nome',
  regra_nome: 'Regra aprovada',
  ncm_semantic: 'Semântico',
  learned: 'Aprendido',
  grok: 'IA (busca na web)',
  none: 'Não identificado',
}

/** Rótulos da situação da avaliação (item_eval_category). */
export const EVAL_CATEGORY_LABEL: Record<string, string> = {
  auto_approved: 'Auto-aprovado',
  needs_review: 'Revisar',
  approved_by_user: 'Aprovado',
  rejected_by_user: 'Reprovado',
  timeout_error: 'Erro',
}

type BadgeVariant = 'neutral' | 'primary' | 'success' | 'warning' | 'danger' | 'info'

function evalVariant(c: string | null): BadgeVariant {
  switch (c) {
    case 'auto_approved':
    case 'approved_by_user':
      return 'success'
    case 'needs_review':
      return 'warning'
    case 'rejected_by_user':
    case 'timeout_error':
      return 'danger'
    default:
      return 'neutral'
  }
}

function fmtDate(iso: string | null): string {
  if (!iso) return '—'
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('pt-BR')
}

/** Definição de uma coluna do relatório (base, antes de personalização). */
export interface ProductColumnDef {
  key: string
  /** Rótulo padrão (pode ser sobrescrito pela personalização). */
  label: string
  align?: 'left' | 'right' | 'center'
  width?: number
  defaultVisible: boolean
  /** Render da célula na tabela. */
  cell: (r: AuditedProduct) => ReactNode
  /** Valor cru para CSV. */
  csv: (r: AuditedProduct) => string | number
  /** Valor para ordenação (opcional). */
  sortValue?: (r: AuditedProduct) => string | number | null
}

/** Colunas-resumo da auditoria (produto, NCM, situação, adequação, cobrança). */
const SUMMARY_COLUMNS: ProductColumnDef[] = [
  {
    key: 'product_label',
    label: 'Produto',
    defaultVisible: true,
    cell: (r) => <span className="font-medium">{r.product_label}</span>,
    csv: (r) => r.product_label,
    sortValue: (r) => r.product_label?.toLowerCase() ?? '',
  },
  {
    key: 'company_nome',
    label: 'Empresa',
    defaultVisible: true,
    cell: (r) => r.company_nome ?? '—',
    csv: (r) => r.company_nome ?? '',
    sortValue: (r) => r.company_nome?.toLowerCase() ?? '',
  },
  {
    key: 'resolved_ncm',
    label: 'NCM',
    width: 110,
    defaultVisible: true,
    cell: (r) => (r.resolved_ncm ? <span className="hf-mono">{r.resolved_ncm}</span> : '—'),
    csv: (r) => r.resolved_ncm ?? '',
    sortValue: (r) => r.resolved_ncm ?? '',
  },
  {
    key: 'ncm_source',
    label: 'Origem do NCM',
    width: 140,
    defaultVisible: true,
    cell: (r) =>
      r.ncm_source ? (
        <Badge variant={r.ncm_source === 'none' ? 'warning' : 'neutral'}>
          {NCM_SOURCE_LABEL[r.ncm_source] ?? r.ncm_source}
        </Badge>
      ) : (
        '—'
      ),
    csv: (r) => (r.ncm_source ? NCM_SOURCE_LABEL[r.ncm_source] ?? r.ncm_source : ''),
    sortValue: (r) => r.ncm_source ?? '',
  },
  {
    key: 'eval_category',
    label: 'Situação',
    width: 130,
    defaultVisible: true,
    cell: (r) =>
      r.eval_category ? (
        <Badge variant={evalVariant(r.eval_category)}>
          {EVAL_CATEGORY_LABEL[r.eval_category] ?? r.eval_category}
        </Badge>
      ) : (
        '—'
      ),
    csv: (r) => (r.eval_category ? EVAL_CATEGORY_LABEL[r.eval_category] ?? r.eval_category : ''),
    sortValue: (r) => r.eval_category ?? '',
  },
  {
    key: 'adequacao_pct',
    label: 'Adequação',
    align: 'right',
    width: 110,
    defaultVisible: true,
    cell: (r) =>
      r.adequacao_pct == null ? (
        '—'
      ) : (
        <span className="hf-tabular">{Number(r.adequacao_pct).toFixed(0)}%</span>
      ),
    csv: (r) => (r.adequacao_pct == null ? '' : Number(r.adequacao_pct).toFixed(0)),
    sortValue: (r) => (r.adequacao_pct == null ? -1 : Number(r.adequacao_pct)),
  },
  {
    key: 'charge_amount',
    label: 'Valor cobrado',
    align: 'right',
    width: 120,
    defaultVisible: false,
    cell: (r) => <span className="hf-tabular">{formatBRL(r.charge_amount)}</span>,
    csv: (r) => Number(r.charge_amount ?? 0).toFixed(2).replace('.', ','),
    sortValue: (r) => Number(r.charge_amount ?? 0),
  },
  {
    key: 'first_charged_at',
    label: '1ª auditoria',
    width: 120,
    defaultVisible: false,
    cell: (r) => <span className="hf-tabular">{fmtDate(r.first_charged_at)}</span>,
    csv: (r) => fmtDate(r.first_charged_at),
    sortValue: (r) => r.first_charged_at ?? '',
  },
  {
    key: 'last_seen_at',
    label: 'Última auditoria',
    width: 130,
    defaultVisible: true,
    cell: (r) => <span className="hf-tabular">{fmtDate(r.last_seen_at)}</span>,
    csv: (r) => fmtDate(r.last_seen_at),
    sortValue: (r) => r.last_seen_at ?? '',
  },
]

// ── Colunas tributárias (item_tax_snapshot) — as ~62 colunas do NCM/Imendes ──
// Reutiliza o catálogo do painel da auditoria (ReviewView): mesmas chaves/labels/format.
// Todas começam OCULTAS — o usuário liga/renomeia/reordena as que quiser no editor de colunas.
function tagOf(title: string): string {
  return title.replace(' — reforma tributária', '').replace(' / ', '/').trim()
}
function buildTaxColumns(
  scope: 'estadual' | 'federal',
  groups: typeof ESTADUAL_GROUPS,
): ProductColumnDef[] {
  const pre = scope === 'estadual' ? 'est' : 'fed'
  const out: ProductColumnDef[] = []
  for (const g of groups) {
    for (const r of g.rows) {
      const right = r.fmt === 'pct' || r.fmt === 'num' || r.fmt === 'cst'
      const read = (row: AuditedProduct) =>
        (scope === 'estadual' ? row.tax_snapshot?.estadual : row.tax_snapshot?.federal)?.[r.key]
      out.push({
        key: `tax_${pre}__${r.key}`,
        label: `${tagOf(g.title)} · ${r.label}`,
        align: right ? 'right' : 'left',
        width: 140,
        defaultVisible: true,
        cell: (row) => {
          const v = fmtTaxValue(read(row), r.fmt)
          return right ? <span className="hf-tabular">{v}</span> : v
        },
        csv: (row) => fmtTaxValue(read(row), r.fmt),
        sortValue: (row) => {
          const raw = read(row)
          if (right) {
            const n = Number(raw)
            return Number.isFinite(n) ? n : -Infinity
          }
          return raw == null ? '' : String(raw)
        },
      })
    }
  }
  return out
}

const TAX_COLUMNS: ProductColumnDef[] = [
  ...buildTaxColumns('estadual', ESTADUAL_GROUPS),
  ...buildTaxColumns('federal', FEDERAL_GROUPS),
]

/**
 * Colunas do relatório "Produtos auditados por empresa": resumo da auditoria +
 * todas as colunas tributárias do NCM apurado (ocultas por padrão). Fonte única
 * usada pela aba da empresa e pelo relatório geral personalizável.
 */
export const AUDITED_PRODUCTS_COLUMNS: ProductColumnDef[] = [...SUMMARY_COLUMNS, ...TAX_COLUMNS]

export const AUDITED_PRODUCTS_REPORT_KEY = 'audited_products'

/** Mapa key→def para acesso rápido. */
export const AUDITED_PRODUCTS_COLUMN_MAP: Record<string, ProductColumnDef> = Object.fromEntries(
  AUDITED_PRODUCTS_COLUMNS.map((c) => [c.key, c]),
)
