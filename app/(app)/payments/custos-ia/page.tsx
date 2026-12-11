'use client'

import { DataTable, type DataTableColumn } from '@/components/ui/data-table'
import { EmptyState } from '@/components/ui/empty-state'
import { Icon } from '@/components/ui/icon'
import { usePayments } from '../layout'

type AiCost = NonNullable<ReturnType<typeof usePayments>['data']>['ai_costs'][number]

function parseLocalDate(dateStr: string): Date {
  if (dateStr && dateStr.length === 10) {
    const [y, m, d] = dateStr.split('-')
    return new Date(Number(y), Number(m) - 1, Number(d))
  }
  return new Date(dateStr)
}

export default function CustosIaPage() {
  const { data, loading } = usePayments()
  const rows: AiCost[] = data?.ai_costs ?? []

  const columns: DataTableColumn<AiCost>[] = [
    {
      key: 'day',
      header: 'Dia',
      sortValue: (r) => r.date,
      cell: (r) => (
        <span className="hf-mono">{parseLocalDate(r.date).toLocaleDateString('pt-BR')}</span>
      ),
      width: 160,
    },
    {
      key: 'total',
      header: 'Custo total',
      sortValue: (r) => r.total_deduction,
      cell: (r) => (
        <span className="hf-tabular font-medium text-[var(--warning-700)] dark:text-[var(--warning-300)]">
          R$ {r.total_deduction.toFixed(4)}
        </span>
      ),
      align: 'right',
      width: 180,
    },
    {
      key: 'count',
      header: 'Chamadas',
      sortValue: (r) => r.count,
      cell: (r) => <span className="hf-tabular text-[var(--text-tertiary)]">{r.count}</span>,
      align: 'right',
      width: 140,
    },
  ]

  return (
    <DataTable
      data={rows}
      columns={columns}
      rowKey={(r) => r.date}
      loading={loading}
      pageSize={20}
      empty={
        <EmptyState
          icon={<Icon name="cpu" size={20} />}
          title="Nenhum custo de IA registrado"
          description="O consumo de IA aparece aqui agrupado por dia."
        />
      }
    />
  )
}
