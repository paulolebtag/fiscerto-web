'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/contexts/AuthContext'
import { useTenant } from '@/contexts/TenantContext'
import { api } from '@/lib/api'
import { buscarCatalogo } from '@/lib/catalogo'
import { isValidSlug, sanitizeSlug } from '@/lib/validators'
import { RelChildSummary, Activity } from '@/lib/types'
import { ESTADOS_BR, ESTADO_DEFAULT, isEstadoEnabled } from '@/lib/estados'
import { toast } from 'sonner'
import { formatBRL } from '@/lib/masks'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Field } from '@/components/ui/field'
import { Tooltip } from '@/components/ui/tooltip'
import { Spinner } from '@/components/ui/spinner'
import { DataTable, type DataTableColumn } from '@/components/ui/data-table'
import { PageHeader } from '@/components/ui/page-header'
import { EmptyState } from '@/components/ui/empty-state'
import { Icon } from '@/components/ui/icon'
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select'

type DialogMode = 'edit' | 'credits' | 'fees' | 'subscription' | 'unlink' | 'create' | null

export default function ClientsPage() {
  const router = useRouter()
  const { user } = useAuth()
  const { selectedTenant } = useTenant()
  const isAdmin = selectedTenant?.tenant_user_role === 'admin'
  const isAgentsAdmin = selectedTenant?.tenant_user_role === 'agents_admin'
  const isMasterAdmin = !!user?.user_is_master_admin
  const isNormal = selectedTenant?.tenant_user_role === 'normal'
  const canManageClients = isAdmin || isAgentsAdmin || isMasterAdmin
  const canAccess = isAdmin || isAgentsAdmin || isMasterAdmin

  const [clients, setClients] = useState<RelChildSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [active, setActive] = useState<RelChildSummary | null>(null)
  const [dialogMode, setDialogMode] = useState<DialogMode>(null)
  const [search, setSearch] = useState('')

  // Per-client user invite link
  const [childUserInviteUrl, setChildUserInviteUrl] = useState<string | null>(null)
  const [childUserInviteOpen, setChildUserInviteOpen] = useState(false)
  const [childUserInviteLoading, setChildUserInviteLoading] = useState(false)
  const [childUserInviteTarget, setChildUserInviteTarget] = useState<RelChildSummary | null>(null)

  // Edit form
  const [editName, setEditName] = useState('')
  const [editDesc, setEditDesc] = useState('')
  const [editExtId, setEditExtId] = useState('')
  const [saving, setSaving] = useState(false)

  // Credits form
  const [creditAmount, setCreditAmount] = useState('')
  const [creditDesc, setCreditDesc] = useState('')

  // Fees form
  const [feeMultiplier, setFeeMultiplier] = useState('')
  const [feeFixed, setFeeFixed] = useState('')
  const [feeSub, setFeeSub] = useState('')
  const [feeAuditPrice, setFeeAuditPrice] = useState('')
  const [feeAuditThreshold, setFeeAuditThreshold] = useState('')
  const [feeAuditTimeout, setFeeAuditTimeout] = useState('')
  // E11 — overrides de mensalidade/baixar-notas pai→filho (vazio = usa custo do pai/global)
  const [feeDlMonthly, setFeeDlMonthly] = useState('')
  const [feeMaxCo, setFeeMaxCo] = useState('')
  const [feeExtraCo, setFeeExtraCo] = useState('')
  const [feeIncDl, setFeeIncDl] = useState('')
  const [feeExtraDl, setFeeExtraDl] = useState('')

  // Global defaults exibidos como hint quando o override está vazio
  const [globalAuditThreshold, setGlobalAuditThreshold] = useState<string>('95')
  const [globalAuditTimeout, setGlobalAuditTimeout] = useState<string>('180')

  // Subscription form
  const [subMonth, setSubMonth] = useState('')
  const [subAmount, setSubAmount] = useState('')

  // Create client form
  const [createName, setCreateName] = useState('')
  const [createDesc, setCreateDesc] = useState('')
  const [createSlug, setCreateSlug] = useState('')
  const [createSlugError, setCreateSlugError] = useState('')
  const [createLoading, setCreateLoading] = useState(false)

  // Atividade fiscal (UF + atividade) — compartilhado entre os diálogos Criar e Editar
  const [activities, setActivities] = useState<Activity[]>([])
  const [activitiesLoading, setActivitiesLoading] = useState(false)
  const [createUf, setCreateUf] = useState(ESTADO_DEFAULT)
  const [createActivityId, setCreateActivityId] = useState('')
  const [editUf, setEditUf] = useState(ESTADO_DEFAULT)
  const [editActivityId, setEditActivityId] = useState('')

  const generateChildUserInvite = async (child: RelChildSummary) => {
    setChildUserInviteTarget(child)
    setChildUserInviteLoading(true)
    setChildUserInviteUrl(null)
    setChildUserInviteOpen(true)
    try {
      const res = await api.post<{ invite_url: string }>('/invites-generate', {
        tenant_id: child.child_tenant_id,
      })
      setChildUserInviteUrl(res.invite_url)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Erro ao gerar convite')
      setChildUserInviteOpen(false)
    } finally {
      setChildUserInviteLoading(false)
    }
  }

  const load = () => {
    if (!selectedTenant) return
    setLoading(true)
    api.get<{ children: RelChildSummary[] }>(`/tenants-list-children?tenant_id=${selectedTenant.tenant_id}`)
      .then(r => setClients(r.children ?? []))
      .catch(() => toast.error('Erro ao carregar clientes'))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    if (!canAccess) { router.push('/dashboard'); return }
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedTenant])

  // Carrega defaults globais para exibir como hint nos campos de override
  useEffect(() => {
    if (!isMasterAdmin) return
    api.get<{ settings: { setting_key: string; setting_value: string }[] }>('/master-settings')
      .then(r => {
        const thr = r.settings?.find(s => s.setting_key === 'fiscal_audit_match_threshold')?.setting_value
        const tout = r.settings?.find(s => s.setting_key === 'fiscal_audit_timeout_seconds')?.setting_value
        if (thr) setGlobalAuditThreshold(thr)
        if (tout) setGlobalAuditTimeout(tout)
      })
      .catch(() => {})
  }, [isMasterAdmin])

  // Catálogo: o seletor precisa da lista INTEIRA da UF. O endpoint ganhou teto (nenhuma query
  // devolve tudo), então quem chama lê página a página — ver lib/catalogo.ts.
  const loadActivities = (uf: string) => {
    setActivitiesLoading(true)
    buscarCatalogo<Activity>(`/activities-list?uf=${uf}`, 'activities')
      .then(r => setActivities(r))
      .catch(() => { setActivities([]); toast.error('Erro ao carregar atividades fiscais') })
      .finally(() => setActivitiesLoading(false))
  }

  const selectUf = (uf: string, setUf: (v: string) => void, setActivityId: (v: string) => void) => {
    setUf(uf)
    setActivityId('')
    loadActivities(uf)
  }

  const openCreate = () => {
    setCreateName('')
    setCreateDesc('')
    setCreateSlug('')
    setCreateSlugError('')
    setCreateUf(ESTADO_DEFAULT)
    setCreateActivityId('')
    loadActivities(ESTADO_DEFAULT)
    setDialogMode('create')
  }

  const createClient = async () => {
    if (!selectedTenant || !createName.trim() || !createSlug.trim()) return
    setCreateSlugError('')
    if (!isValidSlug(createSlug)) {
      setCreateSlugError('Slug deve conter apenas letras minúsculas, números e hífens')
      return
    }
    if (!createActivityId) {
      toast.error('Selecione a atividade / regime fiscal do cliente')
      return
    }
    setCreateLoading(true)
    try {
      const newTenant = await api.post<{ tenant_id: number }>('/tenants-create', {
        name: createName.trim(),
        description: createDesc.trim() || undefined,
        slug: createSlug.trim(),
      })
      if (!newTenant?.tenant_id) throw new Error('Erro ao criar tenant')
      await api.post('/tenants-relationships-create', {
        parent_tenant_id: selectedTenant.tenant_id,
        child_tenant_id: newTenant.tenant_id,
        rel_activity_id: parseInt(createActivityId, 10),
        rel_uf: createUf,
      })
      toast.success('Cliente cadastrado!')
      load()
      closeDialog()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Erro ao cadastrar cliente')
    } finally {
      setCreateLoading(false)
    }
  }

  const openDialog = (child: RelChildSummary, mode: DialogMode) => {
    setActive(child)
    setDialogMode(mode)
    if (mode === 'edit') {
      setEditName(child.rel_name ?? child.child_tenant_name)
      setEditDesc(child.rel_description ?? '')
      setEditExtId(child.rel_external_id ?? '')
      const uf = child.rel_uf || ESTADO_DEFAULT
      setEditUf(uf)
      setEditActivityId(child.rel_activity_id != null ? String(child.rel_activity_id) : '')
      loadActivities(uf)
    }
    if (mode === 'fees') {
      setFeeMultiplier(child.rel_ai_cost_multiplier?.toString() ?? '')
      setFeeFixed(child.rel_ai_fixed_fee?.toString() ?? '')
      setFeeSub(child.rel_subscription_fee?.toString() ?? '')
      setFeeAuditPrice(child.rel_audit_item_price?.toString() ?? '')
      setFeeAuditThreshold(child.rel_audit_match_threshold?.toString() ?? '')
      setFeeAuditTimeout(child.rel_audit_timeout_seconds?.toString() ?? '')
      setFeeDlMonthly(child.rel_download_monthly_fee?.toString() ?? '')
      setFeeMaxCo(child.rel_max_companies_included?.toString() ?? '')
      setFeeExtraCo(child.rel_extra_company_fee?.toString() ?? '')
      setFeeIncDl(child.rel_included_downloads_per_company?.toString() ?? '')
      setFeeExtraDl(child.rel_extra_download_fee?.toString() ?? '')
    }
    if (mode === 'subscription') {
      const now = new Date()
      setSubMonth(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`)
      setSubAmount(child.rel_subscription_fee?.toString() ?? '')
    }
    setCreditAmount('')
    setCreditDesc('')
  }

  const closeDialog = () => { setDialogMode(null); setActive(null) }

  const toggleBlock = async (child: RelChildSummary) => {
    try {
      await api.post('/tenants-update-child', {
        rel_id: child.rel_id,
        is_blocked: !child.rel_is_blocked,
      })
      toast.success(child.rel_is_blocked ? 'Cliente desbloqueado' : 'Cliente bloqueado')
      load()
    } catch {
      toast.error('Erro ao atualizar')
    }
  }

  const saveEdit = async () => {
    if (!active) return
    setSaving(true)
    try {
      await api.post('/tenants-update-child', {
        rel_id: active.rel_id,
        name: editName,
        description: editDesc,
        external_id: editExtId,
        rel_activity_id: editActivityId ? parseInt(editActivityId, 10) : null,
        rel_uf: editUf,
      })
      toast.success('Dados atualizados')
      load(); closeDialog()
    } catch { toast.error('Erro ao salvar') }
    finally { setSaving(false) }
  }

  const saveCredits = async () => {
    if (!active) return
    setSaving(true)
    try {
      await api.post('/tenants-child-credits', {
        rel_id: active.rel_id,
        amount: parseFloat(creditAmount),
        description: creditDesc,
      })
      toast.success('Créditos adicionados')
      load(); closeDialog()
    } catch { toast.error('Erro ao adicionar créditos') }
    finally { setSaving(false) }
  }

  const saveFees = async () => {
    if (!active) return
    setSaving(true)
    try {
      await api.post('/tenants-update-child', {
        rel_id: active.rel_id,
        ai_cost_multiplier: feeMultiplier ? parseFloat(feeMultiplier) : null,
        ai_fixed_fee: feeFixed ? parseFloat(feeFixed) : null,
        subscription_fee: feeSub ? parseFloat(feeSub) : null,
        audit_item_price: feeAuditPrice ? parseFloat(feeAuditPrice) : null,
        audit_match_threshold: feeAuditThreshold ? parseFloat(feeAuditThreshold) : null,
        audit_timeout_seconds: feeAuditTimeout ? parseInt(feeAuditTimeout, 10) : null,
        // E11 — vazio envia null = limpa o override (usa custo do pai/global)
        download_monthly_fee: feeDlMonthly ? parseFloat(feeDlMonthly) : null,
        max_companies_included: feeMaxCo ? parseInt(feeMaxCo, 10) : null,
        extra_company_fee: feeExtraCo ? parseFloat(feeExtraCo) : null,
        included_downloads_per_company: feeIncDl ? parseInt(feeIncDl, 10) : null,
        extra_download_fee: feeExtraDl ? parseFloat(feeExtraDl) : null,
      })
      toast.success('Taxas atualizadas')
      load(); closeDialog()
    } catch { toast.error('Erro ao salvar taxas') }
    finally { setSaving(false) }
  }

  const unlinkChild = async () => {
    if (!active || !selectedTenant) return
    setSaving(true)
    try {
      await api.post('/tenants-relationships-delete', {
        rel_id: active.rel_id,
        parent_tenant_id: selectedTenant.tenant_id,
      })
      toast.success('Vínculo removido')
      load(); closeDialog()
    } catch { toast.error('Erro ao desvincular') }
    finally { setSaving(false) }
  }

  const saveSubscription = async () => {
    if (!active) return
    setSaving(true)
    try {
      await api.post('/tenants-child-subscriptions', {
        rel_id: active.rel_id,
        reference_month: subMonth,
        amount: parseFloat(subAmount),
      })
      toast.success('Mensalidade registrada')
      load(); closeDialog()
    } catch { toast.error('Erro ao registrar mensalidade') }
    finally { setSaving(false) }
  }

  if (!canAccess) return null

  const filtered = clients.filter(c =>
    !search ||
    (c.child_tenant_name ?? '').toLowerCase().includes(search.toLowerCase()) ||
    (c.rel_name ?? '').toLowerCase().includes(search.toLowerCase()) ||
    (c.rel_external_id ?? '').toLowerCase().includes(search.toLowerCase())
  )

  const columns: DataTableColumn<RelChildSummary>[] = [
    {
      key: 'name',
      header: 'Cliente',
      sortValue: (r) => r.rel_name ?? r.child_tenant_name ?? '',
      cell: (r) => (
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--surface-primary)] text-[var(--on-primary)]">
            <Icon name="building" size={13} />
          </span>
          <div className="flex min-w-0 flex-col">
            <span className="truncate font-medium text-foreground">
              {r.rel_name ?? r.child_tenant_name}
            </span>
            {r.rel_is_blocked && (
              <span className="text-[10px] font-semibold uppercase tracking-wide text-[var(--danger-700)]">
                Bloqueado
              </span>
            )}
          </div>
        </div>
      ),
    },
    {
      key: 'credits',
      header: 'Créditos',
      sortValue: (r) => r.rel_credits,
      align: 'right',
      width: 130,
      cell: (r) =>
        isNormal ? (
          <span className="text-[var(--text-tertiary)]">—</span>
        ) : (
          <Badge variant={r.credits_status === 'positive' ? 'success' : 'danger'}>
            {formatBRL(r.rel_credits)}
          </Badge>
        ),
    },
    {
      key: 'subscription',
      header: 'Mensalidade',
      width: 150,
      cell: (r) =>
        isNormal || r.subscription_status === 'none' ? (
          <span className="text-[var(--text-tertiary)]">—</span>
        ) : (
          <Badge variant={r.subscription_status === 'paid' ? 'success' : 'danger'}>
            {r.subscription_status === 'paid' ? 'Em dia' : 'Atrasada'}
          </Badge>
        ),
    },
    {
      key: 'external_id',
      header: 'External ID',
      width: 160,
      cell: (r) =>
        r.rel_external_id ? (
          <span className="hf-mono text-[11.5px] text-[var(--text-tertiary)]">
            {r.rel_external_id}
          </span>
        ) : (
          <span className="text-[var(--text-tertiary)]">—</span>
        ),
    },
    ...(canManageClients
      ? [
          {
            key: 'actions',
            header: 'Ações',
            sticky: 'right' as const,
            width: 220,
            align: 'right' as const,
            cell: (r: RelChildSummary) => (
              <div className="flex items-center justify-end gap-0.5">
                <Tooltip content="Editar dados">
                  <Button size="icon-xs" variant="ghost" onClick={() => openDialog(r, 'edit')}>
                    <Icon name="edit" size={12} />
                  </Button>
                </Tooltip>
                <Tooltip content="Adicionar créditos">
                  <Button size="icon-xs" variant="ghost" onClick={() => openDialog(r, 'credits')}>
                    <Icon name="plus" size={12} />
                  </Button>
                </Tooltip>
                <Tooltip content="Taxas de IA">
                  <Button size="icon-xs" variant="ghost" onClick={() => openDialog(r, 'fees')}>
                    <Icon name="cpu" size={12} />
                  </Button>
                </Tooltip>
                <Tooltip content="Registrar mensalidade">
                  <Button size="icon-xs" variant="ghost" onClick={() => openDialog(r, 'subscription')}>
                    <Icon name="receipt" size={12} />
                  </Button>
                </Tooltip>
                <Tooltip content={r.rel_is_blocked ? 'Desbloquear cliente' : 'Bloquear cliente'}>
                  <Button size="icon-xs" variant="ghost" onClick={() => toggleBlock(r)}>
                    <Icon name={r.rel_is_blocked ? 'unlock' : 'lock'} size={12} />
                  </Button>
                </Tooltip>
                <Tooltip content="Gerar link de convite para usuário">
                  <Button size="icon-xs" variant="ghost" onClick={() => generateChildUserInvite(r)}>
                    <Icon name="link" size={12} />
                  </Button>
                </Tooltip>
                <Tooltip content="Desvincular cliente">
                  <Button size="icon-xs" variant="ghost" onClick={() => openDialog(r, 'unlink')}>
                    <Icon
                      name="trash"
                      size={12}
                      className="text-[var(--danger-600)]"
                    />
                  </Button>
                </Tooltip>
              </div>
            ),
          } as DataTableColumn<RelChildSummary>,
        ]
      : []),
  ]

  return (
    <>
      <PageHeader
        title="Clientes"
        description="Sub-tenants vinculados a esta conta."
        actions={
          canManageClients ? (
            <Button onClick={openCreate} size="sm">
              <Icon name="plus" size={12} />
              Cadastrar cliente
            </Button>
          ) : undefined
        }
      />

      <DataTable
        data={filtered}
        columns={columns}
        rowKey={(r) => r.rel_id}
        loading={loading}
        pageSize={20}
        toolbarLeft={
          <Input
            placeholder="Pesquisar por nome ou external ID..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-7 max-w-80 text-[12px]"
          />
        }
        empty={
          <EmptyState
            icon={<Icon name="building" size={20} />}
            title="Nenhum cliente vinculado"
            description="Cadastre seu primeiro cliente para começar a gerenciar sub-tenants."
            action={
              canManageClients ? (
                <Button size="sm" onClick={openCreate}>
                  <Icon name="plus" size={12} />
                  Cadastrar cliente
                </Button>
              ) : undefined
            }
          />
        }
      />

      {/* Dialog: Edit */}
      <Dialog open={dialogMode === 'edit'} onOpenChange={(open) => !open && closeDialog()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Editar cliente</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <Field label="Nome">
              <Input value={editName} onChange={(e) => setEditName(e.target.value)} />
            </Field>
            <Field label="Descrição">
              <Input
                value={editDesc}
                onChange={(e) => setEditDesc(e.target.value)}
                placeholder="Opcional"
              />
            </Field>
            <Field label="External ID">
              <Input
                value={editExtId}
                onChange={(e) => setEditExtId(e.target.value)}
                placeholder="Opcional"
              />
            </Field>
            <Field label="Estado (UF)" required hint="Em breve atenderemos outros estados">
              <Select value={editUf} onValueChange={(v) => selectUf(v, setEditUf, setEditActivityId)}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecione o estado" />
                </SelectTrigger>
                <SelectContent>
                  {ESTADOS_BR.map((uf) => (
                    <SelectItem key={uf.sigla} value={uf.sigla} disabled={!isEstadoEnabled(uf.sigla)}>
                      {uf.nome} ({uf.sigla}){!isEstadoEnabled(uf.sigla) ? ' — em breve' : ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field
              label="Atividade / Regime fiscal"
              hint={
                activities.find((a) => String(a.act_id) === editActivityId)?.act_description ||
                'Regime fiscal usado para validar os tributos das notas deste cliente.'
              }
            >
              <Select
                value={editActivityId}
                onValueChange={setEditActivityId}
                disabled={activitiesLoading || activities.length === 0}
              >
                <SelectTrigger>
                  <SelectValue
                    placeholder={activitiesLoading ? 'Carregando atividades...' : 'Selecione a atividade'}
                  />
                </SelectTrigger>
                <SelectContent>
                  {activities.map((a) => (
                    <SelectItem key={a.act_id} value={String(a.act_id)}>
                      {a.act_label || a.act_code}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={closeDialog}>Cancelar</Button>
            <Button onClick={saveEdit} disabled={saving}>
              {saving && <Spinner size={12} />}
              {saving ? 'Salvando...' : 'Salvar'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog: Add credits */}
      <Dialog open={dialogMode === 'credits'} onOpenChange={(open) => !open && closeDialog()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              Adicionar créditos — {active?.rel_name ?? active?.child_tenant_name}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <Field label="Valor (R$)">
              <Input
                type="number"
                min="0.01"
                step="0.01"
                value={creditAmount}
                onChange={(e) => setCreditAmount(e.target.value)}
                placeholder="0.00"
              />
            </Field>
            <Field label="Descrição">
              <Input
                value={creditDesc}
                onChange={(e) => setCreditDesc(e.target.value)}
                placeholder="Opcional"
              />
            </Field>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={closeDialog}>Cancelar</Button>
            <Button onClick={saveCredits} disabled={saving || !creditAmount}>
              {saving && <Spinner size={12} />}
              {saving ? 'Salvando...' : 'Adicionar'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog: Fees */}
      <Dialog open={dialogMode === 'fees'} onOpenChange={(open) => !open && closeDialog()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Taxas — {active?.rel_name ?? active?.child_tenant_name}</DialogTitle>
            <DialogDescription>
              Deixe em branco para usar os valores padrão do sistema.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <Field label="Multiplicador de custo IA">
              <Input
                type="number"
                step="0.01"
                min="0"
                value={feeMultiplier}
                onChange={(e) => setFeeMultiplier(e.target.value)}
                placeholder="ex: 7.0"
              />
            </Field>
            <Field label="Taxa fixa de IA (R$)">
              <Input
                type="number"
                step="0.001"
                min="0"
                value={feeFixed}
                onChange={(e) => setFeeFixed(e.target.value)}
                placeholder="ex: 0.05"
              />
            </Field>
            <Field label="Mensalidade padrão (R$)">
              <Input
                type="number"
                step="0.01"
                min="0"
                value={feeSub}
                onChange={(e) => setFeeSub(e.target.value)}
                placeholder="ex: 200.00"
              />
            </Field>
            <Field
              label="Preço por produto auditado (R$)"
              hint="O que este cliente paga por produto novo auditado (revenda). Vazio = seu custo."
            >
              <Input
                type="number"
                step="0.01"
                min="0"
                value={feeAuditPrice}
                onChange={(e) => setFeeAuditPrice(e.target.value)}
                placeholder="ex: 0.35"
              />
            </Field>
            <Field
              label="Auditoria — threshold de match (%)"
              hint={feeAuditThreshold ? 'Override ativo' : `Padrão global: ${globalAuditThreshold}%`}
            >
              <Input
                type="number"
                step="1"
                min="0"
                max="100"
                value={feeAuditThreshold}
                onChange={(e) => setFeeAuditThreshold(e.target.value)}
                placeholder="(usa padrão global)"
              />
            </Field>
            <Field
              label="Auditoria — timeout (segundos)"
              hint={feeAuditTimeout ? 'Override ativo' : `Padrão global: ${globalAuditTimeout}s`}
            >
              <Input
                type="number"
                step="10"
                min="30"
                value={feeAuditTimeout}
                onChange={(e) => setFeeAuditTimeout(e.target.value)}
                placeholder="(usa padrão global)"
              />
            </Field>

            <p className="pt-1 text-xs font-medium text-[var(--text-secondary)]">Mensalidade e baixar notas (revenda)</p>
            <Field label="Add-on Baixar Notas — mensal (R$)">
              <Input type="number" step="0.01" min="0" value={feeDlMonthly}
                onChange={(e) => setFeeDlMonthly(e.target.value)} placeholder="ex: 300.00" />
            </Field>
            <Field label="Empresas incluídas na base">
              <Input type="number" step="1" min="0" value={feeMaxCo}
                onChange={(e) => setFeeMaxCo(e.target.value)} placeholder="ex: 100" />
            </Field>
            <Field label="Empresa extra (R$/mês)">
              <Input type="number" step="0.01" min="0" value={feeExtraCo}
                onChange={(e) => setFeeExtraCo(e.target.value)} placeholder="ex: 1.00" />
            </Field>
            <Field label="Baixas incluídas por empresa/mês">
              <Input type="number" step="1" min="0" value={feeIncDl}
                onChange={(e) => setFeeIncDl(e.target.value)} placeholder="ex: 2" />
            </Field>
            <Field label="Baixa/agendamento extra (R$)">
              <Input type="number" step="0.01" min="0" value={feeExtraDl}
                onChange={(e) => setFeeExtraDl(e.target.value)} placeholder="ex: 1.00" />
            </Field>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={closeDialog}>Cancelar</Button>
            <Button onClick={saveFees} disabled={saving}>
              {saving && <Spinner size={12} />}
              {saving ? 'Salvando...' : 'Salvar'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog: Unlink */}
      <Dialog open={dialogMode === 'unlink'} onOpenChange={(open) => !open && closeDialog()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Desvincular cliente</DialogTitle>
            <DialogDescription>
              Tem certeza que deseja desvincular{' '}
              <strong className="text-foreground">
                {active?.rel_name ?? active?.child_tenant_name}
              </strong>
              ? O tenant passará a ser independente e não aparecerá mais nesta lista.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={closeDialog}>Cancelar</Button>
            <Button variant="destructive" onClick={unlinkChild} disabled={saving}>
              {saving && <Spinner size={12} />}
              {saving ? 'Removendo...' : 'Desvincular'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog: Subscription */}
      <Dialog open={dialogMode === 'subscription'} onOpenChange={(open) => !open && closeDialog()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              Registrar mensalidade — {active?.rel_name ?? active?.child_tenant_name}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <Field label="Mês de referência">
              <Input type="month" value={subMonth} onChange={(e) => setSubMonth(e.target.value)} />
            </Field>
            <Field label="Valor (R$)">
              <Input
                type="number"
                step="0.01"
                min="0"
                value={subAmount}
                onChange={(e) => setSubAmount(e.target.value)}
                placeholder="0.00"
              />
            </Field>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={closeDialog}>Cancelar</Button>
            <Button
              onClick={saveSubscription}
              disabled={saving || !subMonth || !subAmount}
            >
              {saving && <Spinner size={12} />}
              {saving ? 'Salvando...' : 'Registrar'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog: Create */}
      <Dialog open={dialogMode === 'create'} onOpenChange={(open) => !open && closeDialog()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cadastrar cliente</DialogTitle>
            <DialogDescription>
              Estas informações são a sua perspectiva sobre este cliente. O usuário do cliente poderá
              alterar o nome, descrição e slug depois ao acessar a própria conta.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <Field label="Nome" required>
              <Input
                value={createName}
                onChange={(e) => setCreateName(e.target.value)}
                placeholder="Ex: Restaurante Central"
              />
            </Field>
            <Field label="Descrição">
              <Input
                value={createDesc}
                onChange={(e) => setCreateDesc(e.target.value)}
                placeholder="Opcional"
              />
            </Field>
            <Field
              label="Slug"
              required
              hint="Letras minúsculas, números e hífens"
              error={createSlugError || undefined}
            >
              <Input
                value={createSlug}
                onChange={(e) => {
                  setCreateSlug(sanitizeSlug(e.target.value))
                  setCreateSlugError('')
                }}
                placeholder="restaurante-central"
                aria-invalid={!!createSlugError}
              />
            </Field>
            <Field label="Estado (UF)" required hint="Em breve atenderemos outros estados">
              <Select value={createUf} onValueChange={(v) => selectUf(v, setCreateUf, setCreateActivityId)}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecione o estado" />
                </SelectTrigger>
                <SelectContent>
                  {ESTADOS_BR.map((uf) => (
                    <SelectItem key={uf.sigla} value={uf.sigla} disabled={!isEstadoEnabled(uf.sigla)}>
                      {uf.nome} ({uf.sigla}){!isEstadoEnabled(uf.sigla) ? ' — em breve' : ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field
              label="Atividade / Regime fiscal"
              required
              hint={
                activities.find((a) => String(a.act_id) === createActivityId)?.act_description ||
                'Define o regime fiscal usado para validar os tributos das notas deste cliente.'
              }
            >
              <Select
                value={createActivityId}
                onValueChange={setCreateActivityId}
                disabled={activitiesLoading || activities.length === 0}
              >
                <SelectTrigger>
                  <SelectValue
                    placeholder={activitiesLoading ? 'Carregando atividades...' : 'Selecione a atividade'}
                  />
                </SelectTrigger>
                <SelectContent>
                  {activities.map((a) => (
                    <SelectItem key={a.act_id} value={String(a.act_id)}>
                      {a.act_label || a.act_code}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={closeDialog}>Cancelar</Button>
            <Button
              onClick={createClient}
              disabled={createLoading || !createName.trim() || !createSlug.trim() || !createActivityId}
            >
              {createLoading && <Spinner size={12} />}
              {createLoading ? 'Cadastrando...' : 'Cadastrar'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog: Per-client user invite link */}
      <Dialog open={childUserInviteOpen} onOpenChange={setChildUserInviteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              Convidar usuário — {childUserInviteTarget?.rel_name ?? childUserInviteTarget?.child_tenant_name}
            </DialogTitle>
            <DialogDescription>
              Compartilhe este link com alguém para que ela crie uma conta e seja vinculada como usuária deste cliente.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            {childUserInviteLoading ? (
              <div className="flex items-center gap-2 text-[12.5px] text-[var(--text-tertiary)] py-2">
                <Spinner size={12} /> Gerando link...
              </div>
            ) : childUserInviteUrl ? (
              <div className="flex gap-2">
                <Input value={childUserInviteUrl} readOnly className="hf-mono text-[11.5px]" />
                <Button
                  variant="outline"
                  onClick={() => {
                    navigator.clipboard.writeText(childUserInviteUrl)
                    toast.success('Copiado!')
                  }}
                >
                  Copiar
                </Button>
              </div>
            ) : null}
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
