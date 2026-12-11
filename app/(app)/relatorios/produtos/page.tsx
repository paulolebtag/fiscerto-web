'use client'

import { Suspense } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import { PageHeader } from '@/components/ui/page-header'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icon'
import { Spinner } from '@/components/ui/spinner'
import { useTenant } from '@/contexts/TenantContext'
import { CustomReportView } from '@/components/reports/CustomReportView'

function ProdutosReportInner() {
  const { selectedTenant } = useTenant()
  const router = useRouter()
  const sp = useSearchParams()
  const viewId = sp.get('view')

  if (!selectedTenant) {
    return (
      <div className="flex items-center gap-2 py-10 text-sm text-[var(--text-secondary)]">
        <Spinner size={14} /> Carregando…
      </div>
    )
  }

  return (
    <>
      <PageHeader
        eyebrow="Relatórios"
        title="Produtos por empresa"
        description="Todos os produtos já auditados, por empresa. Filtre, personalize as colunas e exporte em CSV."
        actions={
          <Button variant="outline" onClick={() => router.push('/relatorios')}>
            <Icon name="arrowLeft" size={12} /> Relatórios
          </Button>
        }
      />
      <CustomReportView tenantId={selectedTenant.tenant_id} initialViewId={viewId} />
    </>
  )
}

export default function ProdutosReportPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center gap-2 py-10 text-sm text-[var(--text-secondary)]">
          <Spinner size={14} /> Carregando…
        </div>
      }
    >
      <ProdutosReportInner />
    </Suspense>
  )
}
