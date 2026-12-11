'use client'

import { useEffect, useMemo, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { toast } from 'sonner'

import { Archive, ArchiveRestore, RotateCcw, Ban, Trash2 } from 'lucide-react'

import { PageHeader, Section } from '@/components/ui/page-header'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Icon } from '@/components/ui/icon'
import { Spinner } from '@/components/ui/spinner'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import { useConfirm } from '@/components/ui/use-confirm'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { HardDeleteCompanyDialog } from '@/components/companies/HardDeleteCompanyDialog'

import { api } from '@/lib/api'
import { masks } from '@/lib/masks'
import { CNAE } from '@/lib/cnae'
import { COMPANY_STATUS_META, type Company, type NfDownloadRequest } from '@/lib/types'
import { useBreadcrumbLabel, useTabDetails } from '@/lib/breadcrumb-store'
import { useTenant } from '@/contexts/TenantContext'
import { useAuth } from '@/contexts/AuthContext'
import { CompanyDialog } from '@/components/companies/CompanyDialog'
import { CredentialStatusChips } from '@/components/companies/CredentialStatusChips'
import { DownloadNotesTab } from '@/components/companies/DownloadNotesTab'
// DT-12.6-web — pontinho de novidade nas abas Arquivos/Baixar notas.
import { useSelosNasAbas } from '@/lib/useSelosNasAbas'
import { SeloNovidade } from '@/components/ui/selo-novidade'
import { ProdutosTab } from '@/components/companies/ProdutosTab'

const CNAE_MAP = new Map(CNAE.map((c) => [c.codigo, c.descricao]))
const cnaeLabel = (code: string) => `${code}${CNAE_MAP.get(code) ? ' — ' + CNAE_MAP.get(code) : ''}`

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 py-1.5">
      <span className="text-[11px] font-medium uppercase tracking-[0.04em] text-[var(--text-tertiary)]">
        {label}
      </span>
      <span className="text-[13px] text-foreground">{children || <span className="text-[var(--text-tertiary)]">—</span>}</span>
    </div>
  )
}

function MetaCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-2.5">
      <div className="mb-1 text-[10.5px] font-semibold uppercase tracking-[0.04em] text-[var(--text-tertiary)]">{label}</div>
      <div className="text-[14px] font-medium">{value}</div>
    </div>
  )
}

function fmtCertDate(iso: string): string {
  const d = new Date(iso + 'T00:00:00')
  return Number.isNaN(d.getTime()) ? iso : `válido até ${d.toLocaleDateString('pt-BR', { month: '2-digit', year: 'numeric' })}`
}

export default function CompanyDetailPage() {
  const params = useParams<{ id: string }>()
  const router = useRouter()
  const { selectedTenant } = useTenant()
  const { user } = useAuth()
  const { confirm, confirmDialog } = useConfirm()
  const [company, setCompany] = useState<Company | null>(null)
  const [loading, setLoading] = useState(true)
  const [editOpen, setEditOpen] = useState(false)
  const [hardDeleteOpen, setHardDeleteOpen] = useState(false)
  const [activeTab, setActiveTab] = useState('cadastro')
  // DT-12.6-web — mapa de "kind → aba" para o pontinho de novidade. As outras abas (produtos,
  // cadastro) não recebem selo neste momento — se um dia precisar, é só apontar aqui.
  const { temSelo } = useSelosNasAbas(
    // (WEB-03) `files` deixou de ter aba: o selo de novidade de arquivo nao aponta para lugar
    // nenhum, e um pontinho que nao leva a nada e' pior do que nenhum pontinho.
    { downloads: 'baixar-notas', files: null, companies: null, credits: null, support: null, audit: null },
    activeTab,
  )
  const [initialModo, setInitialModo] = useState<'agora' | 'agendamento' | null>(null)
  const [situacaoInicial, setSituacaoInicial] = useState<'pendentes' | 'auditados' | 'todos' | undefined>(undefined)
  // (WEB-04) `files` deixou de ser "notas guardadas na web" e passou a ser o total de PRODUTOS do
  // catálogo, consultado ao vivo no Desktop. `files_ok` diz se a consulta chegou — sem isso, o
  // card mostrava 0 com cara de verdade quando o computador estava desligado.
  const [meta, setMeta] = useState<{ files: number; files_ok: boolean; schedules: number; pendencias: number } | null>(null)

  const isAdmin = selectedTenant?.tenant_user_role === 'admin' || !!user?.user_is_master_admin

  // Breadcrumb (U7.6): mostra o nome da empresa no lugar do UUID da URL.
  useBreadcrumbLabel(params.id, company?.company_nome)

  // U7.5 — tooltip da aba. Só o que esta página já tem em mãos; `meta.files` chega depois e a
  // linha simplesmente aparece quando chegar (linhas vazias são descartadas).
  useTabDetails(params.id, [
    { rotulo: 'Razão social', valor: company?.company_nome ?? '' },
    { rotulo: 'CNPJ', valor: company?.company_cnpj ? masks.cnpj(company.company_cnpj) : '' },
    { rotulo: 'UF', valor: company?.company_uf ?? '' },
    { rotulo: 'Produtos no catálogo', valor: meta?.files_ok ? String(meta.files) : '' },
  ])

  // Deep-link do Desktop: ?tab=baixar-notas&modo=agora|agendamento
  // (WEB-03) `?tab=arquivos` vinha de versoes antigas do app. Cai em Produtos, que e' o que
  // existe agora — deixar a aba padrao seria dar a impressao de que o link quebrou.
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search)
    const tab = sp.get('tab')
    const m = sp.get('modo')
    if (tab === 'baixar-notas' || m === 'agora' || m === 'agendamento') setActiveTab('baixar-notas')
    else if (tab === 'arquivos' || tab === 'produtos') setActiveTab('produtos')
    if (m === 'agora' || m === 'agendamento') setInitialModo(m)
    // `?situacao=auditados` vem de "Minhas auditorias → ver produtos auditados". Sem isto a aba
    // abriria em "faltam", que é o oposto do que o link prometeu.
    const sit = sp.get('situacao')
    if (sit === 'auditados' || sit === 'pendentes' || sit === 'todos') setSituacaoInicial(sit)
  }, [])

  // Meta cards do Cadastro (Notas no computador / Agendamentos ativos)
  useEffect(() => {
    if (!selectedTenant || !params?.id) return
    const t = selectedTenant.tenant_id
    Promise.all([
      // (WEB-04) Era `/nf-files-list`, e esse flow está DESLIGADO desde a WEB-03 — o `.catch`
      // engolia a falha e o card dizia "0 arquivo(s)" para todo mundo, com cara de fato.
      // Agora pergunta ao Desktop, pelo mesmo caminho da aba Produtos, e pede só o total
      // (`page_size=1`): a página do Cadastro não precisa da lista, só do número.
      api
        .get<{ total?: number; desktop_ok?: boolean }>(
          `/catalog-products-list?company_id=${params.id}&tenant_id=${t}&page=1&page_size=1`,
        )
        .catch(() => ({ total: 0, desktop_ok: false })),
      api
        .get<{ requests: NfDownloadRequest[] }>(`/nf-downloads-list?company_id=${params.id}&tenant_id=${t}`)
        .catch(() => ({ requests: [] })),
      // Pendências do contador: produtos cujo nome não decide o NCM. Só o número aqui
      // (`page_size=1`); a lista tem tela própria. O `.catch` devolve 0 porque um aviso que não
      // carregou não pode derrubar o cadastro da empresa.
      api
        .get<{ abertas?: number }>(
          `/pendencias-list?company_id=${params.id}&tenant_id=${t}&page=1&page_size=1`,
        )
        .catch(() => ({ abertas: 0 })),
    ]).then(([f, d, p]) =>
      setMeta({
        files: f.total ?? 0,
        files_ok: f.desktop_ok !== false,
        schedules: (d.requests ?? []).filter((r) => r.kind === 'schedule' && r.is_active).length,
        pendencias: p.abertas ?? 0,
      }),
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedTenant, params?.id])

  const load = () => {
    if (!selectedTenant || !params?.id) return
    setLoading(true)
    api
      .get<{ company: Company | null }>(
        `/companies-get?company_id=${params.id}&tenant_id=${selectedTenant.tenant_id}`,
      )
      .then((r) => setCompany(r.company))
      .catch((e) => toast.error(e instanceof Error ? e.message : 'Erro ao carregar empresa'))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedTenant, params?.id])

  // E7 — transição de estado. A validação de transição vive no backend (/companies-set-status).
  const setStatus = async (
    target: 'active' | 'inactive' | 'archived',
    copy: { title: string; description: string; confirmText: string; destructive?: boolean; done: string },
  ) => {
    if (!company || !selectedTenant) return
    const ok = await confirm({
      title: copy.title,
      description: copy.description,
      confirmText: copy.confirmText,
      variant: copy.destructive ? 'destructive' : 'default',
    })
    if (!ok) return
    try {
      await api.post('/companies-set-status', {
        tenant_id: selectedTenant.tenant_id,
        company_id: company.company_id,
        target_status: target,
      })
      toast.success(copy.done)
      load()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Erro ao atualizar a empresa')
    }
  }

  const regimeLabel = useMemo(() => {
    if (!company?.company_regime) return null
    return company.company_regime === 'simples' ? 'Simples Nacional' : 'Normal (Lucro Presumido / Real)'
  }, [company])

  if (loading) {
    return (
      <div className="flex items-center gap-2 py-10 text-sm text-[var(--text-secondary)]">
        <Spinner size={14} /> Carregando empresa…
      </div>
    )
  }

  if (!company) {
    return (
      <>
        <PageHeader title="Empresa não encontrada" description="O cadastro não existe ou não pertence a este tenant." />
        <Button variant="outline" onClick={() => router.push('/companies')}>
          <Icon name="arrowLeft" size={12} /> Voltar para Empresas
        </Button>
      </>
    )
  }

  const secundarios = company.company_cnae_secundarios ?? []

  return (
    <>
      <PageHeader
        title={company.company_nome}
        description={company.company_cnpj ? masks.cnpj(company.company_cnpj) : 'Sem CNPJ'}
        actions={
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => router.push('/companies')}>
              <Icon name="arrowLeft" size={12} /> Voltar
            </Button>
            {isAdmin && (
              <>
                <Button onClick={() => setEditOpen(true)}>
                  <Icon name="edit" size={12} /> Editar
                </Button>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="outline" size="icon" aria-label="Ações da empresa">
                      <Icon name="moreV" size={14} />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-52">
                    {company.company_status === 'active' && (
                      <DropdownMenuItem
                        onClick={() =>
                          setStatus('inactive', {
                            title: 'Inativar empresa?',
                            description: `"${company.company_nome}" sai das listagens e seletores do dia-a-dia, mas os dados ficam preservados e ela pode ser reativada depois.`,
                            confirmText: 'Inativar',
                            done: 'Empresa inativada',
                          })
                        }
                      >
                        <Ban size={13} /> Inativar
                      </DropdownMenuItem>
                    )}
                    {company.company_status === 'inactive' && (
                      <DropdownMenuItem
                        onClick={() =>
                          setStatus('active', {
                            title: 'Reativar empresa?',
                            description: `"${company.company_nome}" volta a aparecer nas listagens e seletores.`,
                            confirmText: 'Reativar',
                            done: 'Empresa reativada',
                          })
                        }
                      >
                        <RotateCcw size={13} /> Reativar
                      </DropdownMenuItem>
                    )}
                    {(company.company_status === 'active' || company.company_status === 'inactive') && (
                      <DropdownMenuItem
                        onClick={() =>
                          setStatus('archived', {
                            title: 'Arquivar empresa?',
                            description: `"${company.company_nome}" vai para a aba "Arquivadas" (fila para exclusão definitiva). Os dados continuam preservados até uma exclusão explícita.`,
                            confirmText: 'Arquivar',
                            done: 'Empresa arquivada',
                          })
                        }
                      >
                        <Archive size={13} /> Arquivar
                      </DropdownMenuItem>
                    )}
                    {company.company_status === 'archived' && (
                      <>
                        <DropdownMenuItem
                          onClick={() =>
                            setStatus('inactive', {
                              title: 'Desarquivar empresa?',
                              description: `"${company.company_nome}" volta para o estado "Inativa". Para voltar a usá-la, reative em seguida.`,
                              confirmText: 'Desarquivar',
                              done: 'Empresa desarquivada',
                            })
                          }
                        >
                          <ArchiveRestore size={13} /> Desarquivar
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem variant="destructive" onClick={() => setHardDeleteOpen(true)}>
                          <Trash2 size={13} /> Excluir definitivamente
                        </DropdownMenuItem>
                      </>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              </>
            )}
          </div>
        }
      />

      {/* O motor perguntou algo que só o contador sabe responder (resfriado ou congelado?).
          Fica ACIMA das abas de propósito: enterrado numa aba, ninguém responde, e cada produto
          parado aqui é um NCM que o motor não fecha. */}
      {meta && meta.pendencias > 0 ? (
        <div className="mb-3 flex flex-wrap items-center gap-3 rounded-[var(--radius-sm)] border border-[color-mix(in_oklab,var(--warning-600)_25%,transparent)] bg-[var(--surface-warning)] px-3 py-2">
          <Icon name="helpCircle" size={14} className="text-[var(--on-warning)]" />
          <span className="text-[13px] text-[var(--on-warning)]">
            {meta.pendencias.toLocaleString('pt-BR')} produto(s) esperando a sua resposta para
            fechar o NCM.
          </span>
          <Button size="sm" variant="outline" onClick={() => router.push(`/companies/${params.id}/pendencias`)}>
            Responder
          </Button>
        </div>
      ) : null}

      <Tabs value={activeTab} onValueChange={setActiveTab} className="mt-1">
        <TabsList variant="line" className="mb-3">
          <TabsTrigger value="cadastro">Cadastro</TabsTrigger>
          {/* (WEB-03) A aba Arquivos saiu da web — decisão do Paulo, 28/09. A web não guarda nem
              mostra mais nota fiscal: o XML vive no computador do contador e o que a web conhece
              é o que foi PAGO (produtos auditados). Era o `nf-files-sync` que alimentava isto, e
              era ele que derrubava o n8n: relia a pasta inteira e empurrava tudo (5.143 notas já
              bastaram em 21/09; o teste de 2 anos tem ~158 mil). Ver as notas continua possível
              no app Fiscerto Desktop, que é onde elas estão. */}
          <TabsTrigger value="baixar-notas">
            Baixar notas
            <SeloNovidade visivel={temSelo('baixar-notas')} aria-label="Novas atualizações de download" />
          </TabsTrigger>
          <TabsTrigger value="produtos">Produtos</TabsTrigger>
        </TabsList>

        <TabsContent value="cadastro">
      <div className="hf-grid-3 mb-4">
        {/* (WEB-04) "Sem resposta do computador" em vez de 0: dizer zero quando não se conseguiu
            perguntar é a mentira que o `status-conexao` existe para evitar. */}
        <MetaCard
          label="Produtos no catálogo"
          value={meta ? (meta.files_ok ? `${meta.files} produto(s)` : 'Sem resposta do computador') : '—'}
        />
        <MetaCard label="Agendamentos" value={meta ? `${meta.schedules} ativo(s)` : '—'} />
        <MetaCard label="Validade do certificado" value={company.cert_valid_until ? fmtCertDate(company.cert_valid_until) : '—'} />
      </div>
      <Section title="Identificação">
        <div className="hf-grid-3">
          <Row label="Código">{company.company_codigo}</Row>
          <Row label="CNPJ">{company.company_cnpj ? masks.cnpj(company.company_cnpj) : null}</Row>
          <Row label="Inscrição Estadual">{company.company_ie ? masks.ie(company.company_ie) : null}</Row>
          <Row label="E-mail">{company.company_email}</Row>
          <Row label="Status">
            <Badge variant={(COMPANY_STATUS_META[company.company_status] ?? COMPANY_STATUS_META.active).badge}>
              {(COMPANY_STATUS_META[company.company_status] ?? COMPANY_STATUS_META.active).label}
            </Badge>
          </Row>
        </div>
      </Section>

      <Section title="Endereço">
        <div className="hf-grid-3">
          <Row label="Endereço">{company.company_endereco}</Row>
          <Row label="Estado (UF)">{company.company_uf}</Row>
          <Row label="Município">{company.company_municipio}</Row>
        </div>
      </Section>

      <Section title="Fiscal">
        <div className="hf-grid-3">
          <Row label="Regime tributário">{regimeLabel}</Row>
          <Row label="Atividade">{company.company_activity_label}</Row>
          <Row label="CNAE principal">
            {company.company_cnae_principal ? cnaeLabel(company.company_cnae_principal) : null}
          </Row>
        </div>
        <Row label="CNAEs secundários">
          {secundarios.length ? (
            <div className="flex flex-wrap gap-1">
              {secundarios.map((c) => (
                <Badge key={c} variant="neutral">
                  {cnaeLabel(c)}
                </Badge>
              ))}
            </div>
          ) : null}
        </Row>
      </Section>

      <Section title="Credenciais (sistema local)">
        <CredentialStatusChips
          status={{
            has_sefaz_usuario: company.has_sefaz_usuario,
            has_sefaz_senha: company.has_sefaz_senha,
            has_cert_file: company.has_cert_file,
            has_cert_senha: company.has_cert_senha,
          }}
          syncedAt={company.local_creds_synced_at}
        />
      </Section>
        </TabsContent>

        <TabsContent value="baixar-notas">
          {selectedTenant && (
            <DownloadNotesTab
              company={company}
              tenantId={selectedTenant.tenant_id}
              isAdmin={isAdmin}
              initialModo={initialModo}
            />
          )}
        </TabsContent>

        <TabsContent value="produtos">
          {selectedTenant && (
            <ProdutosTab
              company={company}
              tenantId={selectedTenant.tenant_id}
              isAdmin={isAdmin}
              situacaoInicial={situacaoInicial}
            />
          )}
        </TabsContent>
      </Tabs>

      {selectedTenant && (
        <CompanyDialog
          open={editOpen}
          onOpenChange={setEditOpen}
          tenantId={selectedTenant.tenant_id}
          company={company}
          onSaved={load}
        />
      )}

      {selectedTenant && (
        <HardDeleteCompanyDialog
          open={hardDeleteOpen}
          onOpenChange={setHardDeleteOpen}
          company={company}
          tenantId={selectedTenant.tenant_id}
          onDeleted={() => router.push('/companies')}
        />
      )}

      {confirmDialog}
    </>
  )
}
