'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'

import { DataTable, type DataTableColumn } from '@/components/ui/data-table'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Combobox } from '@/components/ui/combobox'
import { Spinner } from '@/components/ui/spinner'
import { Pagination } from '@/components/ui/pagination'
import { PageHeader } from '@/components/ui/page-header'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from '@/components/ui/select'

import { api } from '@/lib/api'
import { buscarCatalogo } from '@/lib/catalogo'
import { useAuth } from '@/contexts/AuthContext'
import type { ActivityCategory, NcmTaxQueueRow, ActivityMapping } from '@/lib/types'

/** Teto padrão da casa: nenhuma listagem devolve tudo. Os flows também recusam acima de 200. */
const DEFAULT_PAGE_SIZE = 50
const PAGE_SIZE_OPTIONS = [20, 50, 100, 200]

export default function MasterNcmTaxPage() {
  const router = useRouter()
  const { user } = useAuth()
  const isMasterAdmin = !!user?.user_is_master_admin

  // Gating só-master (padrão itens-reprovados): redireciona e não renderiza nada.
  // O flow N8N revalida no backend (papel + tenants_users) — o front só esconde por UX.
  useEffect(() => {
    if (!isMasterAdmin) router.push('/dashboard')
  }, [isMasterAdmin, router])

  if (!isMasterAdmin) return null

  return (
    <>
      <PageHeader
        eyebrow="Master"
        title="NCM / Tributação"
        description="Fila de NCMs ainda sem regra e o de/para de atividade ↔ categoria."
      />
      <Tabs defaultValue="fila">
        <TabsList>
          <TabsTrigger value="fila">Fila sem regra</TabsTrigger>
          <TabsTrigger value="depara">Atividade ↔ Categoria</TabsTrigger>
        </TabsList>
        <TabsContent value="fila" className="pt-3">
          <QueueTab />
        </TabsContent>
        <TabsContent value="depara" className="pt-3">
          <MappingTab />
        </TabsContent>
      </Tabs>
    </>
  )
}

// ── Aba 1: fila de NCMs sem regra (leitura agregada, motor de crescimento) ──
function QueueTab() {
  const [data, setData] = useState<NcmTaxQueueRow[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [uf, setUf] = useState('all')
  const [ufs, setUfs] = useState<string[]>([])
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE)
  const [total, setTotal] = useState(0)

  // A busca roda no SERVIDOR — debounce p/ não disparar uma agregação por tecla.
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search.trim()), 350)
    return () => clearTimeout(t)
  }, [search])

  // Esta fila agrega `fiscal_audit_items`, a tabela que mais cresce no produto. O front pedia
  // `?limit=500` e o flow ignorava — um pedido que ninguém lê parece proteção e não é. Agora a
  // página, a busca e o filtro de UF vão todos no request.
  useEffect(() => {
    let cancelado = false
    const carregar = async () => {
      setLoading(true)
      try {
        const params = new URLSearchParams({ page: String(page), page_size: String(pageSize) })
        if (debouncedSearch) params.set('search', debouncedSearch)
        if (uf !== 'all') params.set('uf', uf)
        const r = await api.get<{ queue: NcmTaxQueueRow[]; total: number; ufs: string[] }>(
          `/ncm-tax-queue-list?${params.toString()}`,
        )
        if (cancelado) return
        setData(r.queue ?? [])
        setTotal(r.total ?? 0)
        // A lista de UFs é do conjunto todo, não da página. Só não sobrescreve com vazio: uma
        // busca sem resultado não pode esvaziar o seletor e prender o usuário no filtro.
        setUfs((anterior) => (r.ufs?.length ? r.ufs : anterior))
      } catch (e) {
        if (!cancelado) toast.error(e instanceof Error ? e.message : 'Erro ao carregar a fila')
      } finally {
        if (!cancelado) setLoading(false)
      }
    }
    carregar()
    return () => { cancelado = true }
  }, [page, pageSize, debouncedSearch, uf])

  // Derivado, não guardado em estado: a página só muda pelo widget (que já limita) e volta a 1
  // sempre que a busca, a UF ou o tamanho mudam — nos handlers, não num efeito em cascata.
  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  const currentPage = Math.min(page, totalPages)

  // Sem `sortValue`: a ordenação é do servidor (ocorrências desc). Cabeçalho clicável aqui
  // reordenaria só as 50 linhas carregadas e pareceria ter reordenado a fila inteira.
  const columns: DataTableColumn<NcmTaxQueueRow>[] = [
    { key: 'uf', header: 'UF', width: 64, align: 'center', cell: (r) => r.uf },
    {
      key: 'ncm',
      header: 'NCM',
      width: 130,
      cell: (r) => <span className="hf-tabular">{r.ncm_fmt || r.ncm}</span>,
    },
    {
      key: 'descricao',
      header: 'Descrição (amostra)',
      cell: (r) => <span className="truncate text-[var(--text-secondary)]">{r.descricao_amostra || '—'}</span>,
    },
    {
      key: 'qtd',
      header: 'Ocorrências',
      width: 110,
      align: 'right',
      cell: (r) => <span className="hf-tabular">{r.qtd_itens}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      width: 170,
      cell: (r) =>
        r.tax_status === 'uf_sem_bloco' ? (
          <Badge variant="info">UF sem bloco estadual</Badge>
        ) : (
          <Badge variant="warning">Sem regra</Badge>
        ),
    },
    {
      key: 'last_seen',
      header: 'Visto por último',
      width: 140,
      cell: (r) => (r.last_seen ? new Date(r.last_seen).toLocaleDateString('pt-BR') : '—'),
    },
  ]

  return (
    <>
    {/* Sem `pageSize`: quem pagina é o servidor. Ligar os dois mostraria "1 de 1" sobre uma
        página que já é um pedaço do total. */}
    <DataTable
      data={data}
      columns={columns}
      rowKey={(r) => `${r.uf}:${r.ncm}`}
      loading={loading}
      density="compact"
      toolbarLeft={
        <div className="flex items-center gap-2">
          <Input
            className="h-7 max-w-64"
            placeholder="Buscar NCM ou descrição…"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1) }}
          />
          <Select value={uf} onValueChange={(v) => { setUf(v); setPage(1) }}>
            <SelectTrigger size="sm" className="w-32">
              <SelectValue placeholder="UF" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas UFs</SelectItem>
              {ufs.map((u) => (
                <SelectItem key={u} value={u}>
                  {u}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      }
    />
    {total > 0 && !loading && (
      <Pagination
        className="mt-2"
        page={currentPage}
        pageSize={pageSize}
        total={total}
        pageSizeOptions={PAGE_SIZE_OPTIONS}
        onPageChange={setPage}
        onPageSizeChange={(s) => { setPageSize(s); setPage(1) }}
      />
    )}
    </>
  )
}

// ── Aba 2: de/para atividade ↔ categoria (editável) ──
function MappingTab() {
  const [rows, setRows] = useState<ActivityMapping[]>([])
  const [categories, setCategories] = useState<ActivityCategory[]>([])
  const [loading, setLoading] = useState(true)
  const [savingId, setSavingId] = useState<number | null>(null)
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE)
  const [total, setTotal] = useState(0)

  // A busca roda no SERVIDOR — debounce p/ não disparar uma query por tecla.
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search.trim()), 350)
    return () => clearTimeout(t)
  }, [search])

  useEffect(() => {
    let cancelado = false
    const carregar = async () => {
      setLoading(true)
      try {
        const params = new URLSearchParams({
          uf: 'GO', page: String(page), page_size: String(pageSize),
        })
        if (debouncedSearch) params.set('search', debouncedSearch)
        const [m, c] = await Promise.all([
          api.get<{ mappings: ActivityMapping[]; total: number }>(
            `/activities-mapping-list?${params.toString()}`,
          ),
          buscarCatalogo<ActivityCategory>('/activity-category-list', 'categories').then((categories) => ({ categories })),
        ])
        if (cancelado) return
        setRows(m.mappings ?? [])
        setTotal(m.total ?? 0)
        setCategories(c.categories ?? [])
      } catch (e) {
        if (!cancelado) toast.error(e instanceof Error ? e.message : 'Erro ao carregar o de/para')
      } finally {
        if (!cancelado) setLoading(false)
      }
    }
    carregar()
    return () => { cancelado = true }
  }, [page, pageSize, debouncedSearch])

  // Derivado: a página volta a 1 no handler da busca, não num efeito em cascata.
  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  const currentPage = Math.min(page, totalPages)

  const catOptions = useMemo(
    () =>
      categories.map((c) => ({
        value: c.cat_id,
        label: c.cat_label,
        searchText: `${c.cat_label} ${c.cat_code}`,
      })),
    [categories],
  )
  const catLabel = (id: number | null) => categories.find((c) => c.cat_id === id)?.cat_label ?? null

  // Salva no backend (que valida master + domínio e faz o UPDATE). Otimista + revert no erro.
  const save = async (
    row: ActivityMapping,
    patch: Partial<Pick<ActivityMapping, 'act_category_id' | 'act_kind'>>,
  ) => {
    const next: ActivityMapping = { ...row, ...patch }
    next.act_category_label = catLabel(next.act_category_id)
    setRows((prev) => prev.map((r) => (r.act_id === row.act_id ? next : r)))
    setSavingId(row.act_id)
    try {
      await api.post('/activity-category-update', {
        act_id: row.act_id,
        act_category_id: next.act_category_id,
        act_kind: next.act_kind,
      })
      toast.success(`${row.act_code} atualizado`)
    } catch (e) {
      setRows((prev) => prev.map((r) => (r.act_id === row.act_id ? row : r))) // revert
      toast.error(e instanceof Error ? e.message : 'Erro ao salvar')
    } finally {
      setSavingId(null)
    }
  }

  const columns: DataTableColumn<ActivityMapping>[] = [
    {
      key: 'atividade',
      header: 'Atividade',
      cell: (r) => (
        <div className="flex min-w-0 flex-col">
          <span className="truncate">{r.act_label || r.act_code}</span>
          <span className="hf-mono text-[11px] text-[var(--text-tertiary)]">{r.act_code}</span>
        </div>
      ),
    },
    {
      key: 'ncm_count',
      header: 'NCMs',
      width: 80,
      align: 'right',
      cell: (r) => <span className="hf-tabular">{r.ncm_count}</span>,
    },
    {
      key: 'categoria',
      header: 'Categoria',
      width: 260,
      cell: (r) => (
        <div className="flex items-center gap-2">
          <Combobox
            options={catOptions}
            value={r.act_category_id}
            onValueChange={(v) => save(r, { act_category_id: v })}
            placeholder="Selecionar…"
            size="sm"
            disabled={savingId === r.act_id || catOptions.length === 0}
          />
          {r.act_category_id == null && <Badge variant="warning">a definir</Badge>}
        </div>
      ),
    },
    {
      key: 'kind',
      header: 'Tipo',
      width: 150,
      cell: (r) => (
        <Select
          value={r.act_kind}
          onValueChange={(v) => save(r, { act_kind: v as 'base' | 'benefit' })}
        >
          <SelectTrigger size="sm" className="w-[132px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="base">Base</SelectItem>
            <SelectItem value="benefit">Benefício</SelectItem>
          </SelectContent>
        </Select>
      ),
    },
    {
      key: 'saving',
      header: '',
      width: 36,
      cell: (r) => (savingId === r.act_id ? <Spinner size={12} /> : null),
    },
  ]

  return (
    <>
      {/* Sem `pageSize`: quem pagina é o servidor. Ordenação por cabeçalho também saiu — ela
          reordenaria só as linhas carregadas e pareceria ter reordenado o de/para inteiro. */}
      <DataTable
        data={rows}
        columns={columns}
        rowKey={(r) => r.act_id}
        loading={loading}
        density="compact"
        toolbarLeft={
          <Input
            className="h-7 max-w-64"
            placeholder="Buscar atividade ou código…"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1) }}
          />
        }
      />
      {total > 0 && !loading && (
        <Pagination
          className="mt-2"
          page={currentPage}
          pageSize={pageSize}
          total={total}
          pageSizeOptions={PAGE_SIZE_OPTIONS}
          onPageChange={setPage}
          onPageSizeChange={(s) => { setPageSize(s); setPage(1) }}
        />
      )}
    </>
  )
}
