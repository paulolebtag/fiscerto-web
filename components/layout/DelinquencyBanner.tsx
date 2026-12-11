'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useTenant } from '@/contexts/TenantContext'
import { api } from '@/lib/api'
import { Icon } from '@/components/ui/icon'
import { formatBRL } from '@/lib/masks'

type Enforcement = {
  delinquent: boolean
  blocked_by_parent: boolean
  amount_due: number
  since: string | null
}

/** Banner fixo de inadimplência — decisão é do backend (billing_enforcement_status); aqui só reflete. */
export function DelinquencyBanner() {
  const { selectedTenant } = useTenant()
  const [enf, setEnf] = useState<Enforcement | null>(null)

  useEffect(() => {
    if (!selectedTenant) {
      setEnf(null)
      return
    }
    api
      .get<Enforcement>(`/billing/enforcement-status?tenant_id=${selectedTenant.tenant_id}`)
      .then(setEnf)
      .catch(() => setEnf(null))
  }, [selectedTenant])

  if (!enf?.delinquent) return null

  return (
    <div className="flex items-center gap-3 border-b border-[var(--border-subtle)] bg-[var(--surface-danger)] px-4 py-2 text-[13px] text-[var(--on-danger)]">
      <Icon name="alertTriangle" size={15} />
      <span className="flex-1 leading-snug">
        {enf.blocked_by_parent
          ? 'Seu escritório está com a mensalidade em atraso — o acesso pode ficar limitado até a regularização.'
          : `Mensalidade em atraso${enf.amount_due ? ` de ${formatBRL(enf.amount_due)}` : ''}${enf.since ? ` desde ${enf.since}` : ''}. Regularize para manter o acesso.`}
      </span>
      {!enf.blocked_by_parent ? (
        <Link
          href="/settings/plano"
          className="shrink-0 rounded-[var(--radius-sm)] bg-[var(--action-danger-bg)] px-2.5 py-1 text-[12px] font-medium text-[var(--action-danger-fg)] transition-colors hover:bg-[var(--action-danger-bg-hover)]"
        >
          Ver plano
        </Link>
      ) : null}
    </div>
  )
}
