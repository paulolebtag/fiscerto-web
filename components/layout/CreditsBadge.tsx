'use client'

import { useCallback, useEffect, useState } from 'react'
import { useTenant } from '@/contexts/TenantContext'
import { api } from '@/lib/api'
import { creditsBus } from '@/lib/credits-bus'
import { useRealtimeInvalidation } from '@/components/providers/RealtimeProvider'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Plus, AlertTriangle, CalendarClock } from 'lucide-react'
import { AddCreditsModal } from '@/components/credits/AddCreditsModal'
import { SubscriptionPaymentModal } from '@/components/credits/SubscriptionPaymentModal'
import { CreditBalance } from '@/lib/types'
import { reportarCompras } from '@/lib/conversoes'

export function CreditsBadge() {
  const { selectedTenant, isSubTenant, selectedParent } = useTenant()
  const [balance, setBalance] = useState<CreditBalance | null>(null)
  const [showAdd, setShowAdd] = useState(false)
  const [showSub, setShowSub] = useState(false)

  const refetch = useCallback(() => {
    if (!selectedTenant) return
    const balanceUrl = isSubTenant && selectedParent
      ? `/credits/balance?rel_id=${selectedParent.rel_id}`
      : `/credits/balance?tenant_id=${selectedTenant.tenant_id}`
    api.get<CreditBalance>(balanceUrl)
      .then(r => {
        setBalance(r)
        // G8.2 — o `purchase` mora AQUI, e não numa tela de sucesso, porque não existe tela de
        // sucesso: o checkout abre em outra aba e quem confirma é o webhook da MercadoPago.
        // O badge está no topo de TODA página, então a compra é reportada no próximo
        // carregamento em qualquer lugar do app. Deduplicado por id do depósito — sem isso,
        // cada F5 viraria uma venda no relatório.
        reportarCompras(r.ledger, window.localStorage)
      })
      .catch(() => {})
  }, [selectedTenant, isSubTenant, selectedParent])

  // Re-busca na montagem e a cada troca de tenant; e escuta o bus (U7.8a) p/ atualizar sem reload.
  useEffect(() => {
    refetch()
    return creditsBus.subscribe(refetch)
  }, [refetch])

  // U7.8b — o caso do pedido do Paulo: quem credita é OUTRA pessoa, em OUTRA máquina (o admin
  // master lançando crédito). O bus acima não alcança isso — só o push pelo canal WS alcança.
  // O hook é no-op quando não há provider/conexão, então a tela não depende do WS estar de pé.
  useRealtimeInvalidation('credits', refetch)

  if (balance === null) return null

  const credits = balance.tenant_credits ?? 0
  const isLow = credits <= 0
  const currentMonth = new Date().toISOString().slice(0, 7)
  const subs = balance.subscriptions ?? []
  const paidThisMonth = subs.some(s => s.reference_month === currentMonth && s.status === 'paid')
  const isSubscriptionClient = subs.length > 0 || (selectedTenant?.tenant_subscription_fee ?? null) !== null
  const isSubOverdue = isSubscriptionClient && !paidThisMonth
  const fee = selectedTenant?.tenant_subscription_fee
    ?? subs.find(s => s.reference_month === currentMonth)?.amount
    ?? (subs.length > 0 ? subs[subs.length - 1].amount : null)

  return (
    <>
      <div className="flex items-center gap-1">
        {isSubOverdue && (
          isSubTenant ? (
            <span className="focus:outline-none">
              <span className="min-[800px]:hidden flex h-6 w-6 items-center justify-center rounded-full bg-orange-500 text-white">
                <CalendarClock size={11} />
              </span>
              <Badge
                variant="outline"
                className="gap-1 text-xs border-orange-500 text-orange-600 hidden min-[800px]:inline-flex"
              >
                <CalendarClock size={10} />
                Mensalidade em atraso
              </Badge>
            </span>
          ) : (
            <button onClick={() => setShowSub(true)} className="focus:outline-none">
              <span className="min-[800px]:hidden flex h-6 w-6 items-center justify-center rounded-full bg-orange-500 text-white cursor-pointer hover:opacity-90">
                <CalendarClock size={11} />
              </span>
              <Badge
                variant="outline"
                className="gap-1 text-xs border-orange-500 text-orange-600 cursor-pointer hover:bg-orange-50 hidden min-[800px]:inline-flex"
              >
                <CalendarClock size={10} />
                Mensalidade em atraso
              </Badge>
            </button>
          )
        )}
        {isLow ? (
          isSubTenant ? (
            <span className="focus:outline-none">
              <span className="min-[800px]:hidden flex h-6 w-6 items-center justify-center rounded-full bg-destructive text-destructive-foreground">
                <AlertTriangle size={11} />
              </span>
              <Badge variant="destructive" className="gap-1 text-xs hidden min-[800px]:inline-flex">
                <AlertTriangle size={10} />
                Sem créditos
              </Badge>
            </span>
          ) : (
            <button onClick={() => setShowAdd(true)} className="focus:outline-none">
              <span className="min-[800px]:hidden flex h-6 w-6 items-center justify-center rounded-full bg-destructive text-destructive-foreground cursor-pointer hover:opacity-90">
                <AlertTriangle size={11} />
              </span>
              <Badge variant="destructive" className="gap-1 text-xs cursor-pointer hover:opacity-90 hidden min-[800px]:inline-flex">
                <AlertTriangle size={10} />
                Sem créditos
              </Badge>
            </button>
          )
        ) : (
          <Badge variant="secondary" className="text-xs font-mono">
            R$ {credits.toFixed(2)}
          </Badge>
        )}
        {!isSubTenant && (
          <Button
            variant="ghost"
            size="icon"
            className="h-6 w-6"
            onClick={() => setShowAdd(true)}
            title="Adicionar créditos"
          >
            <Plus size={12} />
          </Button>
        )}
      </div>
      {!isSubTenant && showAdd && (
        <AddCreditsModal
          onClose={() => setShowAdd(false)}
          onSuccess={c => setBalance(b => b ? { ...b, tenant_credits: c } : b)}
          tenantId={selectedTenant?.tenant_id}
        />
      )}
      {!isSubTenant && showSub && fee !== null && (
        <SubscriptionPaymentModal
          onClose={() => setShowSub(false)}
          currentMonth={currentMonth}
          fee={fee}
        />
      )}
    </>
  )
}
