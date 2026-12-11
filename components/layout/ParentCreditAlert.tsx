'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icon'
import { api } from '@/lib/api'
import { formatBRL } from '@/lib/masks'
import { useTenant } from '@/contexts/TenantContext'
import type { AuditCreditAlert } from '@/lib/types'

const POLL_MS = 90_000

/**
 * Alerta GRAVE para o tenant PAI: seus clientes (filhos) tentaram auditar e
 * foram bloqueados porque o pai está sem créditos. Aparece como modal até o
 * pai adicionar créditos ou dispensar.
 */
export function ParentCreditAlert() {
  const router = useRouter()
  const { selectedTenant } = useTenant()
  const [alerts, setAlerts] = React.useState<AuditCreditAlert[]>([])
  const [open, setOpen] = React.useState(false)
  const dismissedRef = React.useRef(false)

  const tenantId = selectedTenant?.tenant_id
  const isParent = !!selectedTenant?.tenant_is_parent

  const poll = React.useCallback(async () => {
    if (!tenantId || !isParent) return
    try {
      const r = await api.get<{ alerts: AuditCreditAlert[] }>(
        `/audit-products/credit-alerts?tenant_id=${tenantId}`,
      )
      const list = (r.alerts ?? []).filter((a) => a.reason === 'insufficient_parent')
      setAlerts(list)
      if (list.length > 0 && !dismissedRef.current) setOpen(true)
      if (list.length === 0) setOpen(false)
    } catch {
      /* silencioso */
    }
  }, [tenantId, isParent])

  React.useEffect(() => {
    dismissedRef.current = false
    setOpen(false)
    if (!tenantId || !isParent) return
    poll()
    const id = setInterval(poll, POLL_MS)
    const onFocus = () => poll()
    window.addEventListener('focus', onFocus)
    return () => {
      clearInterval(id)
      window.removeEventListener('focus', onFocus)
    }
  }, [tenantId, isParent, poll])

  async function dismiss() {
    setOpen(false)
    dismissedRef.current = true
    if (!tenantId) return
    try {
      await api.post('/audit-products/credit-alerts-ack', { tenant_id: tenantId })
    } catch {
      /* ok */
    }
  }

  if (!isParent || alerts.length === 0) return null

  const children = Array.from(
    new Map(alerts.map((a) => [a.child_tenant_id, a])).values(),
  )
  const totalNeeded = alerts.reduce((s, a) => s + Number(a.needed ?? 0), 0)

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) dismiss() }}>
      <DialogContent className="max-w-lg border-[var(--danger-300)]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-[var(--danger-700)]">
            <Icon name="alertTriangle" size={18} /> Seus clientes não estão conseguindo auditar
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-3">
          <div className="rounded-[var(--radius-md)] border border-[var(--danger-300)] bg-[var(--danger-50)] p-3 text-[13px] leading-relaxed text-[var(--danger-800)]">
            Você está <strong>sem créditos</strong> e, por isso,{' '}
            <strong>{children.length}</strong> cliente(s) seu(s) tentaram auditar notas e foram
            bloqueados. Adicione créditos para liberar as auditorias dos seus clientes.
          </div>

          <div className="rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--bg-surface)]">
            <div className="border-b border-[var(--border-subtle)] px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.04em] text-[var(--text-tertiary)]">
              Clientes afetados
            </div>
            <ul className="max-h-48 overflow-y-auto">
              {children.map((a) => (
                <li
                  key={a.child_tenant_id}
                  className="flex items-center justify-between gap-2 px-3 py-1.5 text-[13px]"
                >
                  <span className="truncate">
                    {a.child_tenant_name ?? `Cliente #${a.child_tenant_id}`}
                    {a.company_nome && (
                      <span className="text-[var(--text-tertiary)]"> · {a.company_nome}</span>
                    )}
                  </span>
                  <span className="hf-tabular shrink-0 text-[var(--text-secondary)]">
                    {formatBRL(Number(a.needed ?? 0))}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          {totalNeeded > 0 && (
            <div className="text-[12px] text-[var(--text-tertiary)]">
              Necessário (aprox.): <strong className="hf-tabular">{formatBRL(totalNeeded)}</strong>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={dismiss}>
            Dispensar
          </Button>
          <Button onClick={() => { setOpen(false); router.push('/credits') }}>
            <Icon name="creditCard" size={12} /> Adicionar créditos
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
