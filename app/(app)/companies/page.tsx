'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { useRealtimeInvalidation } from '@/components/providers/RealtimeProvider'
import { Pencil, Archive, ArchiveRestore, RotateCcw, Ban, Trash2 } from 'lucide-react'

import { DataTable, type DataTableColumn } from '@/components/ui/data-table'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Icon } from '@/components/ui/icon'
import { PageHeader } from '@/components/ui/page-header'
import { ToggleGroup } from '@/components/ui/toggle-group'
import { useConfirm } from '@/components/ui/use-confirm'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { CompanyImportWizard } from '@/components/companies/CompanyImportWizard'
import { HardDeleteCompanyDialog } from '@/components/companies/HardDeleteCompanyDialog'
import { toCsv, downloadCsv } from '@/lib/csv'
import { CANON_FIELDS } from '@/lib/csv-import'

import { api } from '@/lib/api'
import { masks } from '@/lib/masks'
import { COMPANY_STATUS_META, type Company } from '@/lib/types'
import { useTenant } from '@/contexts/TenantContext'
import { useAuth } from '@/contexts/AuthContext'
import { CompanyDialog } from '@/components/companies/CompanyDialog'
import { CredentialStatusSummary } from '@/components/companies/CredentialStatusChips'

type StatusFilter = 'active' | 'inactive' | 'archived'
const STATUS_FILTER_OPTIONS: { value: StatusFilter; label: string }[] = [
  { value: 'active', label: 'Ativas' },
  { value: 'inactive', label: 'Inativas' },
  { value: 'archived', label: 'Arquivadas' },
]

export default function CompaniesPage() {
  const router = useRouter()
  const { selectedTenant } = useTenant()
  const { user } = useAuth()
  const { confirm, confirmDialog } = useConfirm()

  const [data, setData] = useState<Company[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<Company | null>(null)
  const [showImport, setShowImport] = useState(false)
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('active')
  const [hardDeleteTarget, setHardDeleteTarget] = useState<Company | null>(null)

  // E5 — "Baixar modelo CSV": cabeçalhos canônicos + 1 linha de exemplo. Client-side, sem backend.
  const baixarModelo = () => {
    const exemplo: Record<string, string> = {
      company_nome: 'EMPRESA EXEMPLO LTDA',
      company_cnpj: '00.000.000/0001-91',
      company_uf: 'GO',
      company_regime_federal: 'simples',
      company_codigo: 'EX-001',
      company_email: 'contato@exemplo.com.br',
      company_ie: '',
      company_municipio: 'Goiânia',
      company_endereco: '',
      company_cnae_principal: '',
    }
    const csv = toCsv(
      [exemplo],
      CANON_FIELDS.map((f) => ({ label: f.label, value: (r: Record<string, string>) => r[f.key] ?? '' })),
    )
    downloadCsv('modelo_empresas.csv', csv)
  }

  const isAdmin = selectedTenant?.tenant_user_role === 'admin' || !!user?.user_is_master_admin

  const load = () => {
    if (!selectedTenant) return
    setLoading(true)
    api
      .get<{ companies: Company[] }>(
        `/companies-list?tenant_id=${selectedTenant.tenant_id}&status=${statusFilter}`,
      )
      .then((r) => setData(r.companies ?? []))
      .catch((e) => toast.error(e instanceof Error ? e.message : 'Erro ao carregar empresas'))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedTenant, statusFilter])

  // Feat-26: qualquer escrita de empresa (web ou desktop) → refetch na hora, sem polling.
  useRealtimeInvalidation('companies', load)

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return data
    return data.filter(
      (c) =>
        c.company_nome.toLowerCase().includes(q) ||
        (c.company_cnpj ?? '').includes(q.replace(/\D/g, '')) ||
        (c.company_codigo ?? '').toLowerCase().includes(q),
    )
  }, [data, search])

  const openCreate = () => {
    setEditing(null)
    setDialogOpen(true)
  }
  const openEdit = (c: Company) => {
    setEditing(c)
    setDialogOpen(true)
  }

  // E7 — transição de estado (ativar/inativar/arquivar/desarquivar). A decisão de quais
  // transições são válidas mora no backend (flow /companies-set-status); aqui é só UX.
  const setStatus = async (
    c: Company,
    target: StatusFilter,
    copy: { title: string; description: string; confirmText: string; destructive?: boolean; done: string },
  ) => {
    const ok = await confirm({
      title: copy.title,
      description: copy.description,
      confirmText: copy.confirmText,
      variant: copy.destructive ? 'destructive' : 'default',
    })
    if (!ok) return
    try {
      await api.post('/companies-set-status', {
        tenant_id: selectedTenant?.tenant_id,
        company_id: c.company_id,
        target_status: target,
      })
      toast.success(copy.done)
      load()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Erro ao atualizar a empresa')
    }
  }

  const inativar = (c: Company) =>
    setStatus(c, 'inactive', {
      title: 'Inativar empresa?',
      description: `"${c.company_nome}" sai das listagens e seletores do dia-a-dia, mas os dados ficam preservados e ela pode ser reativada depois.`,
      confirmText: 'Inativar',
      done: 'Empresa inativada',
    })

  const reativar = (c: Company) =>
    setStatus(c, 'active', {
      title: 'Reativar empresa?',
      description: `"${c.company_nome}" volta a aparecer nas listagens e seletores.`,
      confirmText: 'Reativar',
      done: 'Empresa reativada',
    })

  const arquivar = (c: Company) =>
    setStatus(c, 'archived', {
      title: 'Arquivar empresa?',
      description: `"${c.company_nome}" vai para a aba "Arquivadas" (fila para exclusão definitiva). Os dados continuam preservados até uma exclusão explícita.`,
      confirmText: 'Arquivar',
      done: 'Empresa arquivada',
    })

  const desarquivar = (c: Company) =>
    setStatus(c, 'inactive', {
      title: 'Desarquivar empresa?',
      description: `"${c.company_nome}" volta para o estado "Inativa". Para voltar a usá-la, reative em seguida.`,
      confirmText: 'Desarquivar',
      done: 'Empresa desarquivada',
    })

  const columns: DataTableColumn<Company>[] = [
    {
      key: 'company_nome',
      header: 'Empresa',
      sortValue: (r) => r.company_nome,
      cell: (r) => (
        <div className="min-w-0">
          <button
            type="button"
            onClick={() => router.push(`/companies/${r.company_id}`)}
            className="truncate text-left font-medium text-[var(--text-link)] hover:underline"
          >
            {r.company_nome}
          </button>
          {r.company_codigo && (
            <div className="text-[11px] text-[var(--text-tertiary)]">#{r.company_codigo}</div>
          )}
        </div>
      ),
    },
    {
      key: 'company_cnpj',
      header: 'CNPJ',
      width: 170,
      cell: (r) => <span className="hf-tabular">{r.company_cnpj ? masks.cnpj(r.company_cnpj) : '—'}</span>,
    },
    {
      key: 'company_uf',
      header: 'UF',
      width: 64,
      align: 'center',
      cell: (r) => r.company_uf || '—',
      sortValue: (r) => r.company_uf ?? '',
    },
    {
      key: 'company_activity_label',
      header: 'Atividade',
      width: 160,
      cell: (r) => (
        <span className="truncate text-[var(--text-secondary)]">{r.company_activity_label || '—'}</span>
      ),
    },
    {
      key: 'company_activity_cat_label',
      header: 'Categoria',
      width: 150,
      cell: (r) => (
        <span className="truncate text-[var(--text-secondary)]">{r.company_activity_cat_label || '—'}</span>
      ),
    },
    {
      key: 'company_regime',
      header: 'Regime',
      width: 110,
      cell: (r) =>
        r.company_regime ? (
          <Badge variant={r.company_regime === 'simples' ? 'info' : 'neutral'}>
            {r.company_regime === 'simples' ? 'Simples' : 'Normal'}
          </Badge>
        ) : (
          <span className="text-[var(--text-tertiary)]">—</span>
        ),
    },
    {
      key: 'company_cnae_principal',
      header: 'CNAE',
      width: 110,
      cell: (r) => <span className="hf-tabular text-[var(--text-secondary)]">{r.company_cnae_principal || '—'}</span>,
    },
    {
      key: 'company_status',
      header: 'Status',
      width: 110,
      cell: (r) => {
        const meta = COMPANY_STATUS_META[r.company_status] ?? COMPANY_STATUS_META.active
        return <Badge variant={meta.badge}>{meta.label}</Badge>
      },
      sortValue: (r) => r.company_status,
    },
    {
      key: 'local_credentials',
      header: 'Credenciais',
      width: 110,
      align: 'center',
      cell: (r) => (
        <div className="flex justify-center">
          <CredentialStatusSummary status={r} />
        </div>
      ),
    },
  ]

  columns.push({
    key: 'actions',
    header: '',
    width: isAdmin ? 120 : 56,
    align: 'right',
    cell: (r) => (
      <div className="flex justify-end gap-1">
        <Button
          size="icon"
          variant="ghost"
          aria-label="Visualizar empresa"
          onClick={() => router.push(`/companies/${r.company_id}`)}
        >
          <Icon name="eye" size={14} />
        </Button>
        {isAdmin && (
          <>
            <Button size="icon" variant="ghost" aria-label="Editar" onClick={() => openEdit(r)}>
              <Pencil size={14} />
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="icon" variant="ghost" aria-label="Ações da empresa">
                  <Icon name="moreV" size={14} />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                {r.company_status === 'active' && (
                  <DropdownMenuItem onClick={() => inativar(r)}>
                    <Ban size={13} /> Inativar
                  </DropdownMenuItem>
                )}
                {r.company_status === 'inactive' && (
                  <DropdownMenuItem onClick={() => reativar(r)}>
                    <RotateCcw size={13} /> Reativar
                  </DropdownMenuItem>
                )}
                {(r.company_status === 'active' || r.company_status === 'inactive') && (
                  <DropdownMenuItem onClick={() => arquivar(r)}>
                    <Archive size={13} /> Arquivar
                  </DropdownMenuItem>
                )}
                {r.company_status === 'archived' && (
                  <>
                    <DropdownMenuItem onClick={() => desarquivar(r)}>
                      <ArchiveRestore size={13} /> Desarquivar
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem variant="destructive" onClick={() => setHardDeleteTarget(r)}>
                      <Trash2 size={13} /> Excluir definitivamente
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        )}
      </div>
    ),
  })

  return (
    <>
      <PageHeader
        title="Empresas"
        description="Cadastro fiscal das empresas auditadas (CNPJ, SEFAZ, certificado, CNAE)."
        actions={
          isAdmin ? (
            <div className="flex items-center gap-2">
              <Button onClick={openCreate}>
                <Icon name="plus" size={12} /> Nova empresa
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="sm" aria-label="Mais ações">
                    <Icon name="moreV" size={14} />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-52">
                  <DropdownMenuItem onClick={() => setShowImport(true)}>
                    <Icon name="upload" size={13} /> Enviar CSV
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={baixarModelo}>
                    <Icon name="download" size={13} /> Baixar modelo CSV
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          ) : undefined
        }
      />

      <DataTable
        data={filtered}
        columns={columns}
        rowKey={(r) => r.company_id}
        loading={loading}
        pageSize={20}
        toolbarLeft={
          <div className="flex items-center gap-2">
            <Input
              className="h-7 max-w-72"
              placeholder="Buscar por nome, CNPJ ou código…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <ToggleGroup
              value={statusFilter}
              onValueChange={(v) => setStatusFilter(v)}
              options={STATUS_FILTER_OPTIONS}
              ariaLabel="Filtrar por estado"
            />
          </div>
        }
      />

      {selectedTenant && (
        <CompanyDialog
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          tenantId={selectedTenant.tenant_id}
          company={editing}
          onSaved={load}
        />
      )}

      {selectedTenant && (
        <CompanyImportWizard
          open={showImport}
          onOpenChange={setShowImport}
          tenantId={selectedTenant.tenant_id}
          onDone={load}
        />
      )}

      {selectedTenant && (
        <HardDeleteCompanyDialog
          open={!!hardDeleteTarget}
          onOpenChange={(v) => !v && setHardDeleteTarget(null)}
          company={hardDeleteTarget}
          tenantId={selectedTenant.tenant_id}
          onDeleted={load}
        />
      )}

      {confirmDialog}
    </>
  )
}
