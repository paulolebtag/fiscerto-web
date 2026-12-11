/**
 * Registro de relatórios-base do sistema. Hoje só "Produtos por empresa";
 * novos relatórios entram aqui e ganham personalização/visões automaticamente.
 */
export interface BaseReport {
  key: string
  title: string
  description: string
  route: string
  icon: string
}

export const BASE_REPORTS: BaseReport[] = [
  {
    key: 'audited_products',
    title: 'Produtos por empresa',
    description:
      'Todos os produtos já auditados por cada empresa, com NCM apurado, origem, situação e adequação.',
    route: '/relatorios/produtos',
    icon: 'package',
  },
]

export const BASE_REPORT_MAP: Record<string, BaseReport> = Object.fromEntries(
  BASE_REPORTS.map((r) => [r.key, r]),
)
