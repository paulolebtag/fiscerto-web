'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useTenant } from '@/contexts/TenantContext'
import { api } from '@/lib/api'
import { Icon } from '@/components/ui/icon'
import { formatBRL } from '@/lib/masks'

/**
 * E9 — banner do período de teste (trial). A decisão do estado é 100% do backend
 * (public.account_state, via /account/status); aqui só reflete. Some quando a conta está
 * 'ativo' (ou 'bloqueado' — esse caso é do DelinquencyBanner/MaintenanceGate).
 * O gate de tela cheia do 'expirado' é o TrialGate (F4); enquanto ele não existe, mostramos
 * aqui uma faixa de aviso para o expirado também.
 */
type AccountStatus = {
  state: 'trial' | 'ativo' | 'expirado' | 'bloqueado'
  days_left: number
  monthly_fee: number
  can_download: boolean
}

export function TrialBanner() {
  const { selectedTenant } = useTenant()
  const [acc, setAcc] = useState<AccountStatus | null>(null)

  useEffect(() => {
    if (!selectedTenant) {
      setAcc(null)
      return
    }
    api
      .get<AccountStatus>(`/account/status?tenant_id=${selectedTenant.tenant_id}`)
      .then(setAcc)
      // fail-open: se o status falhar, não trava nem polui a tela.
      .catch(() => setAcc(null))
  }, [selectedTenant])

  if (!acc || acc.state === 'ativo' || acc.state === 'bloqueado') return null

  const fee = formatBRL(acc.monthly_fee)

  if (acc.state === 'expirado') {
    return (
      <div className="flex items-center gap-3 border-b border-[var(--border-subtle)] bg-[var(--surface-danger)] px-4 py-2 text-[13px] text-[var(--on-danger)]">
        <Icon name="alertTriangle" size={15} />
        <span className="flex-1 leading-snug">
          Seu período de teste terminou. Assine a mensalidade de {fee} para voltar a usar o
          Fiscerto.
        </span>
        <Link
          href="/settings/plano"
          className="shrink-0 rounded-[var(--radius-sm)] bg-[var(--action-danger-bg)] px-2.5 py-1 text-[12px] font-medium text-[var(--action-danger-fg)] transition-colors hover:bg-[var(--action-danger-bg-hover)]"
        >
          Assinar
        </Link>
      </div>
    )
  }

  // state === 'trial'
  const dias =
    acc.days_left <= 0
      ? 'Último dia'
      : `${acc.days_left} ${acc.days_left === 1 ? 'dia restante' : 'dias restantes'}`
  return (
    <div className="flex items-center gap-3 border-b border-[var(--border-subtle)] bg-[var(--surface-warning)] px-4 py-2 text-[13px] text-[var(--on-warning)]">
      <Icon name="clock" size={15} />
      <span className="flex-1 leading-snug">
        Você está no período de teste — <strong>{dias}</strong>. Assine a mensalidade de {fee}{' '}
        para baixar notas.
      </span>
      <Link
        href="/settings/plano"
        className="shrink-0 rounded-[var(--radius-sm)] bg-[var(--action-warning-bg,var(--surface-primary))] px-2.5 py-1 text-[12px] font-medium text-[var(--on-primary)] transition-colors hover:opacity-90"
      >
        Ver plano
      </Link>
    </div>
  )
}
