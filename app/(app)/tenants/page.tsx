'use client'

import { useEffect, useState } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import { useRouter } from 'next/navigation'
import { api } from '@/lib/api'
import { Tenant, SubscriptionEntry } from '@/lib/types'
import { isValidSlug, sanitizeSlug } from '@/lib/validators'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useConfirm } from '@/components/ui/use-confirm'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { DataTable, type DataTableColumn } from '@/components/ui/data-table'
import { Pagination } from '@/components/ui/pagination'
import { Tooltip } from '@/components/ui/tooltip'
import { Plus, Pencil, Archive, Link2, Lock, Unlock, DollarSign, Settings2, RotateCcw, CreditCard, GitBranch, Users, FlaskConical, Download } from 'lucide-react'

/** Teto padrão da casa: nenhuma listagem devolve tudo. O flow também recusa acima de 200. */
const DEFAULT_PAGE_SIZE = 50
const PAGE_SIZE_OPTIONS = [20, 50, 100, 200]
/** Histórico de mensalidades: cabe num diálogo, então é "mostrar mais" em vez de páginas. */
const SUBS_PAGE_SIZE = 24

interface TenantForm {
  name: string
  description: string
  slug: string
  logo_url: string
  /** P6.6 — conta de teste. Só etiqueta: não bloqueia, não isenta de cobrança, não apaga nada. */
  is_test: boolean
}

export default function TenantsPage() {
  const { user } = useAuth()
  const router = useRouter()
  const [tenants, setTenants] = useState<Tenant[]>([])
  const { confirm, confirmDialog } = useConfirm()
  const [filter, setFilter] = useState<'all' | 'blocked' | 'negative_credits' | 'overdue_subscription'>('all')
  const [loading, setLoading] = useState(true)

  // Dialogs
  const [editTarget, setEditTarget] = useState<Tenant | null>(null)
  const [form, setForm] = useState<TenantForm>({ name: '', description: '', slug: '', logo_url: '', is_test: false })
  const [slugError, setSlugError] = useState('')
  const [dialogOpen, setDialogOpen] = useState(false)

  const [inviteUrl, setInviteUrl] = useState<string | null>(null)
  const [inviteOpen, setInviteOpen] = useState(false)

  // Credits dialog
  const [creditsTarget, setCreditsTarget] = useState<Tenant | null>(null)
  const [creditsAmount, setCreditsAmount] = useState('')
  const [creditsDesc, setCreditsDesc] = useState('')
  const [creditsOpen, setCreditsOpen] = useState(false)
  const [creditsLoading, setCreditsLoading] = useState(false)

  // Rates dialog
  const [ratesTarget, setRatesTarget] = useState<Tenant | null>(null)
  const [ratesMult, setRatesMult] = useState('')
  const [ratesFixed, setRatesFixed] = useState('')
  const [ratesSub, setRatesSub] = useState('')
  const [ratesAuditPrice, setRatesAuditPrice] = useState('')
  // E11 — overrides de mensalidade/baixar-notas por tenant (vazio = usa global)
  const [ratesDlMonthly, setRatesDlMonthly] = useState('')
  const [ratesMaxCo, setRatesMaxCo] = useState('')
  const [ratesExtraCo, setRatesExtraCo] = useState('')
  const [ratesIncDl, setRatesIncDl] = useState('')
  const [ratesExtraDl, setRatesExtraDl] = useState('')
  const [ratesOpen, setRatesOpen] = useState(false)
  const [ratesLoading, setRatesLoading] = useState(false)

  // Link (relationship) dialog
  const [linkTarget, setLinkTarget] = useState<Tenant | null>(null)
  const [linkParentId, setLinkParentId] = useState('')
  const [linkOpen, setLinkOpen] = useState(false)
  // Candidatos a pai: buscados no servidor (ver o efeito perto de `openLink`), não recortados
  // da lista da tela — que agora é só uma página.
  const [linkBusca, setLinkBusca] = useState('')
  const [linkOpcoes, setLinkOpcoes] = useState<Tenant[]>([])
  const [linkTotal, setLinkTotal] = useState(0)
  const [linkLoading, setLinkLoading] = useState(false)

  // Subscriptions dialog
  const [subTarget, setSubTarget] = useState<Tenant | null>(null)
  const [subList, setSubList] = useState<SubscriptionEntry[]>([])
  const [subMonth, setSubMonth] = useState('')
  const [subAmount, setSubAmount] = useState('')
  const [subOpen, setSubOpen] = useState(false)
  const [subLoading, setSubLoading] = useState(false)
  const [subPage, setSubPage] = useState(1)
  const [subTotal, setSubTotal] = useState(0)
  const [subListLoading, setSubListLoading] = useState(false)

  useEffect(() => {
    if (!user?.user_is_master_admin) router.push('/dashboard')
  }, [user])

  const [activeList, setActiveList] = useState<Tenant[]>([])
  const [archivedList, setArchivedList] = useState<Tenant[]>([])
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')

  // Paginação SERVER-SIDE. A tela baixava a tabela de tenants inteira (duas vezes: ativos e
  // arquivados) e só então filtrava, buscava e paginava no navegador. Agora o servidor manda
  // uma página por vez — e, por consequência, o filtro e a busca precisaram ir junto: filtrar
  // 50 linhas de 4.000 parece funcionar e não funciona.
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE)
  const [total, setTotal] = useState(0)
  const [archPage, setArchPage] = useState(1)
  const [archPageSize, setArchPageSize] = useState(DEFAULT_PAGE_SIZE)
  const [archTotal, setArchTotal] = useState(0)
  const [refreshKey, setRefreshKey] = useState(0)

  // A busca roda no SERVIDOR — debounce p/ não disparar uma query por tecla.
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search.trim()), 350)
    return () => clearTimeout(t)
  }, [search])

  // Busca ou filtro mudou → volta pra primeira página, senão o usuário fica olhando uma página
  // que não existe mais no resultado novo.
  useEffect(() => { setPage(1) }, [debouncedSearch, filter])

  useEffect(() => {
    if (!user?.user_is_master_admin) return
    let cancelado = false
    setLoading(true)
    const params = new URLSearchParams({ filter, page: String(page), page_size: String(pageSize) })
    if (debouncedSearch) params.set('search', debouncedSearch)
    api.get<{ tenants: Tenant[]; total: number }>(`/tenants-list?${params.toString()}`)
      .then(r => {
        if (cancelado) return
        setActiveList(r.tenants ?? [])
        setTotal(r.total ?? 0)
      })
      .catch(() => { if (!cancelado) toast.error('Erro ao carregar tenants') })
      .finally(() => { if (!cancelado) setLoading(false) })
    return () => { cancelado = true }
  }, [user, filter, page, pageSize, debouncedSearch, refreshKey])

  useEffect(() => {
    if (!user?.user_is_master_admin) return
    let cancelado = false
    const params = new URLSearchParams({
      filter: 'archived', page: String(archPage), page_size: String(archPageSize),
    })
    api.get<{ tenants: Tenant[]; total: number }>(`/tenants-list?${params.toString()}`)
      .then(r => {
        if (cancelado) return
        setArchivedList(r.tenants ?? [])
        setArchTotal(r.total ?? 0)
      })
      .catch(() => { if (!cancelado) toast.error('Erro ao carregar tenants arquivados') })
    return () => { cancelado = true }
  }, [user, archPage, archPageSize, refreshKey])

  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  const currentPage = Math.min(page, totalPages)
  useEffect(() => { if (page > totalPages) setPage(totalPages) }, [totalPages, page])

  const archTotalPages = Math.max(1, Math.ceil(archTotal / archPageSize))
  const archCurrentPage = Math.min(archPage, archTotalPages)
  useEffect(() => { if (archPage > archTotalPages) setArchPage(archTotalPages) }, [archTotalPages, archPage])

  /** Recarrega as duas abas mantendo página, filtro e busca — usado após qualquer escrita. */
  const reload = () => setRefreshKey(k => k + 1)

  const toggleChildren = async (t: Tenant) => {
    try {
      await api.post('/tenants-children-flag', {
        tenant_id: t.tenant_id,
        can_have_children: !t.tenant_can_have_children,
      })
      toast.success(
        t.tenant_can_have_children
          ? 'Tenant não pode mais ter clientes'
          : 'Tenant habilitado a ter clientes'
      )
      reload()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Erro ao alterar permissão')
    }
  }

  /**
   * P6.6b — marca/desmarca conta de teste com um clique.
   *
   * Usa o endpoint DEDICADO `tenants-test-flag`, não o `tenants-update`: aquele reescreve nome,
   * slug, logo e mensagem de conclusão a partir do corpo, então um clique que mandasse só a
   * flag apagaria tudo isso. Mesmo motivo de existir o `tenants-children-flag`.
   */
  const toggleTest = async (t: Tenant) => {
    try {
      const r = await api.post<{ ok: boolean; motivo?: string; is_test?: boolean }>(
        '/tenants-test-flag',
        { tenant_id: t.tenant_id, alvo_id: t.tenant_id, is_test: !t.tenant_is_test },
      )
      if (r.ok === false) {
        toast.error('Não foi possível: só o admin master marca, e o tenant master nunca vira teste.')
        return
      }
      toast.success(r.is_test ? 'Marcado como conta de teste' : 'Não é mais conta de teste')
      reload()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Erro ao alterar a etiqueta')
    }
  }

  /**
   * Liga/desliga o módulo "Baixar notas" da conta (`tenant_has_download_addon`).
   *
   * Mesmo endpoint que o próprio cliente usa em Configurações > Plano — aqui é o master fazendo
   * pelo cliente. Quem decide se pode é o flow; o front só mostra o resultado.
   */
  const toggleDownloadAddon = async (t: Tenant) => {
    const next = !t.tenant_has_download_addon
    try {
      await api.post('/billing/set-addon', { tenant_id: t.tenant_id, has_download_addon: next })
      toast.success(next ? 'Baixar notas habilitado' : 'Baixar notas desabilitado')
      reload()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Erro ao alterar o módulo')
    }
  }

  const isOverdue = (t: Tenant): boolean => {
    const isClient = String(t.tenant_is_subscription_client) === 'true'
    const paid = String(t.tenant_sub_paid_current_month) === 'true'
    return isClient && !paid
  }

  /**
   * E-mails da conta que casam com o termo — usado SÓ para mostrar o motivo do resultado.
   *
   * Quem decide se a linha entra é o servidor (`?search=`, que olha nome, identificador e e-mail
   * de qualquer usuário da conta). Isto aqui só explica por que ela veio: buscar pelo e-mail é o
   * caminho mais comum no suporte — a pessoa escreve de um endereço e ninguém sabe de cabeça em
   * que workspace ela está —, e sem o destaque o resultado parece não ter relação com o digitado.
   * Os e-mails só chegam para o admin master; o backend decide isso.
   */
  const emailsQueCasam = (t: Tenant, termo: string): string[] => {
    const q = termo.trim().toLowerCase()
    if (!q) return []
    return (t.tenant_user_emails ?? []).filter(e => e?.toLowerCase().includes(q))
  }

  // O filtro e a busca agora são do SERVIDOR (`?filter=&search=`). Filtrar aqui voltaria a
  // olhar só a página carregada — daria um resultado plausível e errado.

  const openCreate = () => {
    setEditTarget(null)
    setForm({ name: '', description: '', slug: '', logo_url: '', is_test: false })
    setSlugError('')
    setDialogOpen(true)
  }

  const openEdit = (t: Tenant) => {
    setEditTarget(t)
    const logo = t.tenant_logo_url
    setForm({ name: t.tenant_name, description: t.tenant_description || '', slug: t.tenant_slug, logo_url: (logo && logo !== 'null') ? logo : '', is_test: !!t.tenant_is_test })
    setSlugError('')
    setDialogOpen(true)
  }

  const save = async () => {
    setSlugError('')
    if (!isValidSlug(form.slug)) {
      setSlugError('Slug deve conter apenas letras minúsculas, números e hífens')
      return
    }
    try {
      if (editTarget) {
        await api.post('/tenants-update', { tenant_id: editTarget.tenant_id, ...form, logo_url: form.logo_url || null })
        toast.success('Tenant atualizado')
      } else {
        // `is_test` não vai na criação: o endpoint não aceita, e marcar como teste é uma
        // decisão posterior, não parte de criar o tenant.
        const { is_test: _ignorado, ...novo } = form
        await api.post('/tenants-create', { ...novo, logo_url: form.logo_url || null })
        toast.success('Tenant criado')
      }
      setDialogOpen(false)
      reload()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Erro ao salvar')
    }
  }

  const archive = async (t: Tenant) => {
    const ok = await confirm({
      title: `Arquivar "${t.tenant_name}"?`,
      description: 'O tenant ficará arquivado — você pode restaurá-lo depois.',
      confirmText: 'Arquivar',
      cancelText: 'Cancelar',
    })
    if (!ok) return
    try {
      await api.post('/tenants-archive', { tenant_id: t.tenant_id })
      toast.success('Tenant arquivado')
      reload()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Erro ao arquivar')
    }
  }

  const unarchive = async (t: Tenant) => {
    try {
      await api.post('/tenants-unarchive', { tenant_id: t.tenant_id })
      toast.success('Tenant desarquivado')
      reload()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Erro ao desarquivar')
    }
  }

  const toggleBlock = async (t: Tenant) => {
    const block = !t.tenant_is_blocked
    try {
      await api.post('/tenants-block', { tenant_id: t.tenant_id, block })
      toast.success(block ? 'Tenant bloqueado' : 'Tenant desbloqueado')
      reload()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Erro ao alterar bloqueio')
    }
  }

  const generateInvite = async (t: Tenant) => {
    try {
      const res = await api.post<{ invite_url: string }>('/invites-generate', { tenant_id: t.tenant_id })
      setInviteUrl(res.invite_url)
      setInviteOpen(true)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Erro ao gerar convite')
    }
  }

  const openCredits = (t: Tenant) => {
    setCreditsTarget(t)
    setCreditsAmount('')
    setCreditsDesc('')
    setCreditsOpen(true)
  }

  const saveCredits = async () => {
    if (!creditsTarget) return
    setCreditsLoading(true)
    try {
      await api.post('/credits-manual', {
        tenant_id: creditsTarget.tenant_id,
        amount: parseFloat(creditsAmount),
        description: creditsDesc || 'Inserido manualmente',
      })
      toast.success('Créditos adicionados')
      setCreditsOpen(false)
      reload()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Erro ao inserir créditos')
    } finally {
      setCreditsLoading(false)
    }
  }

  const openRates = (t: Tenant) => {
    setRatesTarget(t)
    setRatesMult(t.tenant_ai_cost_multiplier !== null ? String(t.tenant_ai_cost_multiplier) : '')
    setRatesFixed(t.tenant_ai_fixed_fee !== null ? String(t.tenant_ai_fixed_fee) : '')
    setRatesSub(t.tenant_subscription_fee !== null ? String(t.tenant_subscription_fee) : '')
    setRatesAuditPrice(t.tenant_audit_item_price !== null ? String(t.tenant_audit_item_price) : '')
    setRatesDlMonthly(t.tenant_download_monthly_fee !== null ? String(t.tenant_download_monthly_fee) : '')
    setRatesMaxCo(t.tenant_max_companies_included !== null ? String(t.tenant_max_companies_included) : '')
    setRatesExtraCo(t.tenant_extra_company_fee !== null ? String(t.tenant_extra_company_fee) : '')
    setRatesIncDl(t.tenant_included_downloads_per_company !== null ? String(t.tenant_included_downloads_per_company) : '')
    setRatesExtraDl(t.tenant_extra_download_fee !== null ? String(t.tenant_extra_download_fee) : '')
    setRatesOpen(true)
  }

  const saveRates = async () => {
    if (!ratesTarget) return
    setRatesLoading(true)
    try {
      await api.post('/tenants-rates', {
        tenant_id: ratesTarget.tenant_id,
        ai_cost_multiplier: ratesMult !== '' ? parseFloat(ratesMult) : null,
        ai_fixed_fee: ratesFixed !== '' ? parseFloat(ratesFixed) : null,
        subscription_fee: ratesSub !== '' ? parseFloat(ratesSub) : null,
        audit_item_price: ratesAuditPrice !== '' ? parseFloat(ratesAuditPrice) : null,
        // E11 — vazio envia null = limpa o override (usa global). has_download_addon é gerido à parte.
        download_monthly_fee: ratesDlMonthly !== '' ? parseFloat(ratesDlMonthly) : null,
        max_companies_included: ratesMaxCo !== '' ? parseInt(ratesMaxCo) : null,
        extra_company_fee: ratesExtraCo !== '' ? parseFloat(ratesExtraCo) : null,
        included_downloads_per_company: ratesIncDl !== '' ? parseInt(ratesIncDl) : null,
        extra_download_fee: ratesExtraDl !== '' ? parseFloat(ratesExtraDl) : null,
      })
      toast.success('Taxas atualizadas')
      setRatesOpen(false)
      reload()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Erro ao salvar taxas')
    } finally {
      setRatesLoading(false)
    }
  }

  const openLink = (t: Tenant) => {
    setLinkTarget(t)
    setLinkParentId('')
    setLinkBusca('')
    setLinkOpen(true)
  }

  /**
   * Candidatos a tenant PAI — busca no servidor, não na lista da tela.
   *
   * Este select era preenchido com `activeList`, a lista inteira que a tela baixava. Com a
   * listagem paginada, `activeList` é só a página aberta no momento: o pai certo simplesmente
   * não apareceria na lista, e não haveria erro nenhum para explicar por quê. Então o diálogo
   * faz a própria consulta, mandando o termo digitado para o backend.
   */
  useEffect(() => {
    if (!linkOpen) return
    let cancelado = false
    const t = setTimeout(() => {
      const params = new URLSearchParams({ filter: 'all', page: '1', page_size: '50' })
      if (linkBusca.trim()) params.set('search', linkBusca.trim())
      api.get<{ tenants: Tenant[]; total: number }>(`/tenants-list?${params.toString()}`)
        .then(r => {
          if (cancelado) return
          setLinkOpcoes(r.tenants ?? [])
          setLinkTotal(r.total ?? 0)
        })
        .catch(() => { if (!cancelado) toast.error('Erro ao buscar tenants') })
    }, 300)
    return () => { cancelado = true; clearTimeout(t) }
  }, [linkOpen, linkBusca])

  const saveLink = async () => {
    if (!linkTarget || !linkParentId) return
    setLinkLoading(true)
    try {
      await api.post('/tenants-relationships-create', {
        parent_tenant_id: parseInt(linkParentId),
        child_tenant_id: linkTarget.tenant_id,
      })
      toast.success('Relação criada')
      setLinkOpen(false)
      reload()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Erro ao criar relação')
    } finally {
      setLinkLoading(false)
    }
  }

  const openSubs = async (t: Tenant) => {
    setSubTarget(t)
    setSubMonth(new Date().toISOString().slice(0, 7))
    setSubAmount(t.tenant_subscription_fee !== null ? String(t.tenant_subscription_fee) : '')
    setSubPage(1)
    setSubList([])
    setSubTotal(0)
    setSubOpen(true)
    carregarSubs(t.tenant_id, 1, false)
  }

  /**
   * Histórico de mensalidades, uma página por vez.
   *
   * Cresce uma linha por mês e nunca encolhe — devagar, mas só para cima. `acumular` existe
   * porque o histórico é um "mostrar mais" dentro do diálogo: a página nova entra no fim da
   * lista em vez de substituí-la.
   */
  const carregarSubs = async (tenantId: number, pagina: number, acumular: boolean) => {
    setSubListLoading(true)
    try {
      const params = new URLSearchParams({
        tenant_id: String(tenantId), page: String(pagina), page_size: String(SUBS_PAGE_SIZE),
      })
      const res = await api.get<{ subscriptions: SubscriptionEntry[]; total: number }>(
        `/subscriptions-list?${params.toString()}`,
      )
      setSubList(anterior => acumular
        ? [...anterior, ...(res.subscriptions ?? [])]
        : (res.subscriptions ?? []))
      setSubTotal(res.total ?? 0)
      setSubPage(pagina)
    } catch {
      if (!acumular) { setSubList([]); setSubTotal(0) }
    } finally {
      setSubListLoading(false)
    }
  }

  const paySubscription = async () => {
    if (!subTarget) return
    setSubLoading(true)
    try {
      await api.post('/subscriptions-pay', {
        tenant_id: subTarget.tenant_id,
        reference_month: subMonth,
        amount: parseFloat(subAmount),
      })
      toast.success('Mensalidade registrada')
      // Volta pra primeira página: a cobrança recém-registrada é a mais recente e é lá que ela
      // aparece. Recarregar a página aberta esconderia justamente o que o usuário acabou de fazer.
      await carregarSubs(subTarget.tenant_id, 1, false)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Erro ao registrar mensalidade')
    } finally {
      setSubLoading(false)
    }
  }

  if (!user?.user_is_master_admin) return null

  /** Botão só de ícone, com o nome completo no hover. Pedido do Paulo (2026-08-26). */
  const Acao = ({ label, onClick, className, children }: {
    label: string
    onClick: () => void
    className?: string
    children: React.ReactNode
  }) => (
    <Tooltip content={label}>
      <Button
        variant="ghost"
        size="icon"
        className={`h-7 w-7 ${className ?? ''}`}
        onClick={onClick}
        aria-label={label}
      >
        {children}
      </Button>
    </Tooltip>
  )

  const acoes = (t: Tenant, archived?: boolean) => {
    if (archived) {
      return (
        <Acao label="Desarquivar" onClick={() => unarchive(t)} className="text-green-600">
          <RotateCcw size={13} />
        </Acao>
      )
    }
    return (
      <div className="flex items-center justify-end gap-0.5">
        <Acao label="Gerar convite" onClick={() => generateInvite(t)}><Link2 size={13} /></Acao>
        <Acao label="Editar" onClick={() => openEdit(t)}><Pencil size={13} /></Acao>
        <Acao label="Inserir créditos" onClick={() => openCredits(t)}><DollarSign size={13} /></Acao>
        <Acao label="Definir taxas" onClick={() => openRates(t)}><Settings2 size={13} /></Acao>
        <Acao label="Mensalidades" onClick={() => openSubs(t)}><CreditCard size={13} /></Acao>
        <Acao
          label={t.tenant_has_download_addon ? 'Baixar notas contratado (clique p/ desabilitar)' : 'Habilitar "Baixar notas"'}
          onClick={() => toggleDownloadAddon(t)}
          className={t.tenant_has_download_addon ? 'text-[var(--primary-600)]' : 'text-[var(--text-tertiary)]'}
        >
          <Download size={13} />
        </Acao>
        <Acao
          label={t.tenant_can_have_children ? 'Pode ter clientes (clique p/ desabilitar)' : 'Habilitar para ter clientes'}
          onClick={() => toggleChildren(t)}
          className={t.tenant_can_have_children ? 'text-[var(--primary-600)]' : 'text-[var(--text-tertiary)]'}
        >
          <Users size={13} />
        </Acao>
        {/* O tenant master nunca vira teste — ele é a raiz dos números. Esconder o botão é
            conveniência; a trava de verdade está no SQL do flow. */}
        {!t.tenant_is_master && (
          <Acao
            label={t.tenant_is_test ? 'É conta de teste (clique p/ desmarcar)' : 'Marcar como conta de teste'}
            onClick={() => toggleTest(t)}
            className={t.tenant_is_test ? 'text-[var(--warning-600)]' : 'text-[var(--text-tertiary)]'}
          >
            <FlaskConical size={13} />
          </Acao>
        )}
        {!t.tenant_is_master && (
          <Acao label="Vincular como filho de..." onClick={() => openLink(t)} className="text-blue-600">
            <GitBranch size={13} />
          </Acao>
        )}
        <Acao
          label={t.tenant_is_blocked ? 'Desbloquear' : 'Bloquear'}
          onClick={() => toggleBlock(t)}
          className={t.tenant_is_blocked ? 'text-green-600' : 'text-orange-500'}
        >
          {t.tenant_is_blocked ? <Unlock size={13} /> : <Lock size={13} />}
        </Acao>
        {!t.tenant_is_master && (
          <Acao label="Arquivar" onClick={() => archive(t)} className="text-destructive">
            <Archive size={13} />
          </Acao>
        )}
      </div>
    )
  }

  const colunas = (archived?: boolean): DataTableColumn<Tenant>[] => [
    {
      key: 'tenant_name',
      header: 'Tenant',
      sortValue: (t) => t.tenant_name,
      cell: (t) => {
        // Vem do backend (`tenant_children`). Antes era `activeList.filter(...)` — varrer a
        // lista inteira no navegador. Com a listagem paginada, pai e filho quase nunca caem na
        // mesma página, e a linha "Filhos:" passaria a mostrar menos do que existe, calada.
        const filhos = t.tenant_children ?? []
        return (
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-medium">{t.tenant_name}</span>
              {t.tenant_is_master && <Badge variant="secondary" className="text-xs">Master</Badge>}
              {t.tenant_is_test && <Badge variant="warning" className="text-xs">Teste</Badge>}
              {t.tenant_is_blocked && <Badge variant="destructive" className="text-xs">Bloqueado</Badge>}
              {isOverdue(t) && <Badge variant="outline" className="text-xs border-yellow-500 text-yellow-700">Mensalidade atrasada</Badge>}
            </div>
            <p className="text-xs text-muted-foreground">{t.tenant_slug}</p>
            {/* Buscou por e-mail: mostra qual endereço trouxe esta linha, senão o resultado
                parece não ter relação com o que foi digitado. */}
            {emailsQueCasam(t, search).length > 0 && (
              <p className="text-xs text-muted-foreground">
                {emailsQueCasam(t, search).join(', ')}
              </p>
            )}
            {(t.tenant_parents ?? []).length > 0 && (
              <p className="text-xs text-blue-600">
                Filho de: {(t.tenant_parents ?? []).map(p => p.rel_parent_tenant_name).join(', ')}
              </p>
            )}
            {filhos.length > 0 && (
              <p className="text-xs text-purple-600">
                Filhos: {filhos.map(c => c.tenant_name).join(', ')}
              </p>
            )}
          </div>
        )
      },
    },
    {
      key: 'tenant_credits',
      header: 'Saldo',
      align: 'right',
      width: 120,
      sortValue: (t) => Number(t.tenant_credits ?? 0),
      cell: (t) => (
        <span className={`hf-tabular ${Number(t.tenant_credits ?? 0) < 0 ? 'text-destructive font-medium' : ''}`}>
          R$ {Number(t.tenant_credits ?? 0).toFixed(2)}
        </span>
      ),
    },
    // Ações na última coluna, encostadas à direita — pedido do Paulo.
    { key: 'acoes', header: '', width: archived ? 90 : 260, cell: (t) => acoes(t, archived) },
  ]

  return (
    <div className="space-y-4">
      {confirmDialog}
      <div className="flex flex-col min-[800px]:flex-row min-[800px]:items-center min-[800px]:justify-between gap-2">
        <h1 className="text-2xl font-bold">Tenants</h1>
        <Button onClick={openCreate} size="sm"><Plus className="mr-2 h-4 w-4" />Novo tenant</Button>
      </div>

      <Tabs defaultValue="ativos">
        <TabsList>
          <TabsTrigger value="ativos">Ativos</TabsTrigger>
          <TabsTrigger value="arquivados">Arquivados</TabsTrigger>
        </TabsList>

        <TabsContent value="ativos" className="mt-3 space-y-3">
          <Input
            placeholder="Buscar por nome, identificador ou e-mail do usuário..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="max-w-xs"
          />
          <div className="flex flex-wrap gap-2">
            {(['all', 'blocked', 'negative_credits', 'overdue_subscription'] as const).map(f => (
              <Button key={f} size="sm" variant={filter === f ? 'default' : 'outline'} onClick={() => setFilter(f)}>
                {f === 'all' ? 'Todos' : f === 'blocked' ? 'Bloqueados' : f === 'negative_credits' ? 'Crédito negativo' : 'Mensalidade atrasada'}
              </Button>
            ))}
          </div>
          {/* Sem `pageSize`: a DataTable pagina no navegador, e aqui quem pagina é o servidor.
              Deixar os dois ligados mostraria "página 1 de 1" sobre uma página que já é um
              pedaço do total. */}
          <DataTable
            data={activeList}
            columns={colunas()}
            rowKey={(t) => t.tenant_id}
            loading={loading}
            density="comfortable"
            empty={<p className="text-sm text-muted-foreground">Nenhum tenant encontrado.</p>}
          />
          {total > 0 && !loading && (
            <Pagination
              page={currentPage}
              pageSize={pageSize}
              total={total}
              pageSizeOptions={PAGE_SIZE_OPTIONS}
              onPageChange={setPage}
              onPageSizeChange={(s) => { setPageSize(s); setPage(1) }}
            />
          )}
        </TabsContent>

        <TabsContent value="arquivados" className="mt-3 space-y-3">
          <DataTable
            data={archivedList}
            columns={colunas(true)}
            rowKey={(t) => t.tenant_id}
            loading={loading}
            density="comfortable"
            empty={<p className="text-sm text-muted-foreground">Nenhum tenant arquivado.</p>}
          />
          {archTotal > 0 && !loading && (
            <Pagination
              page={archCurrentPage}
              pageSize={archPageSize}
              total={archTotal}
              pageSizeOptions={PAGE_SIZE_OPTIONS}
              onPageChange={setArchPage}
              onPageSizeChange={(s) => { setArchPageSize(s); setArchPage(1) }}
            />
          )}
        </TabsContent>
      </Tabs>

      {/* Create/Edit dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>{editTarget ? 'Editar tenant' : 'Novo tenant'}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <Label>Nome *</Label>
              <Input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} />
            </div>
            <div className="space-y-1">
              <Label>Descrição</Label>
              <Input value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} />
            </div>
            <div className="space-y-1">
              <Label>Slug <span className="text-xs text-muted-foreground">(letras minúsculas, números e hífens)</span></Label>
              <Input value={form.slug} onChange={e => { setForm(f => ({ ...f, slug: sanitizeSlug(e.target.value) })); setSlugError('') }} />
              {slugError && <p className="text-xs text-destructive">{slugError}</p>}
            </div>
            <div className="space-y-1">
              <Label>Logo URL <span className="text-xs text-muted-foreground">(200×44px)</span></Label>
              <Input type="url" value={form.logo_url} onChange={e => setForm(f => ({ ...f, logo_url: e.target.value }))} placeholder="https://..." />
            </div>
            {/* P6.6 — só aparece ao EDITAR e para quem é admin master; o tenant master nunca
                pode ser teste (o SQL recusa, mas esconder evita oferecer o impossível). */}
            {editTarget && !editTarget.tenant_is_master && (
              <label className="flex items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  className="mt-1"
                  checked={form.is_test}
                  onChange={e => setForm(f => ({ ...f, is_test: e.target.checked }))}
                />
                <span>
                  Conta de teste
                  <span className="block text-xs text-muted-foreground">
                    Só etiqueta — não bloqueia nem isenta de cobrança. Serve para tirar este
                    tenant dos números do negócio.
                  </span>
                </span>
              </label>
            )}
            <Button className="w-full" onClick={save}>Salvar</Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Invite dialog */}
      <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>Link de convite</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">Copie e envie este link:</p>
            <div className="flex gap-2">
              <Input value={inviteUrl || ''} readOnly className="font-mono text-xs" />
              <Button variant="outline" onClick={() => { navigator.clipboard.writeText(inviteUrl || ''); toast.success('Copiado!') }}>Copiar</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Credits dialog */}
      <Dialog open={creditsOpen} onOpenChange={setCreditsOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader><DialogTitle>Inserir créditos — {creditsTarget?.tenant_name}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <Label>Valor (R$)</Label>
              <Input type="number" min="0.01" step="0.01" value={creditsAmount} onChange={e => setCreditsAmount(e.target.value)} placeholder="50.00" />
            </div>
            <div className="space-y-1">
              <Label>Descrição</Label>
              <Input value={creditsDesc} onChange={e => setCreditsDesc(e.target.value)} placeholder="Inserido manualmente" />
            </div>
            <Button className="w-full" onClick={saveCredits} disabled={creditsLoading || !creditsAmount}>
              {creditsLoading ? 'Salvando...' : 'Confirmar'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Rates dialog */}
      <Dialog open={ratesOpen} onOpenChange={setRatesOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader><DialogTitle>Taxas — {ratesTarget?.tenant_name}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <p className="text-xs text-muted-foreground">Deixe em branco para usar as configurações globais.</p>
            <div className="space-y-1">
              <Label>Multiplicador de custo IA</Label>
              <Input type="number" min="0" step="0.01" value={ratesMult} onChange={e => setRatesMult(e.target.value)} placeholder="ex: 7.0 (global)" />
            </div>
            <div className="space-y-1">
              <Label>Taxa fixa IA (R$)</Label>
              <Input type="number" min="0" step="0.001" value={ratesFixed} onChange={e => setRatesFixed(e.target.value)} placeholder="ex: 0.05 (global)" />
            </div>
            <div className="space-y-1">
              <Label>Mensalidade (R$)</Label>
              <Input type="number" min="0" step="0.01" value={ratesSub} onChange={e => setRatesSub(e.target.value)} placeholder="ex: 200.00 (global)" />
            </div>
            <div className="space-y-1">
              <Label>Preço por produto auditado (R$)</Label>
              <Input type="number" min="0" step="0.01" value={ratesAuditPrice} onChange={e => setRatesAuditPrice(e.target.value)} placeholder="ex: 0.30 (global)" />
            </div>

            <p className="pt-2 text-xs font-medium text-[var(--text-secondary)]">Mensalidade e baixar notas</p>
            <div className="space-y-1">
              <Label>Add-on Baixar Notas — mensal (R$)</Label>
              <Input type="number" min="0" step="0.01" value={ratesDlMonthly} onChange={e => setRatesDlMonthly(e.target.value)} placeholder="ex: 300.00 (global)" />
            </div>
            <div className="space-y-1">
              <Label>Empresas incluídas na base</Label>
              <Input type="number" min="0" step="1" value={ratesMaxCo} onChange={e => setRatesMaxCo(e.target.value)} placeholder="ex: 100 (global)" />
            </div>
            <div className="space-y-1">
              <Label>Empresa extra (R$/mês)</Label>
              <Input type="number" min="0" step="0.01" value={ratesExtraCo} onChange={e => setRatesExtraCo(e.target.value)} placeholder="ex: 1.00 (global)" />
            </div>
            <div className="space-y-1">
              <Label>Baixas incluídas por empresa/mês</Label>
              <Input type="number" min="0" step="1" value={ratesIncDl} onChange={e => setRatesIncDl(e.target.value)} placeholder="ex: 2 (global)" />
            </div>
            <div className="space-y-1">
              <Label>Baixa/agendamento extra (R$)</Label>
              <Input type="number" min="0" step="0.01" value={ratesExtraDl} onChange={e => setRatesExtraDl(e.target.value)} placeholder="ex: 1.00 (global)" />
            </div>
            <Button className="w-full" onClick={saveRates} disabled={ratesLoading}>
              {ratesLoading ? 'Salvando...' : 'Salvar'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Link (relationship) dialog */}
      <Dialog open={linkOpen} onOpenChange={setLinkOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader><DialogTitle>Vincular como filho — {linkTarget?.tenant_name}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              Selecione o tenant <strong>pai</strong> que irá controlar <strong>{linkTarget?.tenant_name}</strong>.
            </p>
            <div className="space-y-1">
              <Label>Tenant pai</Label>
              {/* A busca vai para o SERVIDOR. Uma caixa que filtrasse aqui só alcançaria os
                  candidatos já carregados — pareceria que o tenant procurado não existe. */}
              <Input
                placeholder="Buscar por nome, identificador ou e-mail..."
                value={linkBusca}
                onChange={e => setLinkBusca(e.target.value)}
              />
              <Select value={linkParentId} onValueChange={setLinkParentId}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecione..." />
                </SelectTrigger>
                <SelectContent>
                  {linkOpcoes
                    .filter(t => t.tenant_id !== linkTarget?.tenant_id)
                    .map(t => (
                      <SelectItem key={t.tenant_id} value={String(t.tenant_id)}>
                        {t.tenant_name} ({t.tenant_slug})
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
              {linkTotal > linkOpcoes.length && (
                <p className="text-xs text-muted-foreground">
                  Mostrando {linkOpcoes.length} de {linkTotal}. Use a busca para achar o tenant pai.
                </p>
              )}
            </div>
            <Button className="w-full" onClick={saveLink} disabled={linkLoading || !linkParentId}>
              {linkLoading ? 'Criando...' : 'Criar relação'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Subscriptions dialog */}
      <Dialog open={subOpen} onOpenChange={setSubOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>Mensalidades — {subTarget?.tenant_name}</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label>Mês de referência</Label>
                <Input type="month" value={subMonth} onChange={e => setSubMonth(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label>Valor (R$)</Label>
                <Input type="number" min="0.01" step="0.01" value={subAmount} onChange={e => setSubAmount(e.target.value)} />
              </div>
            </div>
            <Button className="w-full" onClick={paySubscription} disabled={subLoading || !subMonth || !subAmount}>
              {subLoading ? 'Registrando...' : 'Registrar pago (manual)'}
            </Button>
            {subList.length > 0 && (
              <div className="space-y-1 max-h-48 overflow-y-auto">
                <p className="text-xs font-medium text-muted-foreground">
                  Histórico ({subList.length} de {subTotal})
                </p>
                {subList.map(s => (
                  <div key={s.sub_id} className="flex items-center justify-between text-xs py-1 border-b last:border-0">
                    <span className="font-mono">{s.reference_month}</span>
                    <span>R$ {s.amount.toFixed(2)}</span>
                    <Badge variant={s.status === 'paid' ? 'secondary' : 'outline'} className="text-xs">
                      {s.status === 'paid' ? 'Pago' : 'Pendente'}
                    </Badge>
                    <span className="text-muted-foreground">{s.origin === 'manual' ? 'Manual' : 'Online'}</span>
                  </div>
                ))}
                {subList.length < subTotal && subTarget && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full"
                    disabled={subListLoading}
                    onClick={() => carregarSubs(subTarget.tenant_id, subPage + 1, true)}
                  >
                    {subListLoading ? 'Carregando...' : 'Mostrar mais'}
                  </Button>
                )}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
