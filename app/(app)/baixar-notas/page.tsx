'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { useRealtimeInvalidation } from '@/components/providers/RealtimeProvider'

import { DataTable } from '@/components/ui/data-table'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Icon } from '@/components/ui/icon'
import { Tooltip } from '@/components/ui/tooltip'
import { ToggleGroup } from '@/components/ui/toggle-group'
import { PageHeader } from '@/components/ui/page-header'
import { Card, CardContent } from '@/components/ui/card'
import { useConfirm } from '@/components/ui/use-confirm'

import { api } from '@/lib/api'
import type { Company, NfDownloadRequest } from '@/lib/types'
import { buildRequestColumns, companyCanDownload } from '@/components/companies/download-shared'
import { DownloadNowDialog } from '@/components/companies/DownloadNowDialog'
import { ScheduleDownloadDialog } from '@/components/companies/ScheduleDownloadDialog'
import { useTenant } from '@/contexts/TenantContext'
import { useAuth } from '@/contexts/AuthContext'
// DT-12: contador (o refresh via realtime já vinha de antes). O AVISO (toast) é global,
// em <DownloadNotifier/> no layout — não fica aqui, senão dispararia em dobro.
import { contarEmAndamento } from '@/lib/download-status'
import { Badge } from '@/components/ui/badge'

type Filter = 'all' | 'schedule' | 'now'

export default function BaixarNotasPage() {
  const router = useRouter()
  const { selectedTenant } = useTenant()
  const { user } = useAuth()
  const { confirm, confirmDialog } = useConfirm()

  const [companies, setCompanies] = useState<Company[]>([])
  const [rows, setRows] = useState<NfDownloadRequest[]>([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState<Filter>('all')
  const [search, setSearch] = useState('')
  const [nowOpen, setNowOpen] = useState(false)
  const [schedOpen, setSchedOpen] = useState(false)

  const isAdmin = selectedTenant?.tenant_user_role === 'admin' || !!user?.user_is_master_admin
  const anyCompanyAvail = useMemo(() => companies.some(companyCanDownload), [companies])
  const hasDownloadAddon = !!selectedTenant?.tenant_has_download_addon

  const load = () => {
    if (!selectedTenant) return
    setLoading(true)
    Promise.all([
      api.get<{ requests: NfDownloadRequest[] }>(`/nf-downloads-list?tenant_id=${selectedTenant.tenant_id}`),
      api.get<{ companies: Company[] }>(`/companies-list?tenant_id=${selectedTenant.tenant_id}`),
    ])
      .then(([rq, co]) => {
        setRows(rq.requests ?? [])
        setCompanies(co.companies ?? [])
      })
      .catch((e) => toast.error(e instanceof Error ? e.message : 'Erro ao carregar'))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedTenant])

  // Feat-26: pedido/agendamento criado ou executado (web ou desktop) → refetch na hora.
  useRealtimeInvalidation('downloads', load)

  // DT-12.7 — contador de "em andamento" no cabeçalho.
  const emAndamento = useMemo(() => contarEmAndamento(rows), [rows])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return rows
      .filter((r) => (filter === 'all' ? true : r.kind === filter))
      .filter((r) => !q || (r.company_nome ?? '').toLowerCase().includes(q))
  }, [rows, filter, search])

  const cancelNow = async (r: NfDownloadRequest) => {
    const ok = await confirm({
      title: 'Cancelar solicitação?',
      // O texto muda com o estado: parar algo que JA' comecou tem consequencia (o que ja'
      // baixou fica), e esconder isso faria o contador achar que perdeu as notas.
      description: r.status === 'em_execucao'
        ? `O download de "${r.company_nome ?? 'empresa'}" vai parar. As notas já baixadas continuam na pasta; as que faltam não serão buscadas.`
        : `A solicitação pendente de "${r.company_nome ?? 'empresa'}" será cancelada.`,
      confirmText: 'Cancelar solicitação',
      variant: 'destructive',
    })
    if (!ok || !selectedTenant) return
    try {
      await api.post('/nf-downloads-cancel', { tenant_id: selectedTenant.tenant_id, request_id: r.request_id })
      toast.success(r.status === 'em_execucao'
        ? 'Pedido de parada enviado ao computador que está baixando'
        : 'Solicitação cancelada')
      load()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Erro ao cancelar')
    }
  }

  const toggleSchedule = async (r: NfDownloadRequest) => {
    if (!selectedTenant) return
    try {
      await api.post('/nf-schedules-toggle', { tenant_id: selectedTenant.tenant_id, request_id: r.request_id })
      toast.success(r.is_active ? 'Agendamento pausado' : 'Agendamento ativado')
      load()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Erro ao alterar agendamento')
    }
  }

  /** DT-20 — excluir agendamento (o backend marca; o histórico das execuções fica). */
  const deleteSchedule = async (r: NfDownloadRequest) => {
    if (!selectedTenant) return
    const ok = await confirm({
      title: 'Excluir agendamento?',
      description: 'Ele sai da lista e não roda mais. Os downloads já feitos por ele continuam no histórico.',
      confirmText: 'Excluir',
      variant: 'destructive',
    })
    if (!ok) return
    try {
      await api.post('/nf-schedules-delete', { tenant_id: selectedTenant.tenant_id, request_id: r.request_id })
      toast.success('Agendamento excluído')
      load()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Erro ao excluir agendamento')
    }
  }

  const columns = buildRequestColumns({
    showCompany: true,
    isAdmin,
    onCancel: cancelNow,
    onToggle: toggleSchedule,
    onDelete: deleteSchedule,
    onCompanyClick: (r) => router.push(`/companies/${r.company_id}?tab=baixar-notas`),
  })

  const disabledReason = !isAdmin
    ? 'Apenas administradores podem solicitar download.'
    : !anyCompanyAvail
      ? 'Nenhuma empresa com credenciais cadastradas no sistema local.'
      : ''

  const ActionButton = ({ label, icon, onClick }: { label: string; icon: string; onClick: () => void }) => {
    const btn = (
      <Button onClick={onClick} disabled={!isAdmin || !anyCompanyAvail}>
        <Icon name={icon} size={12} /> {label}
      </Button>
    )
    return disabledReason ? (
      <Tooltip content={disabledReason}>
        <span className="inline-flex">{btn}</span>
      </Tooltip>
    ) : (
      btn
    )
  }

  // F5 — upsell: sem o add-on de download, a área fica bloqueada com CTA de contratar
  if (!loading && selectedTenant && !hasDownloadAddon) {
    return (
      <>
        <PageHeader title="Baixar notas" description="Baixe e agende notas fiscais direto da SEFAZ." />
        <Card>
          <CardContent className="flex flex-col items-start gap-3 py-8">
            <div className="flex h-10 w-10 items-center justify-center rounded-[var(--radius-md)] bg-[var(--surface-primary)] text-[var(--on-primary)]">
              <Icon name="download" size={18} />
            </div>
            <div>
              <div className="text-[15px] font-semibold text-foreground">Recurso não contratado</div>
              <p className="mt-1 max-w-md text-[13px] text-[var(--text-secondary)]">
                O add-on <strong>Baixar notas</strong> permite baixar e agendar NF-e/NFC-e das suas empresas direto da
                SEFAZ, com certificado local. Contrate para liberar esta área.
              </p>
            </div>
            {isAdmin ? (
              <Button onClick={() => router.push('/settings/plano')}>
                <Icon name="creditCard" size={13} /> Contratar add-on
              </Button>
            ) : (
              <p className="text-[12px] text-[var(--text-tertiary)]">Peça a um administrador do tenant para contratar.</p>
            )}
          </CardContent>
        </Card>
      </>
    )
  }

  return (
    <>
      <PageHeader
        title="Baixar notas"
        description="Solicitações de download de todas as empresas. Escolha a empresa ao baixar agora ou agendar."
        actions={
          <div className="flex gap-2">
            <ActionButton label="Baixar agora" icon="download" onClick={() => setNowOpen(true)} />
            <ActionButton label="Baixar por agendamento" icon="clock" onClick={() => setSchedOpen(true)} />
          </div>
        }
      />

      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <ToggleGroup<Filter>
            value={filter}
            onValueChange={setFilter}
            ariaLabel="Filtrar solicitações"
            options={[
              { value: 'all', label: 'Todas' },
              { value: 'schedule', label: 'Agendamentos' },
              { value: 'now', label: 'Baixar agora' },
            ]}
          />
          {/* DT-12.7 — quantos downloads/agendamentos estão rodando agora, no tenant inteiro. */}
          {emAndamento > 0 && (
            <Badge variant="info" className="gap-1.5">
              <Icon name="clock" size={12} /> {emAndamento} em andamento
            </Badge>
          )}
        </div>
        <Input
          className="h-7 max-w-72"
          placeholder="Buscar por empresa…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <DataTable
        data={filtered}
        columns={columns}
        rowKey={(r) => r.request_id}
        loading={loading}
        pageSize={20}
        defaultSort={{ key: "criado", dir: "desc" }}
        empty="Nenhuma solicitação de download ainda."
      />

      {isAdmin && (
        <>
          <DownloadNowDialog
            open={nowOpen}
            onOpenChange={setNowOpen}
            tenantId={selectedTenant?.tenant_id ?? 0}
            companies={companies}
            onSaved={load}
          />
          <ScheduleDownloadDialog
            open={schedOpen}
            onOpenChange={setSchedOpen}
            tenantId={selectedTenant?.tenant_id ?? 0}
            companies={companies}
            onSaved={load}
          />
        </>
      )}
      {confirmDialog}
    </>
  )
}
