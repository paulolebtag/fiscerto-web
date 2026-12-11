'use client'

import { useEffect, useState } from 'react'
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
import { Field } from '@/components/ui/field'
import { Spinner } from '@/components/ui/spinner'
import { Checkbox } from '@/components/ui/checkbox'
import { DatePicker } from '@/components/ui/date-picker'
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select'

import { api } from '@/lib/api'
import type { Company } from '@/lib/types'
import { MethodRadio, toISODate, CompanyPickerField, companyCanDownload } from '@/components/companies/download-shared'

const schema = z
  .object({
    method: z.enum(['certificado', 'sefaz', 'nfse']),
    date_start: z.date({ message: 'Data inicial obrigatória' }),
    date_end: z.date({ message: 'Data final obrigatória' }),
    // Certificado: situação + modelo (55/65/57/55_65)
    situacao: z.enum(['autorizadas', 'canceladas', 'autorizadas_canceladas']).optional(),
    // Login SEFAZ: tipo de nota (entrada/saída/ambas), modelo (todos/55/65), canceladas
    tipo_nota: z.enum(['entrada', 'saida', 'ambas']).optional(),
    notas_canceladas: z.boolean().optional(),
    // NFS-e: só o período (vira filtro de competência) — modelo não se aplica
    modelo: z.enum(['55', '65', '57', '55_65', 'todos']).optional(),
  })
  .refine((d) => d.date_end >= d.date_start, { message: 'Data final deve ser ≥ inicial', path: ['date_end'] })
  .refine((d) => d.method !== 'certificado' || !!d.situacao, { message: 'Situação obrigatória', path: ['situacao'] })
  .refine((d) => d.method !== 'sefaz' || !!d.tipo_nota, { message: 'Tipo de nota obrigatório', path: ['tipo_nota'] })
  .refine((d) => d.method === 'nfse' || !!d.modelo, { message: 'Modelo obrigatório', path: ['modelo'] })
type FormData = z.infer<typeof schema>

interface Props {
  open: boolean
  onOpenChange: (v: boolean) => void
  tenantId: number
  onSaved: () => void
  /** Modo fixo (aba da empresa) */
  company?: Company
  /** Modo seleção (tela global) — empresas para escolher */
  companies?: Company[]
}

export function DownloadNowDialog({ open, onOpenChange, tenantId, onSaved, company, companies }: Props) {
  const picker = !company && Array.isArray(companies)
  const [pickedId, setPickedId] = useState('')
  const [companyErr, setCompanyErr] = useState<string | undefined>()

  const selected = company ?? companies?.find((c) => c.company_id === pickedId) ?? null
  const certAvail = !!selected && selected.has_cert_file && selected.has_cert_senha
  const sefazAvail = !!selected && selected.has_sefaz_usuario && selected.has_sefaz_senha

  const {
    control,
    handleSubmit,
    watch,
    reset,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({ resolver: zodResolver(schema) })

  const method = watch('method')
  const isSefaz = method === 'sefaz'
  const isNfse = method === 'nfse'

  // Ao trocar de método, ajusta o modelo p/ um valor válido daquele método (o SEFAZ não tem 57/55_65).
  useEffect(() => {
    if (!method) return
    if (method === 'nfse') {
      setValue('modelo', undefined) // NFS-e não tem modelo — o período vira filtro de competência
    } else {
      setValue('modelo', method === 'sefaz' ? 'todos' : '55')
    }
    if (method === 'sefaz') setValue('tipo_nota', 'ambas')
    else if (method === 'certificado') setValue('situacao', 'autorizadas')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [method])

  useEffect(() => {
    if (!open) return
    setPickedId('')
    setCompanyErr(undefined)
    reset({ method: undefined, situacao: 'autorizadas', modelo: '55', tipo_nota: 'ambas', notas_canceladas: false })
    if (company) {
      setValue('method', sefazAvail ? 'sefaz' : certAvail ? 'certificado' : (undefined as never))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  // Em modo seleção: ao escolher a empresa, ajusta o método disponível.
  useEffect(() => {
    if (!picker || !pickedId) return
    setValue('method', sefazAvail ? 'sefaz' : certAvail ? 'certificado' : (undefined as never))
    setCompanyErr(undefined)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pickedId])

  const onSubmit = async (data: FormData) => {
    const companyId = company?.company_id ?? pickedId
    if (!companyId) {
      setCompanyErr('Selecione a empresa')
      return
    }
    try {
      await api.post('/nf-downloads-create', {
        tenant_id: tenantId,
        company_id: companyId,
        method: data.method,
        date_start: toISODate(data.date_start),
        date_end: toISODate(data.date_end),
        // Certificado usa situação+modelo; Login SEFAZ usa tipo_nota+modelo+canceladas; NFS-e só o período.
        ...(data.method === 'nfse'
          ? {}
          : data.method === 'certificado'
            ? { modelo: data.modelo, situacao: data.situacao }
            : { modelo: data.modelo, tipo_nota: data.tipo_nota, notas_canceladas: !!data.notas_canceladas }),
      })
      toast.success('Solicitação de download criada')
      onSaved()
      onOpenChange(false)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Erro ao solicitar download')
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Baixar agora</DialogTitle>
          <DialogDescription>
            O download é executado pelo sistema local do contador e o resultado aparece na lista.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)}>
          <div className="flex flex-col gap-3 py-1">
            {picker && companies && (
              <CompanyPickerField companies={companies} value={pickedId} onChange={setPickedId} error={companyErr} />
            )}

            <Controller
              control={control}
              name="method"
              render={({ field }) => (
                <MethodRadio
                  value={field.value}
                  onChange={field.onChange}
                  certAvail={certAvail}
                  sefazAvail={sefazAvail}
                  error={errors.method?.message}
                />
              )}
            />

            <div className="hf-grid-2">
              <Field label="Data inicial" required error={errors.date_start?.message}>
                <Controller
                  control={control}
                  name="date_start"
                  render={({ field }) => (
                    <DatePicker value={field.value ?? null} onChange={field.onChange} error={!!errors.date_start} />
                  )}
                />
              </Field>
              <Field label="Data final" required error={errors.date_end?.message}>
                <Controller
                  control={control}
                  name="date_end"
                  render={({ field }) => (
                    <DatePicker value={field.value ?? null} onChange={field.onChange} error={!!errors.date_end} />
                  )}
                />
              </Field>
            </div>

            {/* NFS-e (Portal Nacional): só o período — o sync é incremental por NSU e o período vira filtro de competência */}
            {isNfse ? (
              <p className="rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--bg-subtle)] px-3 py-2 text-[12px] text-[var(--text-secondary)]">
                As NFS-e são baixadas do <strong>Ambiente de Dados Nacional</strong> com o certificado digital e
                classificadas em prestadas, tomadas e canceladas. A 1ª execução baixa todo o histórico disponível;
                as próximas continuam de onde parou. O período acima define quais competências são salvas.
              </p>
            ) : /* Login SEFAZ: opções da própria tela da SEFAZ (tipo de nota entrada/saída, modelo, canceladas) */
            isSefaz ? (
              <>
                <Field label="Tipo de nota" required error={errors.tipo_nota?.message}>
                  <Controller
                    control={control}
                    name="tipo_nota"
                    render={({ field }) => (
                      <Select value={field.value} onValueChange={field.onChange}>
                        <SelectTrigger>
                          <SelectValue placeholder="Selecionar…" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="entrada">Entrada</SelectItem>
                          <SelectItem value="saida">Saída</SelectItem>
                          <SelectItem value="ambas">Entrada e saída</SelectItem>
                        </SelectContent>
                      </Select>
                    )}
                  />
                </Field>

                <Field label="Modelo da NF-e" required error={errors.modelo?.message}>
                  <Controller
                    control={control}
                    name="modelo"
                    render={({ field }) => (
                      <Select value={field.value} onValueChange={field.onChange}>
                        <SelectTrigger>
                          <SelectValue placeholder="Selecionar…" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="todos">Todos</SelectItem>
                          <SelectItem value="55">55 — NF-e</SelectItem>
                          <SelectItem value="65">65 — NFC-e</SelectItem>
                        </SelectContent>
                      </Select>
                    )}
                  />
                </Field>

                <Controller
                  control={control}
                  name="notas_canceladas"
                  render={({ field }) => (
                    <label className="flex items-center gap-2 text-[13px] text-[var(--text-secondary)] cursor-pointer">
                      <Checkbox checked={!!field.value} onCheckedChange={(v) => field.onChange(v === true)} />
                      Incluir notas canceladas
                    </label>
                  )}
                />
              </>
            ) : (
              <>
                <Field label="Situação" required error={errors.situacao?.message}>
                  <Controller
                    control={control}
                    name="situacao"
                    render={({ field }) => (
                      <Select value={field.value} onValueChange={field.onChange}>
                        <SelectTrigger>
                          <SelectValue placeholder="Selecionar…" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="autorizadas">Autorizadas</SelectItem>
                          <SelectItem value="canceladas">Canceladas</SelectItem>
                          <SelectItem value="autorizadas_canceladas">Autorizadas e canceladas</SelectItem>
                        </SelectContent>
                      </Select>
                    )}
                  />
                </Field>

                <Field label="Modelo de documento SEFAZ" required error={errors.modelo?.message}>
                  <Controller
                    control={control}
                    name="modelo"
                    render={({ field }) => (
                      <Select value={field.value} onValueChange={field.onChange}>
                        <SelectTrigger>
                          <SelectValue placeholder="Selecionar…" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="55">55 — NF-e</SelectItem>
                          <SelectItem value="65">65 — NFC-e</SelectItem>
                          <SelectItem value="57">57 — CT-e</SelectItem>
                          <SelectItem value="55_65">55 e 65 — NF-e e NFC-e</SelectItem>
                        </SelectContent>
                      </Select>
                    )}
                  />
                </Field>
              </>
            )}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isSubmitting || (picker && !!selected && !companyCanDownload(selected))}>
              {isSubmitting && <Spinner size={12} />} Baixar agora
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
