'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { PageHeader } from '@/components/ui/page-header'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Icon } from '@/components/ui/icon'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { api } from '@/lib/api'
import { useTenant } from '@/contexts/TenantContext'
import { BASE_REPORTS, BASE_REPORT_MAP } from '@/lib/reports'
import type { SavedReportView } from '@/lib/types'

export default function RelatoriosPage() {
  const router = useRouter()
  const { selectedTenant } = useTenant()
  const [views, setViews] = React.useState<SavedReportView[]>([])
  const [loading, setLoading] = React.useState(true)
  const [newOpen, setNewOpen] = React.useState(false)

  const load = React.useCallback(() => {
    if (!selectedTenant) return
    setLoading(true)
    api
      .get<{ views: SavedReportView[] }>(`/audit-products/views-list?tenant_id=${selectedTenant.tenant_id}`)
      .then((r) => setViews(r.views ?? []))
      .catch(() => toast.error('Erro ao carregar relatórios'))
      .finally(() => setLoading(false))
  }, [selectedTenant])

  React.useEffect(() => {
    load()
  }, [load])

  async function remove(v: SavedReportView) {
    try {
      await api.post('/audit-products/views-delete', {
        tenant_id: selectedTenant!.tenant_id,
        view_id: v.view_id,
      })
      toast.success('Personalização excluída')
      load()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Erro ao excluir')
    }
  }

  function openView(v: SavedReportView) {
    const base = BASE_REPORT_MAP[v.view_report_key]
    if (!base) return
    router.push(`${base.route}?view=${v.view_id}`)
  }

  return (
    <>
      <PageHeader
        title="Relatórios"
        description="Relatórios do sistema e suas personalizações salvas (filtros e colunas)."
        actions={
          <Button onClick={() => setNewOpen(true)}>
            <Icon name="plus" size={12} /> Novo relatório personalizado
          </Button>
        }
      />

      {loading ? (
        <div className="hf-grid-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} height={92} />
          ))}
        </div>
      ) : views.length === 0 ? (
        <EmptyState
          icon={<Icon name="barChart" size={22} />}
          title="Nenhuma personalização salva"
          description="Crie um relatório personalizado a partir de um relatório do sistema, ajuste as colunas e salve."
          action={
            <Button onClick={() => setNewOpen(true)}>
              <Icon name="plus" size={12} /> Novo relatório personalizado
            </Button>
          }
        />
      ) : (
        <div className="hf-grid-3">
          {views.map((v) => {
            const base = BASE_REPORT_MAP[v.view_report_key]
            return (
              <div
                key={v.view_id}
                className="group flex flex-col gap-2 rounded-[var(--radius-lg)] border border-[var(--border-default)] bg-[var(--bg-surface)] p-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => openView(v)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="truncate text-[14px] font-medium">{v.view_name}</div>
                    <Badge variant="neutral" className="mt-1">
                      {base?.title ?? v.view_report_key}
                    </Badge>
                  </button>
                  <button
                    type="button"
                    title="Excluir"
                    onClick={() => remove(v)}
                    className="opacity-0 transition-opacity group-hover:opacity-100 text-[var(--text-tertiary)] hover:text-[var(--danger-600)]"
                  >
                    <Icon name="trash" size={14} />
                  </button>
                </div>
                <Button variant="outline" size="sm" onClick={() => openView(v)}>
                  <Icon name="external" size={12} /> Abrir
                </Button>
              </div>
            )
          })}
        </div>
      )}

      {/* Novo relatório personalizado → escolher relatório-base */}
      <Dialog open={newOpen} onOpenChange={setNewOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Novo relatório personalizado</DialogTitle>
            <DialogDescription>Escolha um relatório do sistema para personalizar.</DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-1">
            {BASE_REPORTS.map((r) => (
              <button
                key={r.key}
                type="button"
                onClick={() => {
                  setNewOpen(false)
                  router.push(r.route)
                }}
                className="flex w-full items-start gap-3 rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--bg-surface)] p-3 text-left transition-colors hover:border-[var(--primary-400)] hover:bg-[var(--bg-subtle)]"
              >
                <div className="mt-0.5 text-[var(--primary-600)]">
                  <Icon name={r.icon} size={18} />
                </div>
                <div className="min-w-0">
                  <div className="text-[13.5px] font-medium">{r.title}</div>
                  <div className="text-[12px] text-[var(--text-secondary)]">{r.description}</div>
                </div>
              </button>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
