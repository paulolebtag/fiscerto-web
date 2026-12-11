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
import { Input } from '@/components/ui/input'
import { Field } from '@/components/ui/field'
import { Spinner } from '@/components/ui/spinner'
import { MultiSelect, type MultiSelectOption } from '@/components/ui/multi-select'
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select'

import { api } from '@/lib/api'
import type { Company } from '@/lib/types'
import { MethodRadio, CompanyPickerField, companyCanDownload } from '@/components/companies/download-shared'
import { PERIODOS_AGENDAMENTO, resumoAgendamento } from '@/lib/download-agenda'

const schema = z.object({
  name: z.string().trim().min(1, 'Nome obrigatório').max(120),
  method: z.enum(['certificado', 'sefaz', 'nfse']),
  days_of_month: z.array(z.number()).min(1, 'Selecione ao menos um dia'),
  run_time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Horário inválido'),
  // DT-08 fase 4: as 3 opcoes aprovadas (o backend aceita desde 16/09). As 4 antigas continuam
  // validas no banco para agendamentos JA criados -- so nao sao mais oferecidas.
  periodo: z.enum(['mes_anterior', 'mes_atual_ate_dia', 'mes_anterior_e_atual']),
  prev_month_check: z.boolean(),
})
type FormData = z.infer<typeof schema>

const DAY_OPTIONS: MultiSelectOption<number>[] = Array.from({ length: 31 }, (_, i) => ({
  value: i + 1,
  label: String(i + 1),
  searchText: String(i + 1),
}))

interface Props {
  open: boolean
  onOpenChange: (v: boolean) => void
  tenantId: number
  onSaved: () => void
  company?: Company
  companies?: Company[]
}

export function ScheduleDownloadDialog({ open, onOpenChange, tenantId, onSaved, company, companies }: Props) {
  const picker = !company && Array.isArray(companies)
  const [pickedId, setPickedId] = useState('')
  const [companyErr, setCompanyErr] = useState<string | undefined>()

  const selected = company ?? companies?.find((c) => c.company_id === pickedId) ?? null
  const certAvail = !!selected && selected.has_cert_file && selected.has_cert_senha
  const sefazAvail = !!selected && selected.has_sefaz_usuario && selected.has_sefaz_senha

  const {
    control,
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { days_of_month: [], prev_month_check: false },
  })

  // A frase "O que vai acontecer" acompanha o que o usuário mexe; parada no valor antigo ela
  // prometeria um período e salvaria outro.
  const diasEscolhidos = watch('days_of_month') ?? []
  const horaEscolhida = watch('run_time')
  const periodoEscolhido = watch('periodo')

  useEffect(() => {
    if (!open) return
    setPickedId('')
    setCompanyErr(undefined)
    reset({ name: '', method: undefined, days_of_month: [], run_time: '', periodo: 'mes_anterior', prev_month_check: false })
    if (company) setValue('method', sefazAvail ? 'sefaz' : certAvail ? 'certificado' : (undefined as never))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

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
      await api.post('/nf-schedules-create', {
        tenant_id: tenantId,
        company_id: companyId,
        name: data.name.trim(),
        method: data.method,
        days_of_month: data.days_of_month,
        run_time: data.run_time,
        periodo: data.periodo,
        prev_month_check: data.prev_month_check,
      })
      toast.success('Agendamento criado')
      onSaved()
      onOpenChange(false)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Erro ao criar agendamento')
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Baixar por agendamento</DialogTitle>
          <DialogDescription>
            O sistema local do contador executa o download nos dias e horário definidos.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)}>
          <div className="flex max-h-[60vh] flex-col gap-3 overflow-y-auto px-0.5 py-1">
            {picker && companies && (
              <CompanyPickerField companies={companies} value={pickedId} onChange={setPickedId} error={companyErr} />
            )}

            <Field label="Nome do agendamento" required error={errors.name?.message}>
              <Input {...register('name')} placeholder="Ex.: NF-e mensal" aria-invalid={!!errors.name} />
            </Field>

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

            <Field label="Dias do mês" required hint="1 a 31 (vários)" error={errors.days_of_month?.message}>
              <Controller
                control={control}
                name="days_of_month"
                render={({ field }) => (
                  <MultiSelect
                    options={DAY_OPTIONS}
                    values={field.value ?? []}
                    onValuesChange={field.onChange}
                    placeholder="Selecionar dias…"
                    searchPlaceholder="Dia…"
                  />
                )}
              />
            </Field>

            <div className="hf-grid-2">
              <Field label="Horário de execução" required error={errors.run_time?.message}>
                <Input type="time" {...register('run_time')} aria-invalid={!!errors.run_time} />
              </Field>
              <Field label="Período de consulta" required error={errors.periodo?.message}>
                <Controller
                  control={control}
                  name="periodo"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger>
                        <SelectValue placeholder="Selecionar…" />
                      </SelectTrigger>
                      <SelectContent>
                        {PERIODOS_AGENDAMENTO.map((p) => (
                          <SelectItem key={p.value} value={p.value}>
                            {p.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </Field>
            </div>

            {/* DT-08 fase 4: o switch "consulta do mês anterior" virou uma das opções de período
                ("Mês anterior + o atual até hoje"). No lugar dele, a frase que responde ANTES de
                salvar: quando roda e QUE DATAS vai buscar — a reclamação do sócio no DT-05.
                Mesmo texto do Desktop (AgendaCalculo). */}
            <div className="rounded-[var(--radius-md)] border border-[var(--border-default)] p-2.5">
              <p className="text-[13px] font-medium">O que vai acontecer</p>
              <p className="mt-1 text-[11.5px] leading-relaxed text-[var(--text-secondary)]">
                {resumoAgendamento(diasEscolhidos, horaEscolhida, periodoEscolhido)}
              </p>
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isSubmitting || (picker && !!selected && !companyCanDownload(selected))}>
              {isSubmitting && <Spinner size={12} />} Criar agendamento
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
