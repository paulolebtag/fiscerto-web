'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useTenant } from '@/contexts/TenantContext'
import { useAuth } from '@/contexts/AuthContext'
import { api } from '@/lib/api'
import { toast } from 'sonner'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Spinner } from '@/components/ui/spinner'
import { Icon } from '@/components/ui/icon'
import { Separator } from '@/components/ui/separator'
import { formatBRL } from '@/lib/masks'

type Mensalidade = {
  total: number
  base_fee: number
  has_download_addon: boolean
  companies_count: number
  companies_included: number
  extra_companies: number
  extra_company_fee: number
  extra_companies_cost: number
  download_fee: number
  included_downloads_per_company: number
  extra_schedules: number
  extra_download_fee: number
  extra_schedules_cost: number
  payer_kind: string
}
type Rates = { download_fee?: number }
type PlanStatus = {
  mensalidade: Mensalidade
  rates?: Rates
  current_month_status: string | null
  paid_current_month: boolean
}

function Row({ label, hint, value, strong }: { label: string; hint?: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3 py-2">
      <div className="min-w-0">
        <div className={strong ? 'text-[13px] font-semibold text-foreground' : 'text-[13px] text-[var(--text-secondary)]'}>{label}</div>
        {hint ? <div className="text-[11px] text-[var(--text-tertiary)]">{hint}</div> : null}
      </div>
      <div className={'hf-tabular shrink-0 ' + (strong ? 'text-[14px] font-semibold text-foreground' : 'text-[13px] text-foreground')}>{value}</div>
    </div>
  )
}

/** Drawer no topbar com o resumo do plano + upgrade/downgrade. */
export function PlanMenu() {
  const { selectedTenant } = useTenant()
  const { refreshUser } = useAuth()
  const [open, setOpen] = useState(false)
  const [data, setData] = useState<PlanStatus | null>(null)
  const [loading, setLoading] = useState(false)
  const [toggling, setToggling] = useState(false)

  const isAdmin = selectedTenant?.tenant_user_role === 'admin'

  const load = useCallback(async () => {
    if (!selectedTenant) return
    setLoading(true)
    try {
      const s = await api.get<PlanStatus>(`/billing/plan-status?tenant_id=${selectedTenant.tenant_id}`)
      setData(s)
    } catch {
      /* silencioso — botão do topbar não deve gerar toast recorrente */
    } finally {
      setLoading(false)
    }
  }, [selectedTenant])

  // pré-carrega ao abrir + quando trocar de tenant
  useEffect(() => {
    if (open) void load()
  }, [open, load])

  const m = data?.mensalidade
  const downloadFee = data?.rates?.download_fee ?? m?.download_fee ?? 0

  const toggleAddon = async (next: boolean) => {
    if (!selectedTenant) return
    setToggling(true)
    try {
      await api.post('/billing/set-addon', { tenant_id: selectedTenant.tenant_id, has_download_addon: next })
      await refreshUser()
      await load()
      toast.success(next ? 'Add-on de baixar notas contratado!' : 'Add-on de baixar notas cancelado.')
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : 'Não foi possível alterar o plano.')
    } finally {
      setToggling(false)
    }
  }

  if (!selectedTenant) return null

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <button
          type="button"
          aria-label="Ver plano"
          className="inline-flex h-8 items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 text-[12px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-foreground"
          title="Plano e cobrança"
        >
          <Icon name="receipt" size={13} />
          <span className="hidden sm:inline">Plano</span>
        </button>
      </SheetTrigger>

      <SheetContent side="right" className="w-[380px] p-0 sm:max-w-[380px]">
        <SheetHeader className="border-b border-[var(--border-subtle)] px-5 py-4">
          <SheetTitle>Plano e cobrança</SheetTitle>
          <SheetDescription>Resumo da sua mensalidade e opções do plano.</SheetDescription>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {loading && !data ? (
            <div className="flex items-center gap-2 py-4 text-[13px] text-[var(--text-tertiary)]">
              <Spinner size={12} /> Carregando...
            </div>
          ) : !m ? (
            <div className="py-4 text-[13px] text-[var(--text-tertiary)]">Plano indisponível no momento.</div>
          ) : (
            <>
              {/* Cabeçalho: total + status */}
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">
                    Mensalidade
                  </div>
                  <div className="hf-tabular mt-1 text-[28px] font-semibold leading-none tracking-[-0.02em] text-foreground">
                    {formatBRL(m.total)}
                    <span className="text-[12px] font-normal text-[var(--text-tertiary)]"> /mês</span>
                  </div>
                </div>
                <Badge variant={data?.paid_current_month ? 'success' : 'warning'}>
                  {data?.paid_current_month ? 'Em dia' : 'Pendente'}
                </Badge>
              </div>

              <p className="mt-1 text-[12px] text-[var(--text-tertiary)]">
                Plano {m.has_download_addon ? 'Base + Baixar notas' : 'Base'}
                {m.payer_kind === 'child_relationship' ? ' · cobrado pelo seu escritório' : ''}.
              </p>

              <Separator className="my-4" />

              {/* Breakdown */}
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">
                Detalhamento
              </div>
              <div className="divide-y divide-[var(--border-subtle)]">
                <Row label="Base do sistema" hint="Cadastro de empresas + auditoria" value={formatBRL(m.base_fee)} />
                <Row
                  label="Empresas"
                  hint={`${m.companies_count} cadastrada(s) · ${m.companies_included} incluída(s)`}
                  value={m.extra_companies > 0 ? `+${m.extra_companies} × ${formatBRL(m.extra_company_fee)}` : 'incluído'}
                />
                <Row
                  label="Add-on Baixar notas"
                  hint={m.has_download_addon ? `${m.included_downloads_per_company} agend./empresa incl.` : 'não contratado'}
                  value={m.has_download_addon ? formatBRL(m.download_fee) : '—'}
                />
                {m.has_download_addon ? (
                  <Row
                    label="Agendamentos extras"
                    hint={m.extra_schedules > 0 ? `${m.extra_schedules} acima do incluído` : 'nenhum'}
                    value={
                      m.extra_schedules > 0
                        ? `+${m.extra_schedules} × ${formatBRL(m.extra_download_fee)}`
                        : 'incluído'
                    }
                  />
                ) : null}
                <Row label="Total mensal" value={formatBRL(m.total)} strong />
              </div>

              {/* Ações admin: upgrade/downgrade do add-on */}
              {isAdmin ? (
                <>
                  <Separator className="my-4" />
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">
                    Add-on Baixar notas
                  </div>
                  <p className="mt-1 text-[12px] text-[var(--text-secondary)]">
                    {m.has_download_addon
                      ? 'Ativo — você pode baixar e agendar notas fiscais.'
                      : `Contrate para baixar e agendar NF-e/NFC-e direto da SEFAZ (+${formatBRL(downloadFee)}/mês).`}
                  </p>
                  <div className="mt-3">
                    {m.has_download_addon ? (
                      <Button variant="outline" onClick={() => toggleAddon(false)} disabled={toggling}>
                        {toggling && <Spinner size={12} />} Cancelar add-on
                      </Button>
                    ) : (
                      <Button onClick={() => toggleAddon(true)} disabled={toggling}>
                        {toggling && <Spinner size={12} />} Contratar (+{formatBRL(downloadFee)}/mês)
                      </Button>
                    )}
                  </div>
                </>
              ) : null}

              {/* Ajustes recorrentes (dica pra remover agendamentos extras) */}
              {m.has_download_addon && m.extra_schedules > 0 ? (
                <>
                  <Separator className="my-4" />
                  <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-warning)] p-3 text-[12px] text-[var(--on-warning)]">
                    Você tem {m.extra_schedules} agendamento(s) extra(s) cobrando{' '}
                    <strong>{formatBRL(m.extra_schedules_cost)}/mês</strong>. Remova agendamentos em{' '}
                    <Link href="/baixar-notas" className="underline">
                      Baixar notas
                    </Link>{' '}
                    para reduzir a mensalidade.
                  </div>
                </>
              ) : null}

              <Separator className="my-4" />
              <Link
                href="/settings/plano"
                onClick={() => setOpen(false)}
                className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--text-link)] hover:underline"
              >
                Ver histórico e detalhes completos
                <Icon name="chevronRight" size={11} />
              </Link>
            </>
          )}
        </div>
      </SheetContent>
    </Sheet>
  )
}
