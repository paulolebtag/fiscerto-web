'use client'

import * as React from 'react'
import Link from 'next/link'
import { useAuth } from '@/contexts/AuthContext'
import { useTenant } from '@/contexts/TenantContext'
import { api } from '@/lib/api'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { KPI } from '@/components/ui/kpi'
import { Icon } from '@/components/ui/icon'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import type { Company } from '@/lib/types'
import { AvisosCarousel } from '@/components/dashboard/AvisosCarousel'

interface AuditRow {
  audit_id: string
  audit_numero_nf: string | null
  audit_emit_nome: string | null
  company_nome?: string | null
  audit_status: string
  audit_qtd_itens: number | null
  audit_total_desaprovado: number | null
  audit_adequacao_pct?: number | null
  audit_avg_score?: number | null
  audit_created_at: string
}

interface Divergence {
  category: string
  cnt: number
}

// Mapa categoria (backend) → apresentação (rótulo + tom). Presentation-only.
const DIVERGENCE_META: Record<string, { label: string; tone: string }> = {
  NCM: { label: 'NCM divergente', tone: 'var(--danger-600)' },
  CST: { label: 'CST/CSOSN incorreto', tone: 'var(--warning-600)' },
  CFOP: { label: 'CFOP incorreto', tone: 'var(--warning-600)' },
  CEST: { label: 'CEST divergente', tone: 'var(--info-600)' },
  PIS: { label: 'PIS divergente', tone: 'var(--info-600)' },
  COFINS: { label: 'COFINS divergente', tone: 'var(--info-600)' },
  SEM_REGRA: { label: 'Produto sem regra', tone: 'var(--text-tertiary)' },
  SEM_NCM: { label: 'NCM não identificado', tone: 'var(--text-tertiary)' },
}

const STATUS_META: Record<string, { label: string; variant: React.ComponentProps<typeof Badge>['variant'] }> = {
  pending: { label: 'Pendente', variant: 'warning' },
  processing: { label: 'Processando', variant: 'info' },
  evaluated: { label: 'Pronta p/ revisão', variant: 'info' },
  reviewed: { label: 'Finalizada', variant: 'success' },
  error: { label: 'Erro', variant: 'danger' },
  archived: { label: 'Arquivada', variant: 'neutral' },
}

function fmtDate(s: string | null) {
  if (!s) return '—'
  try {
    return new Date(s).toLocaleDateString('pt-BR')
  } catch {
    return s
  }
}

export default function DashboardPage() {
  const { user } = useAuth()
  const { selectedTenant, selectedParent, isSubTenant, parentResolved } = useTenant()
  const showCredits = selectedTenant?.tenant_user_role !== 'normal'

  const [companies, setCompanies] = React.useState<Company[] | null>(null)
  const [audits, setAudits] = React.useState<AuditRow[] | null>(null)
  const [credits, setCredits] = React.useState<number | null>(null)
  const [divergences, setDivergences] = React.useState<Divergence[] | null>(null)

  React.useEffect(() => {
    if (!selectedTenant) return
    api
      .get<{ companies: Company[] }>(`/companies-list?tenant_id=${selectedTenant.tenant_id}`)
      .then((r) => setCompanies(Array.isArray(r.companies) ? r.companies : []))
      .catch(() => setCompanies([]))
    api
      .get<{ audits: AuditRow[] }>(`/fiscal-audit/list?tenant_id=${selectedTenant.tenant_id}`)
      .then((r) => setAudits(Array.isArray(r.audits) ? r.audits : []))
      .catch(() => setAudits([]))
    setDivergences(null)
    api
      .get<{ divergences: Divergence[] }>(`/fiscal-audit/divergence-summary?tenant_id=${selectedTenant.tenant_id}`)
      .then((r) => setDivergences(Array.isArray(r.divergences) ? r.divergences : []))
      .catch(() => setDivergences([]))
  }, [selectedTenant])

  React.useEffect(() => {
    if (!showCredits || !selectedTenant || !parentResolved) return
    const url =
      isSubTenant && selectedParent
        ? `/credits/balance?rel_id=${selectedParent.rel_id}`
        : `/credits/balance?tenant_id=${selectedTenant.tenant_id}`
    api
      .get<{ balance: number }>(url)
      .then((r) => setCredits(typeof r.balance === 'number' ? r.balance : null))
      .catch(() => setCredits(null))
  }, [selectedTenant, selectedParent, isSubTenant, showCredits, parentResolved])

  // ── KPIs (derivados dos dados existentes) ──
  const now = new Date()
  const xmlsMes = (audits ?? []).filter((a) => {
    if (!a.audit_created_at) return false
    const d = new Date(a.audit_created_at)
    return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear()
  }).length
  const divergencias = (audits ?? []).reduce((s, a) => s + (a.audit_total_desaprovado ?? 0), 0)
  const relatoriosProntos = (audits ?? []).filter((a) => a.audit_status === 'reviewed').length
  const semCert = (companies ?? []).filter((c) => !c.has_cert_file).length
  const aRevisar = (audits ?? []).filter((a) => a.audit_status === 'evaluated').length

  const dash = (n: number | null) => (n === null ? '—' : n.toLocaleString('pt-BR'))

  const recent = (audits ?? [])
    .slice()
    .sort((a, b) => (b.audit_created_at || '').localeCompare(a.audit_created_at || ''))
    .slice(0, 6)

  const pendencias: { icon: string; title: string; desc: string; href: string; cta: string }[] = []
  if (companies !== null && companies.length === 0)
    pendencias.push({ icon: 'building', title: 'Nenhuma empresa cadastrada', desc: 'Cadastre uma empresa para auditar notas.', href: '/companies', cta: 'Cadastrar empresa' })
  if (semCert > 0)
    pendencias.push({ icon: 'shield', title: `${semCert} empresa(s) sem certificado`, desc: 'O certificado é configurado no sistema local (Desktop).', href: '/companies', cta: 'Ver empresas' })
  if (aRevisar > 0)
    pendencias.push({ icon: 'fileText', title: `${aRevisar} auditoria(s) aguardando revisão`, desc: 'Notas avaliadas prontas para sua conferência.', href: '/audits', cta: 'Revisar' })

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm text-[var(--text-tertiary)]">Olá, {user?.user_name?.split(' ')[0]}</p>
          <h1 className="text-2xl font-bold tracking-[-0.01em]">Dashboard fiscal</h1>
          <p className="text-sm text-muted-foreground">Acompanhe auditorias, notas e divergências tributárias.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild size="sm">
            <Link href="/audits/nova"><Icon name="plus" size={14} /> Nova auditoria</Link>
          </Button>
          <Button asChild size="sm" variant="outline">
            <Link href="/baixar-notas"><Icon name="download" size={14} /> Baixar notas</Link>
          </Button>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        <Link href="/companies" className="block">
          <KPI label="Empresas" value={dash(companies === null ? null : companies.length)} icon={<Icon name="building" size={11} />} />
        </Link>
        <Link href="/audits" className="block">
          <KPI label="XMLs auditados (mês)" value={audits === null ? '—' : xmlsMes.toLocaleString('pt-BR')} icon={<Icon name="fileText" size={11} />} />
        </Link>
        <Link href="/audits" className="block">
          <KPI label="Produtos c/ divergência" value={audits === null ? '—' : divergencias.toLocaleString('pt-BR')} icon={<Icon name="alertTriangle" size={11} />} />
        </Link>
        <Link href="/relatorios" className="block">
          <KPI label="Relatórios prontos" value={audits === null ? '—' : relatoriosProntos.toLocaleString('pt-BR')} icon={<Icon name="checkCircle" size={11} />} />
        </Link>
        <Link href="/audits" className="block">
          <KPI label="Auditorias" value={audits === null ? '—' : audits.length.toLocaleString('pt-BR')} icon={<Icon name="barChart" size={11} />} />
        </Link>
        {showCredits ? (
          <Link href="/payments/creditos" className="block">
            <KPI
              label="Créditos"
              value={credits === null ? '—' : `R$ ${credits.toFixed(2).replace('.', ',')}`}
              icon={<Icon name="dollar" size={11} />}
            />
          </Link>
        ) : (
          <KPI label="Créditos" value="—" icon={<Icon name="dollar" size={11} />} />
        )}
      </div>

      {/* Avisos em destaque (carrossel) — some sozinho se não houver nenhum. A aba "Avisos" segue
          existindo com a lista completa. */}
      <AvisosCarousel />

      <div className="grid gap-4 lg:grid-cols-3">
        {/* Auditorias recentes */}
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-sm font-medium">Auditorias recentes</CardTitle>
            <Link href="/audits" className="text-xs text-[var(--text-link)] hover:underline">
              Ver todas →
            </Link>
          </CardHeader>
          <CardContent>
            {audits === null ? (
              <div className="text-sm text-muted-foreground">Carregando…</div>
            ) : recent.length === 0 ? (
              <div className="flex flex-col items-center gap-2 py-8 text-sm text-muted-foreground">
                <Icon name="fileText" size={22} />
                <span>Nenhuma auditoria ainda</span>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="hf-table">
                  <thead>
                    <tr>
                      <th>Nº NF</th>
                      <th>Emitente</th>
                      <th>Empresa</th>
                      <th>Data</th>
                      <th style={{ textAlign: 'right' }}>Itens</th>
                      <th>Status</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {recent.map((a) => {
                      const st = STATUS_META[a.audit_status] ?? { label: a.audit_status, variant: 'neutral' as const }
                      return (
                        <tr key={a.audit_id}>
                          <td className="font-medium">{a.audit_numero_nf || '—'}</td>
                          <td className="max-w-[180px] truncate">{a.audit_emit_nome || '—'}</td>
                          <td className="max-w-[140px] truncate text-[var(--text-secondary)]">{a.company_nome || '—'}</td>
                          <td className="hf-tabular">{fmtDate(a.audit_created_at)}</td>
                          <td className="hf-tabular" style={{ textAlign: 'right' }}>{a.audit_qtd_itens ?? 0}</td>
                          <td><Badge variant={st.variant}>{st.label}</Badge></td>
                          <td style={{ textAlign: 'right' }}>
                            <Link href={`/audits/${a.audit_id}`} className="text-xs text-[var(--text-link)] hover:underline">
                              abrir
                            </Link>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Divergências mais frequentes */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-sm font-medium">Divergências mais frequentes</CardTitle>
            <Link href="/audits" className="text-xs text-[var(--text-link)] hover:underline">
              Ver todas →
            </Link>
          </CardHeader>
          <CardContent>
            {divergences === null ? (
              <div className="text-sm text-muted-foreground">Carregando…</div>
            ) : divergences.length === 0 ? (
              <div className="flex flex-col items-center gap-2 py-8 text-sm text-muted-foreground">
                <Icon name="checkCircle" size={22} className="text-[var(--success-600)]" />
                <span>Nenhuma divergência encontrada</span>
              </div>
            ) : (
              <ul className="flex flex-col">
                {divergences.map((d) => {
                  const meta = DIVERGENCE_META[d.category] ?? { label: d.category, tone: 'var(--text-tertiary)' }
                  return (
                    <li
                      key={d.category}
                      className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] py-2 last:border-0"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: meta.tone }}
                        />
                        <span className="truncate text-[13px] text-foreground">{meta.label}</span>
                      </div>
                      <span className="hf-tabular text-[13px] font-semibold text-[var(--text-secondary)]">
                        {d.cnt.toLocaleString('pt-BR')}
                      </span>
                    </li>
                  )
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Pendências (faixa) */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm font-medium">Pendências</CardTitle>
        </CardHeader>
        <CardContent>
          {companies === null || audits === null ? (
            <div className="text-sm text-muted-foreground">Carregando…</div>
          ) : pendencias.length === 0 ? (
            <div className="flex items-center gap-2 rounded-[var(--radius-md)] bg-[var(--surface-success)] px-3 py-2 text-sm text-[var(--text-secondary)]">
              <Icon name="checkCircle" size={14} className="text-[var(--success-600)]" /> Tudo em dia por aqui.
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {pendencias.map((p, i) => (
                <div key={i} className="flex items-start gap-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] p-3">
                  <Icon name={p.icon} size={16} className="mt-0.5 shrink-0 text-[var(--text-tertiary)]" />
                  <div className="min-w-0 flex-1">
                    <div className="text-[13px] font-medium">{p.title}</div>
                    <div className="text-[12px] text-muted-foreground">{p.desc}</div>
                    <Link href={p.href} className="mt-1 inline-block text-xs text-[var(--text-link)] hover:underline">
                      {p.cta} →
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
