'use client'

import { useEffect, useState } from 'react'
import { useTenant } from '@/contexts/TenantContext'
import { useAuth } from '@/contexts/AuthContext'
import { api } from '@/lib/api'
import { toast } from 'sonner'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { PageHeader } from '@/components/ui/page-header'
import { formatBRL } from '@/lib/masks'
import { buscarPrecos, precoLegivel, quemPaga, type Precos } from '@/lib/precos'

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
type HistoryRow = { reference_month: string; amount: number; status: string; date_paid: string | null }
type PlanStatus = {
  mensalidade: Mensalidade
  rates?: Rates
  current_month_status: string | null
  paid_current_month: boolean
  history: HistoryRow[]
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

export default function SettingsPlanoPage() {
  const { selectedTenant } = useTenant()
  const { refreshUser } = useAuth()
  const isAdmin = selectedTenant?.tenant_user_role === 'admin'

  const [data, setData] = useState<PlanStatus | null>(null)
  const [loading, setLoading] = useState(true)
  const [toggling, setToggling] = useState(false)
  // B5.5 — o preço por produto auditado não aparecia em lugar nenhum: só depois de escolher
  // o arquivo, no precheck. Quem queria saber quanto ia gastar precisava começar a gastar.
  const [precos, setPrecos] = useState<Precos | null>(null)

  const load = async (tenantId: number) => {
    return api.get<PlanStatus>(`/billing/plan-status?tenant_id=${tenantId}`)
  }

  useEffect(() => {
    if (!selectedTenant) return
    setLoading(true)
    load(selectedTenant.tenant_id)
      .then(setData)
      .catch(() => toast.error('Não foi possível carregar o plano.'))
      .finally(() => setLoading(false))
    // De propósito sem toast no erro: preço é informação a mais nesta tela. Se falhar, os
    // campos mostram "—" e a mensalidade continua legível — derrubar a tela por causa disso
    // seria trocar um problema pequeno por um grande.
    buscarPrecos(selectedTenant.tenant_id).then(setPrecos).catch(() => setPrecos(null))
  }, [selectedTenant])

  const m = data?.mensalidade
  const downloadFee = data?.rates?.download_fee ?? m?.download_fee ?? 0

  const toggleAddon = async (next: boolean) => {
    if (!selectedTenant) return
    setToggling(true)
    try {
      await api.post('/billing/set-addon', { tenant_id: selectedTenant.tenant_id, has_download_addon: next })
      await refreshUser()
      const s = await load(selectedTenant.tenant_id)
      setData(s)
      toast.success(next ? 'Add-on de baixar notas contratado!' : 'Add-on de baixar notas cancelado.')
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : 'Não foi possível alterar o plano.')
    } finally {
      setToggling(false)
    }
  }

  return (
    <div className="max-w-2xl">
      <PageHeader
        title="Plano e cobrança"
        description="Sua mensalidade, o que está incluído e o histórico de faturas."
      />

      {loading ? (
        <Card>
          <CardContent className="flex items-center gap-2 py-4 text-[13px] text-[var(--text-tertiary)]">
            <Spinner size={12} /> Carregando plano...
          </CardContent>
        </Card>
      ) : !m ? (
        <Card>
          <CardContent className="py-4 text-[13px] text-[var(--text-tertiary)]">
            Plano indisponível no momento.
          </CardContent>
        </Card>
      ) : (
        <>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center justify-between gap-2">
                <span>Mensalidade</span>
                <Badge variant={data?.paid_current_month ? 'success' : 'warning'}>
                  {data?.paid_current_month ? 'Em dia' : 'Pendente'}
                </Badge>
              </CardTitle>
              <CardDescription>
                Plano {m.has_download_addon ? 'Base + Baixar notas' : 'Base'}
                {m.payer_kind === 'child_relationship' ? ' · cobrado pelo seu escritório' : ''}.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="hf-tabular text-[32px] font-semibold leading-none tracking-[-0.02em] text-foreground">
                {formatBRL(m.total)}
                <span className="text-[13px] font-normal text-[var(--text-tertiary)]"> /mês</span>
              </div>
            </CardContent>
          </Card>

          <Card className="mt-4">
            <CardHeader>
              <CardTitle>Detalhamento</CardTitle>
            </CardHeader>
            <CardContent className="divide-y divide-[var(--border-subtle)] py-0">
              <Row label="Base do sistema" hint="Cadastro de empresas + auditoria" value={formatBRL(m.base_fee)} />
              <Row
                label="Empresas"
                hint={`${m.companies_count} cadastrada(s) · ${m.companies_included} incluída(s)`}
                value={m.extra_companies > 0 ? `+${m.extra_companies} × ${formatBRL(m.extra_company_fee)} = ${formatBRL(m.extra_companies_cost)}` : 'incluído'}
              />
              <Row
                label="Add-on Baixar notas"
                hint={m.has_download_addon ? `${m.included_downloads_per_company} agendamento(s)/empresa incluído(s)` : 'não contratado'}
                value={m.has_download_addon ? formatBRL(m.download_fee) : '—'}
              />
              {m.has_download_addon ? (
                <Row
                  label="Agendamentos extras"
                  hint={m.extra_schedules > 0 ? `${m.extra_schedules} acima do incluído` : 'nenhum'}
                  value={m.extra_schedules > 0 ? `+${m.extra_schedules} × ${formatBRL(m.extra_download_fee)} = ${formatBRL(m.extra_schedules_cost)}` : 'incluído'}
                />
              ) : null}
              <Row label="Total mensal" value={formatBRL(m.total)} strong />
            </CardContent>
          </Card>

          {/* B5.5 — cobrança por uso: o que sai do saldo, não da mensalidade. */}
          <Card className="mt-4">
            <CardHeader>
              <CardTitle>Cobrança por uso</CardTitle>
              <CardDescription>
                Debitado do saldo no momento em que você usa — não entra na mensalidade.
              </CardDescription>
            </CardHeader>
            <CardContent className="divide-y divide-[var(--border-subtle)] py-0">
              <Row
                label="Produto auditado"
                hint="Cobrado uma vez por produto novo, por empresa. Produto já auditado antes não é cobrado de novo."
                value={precoLegivel(precos?.ok ? precos.audit_item_price : null)}
              />
              <Row label="Sai de" value={quemPaga(precos?.ok ? precos.payer_kind : undefined)} />
            </CardContent>
          </Card>

          {/* Add-on de Baixar notas — contratar/cancelar (admin) */}
          {isAdmin ? (
            <Card className="mt-4">
              <CardHeader>
                <CardTitle>Baixar notas (add-on)</CardTitle>
                <CardDescription>
                  {m.has_download_addon
                    ? 'Add-on ativo — você pode baixar e agendar notas fiscais.'
                    : `Contrate para baixar e agendar notas fiscais direto da SEFAZ. Acrescenta ${formatBRL(downloadFee)}/mês na mensalidade.`}
                </CardDescription>
              </CardHeader>
              <CardContent>
                {m.has_download_addon ? (
                  <Button variant="outline" onClick={() => toggleAddon(false)} disabled={toggling}>
                    {toggling && <Spinner size={12} />} Cancelar add-on
                  </Button>
                ) : (
                  <Button onClick={() => toggleAddon(true)} disabled={toggling}>
                    {toggling && <Spinner size={12} />} Contratar (+{formatBRL(downloadFee)}/mês)
                  </Button>
                )}
              </CardContent>
            </Card>
          ) : null}

          <Card className="mt-4">
            <CardHeader>
              <CardTitle>Histórico de faturas</CardTitle>
            </CardHeader>
            <CardContent>
              {!data?.history?.length ? (
                <div className="py-3 text-center text-[12px] text-[var(--text-tertiary)]">
                  As faturas mensais aparecerão aqui quando forem geradas.
                </div>
              ) : (
                <div className="divide-y divide-[var(--border-subtle)]">
                  {data.history.map((h) => (
                    <div key={h.reference_month} className="flex items-center justify-between gap-3 py-2 text-[13px]">
                      <span className="hf-tabular text-[var(--text-secondary)]">{h.reference_month}</span>
                      <span className="hf-tabular text-foreground">{formatBRL(h.amount)}</span>
                      <Badge variant={h.status === 'paid' ? 'success' : 'warning'}>
                        {h.status === 'paid' ? 'Pago' : 'Pendente'}
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  )
}
