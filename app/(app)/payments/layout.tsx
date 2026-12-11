'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/contexts/AuthContext'
import { useTenant } from '@/contexts/TenantContext'
import { api } from '@/lib/api'
import { CreditBalance } from '@/lib/types'
import { formatBRL } from '@/lib/masks'
import { Card, CardContent } from '@/components/ui/card'
import { PageHeader } from '@/components/ui/page-header'
import { Spinner } from '@/components/ui/spinner'

interface Ctx {
  data: CreditBalance | null
  loading: boolean
}

const PaymentsContext = React.createContext<Ctx>({ data: null, loading: true })

export const usePayments = () => React.useContext(PaymentsContext)

export default function PaymentsLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const { user } = useAuth()
  const { selectedTenant, selectedParent, isSubTenant, parentResolved } = useTenant()

  const isAdmin = selectedTenant?.tenant_user_role === 'admin'
  const isAgentsAdmin = selectedTenant?.tenant_user_role === 'agents_admin'
  const isMasterAdmin = !!user?.user_is_master_admin
  const canViewPayments = isAdmin || isAgentsAdmin || isMasterAdmin

  const [data, setData] = React.useState<CreditBalance | null>(null)
  const [loading, setLoading] = React.useState(true)

  React.useEffect(() => {
    if (!canViewPayments) { router.push('/dashboard'); return }
    if (!selectedTenant || !parentResolved) return

    const balanceUrl = isSubTenant && selectedParent
      ? `/credits/balance?rel_id=${selectedParent.rel_id}`
      : `/credits/balance?tenant_id=${selectedTenant.tenant_id}`

    setLoading(true)
    api.get<CreditBalance>(balanceUrl)
      .then(r => setData(r))
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [selectedTenant, selectedParent, isSubTenant, parentResolved, canViewPayments, router])

  if (!canViewPayments) return null

  const displayName = isSubTenant && selectedParent
    ? selectedParent.rel_parent_tenant_name
    : selectedTenant?.tenant_name ?? ''

  return (
    <PaymentsContext.Provider value={{ data, loading }}>
      <PageHeader
        title="Pagamentos"
        description={displayName ? `Histórico financeiro do tenant ${displayName}` : 'Histórico financeiro'}
      />

      <div className="hf-grid-3 mb-6">
        <SummaryTile label="Saldo atual" value={data?.balance ?? 0} tone={data && data.balance < 0 ? 'danger' : 'neutral'} loading={loading} />
        <SummaryTile label="Total depositado" value={data?.total_deposited ?? 0} tone="success" loading={loading} />
        <SummaryTile label="Total consumido" value={data?.total_deducted ?? 0} tone="warning" loading={loading} />
      </div>

      {children}
    </PaymentsContext.Provider>
  )
}

function SummaryTile({
  label,
  value,
  tone,
  loading,
}: {
  label: string
  value: number
  tone: 'neutral' | 'success' | 'warning' | 'danger'
  loading: boolean
}) {
  const colorMap: Record<typeof tone, string> = {
    neutral: 'text-foreground',
    success: 'text-[var(--success-700)] dark:text-[var(--success-300)]',
    warning: 'text-[var(--warning-700)] dark:text-[var(--warning-300)]',
    danger: 'text-[var(--danger-700)] dark:text-[var(--danger-300)]',
  }
  return (
    <Card>
      <CardContent>
        <div className="mb-1 text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--text-tertiary)]">
          {label}
        </div>
        {loading ? (
          <div className="py-1">
            <Spinner size={14} />
          </div>
        ) : (
          <div className={`hf-tabular text-[24px] font-semibold leading-tight tracking-[-0.02em] ${colorMap[tone]}`}>
            {formatBRL(value)}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
