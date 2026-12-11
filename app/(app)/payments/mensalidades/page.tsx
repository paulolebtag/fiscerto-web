'use client'

import { Badge } from '@/components/ui/badge'
import { DataTable, type DataTableColumn } from '@/components/ui/data-table'
import { EmptyState } from '@/components/ui/empty-state'
import { Icon } from '@/components/ui/icon'
import { formatBRL } from '@/lib/masks'
import { usePayments } from '../layout'

type Sub = NonNullable<ReturnType<typeof usePayments>['data']>['subscriptions'][number]

export default function MensalidadesPage() {
  const { data, loading } = usePayments()
  const rows: Sub[] = data?.subscriptions ?? []

  const columns: DataTableColumn<Sub>[] = [
    {
      key: 'month',
      header: 'Mês de referência',
      sortValue: (r) => r.reference_month,
      cell: (r) => <span className="hf-mono">{r.reference_month}</span>,
      width: 160,
    },
    {
      key: 'amount',
      header: 'Valor',
      sortValue: (r) => r.amount,
      cell: (r) => <span className="hf-tabular font-medium">{formatBRL(r.amount)}</span>,
      align: 'right',
      width: 140,
    },
    {
      key: 'status',
      header: 'Status',
      width: 120,
      cell: (r) => (
        <Badge variant={r.status === 'paid' ? 'success' : 'warning'}>
          {r.status === 'paid' ? 'Pago' : 'Pendente'}
        </Badge>
      ),
    },
    {
      key: 'origin',
      header: 'Origem',
      width: 180,
      cell: (r) => (
        <span className="text-[var(--text-tertiary)]">
          {r.origin === 'manual' ? 'Inserido manualmente' : 'Pago online'}
        </span>
      ),
    },
    {
      key: 'date',
      header: 'Data pgto',
      width: 140,
      cell: (r) => (
        <span className="hf-tabular text-[var(--text-tertiary)]">
          {r.date_paid ? new Date(r.date_paid).toLocaleDateString('pt-BR') : '—'}
        </span>
      ),
      sortValue: (r) => r.date_paid ?? '',
    },
  ]

  return (
    <DataTable
      data={rows}
      columns={columns}
      rowKey={(r) => r.sub_id}
      loading={loading}
      pageSize={20}
      empty={
        <EmptyState
          icon={<Icon name="receipt" size={20} />}
          title="Nenhuma mensalidade registrada"
          description="As mensalidades aparecem aqui assim que forem geradas ou pagas."
        />
      }
    />
  )
}
