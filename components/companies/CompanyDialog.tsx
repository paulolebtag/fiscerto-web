'use client'

import { useEffect, useMemo, useState } from 'react'
import { useForm, Controller } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { toast } from 'sonner'

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { MaskedInput } from '@/components/ui/masked-input'
import { Field } from '@/components/ui/field'
import { Spinner } from '@/components/ui/spinner'
import { Combobox, type ComboboxOption } from '@/components/ui/combobox'
import { MultiSelect } from '@/components/ui/multi-select'
import { Icon } from '@/components/ui/icon'
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from '@/components/ui/select'

import { api } from '@/lib/api'
import { buscarCatalogo } from '@/lib/catalogo'
import { unmask } from '@/lib/masks'
import { isValidCNPJ } from '@/lib/validators'
import { ESTADOS_BR, isEstadoEnabled } from '@/lib/estados'
import { CNAE } from '@/lib/cnae'
import { MUNICIPIOS } from '@/lib/municipios'
import type { Company, Activity, ActivityCategory } from '@/lib/types'
import { CredentialStatusChips } from '@/components/companies/CredentialStatusChips'
import { EnderecoFields } from '@/components/ui/endereco-fields'
import { formatarEndereco } from '@/lib/endereco'

const schema = z.object({
  company_nome: z.string().trim().min(1, 'Nome obrigatório').max(255),
  company_cnpj: z.string().refine((v) => isValidCNPJ(v || ''), 'CNPJ inválido'),
  company_uf: z.string().trim().length(2, 'Estado obrigatório'),
  company_codigo: z.string().max(50).optional(),
  company_email: z.string().email('E-mail inválido').optional().or(z.literal('')),
  company_endereco: z.string().optional(),
  company_municipio: z.string().optional(),
  company_ie: z.string().optional(),
  // Regime federal (Simples/Presumido/Real) — obrigatório. Deriva company_regime
  // (eixo ICMS simples|normal) no submit; o eixo federal persiste em company_regime_federal.
  company_regime_federal: z.enum(['simples', 'presumido', 'real'], {
    message: 'Regime obrigatório',
  }),
  company_activity_id: z.number().nullable().optional(),
  company_activity_cat_id: z.number().nullable().optional(),
  company_cnae_principal: z.string().optional(),
  company_cnae_secundarios: z.array(z.string()).optional(),
})
type FormData = z.infer<typeof schema>

// Resposta do flow N8N API-CNPJ-Lookup (proxy da BrasilAPI). Presentation-only no front.
interface CnpjLookup {
  ok: boolean
  message?: string
  razao_social?: string
  uf?: string
  municipio_ibge?: string | null
  cnae_principal?: string
  cnae_secundarios?: string[]
  email?: string
  // E4 — endereço que a BrasilAPI já retorna (repassado pelo flow).
  cep?: string
  logradouro?: string
  numero?: string
  complemento?: string
  bairro?: string
}

// E: CNAE (principal + secundários) escondido do cadastro por ora (pedido do Paulo). Trocar p/ true
// para reexibir — o enriquecimento por CNPJ continua preenchendo os valores nos bastidores.
const MOSTRAR_CNAE = false

// 1.332 subclasses — computado uma vez (estático).
const CNAE_OPTIONS: ComboboxOption<string>[] = CNAE.map((c) => ({
  value: c.codigo,
  label: `${c.codigo} — ${c.descricao}`,
  searchText: `${c.codigo} ${c.descricao}`,
}))

const UF_OPTIONS: ComboboxOption<string>[] = ESTADOS_BR.map((e) => ({
  value: e.sigla,
  label: `${e.sigla} — ${e.nome}`,
  searchText: `${e.sigla} ${e.nome}`,
}))

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <div className="col-span-full pt-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-tertiary)]">
      {children}
    </div>
  )
}

interface CompanyDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  tenantId: number
  company?: Company | null
  onSaved: () => void
  /**
   * Pré-preenche um cadastro NOVO (não edição) — ex.: dados lidos do XML no wizard de auditoria.
   * Ignorado quando `company` (edição) é passado. Passe um objeto memoizado para evitar re-reset.
   */
  prefill?: {
    company_nome?: string
    company_cnpj?: string | null
    company_uf?: string | null
    company_municipio?: string | null
  } | null
}

export function CompanyDialog({ open, onOpenChange, tenantId, company, onSaved, prefill }: CompanyDialogProps) {
  const isEdit = !!company
  const [activities, setActivities] = useState<Activity[]>([])
  const [loadingActs, setLoadingActs] = useState(false)
  const [categories, setCategories] = useState<ActivityCategory[]>([])
  const [enriching, setEnriching] = useState(false)
  // E4 — CEP vindo do enriquecimento por CNPJ (o EnderecoFields não guarda CEP no company_endereco).
  const [cepCnpj, setCepCnpj] = useState('')

  const {
    register,
    handleSubmit,
    control,
    reset,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      company_cnae_secundarios: [],
      company_regime_federal: undefined,
      company_activity_id: null,
      company_activity_cat_id: null,
    },
  })

  // (Re)popula o form ao abrir / trocar de empresa.
  useEffect(() => {
    if (!open) return
    reset({
      company_nome: company?.company_nome ?? prefill?.company_nome ?? '',
      company_cnpj: company?.company_cnpj
        ? unmask(company.company_cnpj)
        : prefill?.company_cnpj
        ? unmask(prefill.company_cnpj)
        : '',
      company_uf: company?.company_uf ?? prefill?.company_uf ?? '',
      company_codigo: company?.company_codigo ?? '',
      company_email: company?.company_email ?? '',
      company_endereco: company?.company_endereco ?? '',
      company_municipio: company?.company_municipio ?? prefill?.company_municipio ?? '',
      company_ie: company?.company_ie ? unmask(company.company_ie) : '',
      company_regime_federal:
        company?.company_regime_federal ??
        (company?.company_regime === 'simples'
          ? 'simples'
          : company?.company_regime === 'normal'
          ? 'presumido'
          : undefined),
      company_activity_id: company?.company_activity_id ?? null,
      company_activity_cat_id: company?.company_activity_cat_id ?? null,
      company_cnae_principal: company?.company_cnae_principal ?? '',
      company_cnae_secundarios: company?.company_cnae_secundarios ?? [],
    })
    setCepCnpj('') // sem CEP persistido; só vem de um enriquecimento por CNPJ nesta sessão
  }, [open, company, prefill, reset])

  const uf = watch('company_uf')
  const cnpjVal = watch('company_cnpj')

  // F7 — Enriquecimento por CNPJ (fonte gratuita: BrasilAPI via flow N8N).
  // Preenche razão social, UF, município (casado por código IBGE), CNAE e e-mail.
  // Decisão de negócio (o que cada campo vira) fica no back; aqui é só preencher a UI.
  const enrichFromCnpj = async () => {
    const digits = unmask(cnpjVal || '')
    if (digits.length !== 14) {
      toast.error('Informe um CNPJ com 14 dígitos para buscar')
      return
    }
    setEnriching(true)
    try {
      const r = await api.get<CnpjLookup>(`/cnpj-lookup?cnpj=${digits}`)
      if (!r || r.ok === false) {
        toast.error(r?.message || 'CNPJ não encontrado na base pública')
        return
      }
      if (r.razao_social) setValue('company_nome', r.razao_social, { shouldValidate: true })
      if (r.uf) setValue('company_uf', r.uf, { shouldValidate: true })
      if (r.email) setValue('company_email', r.email)
      if (r.cnae_principal) setValue('company_cnae_principal', r.cnae_principal)
      if (Array.isArray(r.cnae_secundarios) && r.cnae_secundarios.length > 0)
        setValue('company_cnae_secundarios', r.cnae_secundarios)
      // Município: casa pelo código IBGE (evita divergência de caixa/acento) → grava o nome canônico.
      const ibge = r.municipio_ibge ? Number(r.municipio_ibge) : null
      const mun = ibge ? MUNICIPIOS.find((m) => m.codigo_ibge === ibge) : null
      if (mun) setValue('company_municipio', mun.nome)
      // E4 — endereço no MESMO formato que o EnderecoFields entende (formatarEndereco). "SN" → "S/N".
      const num = r.numero ? (/^s\/?n$/i.test(r.numero) ? 'S/N' : r.numero) : ''
      const endereco = formatarEndereco({
        logradouro: r.logradouro || '',
        numero: num,
        complemento: r.complemento || '',
        bairro: r.bairro || '',
      })
      if (endereco) setValue('company_endereco', endereco)
      setCepCnpj(r.cep ? r.cep.replace(/\D/g, '') : '') // semeia o CEP no EnderecoFields
      // E4 fase 2 — só Goiás: busca a Inscrição Estadual no Sintegra-GO (fail-safe/silencioso).
      if (r.uf === 'GO') {
        try {
          const ie = await api.get<{ ok: boolean; found?: boolean; ie?: string | null }>(
            `/sintegra-go/lookup?cnpj=${digits}`,
          )
          if (ie?.found && ie.ie) setValue('company_ie', unmask(ie.ie))
        } catch {
          /* Sintegra fora do ar / não encontrado: IE fica manual, sem travar o preenchimento. */
        }
      }
      toast.success('Dados preenchidos pelo CNPJ. Confira antes de salvar.')
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Falha ao buscar dados do CNPJ')
    } finally {
      setEnriching(false)
    }
  }

  // Carrega as categorias de atividade (lista fixa, independente de UF).
  useEffect(() => {
    if (!open) return
    // Catálogo: lê página a página (o endpoint ganhou teto). Ver lib/catalogo.ts.
    buscarCatalogo<ActivityCategory>('/activity-category-list', 'categories')
      .then((r) => setCategories(r))
      .catch(() => setCategories([]))
  }, [open])

  // Carrega atividades (regimes fiscais) da UF selecionada.
  useEffect(() => {
    if (!open || !uf || uf.length !== 2) {
      setActivities([])
      return
    }
    setLoadingActs(true)
    // Catálogo: o seletor precisa de TODAS as atividades da UF; um pedaço faria a atividade
    // certa sumir do campo, sem erro nenhum. Ver lib/catalogo.ts.
    buscarCatalogo<Activity>(`/activities-list?uf=${uf}`, 'activities')
      .then((r) => setActivities(r))
      .catch(() => setActivities([]))
      .finally(() => setLoadingActs(false))
  }, [open, uf])

  const activityOptions: ComboboxOption<number>[] = useMemo(
    () =>
      activities.map((a) => ({
        value: Number(a.act_id),
        label: a.act_label || a.act_code,
        searchText: `${a.act_label ?? ''} ${a.act_code}`,
      })),
    [activities],
  )

  const categoryOptions: ComboboxOption<number>[] = useMemo(
    () =>
      categories.map((c) => ({
        value: c.cat_id,
        label: c.cat_label,
        searchText: `${c.cat_label} ${c.cat_code}`,
      })),
    [categories],
  )

  const onSubmit = async (data: FormData) => {
    const payload: Record<string, unknown> = {
      tenant_id: tenantId,
      company_nome: data.company_nome.trim(),
      company_cnpj: unmask(data.company_cnpj),
      company_codigo: data.company_codigo?.trim() || null,
      company_email: data.company_email?.trim() || null,
      company_endereco: data.company_endereco?.trim() || null,
      company_uf: data.company_uf,
      company_municipio: data.company_municipio?.trim() || null,
      company_ie: unmask(data.company_ie || '') || null,
      // Eixo ICMS (usado pelo motor) derivado do regime federal; federal persistido à parte.
      company_regime: data.company_regime_federal === 'simples' ? 'simples' : 'normal',
      company_regime_federal: data.company_regime_federal || null,
      company_activity_id: data.company_activity_id ?? null,
      company_activity_cat_id: data.company_activity_cat_id ?? null,
      company_cnae_principal: data.company_cnae_principal || null,
      company_cnae_secundarios: data.company_cnae_secundarios ?? [],
    }
    // Credenciais SEFAZ/certificado NÃO são enviadas: vivem no sistema local do contador.
    if (isEdit && company) payload.company_id = company.company_id

    try {
      await api.post(isEdit ? '/companies-update' : '/companies-create', payload)
      toast.success(isEdit ? 'Empresa atualizada' : 'Empresa cadastrada')
      onSaved()
      onOpenChange(false)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Erro ao salvar empresa')
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{isEdit ? 'Editar empresa' : 'Nova empresa'}</DialogTitle>
          <DialogDescription>
            Cadastro fiscal da empresa auditada (CNPJ, regime, CNAE). As credenciais SEFAZ e o
            certificado ficam no sistema local do contador.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)}>
          {/* Sem scroll próprio: o DialogContent já rola o modal inteiro (E11). Dois overflow-y
              aninhados criavam uma faixa/recuo estranho no rodapé. px-0.5 evita cortar o anel de foco. */}
          <div className="hf-grid-2 px-0.5">
            <SectionTitle>Identificação</SectionTitle>

            <Field
              label="CNPJ"
              required
              error={errors.company_cnpj?.message}
              hint="Busque para preencher razão social, endereço, UF e município automaticamente."
            >
              <div className="flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  <Controller
                    control={control}
                    name="company_cnpj"
                    render={({ field }) => (
                      <MaskedInput
                        mask="cnpj"
                        placeholder="00.000.000/0000-00"
                        value={field.value ?? ''}
                        onValueChange={({ raw }) => field.onChange(raw)}
                        onBlur={field.onBlur}
                        aria-invalid={!!errors.company_cnpj}
                      />
                    )}
                  />
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={enrichFromCnpj}
                  disabled={enriching || unmask(cnpjVal || '').length !== 14}
                  className="shrink-0"
                >
                  {enriching ? <Spinner size={12} /> : <Icon name="search" size={13} />} Buscar
                </Button>
              </div>
            </Field>

            <Field label="Nome / Razão social" required error={errors.company_nome?.message}>
              <Input {...register('company_nome')} aria-invalid={!!errors.company_nome} />
            </Field>

            <Field label="Código da empresa" hint="Identificador interno (opcional)" error={errors.company_codigo?.message}>
              <Input {...register('company_codigo')} />
            </Field>

            <Field label="Inscrição Estadual" error={errors.company_ie?.message}>
              <Controller
                control={control}
                name="company_ie"
                render={({ field }) => (
                  <MaskedInput mask="ie" value={field.value ?? ''} onValueChange={({ raw }) => field.onChange(raw)} />
                )}
              />
            </Field>

            <Field label="E-mail" error={errors.company_email?.message}>
              <Input type="email" {...register('company_email')} aria-invalid={!!errors.company_email} />
            </Field>

            <SectionTitle>Endereço</SectionTitle>

            {/* U7.4 — a UF fica ANTES do resto de propósito: o município depende dela, e a busca
                por CEP preenche as duas. Endereço, número, complemento, bairro e município saíram
                do campo de texto livre para o `EnderecoFields`. */}
            <Field label="Estado (UF)" required error={errors.company_uf?.message}>
              <Controller
                control={control}
                name="company_uf"
                render={({ field }) => (
                  <Combobox
                    options={UF_OPTIONS}
                    value={field.value || null}
                    onValueChange={(v) => field.onChange(v ?? '')}
                    placeholder="Selecionar estado…"
                  />
                )}
              />
            </Field>

            <Controller
              control={control}
              name="company_endereco"
              render={({ field }) => (
                <EnderecoFields
                  value={field.value ?? ''}
                  onValueChange={field.onChange}
                  uf={uf}
                  onUfChange={(v) => setValue('company_uf', v, { shouldValidate: true })}
                  municipio={watch('company_municipio')}
                  onMunicipioChange={(v) => setValue('company_municipio', v)}
                  cepInicial={cepCnpj}
                />
              )}
            />

            <SectionTitle>Fiscal</SectionTitle>

            {uf && !isEstadoEnabled(uf) && (
              <div className="col-span-full flex items-start gap-2 rounded-[var(--radius-md)] border border-[color-mix(in_oklab,var(--warning-600)_25%,transparent)] bg-[var(--surface-warning)] px-3 py-2">
                <Icon name="alertTriangle" size={14} className="mt-0.5 shrink-0 text-[var(--warning-600)]" />
                <p className="text-[12px] leading-snug text-[var(--text-secondary)]">
                  Auditoria estadual ainda não disponível para{' '}
                  <strong className="font-semibold text-[var(--text-primary)]">{uf}</strong>. Esta empresa será
                  auditada apenas nos campos federais (NCM, CEST, PIS, COFINS); os campos estaduais (ICMS, CFOP,
                  CST) aparecerão como “sem informação ainda”.
                </p>
              </div>
            )}

            <Field label="Regime tributário" required error={errors.company_regime_federal?.message}>
              <Controller
                control={control}
                name="company_regime_federal"
                render={({ field }) => (
                  <Select value={field.value || ''} onValueChange={field.onChange}>
                    <SelectTrigger aria-invalid={!!errors.company_regime_federal}>
                      <SelectValue placeholder="Selecionar…" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="simples">Simples Nacional</SelectItem>
                      <SelectItem value="presumido">Lucro Presumido</SelectItem>
                      <SelectItem value="real">Lucro Real</SelectItem>
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>

            <Field
              label="Categoria"
              hint="Agrupamento de produto da empresa (atacadista, varejista, indústria…)"
              error={errors.company_activity_cat_id?.message}
            >
              <Controller
                control={control}
                name="company_activity_cat_id"
                render={({ field }) => (
                  <Combobox
                    options={categoryOptions}
                    value={field.value ?? null}
                    onValueChange={(v) => field.onChange(v)}
                    placeholder="Selecionar categoria…"
                    emptyText="Nenhuma categoria"
                    disabled={categoryOptions.length === 0}
                  />
                )}
              />
            </Field>

            <Field
              label="Atividade (regime fiscal)"
              hint={
                uf && !isEstadoEnabled(uf)
                  ? `Atividades ainda não disponíveis para ${uf}`
                  : 'Usada no cálculo tributário da auditoria'
              }
              error={errors.company_activity_id?.message}
            >
              <Controller
                control={control}
                name="company_activity_id"
                render={({ field }) => (
                  <Combobox
                    options={activityOptions}
                    value={field.value ?? null}
                    onValueChange={(v) => field.onChange(v)}
                    placeholder={loadingActs ? 'Carregando…' : 'Selecionar atividade…'}
                    emptyText={uf ? 'Nenhuma atividade para esta UF' : 'Escolha a UF primeiro'}
                    disabled={loadingActs || activityOptions.length === 0}
                  />
                )}
              />
            </Field>

            {MOSTRAR_CNAE && (
              <>
                <Field label="CNAE principal" className="col-span-full" error={errors.company_cnae_principal?.message}>
                  <Controller
                    control={control}
                    name="company_cnae_principal"
                    render={({ field }) => (
                      <Combobox
                        options={CNAE_OPTIONS}
                        value={field.value || null}
                        onValueChange={(v) => field.onChange(v ?? '')}
                        placeholder="Buscar CNAE…"
                        searchPlaceholder="Código ou descrição…"
                      />
                    )}
                  />
                </Field>

                <Field label="CNAEs secundários" className="col-span-full">
                  <Controller
                    control={control}
                    name="company_cnae_secundarios"
                    render={({ field }) => (
                      <MultiSelect
                        options={CNAE_OPTIONS}
                        values={field.value ?? []}
                        onValuesChange={field.onChange}
                        placeholder="Adicionar CNAEs…"
                        searchPlaceholder="Código ou descrição…"
                      />
                    )}
                  />
                </Field>
              </>
            )}

            <SectionTitle>Credenciais (sistema local)</SectionTitle>

            <p className="col-span-full -mt-1 text-[12px] leading-snug text-[var(--text-tertiary)]">
              O certificado digital e o acesso SEFAZ são cadastrados no sistema local do contador (Desktop),
              onde ficam guardados com segurança e nunca saem da máquina. Aqui você acompanha apenas o status.
            </p>

            <div className="col-span-full">
              <CredentialStatusChips
                status={{
                  has_sefaz_usuario: company?.has_sefaz_usuario ?? false,
                  has_sefaz_senha: company?.has_sefaz_senha ?? false,
                  has_cert_file: company?.has_cert_file ?? false,
                  has_cert_senha: company?.has_cert_senha ?? false,
                }}
                syncedAt={company?.local_creds_synced_at ?? null}
              />
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && <Spinner size={12} />}
              {isEdit ? 'Salvar alterações' : 'Cadastrar empresa'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
