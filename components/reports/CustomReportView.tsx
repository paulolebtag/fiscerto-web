'use client'

import * as React from 'react'
import { toast } from 'sonner'
import { DataTable, type DataTableColumn } from '@/components/ui/data-table'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Field } from '@/components/ui/field'
import { Icon } from '@/components/ui/icon'
import { Combobox, type ComboboxOption } from '@/components/ui/combobox'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu'
import { api } from '@/lib/api'
import { toCsv, downloadCsv } from '@/lib/csv'
import {
  AUDITED_PRODUCTS_COLUMNS,
  AUDITED_PRODUCTS_COLUMN_MAP,
  AUDITED_PRODUCTS_REPORT_KEY,
} from '@/lib/reports/audited-products'
import type {
  AuditedProduct,
  Company,
  ReportColumnConfig,
  SavedReportView,
} from '@/lib/types'

interface Props {
  tenantId: number
  /** Carrega esta visão salva ao montar (vinda de ?view=). */
  initialViewId?: string | null
  /** Trava o relatório numa empresa (aba da empresa): esconde o filtro de empresa. */
  lockedCompanyId?: string
}

function defaultColumns(): ReportColumnConfig[] {
  return AUDITED_PRODUCTS_COLUMNS.map((c, i) => ({
    key: c.key,
    label: c.label,
    visible: c.defaultVisible,
    order: i,
  }))
}

/** Reconcilia colunas salvas com o registro atual (tolera evolução do schema). */
function reconcile(saved: ReportColumnConfig[]): ReportColumnConfig[] {
  const known = new Map(AUDITED_PRODUCTS_COLUMNS.map((c) => [c.key, c]))
  const out: ReportColumnConfig[] = saved
    .filter((c) => known.has(c.key))
    .map((c, i) => ({ ...c, order: i }))
  const present = new Set(out.map((c) => c.key))
  AUDITED_PRODUCTS_COLUMNS.forEach((c) => {
    if (!present.has(c.key))
      out.push({ key: c.key, label: c.label, visible: c.defaultVisible, order: out.length })
  })
  return out
}

/** Cabeçalho com renomeação inline (aparece o lápis no hover). */
function EditableHeader({
  label,
  renaming,
  onStart,
  onCommit,
}: {
  label: string
  renaming: boolean
  onStart: () => void
  onCommit: (next: string) => void
}) {
  const [val, setVal] = React.useState(label)
  React.useEffect(() => setVal(label), [label])
  const stop = (e: React.SyntheticEvent) => e.stopPropagation()

  if (renaming) {
    return (
      <input
        autoFocus
        value={val}
        onClick={stop}
        onMouseDown={stop}
        onKeyDown={(e) => {
          stop(e)
          if (e.key === 'Enter') onCommit(val.trim() || label)
          if (e.key === 'Escape') onCommit(label)
        }}
        onBlur={() => onCommit(val.trim() || label)}
        onChange={(e) => setVal(e.target.value)}
        className="h-5 w-28 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-1 text-[12px]"
      />
    )
  }
  return (
    <span className="group/he inline-flex items-center gap-1">
      {label}
      <button
        type="button"
        title="Renomear coluna"
        onClick={(e) => {
          stop(e)
          onStart()
        }}
        onMouseDown={stop}
        className="opacity-0 transition-opacity group-hover/he:opacity-100 text-[var(--text-tertiary)] hover:text-[var(--primary-600)]"
      >
        <Icon name="edit" size={11} />
      </button>
    </span>
  )
}

export function CustomReportView({ tenantId, initialViewId, lockedCompanyId }: Props) {
  const [products, setProducts] = React.useState<AuditedProduct[]>([])
  const [loading, setLoading] = React.useState(true)
  const [companies, setCompanies] = React.useState<Company[]>([])
  const [companyFilter, setCompanyFilter] = React.useState<string>('')
  const [search, setSearch] = React.useState('')

  const [columns, setColumns] = React.useState<ReportColumnConfig[]>(defaultColumns())
  const [dirty, setDirty] = React.useState(false)
  const [renamingKey, setRenamingKey] = React.useState<string | null>(null)

  const [views, setViews] = React.useState<SavedReportView[]>([])
  const [currentView, setCurrentView] = React.useState<SavedReportView | null>(null)

  const [editorOpen, setEditorOpen] = React.useState(false)
  const [saveOpen, setSaveOpen] = React.useState(false)
  const [saveName, setSaveName] = React.useState('')
  const [saving, setSaving] = React.useState(false)

  // Empresas (filtro)
  React.useEffect(() => {
    api
      .get<{ companies: Company[] }>(`/companies-list?tenant_id=${tenantId}`)
      .then((r) => setCompanies(r.companies ?? []))
      .catch(() => {})
  }, [tenantId])

  // Visões salvas + carregamento inicial da visão (?view=)
  const loadViews = React.useCallback(async () => {
    try {
      const r = await api.get<{ views: SavedReportView[] }>(
        `/audit-products/views-list?tenant_id=${tenantId}&report_key=${AUDITED_PRODUCTS_REPORT_KEY}`,
      )
      setViews(r.views ?? [])
      return r.views ?? []
    } catch {
      return []
    }
  }, [tenantId])

  React.useEffect(() => {
    loadViews().then((vs) => {
      if (initialViewId) {
        const v = vs.find((x) => x.view_id === initialViewId)
        if (v) applyView(v)
      }
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadViews, initialViewId])

  // Dados (refetch quando o filtro muda). Travado na empresa quando lockedCompanyId.
  const effectiveCompany = lockedCompanyId || companyFilter
  React.useEffect(() => {
    setLoading(true)
    const q = effectiveCompany ? `&company_id=${effectiveCompany}` : ''
    api
      .get<{ products: AuditedProduct[] }>(`/audit-products/report?tenant_id=${tenantId}${q}`)
      .then((r) => setProducts(r.products ?? []))
      .catch((e) => toast.error(e instanceof Error ? e.message : 'Erro ao carregar relatório'))
      .finally(() => setLoading(false))
  }, [tenantId, effectiveCompany])

  function applyView(v: SavedReportView) {
    setCurrentView(v)
    setColumns(reconcile(v.view_config?.columns ?? defaultColumns()))
    const cid = (v.view_config?.filters?.company_id as string | undefined) ?? ''
    setCompanyFilter(cid)
    setSearch('')
    setDirty(false)
  }

  function resetToDefault() {
    setCurrentView(null)
    setColumns(defaultColumns())
    setCompanyFilter('')
    setDirty(false)
  }

  // ----- edição de colunas -----
  const ordered = React.useMemo(
    () => [...columns].sort((a, b) => a.order - b.order),
    [columns],
  )

  function renameColumn(key: string, label: string) {
    setColumns((cs) => cs.map((c) => (c.key === key ? { ...c, label } : c)))
    setRenamingKey(null)
    setDirty(true)
  }
  function setColumnLabel(key: string, label: string) {
    setColumns((cs) => cs.map((c) => (c.key === key ? { ...c, label } : c)))
    setDirty(true)
  }
  function toggleVisible(key: string) {
    setColumns((cs) => cs.map((c) => (c.key === key ? { ...c, visible: !c.visible } : c)))
    setDirty(true)
  }
  function move(key: string, dir: -1 | 1) {
    const arr = [...ordered]
    const i = arr.findIndex((c) => c.key === key)
    const j = i + dir
    if (i < 0 || j < 0 || j >= arr.length) return
    ;[arr[i], arr[j]] = [arr[j], arr[i]]
    setColumns(arr.map((c, idx) => ({ ...c, order: idx })))
    setDirty(true)
  }

  const visibleCols = ordered.filter((c) => c.visible)

  const dtColumns: DataTableColumn<AuditedProduct>[] = visibleCols.map((vc) => {
    const def = AUDITED_PRODUCTS_COLUMN_MAP[vc.key]
    return {
      key: vc.key,
      header: (
        <EditableHeader
          label={vc.label}
          renaming={renamingKey === vc.key}
          onStart={() => setRenamingKey(vc.key)}
          onCommit={(next) => renameColumn(vc.key, next)}
        />
      ),
      align: def?.align,
      width: def?.width,
      cell: (r: AuditedProduct) => def?.cell(r) ?? null,
      sortValue: def?.sortValue,
    }
  })

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return products
    return products.filter(
      (p) =>
        p.product_label.toLowerCase().includes(q) ||
        (p.company_nome ?? '').toLowerCase().includes(q) ||
        (p.resolved_ncm ?? '').includes(q),
    )
  }, [products, search])

  const companyOptions: ComboboxOption<string>[] = [
    { value: '__all__', label: 'Todas as empresas' },
    ...companies.map((c) => ({
      value: c.company_id,
      label: c.company_nome,
      searchText: `${c.company_nome} ${c.company_cnpj ?? ''}`,
    })),
  ]

  function handleCsv() {
    const csvCols = visibleCols.map((vc) => ({
      label: vc.label,
      value: AUDITED_PRODUCTS_COLUMN_MAP[vc.key].csv,
    }))
    const csv = toCsv(filtered, csvCols)
    downloadCsv(`relatorio-produtos${currentView ? '-' + currentView.view_name : ''}.csv`, csv)
    toast.success('CSV exportado')
  }

  async function handleSave() {
    if (!saveName.trim()) {
      toast.error('Dê um nome à personalização')
      return
    }
    setSaving(true)
    try {
      const config = {
        filters: { company_id: companyFilter || null },
        sort: null,
        columns: ordered,
      }
      const r = await api.post<{ view: SavedReportView }>('/audit-products/views-save', {
        tenant_id: tenantId,
        view_id: currentView?.view_id ?? null,
        report_key: AUDITED_PRODUCTS_REPORT_KEY,
        name: saveName.trim(),
        config,
      })
      toast.success('Personalização salva')
      setSaveOpen(false)
      setDirty(false)
      const vs = await loadViews()
      const saved = r.view ?? vs.find((v) => v.view_name === saveName.trim())
      if (saved) setCurrentView(saved)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Erro ao salvar personalização')
    } finally {
      setSaving(false)
    }
  }

  async function deleteView(v: SavedReportView) {
    try {
      await api.post('/audit-products/views-delete', { tenant_id: tenantId, view_id: v.view_id })
      toast.success('Personalização excluída')
      if (currentView?.view_id === v.view_id) resetToDefault()
      loadViews()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Erro ao excluir')
    }
  }

  return (
    <div className="space-y-3">
      <DataTable
        data={filtered}
        columns={dtColumns}
        rowKey={(r) => r.facp_id}
        loading={loading}
        pageSize={25}
        density="comfortable"
        toolbarLeft={
          <div className="flex flex-1 items-center gap-2 min-w-0">
            {!lockedCompanyId && (
              <div className="w-60 max-w-[40vw]">
                <Combobox
                  options={companyOptions}
                  value={companyFilter || '__all__'}
                  onValueChange={(v) => {
                    setCompanyFilter(v === '__all__' ? '' : v ?? '')
                    setDirty(true)
                  }}
                  placeholder="Todas as empresas"
                  searchPlaceholder="Filtrar empresa…"
                  emptyText="Nenhuma empresa"
                />
              </div>
            )}
            <Input
              className="h-7 max-w-60"
              placeholder="Buscar produto, empresa ou NCM…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        }
        toolbarRight={
          <div className="flex items-center gap-2">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="sm" variant="outline">
                  <Icon name="bookmark" size={12} />
                  {currentView ? currentView.view_name : 'Visões'}
                  <Icon name="chevronDown" size={11} />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="min-w-56">
                <DropdownMenuLabel>Visões salvas</DropdownMenuLabel>
                <DropdownMenuItem onClick={resetToDefault}>
                  <Icon name="refresh" size={12} /> Padrão (sem personalização)
                </DropdownMenuItem>
                {views.length > 0 && <DropdownMenuSeparator />}
                {views.map((v) => (
                  <DropdownMenuItem
                    key={v.view_id}
                    onClick={() => applyView(v)}
                    className="flex items-center justify-between gap-2"
                  >
                    <span className="truncate">{v.view_name}</span>
                    <button
                      type="button"
                      title="Excluir"
                      onClick={(e) => {
                        e.stopPropagation()
                        deleteView(v)
                      }}
                      className="text-[var(--text-tertiary)] hover:text-[var(--danger-600)]"
                    >
                      <Icon name="trash" size={12} />
                    </button>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>

            <Button size="sm" variant="outline" onClick={() => setEditorOpen(true)}>
              <Icon name="columns" size={12} /> Editar colunas
            </Button>

            <Button
              size="sm"
              variant={dirty ? 'default' : 'outline'}
              disabled={!dirty}
              onClick={() => {
                setSaveName(currentView?.view_name ?? '')
                setSaveOpen(true)
              }}
            >
              <Icon name="bookmark" size={12} /> Salvar personalização
            </Button>

            <Button size="sm" variant="outline" onClick={handleCsv} disabled={filtered.length === 0}>
              <Icon name="download" size={12} /> CSV
            </Button>
          </div>
        }
        empty={
          <div className="py-10 text-center text-sm text-[var(--text-secondary)]">
            Nenhum produto auditado encontrado para este filtro.
          </div>
        }
      />

      {/* Modal de edição de colunas */}
      <Dialog open={editorOpen} onOpenChange={setEditorOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Editar colunas</DialogTitle>
          </DialogHeader>
          <div className="max-h-[55vh] space-y-1.5 overflow-y-auto py-1 pr-1">
            {ordered.map((c, i) => (
              <div
                key={c.key}
                className="flex items-center gap-2 rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--bg-surface)] px-2 py-1.5"
              >
                <div className="flex flex-col">
                  <button
                    type="button"
                    className="hf-icon-btn"
                    disabled={i === 0}
                    onClick={() => move(c.key, -1)}
                    title="Subir"
                  >
                    <Icon name="chevronUp" size={12} />
                  </button>
                  <button
                    type="button"
                    className="hf-icon-btn"
                    disabled={i === ordered.length - 1}
                    onClick={() => move(c.key, 1)}
                    title="Descer"
                  >
                    <Icon name="chevronDown" size={12} />
                  </button>
                </div>
                <Input
                  className="h-7 flex-1"
                  value={c.label}
                  onChange={(e) => setColumnLabel(c.key, e.target.value)}
                />
                <button
                  type="button"
                  title={c.visible ? 'Ocultar coluna' : 'Mostrar coluna'}
                  onClick={() => toggleVisible(c.key)}
                  className={
                    c.visible
                      ? 'text-[var(--primary-600)]'
                      : 'text-[var(--text-tertiary)]'
                  }
                >
                  <Icon name={c.visible ? 'eye' : 'eyeOff'} size={15} />
                </button>
              </div>
            ))}
          </div>
          <DialogFooter className="flex items-center justify-between">
            <Button variant="ghost" size="sm" onClick={() => { setColumns(defaultColumns()); setDirty(true) }}>
              Restaurar padrão
            </Button>
            <Button size="sm" onClick={() => setEditorOpen(false)}>Concluir</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal de salvar personalização */}
      <Dialog open={saveOpen} onOpenChange={setSaveOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Salvar personalização</DialogTitle>
          </DialogHeader>
          <div className="py-1">
            <Field label="Nome da personalização" required hint="Fica disponível para todo o tenant.">
              <Input
                value={saveName}
                autoFocus
                placeholder="Ex.: Produtos sem NCM — Empresa X"
                onChange={(e) => setSaveName(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSave()}
              />
            </Field>
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setSaveOpen(false)}>
              Cancelar
            </Button>
            <Button size="sm" onClick={handleSave} disabled={saving}>
              {currentView && saveName.trim() === currentView.view_name ? 'Atualizar' : 'Salvar'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
