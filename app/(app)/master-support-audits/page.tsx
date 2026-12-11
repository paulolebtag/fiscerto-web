'use client'

/**
 * E16 — Painel interno de suporte (só admin master): auditorias de TODOS os clientes.
 *
 * Para que serve: suporte responder "a auditoria do fulano rodou?" sem trocar de conta. Read-only.
 *
 * O portão de verdade é o `if-master` do flow `API-Master-Audits-All` (403 antes de qualquer SELECT
 * de dados). Esta tela só não aparece no menu e redireciona quem não é master — ela NÃO é a
 * autorização. Paginação é server-side (regra da casa). v1 sem deep-link para a auditoria de outro
 * tenant (isso exige um get master-aware — fase 2; ver PLANO_E16.md).
 */

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { api } from '@/lib/api'
import { useAuth } from '@/contexts/AuthContext'
import { useTenant } from '@/contexts/TenantContext'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { DataTable, type DataTableColumn } from '@/components/ui/data-table'
import { Icon } from '@/components/ui/icon'
import { PageHeader } from '@/components/ui/page-header'
import {
  montarParamsListaMaster,
  rotuloConformidade,
  statusLabelMaster,
  TETO_PAGINA,
  type AuditoriaMaster,
} from '@/lib/master-audits'

interface RespostaLista {
  ok: boolean
  error?: string
  page: number
  page_size: number
  total: number
  audits: AuditoriaMaster[]
}

const fmtData = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' })
    : '—'

const ORIGEM: Record<string, string> = { xml: 'XML', csv: 'Planilha', search: 'Pesquisa', catalog: 'Catálogo' }

export default function MasterSupportAuditsPage() {
  const router = useRouter()
  const { user } = useAuth()
  const { selectedTenant } = useTenant()
  const ehMaster = !!user?.user_is_master_admin

  const [linhas, setLinhas] = useState<AuditoriaMaster[]>([])
  const [carregando, setCarregando] = useState(true)
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  // `busca` é o campo; `q` é o termo efetivamente aplicado (muda a consulta no servidor).
  const [busca, setBusca] = useState('')
  const [q, setQ] = useState('')

  const carregar = useCallback(() => {
    if (!selectedTenant || !ehMaster) return
    setCarregando(true)
    const params = montarParamsListaMaster({ tenantId: selectedTenant.tenant_id, page, pageSize: TETO_PAGINA, q })
    api
      .post<RespostaLista>('/master/audits-all', params)
      .then((r) => {
        if (!r.ok) {
          toast.error(r.error || 'Não foi possível carregar as auditorias.')
          return
        }
        setLinhas(r.audits || [])
        setTotal(r.total ?? 0)
      })
      .catch(() => toast.error('Não foi possível carregar as auditorias.'))
      .finally(() => setCarregando(false))
  }, [selectedTenant, ehMaster, page, q])

  useEffect(() => {
    if (user && !ehMaster) router.push('/dashboard')
  }, [user, ehMaster, router])

  useEffect(carregar, [carregar])

  const aplicarBusca = () => {
    setPage(1)
    setQ(busca.trim())
  }

  const totalPaginas = Math.max(1, Math.ceil(total / TETO_PAGINA))

  const columns: DataTableColumn<AuditoriaMaster>[] = [
    { key: 'tenant', header: 'Cliente', cell: (r) => r.tenant_name || `#${r.audit_tenant_id}`, sortValue: (r) => r.tenant_name ?? '' },
    { key: 'empresa', header: 'Empresa', cell: (r) => r.company_nome || '—' },
    { key: 'nf', header: 'Nº NF', cell: (r) => <span className="hf-tabular">{r.audit_numero_nf || '—'}</span>, width: 110 },
    { key: 'origem', header: 'Origem', cell: (r) => ORIGEM[r.audit_source ?? 'xml'] ?? r.audit_source, width: 100 },
    { key: 'emit', header: 'Emitente', cell: (r) => r.audit_emit_nome || '—' },
    { key: 'data', header: 'Data', cell: (r) => <span className="hf-tabular whitespace-nowrap">{fmtData(r.audit_created_at)}</span>, sortValue: (r) => r.audit_created_at ?? '', width: 110 },
    { key: 'itens', header: 'Itens', cell: (r) => <span className="hf-tabular">{r.audit_qtd_itens ?? 0}</span>, align: 'right', width: 80 },
    { key: 'conf', header: 'Conformidade', cell: (r) => <span className="hf-tabular">{rotuloConformidade(r)}</span>, align: 'right', width: 120 },
    {
      key: 'status',
      header: 'Status',
      cell: (r) => {
        const s = statusLabelMaster(r.audit_status)
        return <Badge variant={s.variant}>{s.label}</Badge>
      },
      width: 150,
    },
  ]

  if (user && !ehMaster) return null

  return (
    <>
      <PageHeader
        title="Suporte — Auditorias de todos os clientes"
        description="Visão master, somente leitura, de todas as auditorias dos tenants. Para dar suporte sem trocar de conta."
      />

      <DataTable
        data={linhas}
        columns={columns}
        rowKey={(r) => r.audit_id}
        loading={carregando}
        pageSize={TETO_PAGINA}
        density="comfortable"
        toolbarLeft={
          <div className="flex items-center gap-2">
            <Input
              className="h-7 max-w-72"
              placeholder="Buscar por cliente, empresa, NF ou emitente..."
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') aplicarBusca()
              }}
            />
            <Button size="sm" variant="outline" onClick={aplicarBusca}>
              <Icon name="search" size={12} /> Buscar
            </Button>
          </div>
        }
        toolbarRight={
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span className="hf-tabular">
              {total.toLocaleString('pt-BR')} auditoria(s) · pág. {page} de {totalPaginas}
            </span>
            <Button size="sm" variant="outline" disabled={page <= 1 || carregando} onClick={() => setPage((p) => Math.max(1, p - 1))}>
              <Icon name="chevronLeft" size={12} /> Anterior
            </Button>
            <Button size="sm" variant="outline" disabled={page >= totalPaginas || carregando} onClick={() => setPage((p) => p + 1)}>
              Próxima <Icon name="chevronRight" size={12} />
            </Button>
          </div>
        }
      />
    </>
  )
}
