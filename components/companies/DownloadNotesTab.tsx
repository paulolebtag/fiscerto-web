'use client'

import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'

import { DataTable } from '@/components/ui/data-table'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Icon } from '@/components/ui/icon'
import { Tooltip } from '@/components/ui/tooltip'
import { ToggleGroup } from '@/components/ui/toggle-group'
import { useConfirm } from '@/components/ui/use-confirm'

import { api } from '@/lib/api'
import type { Company, NfDownloadRequest } from '@/lib/types'
import { buildRequestColumns } from '@/components/companies/download-shared'
import { DownloadNowDialog } from '@/components/companies/DownloadNowDialog'
import { ScheduleDownloadDialog } from '@/components/companies/ScheduleDownloadDialog'
// DT-12: usa a mesma tubulação de tempo real que a /baixar-notas global já usa. O AVISO (toast)
// NÃO fica aqui — o Radix desmonta a aba inativa; ele vive global em <DownloadNotifier/> (layout).
import { useRealtimeInvalidation } from '@/components/providers/RealtimeProvider'
import { contarEmAndamento } from '@/lib/download-status'

type Filter = 'all' | 'schedule' | 'now'

export function DownloadNotesTab({
  company,
  tenantId,
  isAdmin,
  initialModo,
}: {
  company: Company
  tenantId: number
  isAdmin: boolean
  initialModo?: 'agora' | 'agendamento' | null
}) {
  const { confirm, confirmDialog } = useConfirm()
  const [rows, setRows] = useState<NfDownloadRequest[]>([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState<Filter>('all')
  const [nowOpen, setNowOpen] = useState(false)
  const [schedOpen, setSchedOpen] = useState(false)

  const certAvail = company.has_cert_file && company.has_cert_senha
  const sefazAvail = company.has_sefaz_usuario && company.has_sefaz_senha
  const anyAvail = certAvail || sefazAvail

  const load = () => {
    setLoading(true)
    api
      .get<{ requests: NfDownloadRequest[] }>(
        `/nf-downloads-list?company_id=${company.company_id}&tenant_id=${tenantId}`,
      )
      .then((r) => setRows(r.requests ?? []))
      .catch((e) => toast.error(e instanceof Error ? e.message : 'Erro ao carregar solicitações'))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [company.company_id, tenantId])

  // DT-12.4 — a lista se atualiza sozinha quando um download/agendamento muda (web ou Desktop).
  useRealtimeInvalidation('downloads', load)

  // DT-12.7 web — contador "em andamento" no cabeçalho da aba.
  const emAndamento = useMemo(() => contarEmAndamento(rows), [rows])

  // Deep-link do Desktop: ?modo=agora|agendamento abre o modal certo (se houver método).
  useEffect(() => {
    if (!initialModo || !anyAvail || !isAdmin) return
    if (initialModo === 'agora') setNowOpen(true)
    if (initialModo === 'agendamento') setSchedOpen(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialModo])

  const filtered = useMemo(
    () => (filter === 'all' ? rows : rows.filter((r) => r.kind === filter)),
    [rows, filter],
  )

  const cancelNow = async (r: NfDownloadRequest) => {
    const ok = await confirm({
      title: 'Cancelar solicitação?',
      // O texto muda com o estado: parar algo que JA' comecou tem consequencia (o que ja'
      // baixou fica), e esconder isso faria o contador achar que perdeu as notas.
      description: r.status === 'em_execucao'
        ? 'O download vai parar. As notas já baixadas continuam na pasta; as que faltam não serão buscadas.'
        : 'A solicitação pendente de "baixar agora" será cancelada.',
      confirmText: 'Cancelar solicitação',
      variant: 'destructive',
    })
    if (!ok) return
    try {
      await api.post('/nf-downloads-cancel', { tenant_id: tenantId, request_id: r.request_id })
      toast.success(r.status === 'em_execucao'
        ? 'Pedido de parada enviado ao computador que está baixando'
        : 'Solicitação cancelada')
      load()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Erro ao cancelar')
    }
  }

  const toggleSchedule = async (r: NfDownloadRequest) => {
    try {
      await api.post('/nf-schedules-toggle', { tenant_id: tenantId, request_id: r.request_id })
      toast.success(r.is_active ? 'Agendamento pausado' : 'Agendamento ativado')
      load()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Erro ao alterar agendamento')
    }
  }

  /**
   * DT-20 — excluir agendamento. O backend MARCA como excluído (não apaga a linha), para o
   * histórico das execuções continuar apontando para ele; some das telas e nunca mais roda.
   */
  const deleteSchedule = async (r: NfDownloadRequest) => {
    const ok = await confirm({
      title: 'Excluir agendamento?',
      description: 'Ele sai da lista e não roda mais. Os downloads já feitos por ele continuam no histórico.',
      confirmText: 'Excluir',
      variant: 'destructive',
    })
    if (!ok) return
    try {
      await api.post('/nf-schedules-delete', { tenant_id: tenantId, request_id: r.request_id })
      toast.success('Agendamento excluído')
      load()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Erro ao excluir agendamento')
    }
  }

  const columns = buildRequestColumns({ isAdmin, onCancel: cancelNow, onToggle: toggleSchedule, onDelete: deleteSchedule })

  const disabledReason = !anyAvail
    ? 'Nenhum método disponível — cadastre as credenciais no sistema local do contador.'
    : !isAdmin
      ? 'Apenas administradores podem solicitar download.'
      : ''

  const ActionButton = ({ label, icon, onClick }: { label: string; icon: string; onClick: () => void }) => {
    const btn = (
      <Button onClick={onClick} disabled={!anyAvail || !isAdmin}>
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

  return (
    <div className="flex flex-col gap-4">
      {/* Banner de disponibilidade dos métodos */}
      <div className="rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--bg-surface)] p-3">
        <div className="mb-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-tertiary)]">
          Métodos de download disponíveis
        </div>
        <div className="flex flex-col gap-1.5 text-[13px] sm:flex-row sm:gap-4">
          <span className="flex items-center gap-1.5">
            <Badge variant={sefazAvail ? 'success' : 'danger'}>
              <Icon name={sefazAvail ? 'check' : 'x'} size={12} />
              Login SEFAZ
            </Badge>
            <span className="text-[var(--text-tertiary)]">notas de entrada e saída</span>
          </span>
          <span className="flex items-center gap-1.5">
            <Badge variant={certAvail ? 'success' : 'danger'}>
              <Icon name={certAvail ? 'check' : 'x'} size={12} />
              Certificado digital
            </Badge>
            <span className="text-[var(--text-tertiary)]">notas de saída</span>
          </span>
          <span className="flex items-center gap-1.5">
            <Badge variant={certAvail ? 'success' : 'danger'}>
              <Icon name={certAvail ? 'check' : 'x'} size={12} />
              NFS-e Nacional
            </Badge>
            <span className="text-[var(--text-tertiary)]">notas de serviço (usa o certificado)</span>
          </span>
        </div>
        {!anyAvail && (
          <p className="mt-2 text-[12px] text-[var(--text-secondary)]">
            Nenhum método disponível. As credenciais (login SEFAZ e/ou certificado) são cadastradas no{' '}
            <strong>sistema local do contador</strong> e sincronizadas automaticamente.
          </p>
        )}
      </div>

      {/* Ações */}
      <div className="flex flex-wrap items-center justify-between gap-2">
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
          {/* DT-12.7 — quantos downloads/agendamentos estão rodando agora (sem etapas ainda). */}
          {emAndamento > 0 && (
            <Badge variant="info" className="gap-1.5">
              <Icon name="clock" size={12} /> {emAndamento} em andamento
            </Badge>
          )}
        </div>
        <div className="flex gap-2">
          <ActionButton label="Baixar agora" icon="download" onClick={() => setNowOpen(true)} />
          <ActionButton label="Baixar por agendamento" icon="clock" onClick={() => setSchedOpen(true)} />
        </div>
      </div>

      {/* Lista de solicitações */}
      <DataTable
        data={filtered}
        columns={columns}
        rowKey={(r) => r.request_id}
        loading={loading}
        pageSize={15}
        defaultSort={{ key: "criado", dir: "desc" }}
        empty="Nenhuma solicitação de download ainda."
      />

      {isAdmin && (
        <>
          <DownloadNowDialog
            open={nowOpen}
            onOpenChange={setNowOpen}
            tenantId={tenantId}
            company={company}
            onSaved={load}
          />
          <ScheduleDownloadDialog
            open={schedOpen}
            onOpenChange={setSchedOpen}
            tenantId={tenantId}
            company={company}
            onSaved={load}
          />
        </>
      )}
      {confirmDialog}
    </div>
  )
}
