'use client'

/**
 * E17 — Logs apps desktop (só admin master).
 *
 * Para que serve: suporte. Em vez de pedir ao cliente "abre a pasta %LocalAppData% e me manda o
 * log", o master escolhe o computador aqui e baixa os logs (app + Downloader) num .zip.
 *
 * Como funciona: a lista vem da Api (quem está conectado agora). Ao abrir a tela e no botão
 * Atualizar, a Api faz ping em todos — "Conectado" é quem respondeu agora, não quem conectou um dia.
 * "Baixar logs" pede o .zip ao Desktop, que volta em base64 (Api → N8N → aqui) e é salvo pelo
 * navegador. Nada é gravado em servidor.
 *
 * O portão de verdade é o `if-master` dos flows (403 antes de chamar a Api). Esta tela só não
 * mostra nada a quem não é master.
 */

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { api } from '@/lib/api'
import { useAuth } from '@/contexts/AuthContext'
import { useTenant } from '@/contexts/TenantContext'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { DataTable, type DataTableColumn } from '@/components/ui/data-table'
import { Icon } from '@/components/ui/icon'
import { PageHeader } from '@/components/ui/page-header'
import { Spinner } from '@/components/ui/spinner'
import { ToggleGroup } from '@/components/ui/toggle-group'
import { Tooltip } from '@/components/ui/tooltip'

interface Conexao {
  connection_uid: string
  tenant_id: number
  tenant_name: string | null
  user_id: number
  user_name: string
  user_email: string
  connected_at: string
  last_activity_at: string
  app_version: string
  machine_name: string
  os_user: string
  supports_logs: boolean
  last_ping_at: string | null
  /** true = respondeu ao ping; false = não respondeu; null = versão antiga (não entende ping). */
  online: boolean | null
}

interface RespostaLista {
  ok: boolean
  error?: string
  generated_at?: string
  connections: Conexao[]
}

interface RespostaLogs {
  ok: boolean
  reason?: string
  error?: string
  file_name?: string
  zip_base64?: string
  zip_bytes?: number
  days_requested?: number
  days_included?: number
  files_included?: number
  truncated?: boolean
}

const fmtDataHora = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—'

function haQuanto(iso: string | null | undefined) {
  if (!iso) return '—'
  const s = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000))
  if (s < 60) return 'agora há pouco'
  const m = Math.round(s / 60)
  if (m < 60) return `há ${m} min`
  const h = Math.round(m / 60)
  if (h < 24) return `há ${h} h`
  return `há ${Math.round(h / 24)} dia(s)`
}

function baixarBase64(base64: string, nome: string) {
  const bin = atob(base64)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/zip' }))
  const a = document.createElement('a')
  a.href = url
  a.download = nome
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

export default function MasterDesktopLogsPage() {
  const router = useRouter()
  const { user } = useAuth()
  const { selectedTenant } = useTenant()
  const ehMaster = !!user?.user_is_master_admin

  const [lista, setLista] = useState<Conexao[]>([])
  const [carregando, setCarregando] = useState(true)
  const [atualizadoEm, setAtualizadoEm] = useState<string | null>(null)
  const [dias, setDias] = useState<'1' | '3' | '7'>('3')
  const [baixando, setBaixando] = useState<string | null>(null)

  const carregar = useCallback(() => {
    // Sempre com ping: "Conectado" precisa significar "respondeu agora".
    if (!selectedTenant || !ehMaster) return
    setCarregando(true)
    api
      .post<RespostaLista>('/master/desktop-connections', { tenant_id: selectedTenant.tenant_id, ping: true })
      .then((r) => {
        if (!r.ok) {
          toast.error(r.error || 'Não foi possível falar com a Api.')
          return
        }
        setLista(r.connections || [])
        setAtualizadoEm(r.generated_at || new Date().toISOString())
      })
      .catch(() => toast.error('Não foi possível carregar os apps conectados.'))
      .finally(() => setCarregando(false))
  }, [selectedTenant, ehMaster])

  useEffect(() => {
    if (user && !ehMaster) router.push('/dashboard')
  }, [user, ehMaster, router])

  useEffect(carregar, [carregar])

  const baixarLogs = async (c: Conexao) => {
    if (!selectedTenant) return
    setBaixando(c.connection_uid)
    try {
      const r = await api.post<RespostaLogs>('/master/desktop-logs', {
        tenant_id: selectedTenant.tenant_id,
        connection_uid: c.connection_uid,
        days: Number(dias),
      })
      if (!r.ok || !r.zip_base64) {
        if (r.reason === 'disconnected') {
          toast.error('App desktop desconectado', { description: r.error })
          setLista((atual) => atual.map((x) => (x.connection_uid === c.connection_uid ? { ...x, online: false } : x)))
        } else {
          toast.error(r.error || 'Não foi possível baixar os logs.')
        }
        return
      }
      baixarBase64(r.zip_base64, r.file_name || `logs-${c.machine_name || c.user_email}.zip`)
      if (r.truncated) {
        toast.warning('Logs cortados por tamanho', {
          description: `Vieram ${r.files_included} arquivo(s) de ${r.days_included} dia(s); o restante passou do limite de envio. Veja o LEIA-ME.txt no .zip.`,
        })
      } else {
        toast.success('Logs baixados', { description: `${r.files_included} arquivo(s), ${r.days_included} dia(s).` })
      }
    } catch {
      toast.error('Falha ao pedir os logs (a Api ou o N8N não responderam).')
    } finally {
      setBaixando(null)
    }
  }

  const colunas: DataTableColumn<Conexao>[] = [
    {
      key: 'cliente',
      header: 'Cliente',
      cell: (r) => r.tenant_name || `tenant ${r.tenant_id}`,
      sortValue: (r) => r.tenant_name || '',
    },
    {
      key: 'usuario',
      header: 'Usuário',
      cell: (r) => (
        <div className="flex flex-col">
          <span>{r.user_name || '—'}</span>
          <span className="text-xs text-[var(--text-tertiary)]">{r.user_email || '—'}</span>
        </div>
      ),
      sortValue: (r) => r.user_email || '',
    },
    {
      key: 'computador',
      header: 'Computador',
      cell: (r) => (
        <div className="flex flex-col">
          <span>{r.machine_name || '—'}</span>
          <span className="text-xs text-[var(--text-tertiary)]">{r.app_version ? `v${r.app_version}` : 'versão não informada'}</span>
        </div>
      ),
      sortValue: (r) => r.machine_name || '',
    },
    {
      key: 'conectado',
      header: 'Conectado desde',
      cell: (r) => <span className="hf-tabular">{fmtDataHora(r.connected_at)}</span>,
      sortValue: (r) => r.connected_at,
      width: 150,
    },
    {
      key: 'atividade',
      header: 'Última atividade',
      cell: (r) => (
        <Tooltip content={fmtDataHora(r.last_activity_at)}>
          <span className="hf-tabular">{haQuanto(r.last_activity_at)}</span>
        </Tooltip>
      ),
      sortValue: (r) => r.last_activity_at,
      width: 140,
    },
    {
      key: 'status',
      header: 'Status',
      cell: (r) =>
        r.online === true ? (
          <Badge variant="success">Conectado</Badge>
        ) : r.online === false ? (
          <Badge variant="danger">Sem resposta</Badge>
        ) : (
          <Tooltip content="Esta versão do app não responde ao teste de conexão nem envia logs. Peça para atualizar.">
            <Badge variant="warning">Versão antiga</Badge>
          </Tooltip>
        ),
      width: 130,
    },
    {
      key: 'acoes',
      header: '',
      cell: (r) => (
        <Button
          size="sm"
          variant="outline"
          disabled={!r.supports_logs || baixando !== null}
          onClick={() => baixarLogs(r)}
        >
          {baixando === r.connection_uid ? <Spinner size={12} /> : <Icon name="download" size={12} />} Baixar logs
        </Button>
      ),
      align: 'right',
      width: 140,
    },
  ]

  return (
    <>
      <PageHeader
        title="Logs apps desktop"
        description="Apps desktop conectados agora. Baixe os logs de um computador para investigar um problema."
        actions={
          <Button variant="outline" onClick={carregar} disabled={carregando}>
            {carregando ? <Spinner size={12} /> : <Icon name="refresh" size={12} />} Atualizar
          </Button>
        }
      />
      <DataTable
        data={lista}
        columns={colunas}
        rowKey={(r) => r.connection_uid}
        loading={carregando}
        pageSize={20}
        density="comfortable"
        toolbarLeft={
          <span className="text-xs text-[var(--text-tertiary)]">
            {atualizadoEm ? `Conexões testadas em ${fmtDataHora(atualizadoEm)}` : 'Testando conexões…'}
          </span>
        }
        toolbarRight={
          <div className="flex items-center gap-2">
            <span className="text-xs text-[var(--text-tertiary)]">Logs de</span>
            <ToggleGroup
              value={dias}
              onValueChange={(v) => setDias(v)}
              options={[
                { value: '1', label: 'Hoje' },
                { value: '3', label: '3 dias' },
                { value: '7', label: '7 dias' },
              ]}
            />
          </div>
        }
      />
    </>
  )
}
