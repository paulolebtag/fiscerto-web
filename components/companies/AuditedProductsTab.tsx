'use client'

import * as React from 'react'
import { toast } from 'sonner'
import { KPI } from '@/components/ui/kpi'
import { api } from '@/lib/api'
import { formatBRL } from '@/lib/masks'
import { CustomReportView } from '@/components/reports/CustomReportView'
import type { AuditedProduct, Company } from '@/lib/types'

interface Props {
  company: Company
  tenantId: number
}

/**
 * Aba "Produtos auditados" da empresa: KPIs + o relatório customizável travado
 * nesta empresa (mesmas colunas tributárias + editor de colunas + CSV do /relatorios).
 */
export function AuditedProductsTab({ company, tenantId }: Props) {
  const [products, setProducts] = React.useState<AuditedProduct[]>([])

  React.useEffect(() => {
    api
      .get<{ products: AuditedProduct[] }>(
        `/audit-products/by-company?company_id=${company.company_id}&tenant_id=${tenantId}`,
      )
      .then((r) => setProducts(r.products ?? []))
      .catch((e) =>
        toast.error(e instanceof Error ? e.message : 'Erro ao carregar produtos auditados'),
      )
  }, [company.company_id, tenantId])

  const totalCobrado = React.useMemo(
    () => products.reduce((acc, p) => acc + Number(p.charge_amount ?? 0), 0),
    [products],
  )
  const ultimaAuditoria = React.useMemo(() => {
    const last = products.reduce(
      (m, p) => (p.last_seen_at && p.last_seen_at > m ? p.last_seen_at : m),
      '',
    )
    return last ? new Date(last).toLocaleDateString('pt-BR') : '—'
  }, [products])

  return (
    <div className="space-y-3">
      <div className="hf-grid-3">
        <KPI label="Produtos auditados" value={products.length.toLocaleString('pt-BR')} />
        <KPI label="Total cobrado" value={formatBRL(totalCobrado)} />
        <KPI label="Última auditoria" value={ultimaAuditoria} />
      </div>

      <CustomReportView tenantId={tenantId} lockedCompanyId={company.company_id} />
    </div>
  )
}
