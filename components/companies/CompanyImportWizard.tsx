'use client'

import { useMemo, useState } from 'react'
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
import { Badge } from '@/components/ui/badge'
import { Field } from '@/components/ui/field'
import { Icon } from '@/components/ui/icon'
import { Spinner } from '@/components/ui/spinner'
import { Stepper } from '@/components/ui/stepper'
import { Dropzone } from '@/components/ui/dropzone'
import { Combobox, type ComboboxOption } from '@/components/ui/combobox'
import { DataTable, type DataTableColumn } from '@/components/ui/data-table'

import { api } from '@/lib/api'
import { masks } from '@/lib/masks'
import {
  CANON_FIELDS,
  parseCsv,
  autoMap,
  montarLinhas,
  linhasParaPayload,
  STATUS_LABEL,
  REJECT_LABEL,
  type ParsedCsv,
  type CanonRow,
} from '@/lib/csv-import'

interface BulkReport {
  ok: boolean
  reason: string
  created: number
  skipped: number
  rejected?: { line: number; cnpj: string; reason: string }[]
  extra_charged?: number
  amount?: number
  needed?: number
  balance?: number
  cap?: number
  have?: number
  would_create?: number
  limit?: number
  received?: number
}

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  tenantId: number
  onDone: () => void
}

const STEPS = [
  { label: 'Enviar' },
  { label: 'Mapear' },
  { label: 'Revisar' },
  { label: 'Resultado' },
]

const brl = (n: number) =>
  n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

export function CompanyImportWizard({ open, onOpenChange, tenantId, onDone }: Props) {
  const [step, setStep] = useState(0)
  const [parsed, setParsed] = useState<ParsedCsv | null>(null)
  const [mapping, setMapping] = useState<Record<string, string>>({})
  const [submitting, setSubmitting] = useState(false)
  const [report, setReport] = useState<BulkReport | null>(null)

  const reset = () => {
    setStep(0)
    setParsed(null)
    setMapping({})
    setSubmitting(false)
    setReport(null)
  }

  const fechar = (o: boolean) => {
    if (!o) reset()
    onOpenChange(o)
  }

  // Opções de coluna do arquivo p/ cada Combobox do de-para (+ "não mapear").
  const headerOptions: ComboboxOption<string>[] = useMemo(
    () => (parsed?.headers ?? []).map((h) => ({ value: h, label: h })),
    [parsed],
  )

  // Linhas canônicas derivadas do arquivo + mapeamento atual.
  const linhas: CanonRow[] = useMemo(
    () => (parsed ? montarLinhas(parsed, mapping) : []),
    [parsed, mapping],
  )
  const validas = linhas.filter((l) => l.status === 'ok').length
  const comAviso = linhas.length - validas

  const faltamObrigatorios = CANON_FIELDS.filter(
    (f) => f.required && !mapping[f.key],
  ).map((f) => f.label)

  const onFiles = async (files: File[]) => {
    const file = files[0]
    if (!file) return
    try {
      const p = await parseCsv(file)
      if (p.headers.length === 0 || p.rows.length === 0) {
        toast.error('CSV vazio ou sem cabeçalho reconhecível.')
        return
      }
      setParsed(p)
      setMapping(autoMap(p.headers))
      setStep(1)
    } catch {
      toast.error('Não consegui ler esse CSV. Confira o arquivo.')
    }
  }

  const cadastrar = async () => {
    const rows = linhasParaPayload(linhas)
    if (rows.length === 0) {
      toast.error('Nenhuma linha válida para cadastrar.')
      return
    }
    setSubmitting(true)
    try {
      const r = await api.post<BulkReport>('/companies-bulk-create', {
        tenant_id: tenantId,
        rows,
      })
      setReport(r)
      setStep(3)
      if (r.ok && r.created > 0) {
        toast.success(`${r.created} empresa(s) cadastrada(s).`)
        onDone()
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Falha ao cadastrar em massa.')
    } finally {
      setSubmitting(false)
    }
  }

  const previewCols: DataTableColumn<CanonRow>[] = [
    { key: 'linha', header: '#', width: 44, cell: (r) => r.linha },
    { key: 'nome', header: 'Nome', cell: (r) => r.values.company_nome || '—' },
    {
      key: 'cnpj',
      header: 'CNPJ',
      cell: (r) => (r.values.company_cnpj ? masks.cnpj(r.values.company_cnpj) : '—'),
    },
    { key: 'uf', header: 'UF', width: 60, cell: (r) => r.values.company_uf || '—' },
    {
      key: 'regime',
      header: 'Regime',
      cell: (r) => r.values.company_regime_federal || '—',
    },
    {
      key: 'status',
      header: 'Status',
      cell: (r) =>
        r.status === 'ok' ? (
          <Badge variant="success">Válida</Badge>
        ) : (
          <Badge variant="warning">{STATUS_LABEL[r.status]}</Badge>
        ),
    },
  ]

  return (
    <Dialog open={open} onOpenChange={fechar}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Cadastrar empresas em massa</DialogTitle>
          <DialogDescription>
            Envie um CSV, confira o de-para das colunas e cadastre várias empresas de uma vez.
          </DialogDescription>
        </DialogHeader>

        <div className="px-0.5 pb-1">
          <Stepper steps={STEPS} current={step} className="mb-4" />

          {/* ---- Passo 0: Enviar ---- */}
          {step === 0 && (
            <Dropzone
              accept=".csv,text/csv"
              multiple={false}
              onFiles={onFiles}
              title="Solte o CSV aqui ou clique para escolher"
              hint="Colunas mínimas: Nome, CNPJ, UF e Regime. Baixe o modelo se tiver dúvida."
            />
          )}

          {/* ---- Passo 1: Mapear (de-para) ---- */}
          {step === 1 && parsed && (
            <div className="flex flex-col gap-3">
              <p className="text-[12.5px] text-[var(--text-secondary)]">
                Para cada campo do cadastro, escolha a coluna correspondente do seu arquivo.
                Campos <strong>obrigatórios</strong> estão marcados com{' '}
                <span className="text-[var(--danger-500)]">*</span>.
              </p>
              <div className="hf-grid-2">
                {CANON_FIELDS.map((f) => (
                  <Field
                    key={f.key}
                    label={f.label}
                    required={f.required}
                    error={
                      f.required && !mapping[f.key] ? 'Escolha uma coluna' : undefined
                    }
                  >
                    <Combobox
                      options={headerOptions}
                      value={mapping[f.key] || null}
                      onValueChange={(v) =>
                        setMapping((m) => ({ ...m, [f.key]: v ?? '' }))
                      }
                      placeholder="— não mapear —"
                      emptyText="Sem colunas"
                    />
                  </Field>
                ))}
              </div>
              {faltamObrigatorios.length > 0 && (
                <p className="text-[12px] text-[var(--text-tertiary)]">
                  Falta mapear: {faltamObrigatorios.join(', ')}.
                </p>
              )}
            </div>
          )}

          {/* ---- Passo 2: Revisar ---- */}
          {step === 2 && (
            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-2 text-[12.5px]">
                <Badge variant="success">{validas} válida(s)</Badge>
                {comAviso > 0 && <Badge variant="warning">{comAviso} com aviso</Badge>}
                <span className="text-[var(--text-tertiary)]">
                  linhas com aviso não são cadastradas.
                </span>
              </div>
              <div className="max-h-[46vh] overflow-y-auto">
                <DataTable
                  data={linhas}
                  columns={previewCols}
                  rowKey={(r) => r.linha}
                  density="compact"
                  pageSize={50}
                />
              </div>
            </div>
          )}

          {/* ---- Passo 3: Resultado ---- */}
          {step === 3 && report && <ResultView report={report} />}
        </div>

        <DialogFooter>
          {step === 1 && (
            <>
              <Button variant="outline" onClick={() => setStep(0)}>
                Voltar
              </Button>
              <Button
                onClick={() => setStep(2)}
                disabled={faltamObrigatorios.length > 0}
              >
                Continuar
              </Button>
            </>
          )}
          {step === 2 && (
            <>
              <Button variant="outline" onClick={() => setStep(1)}>
                Voltar
              </Button>
              <Button onClick={cadastrar} disabled={submitting || validas === 0}>
                {submitting && <Spinner size={12} />}
                Cadastrar {validas} empresa(s)
              </Button>
            </>
          )}
          {step === 3 && (
            <Button onClick={() => fechar(false)}>Fechar</Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function ResultView({ report }: { report: BulkReport }) {
  const rejeitadas = report.rejected ?? []

  // Motivos de "não criou nada" (tudo-ou-nada): teto do trial / crédito / lote grande.
  let bloqueio: React.ReactNode = null
  if (!report.ok) {
    if (report.reason === 'trial_cap') {
      bloqueio = (
        <>
          O <strong>plano gratuito</strong> permite até <strong>{report.cap}</strong> empresas.
          Você já tem <strong>{report.have}</strong> e tentou cadastrar{' '}
          <strong>{report.would_create}</strong>. Nada foi criado — ative o plano ou reduza o lote.
        </>
      )
    } else if (
      report.reason === 'insufficient_tenant' ||
      report.reason === 'insufficient_child' ||
      report.reason === 'insufficient_parent'
    ) {
      bloqueio = (
        <>
          <strong>Crédito insuficiente</strong> para cadastrar o lote inteiro. Necessário:{' '}
          <strong>{brl(report.needed ?? 0)}</strong>; saldo:{' '}
          <strong>{brl(report.balance ?? 0)}</strong>. Como é tudo-ou-nada,{' '}
          <strong>nada foi criado</strong>. Adicione crédito ou reduza o lote.
        </>
      )
    } else if (report.reason === 'too_many') {
      bloqueio = (
        <>
          O envio tem <strong>{report.received}</strong> linhas, acima do limite de{' '}
          <strong>{report.limit}</strong> por vez. Divida o arquivo em partes menores.
        </>
      )
    } else if (report.reason === 'empty') {
      bloqueio = <>O arquivo não tinha nenhuma linha para cadastrar.</>
    }
  }

  const rejCols: DataTableColumn<{ line: number; cnpj: string; reason: string }>[] = [
    { key: 'line', header: 'Linha', width: 64, cell: (r) => r.line },
    { key: 'cnpj', header: 'CNPJ', cell: (r) => (r.cnpj ? masks.cnpj(r.cnpj) : '—') },
    {
      key: 'reason',
      header: 'Motivo',
      cell: (r) => REJECT_LABEL[r.reason] ?? r.reason,
    },
  ]

  return (
    <div className="flex flex-col gap-3">
      {bloqueio ? (
        <div className="flex items-start gap-2 rounded-[var(--radius-md)] border border-[color-mix(in_oklab,var(--danger-500)_25%,transparent)] bg-[var(--surface-danger)] px-3 py-2">
          <Icon name="alertTriangle" size={16} className="mt-0.5 shrink-0 text-[var(--danger-500)]" />
          <p className="text-[12.5px] leading-snug text-[var(--text-secondary)]">{bloqueio}</p>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2 text-[13px]">
          <Badge variant="success">{report.created} criada(s)</Badge>
          {report.skipped > 0 && (
            <Badge variant="neutral">{report.skipped} já existia(m)</Badge>
          )}
          {rejeitadas.length > 0 && (
            <Badge variant="warning">{rejeitadas.length} rejeitada(s)</Badge>
          )}
          {!!report.amount && report.amount > 0 && (
            <span className="text-[var(--text-tertiary)]">
              Cobrado: {brl(report.amount)} ({report.extra_charged} extra(s))
            </span>
          )}
        </div>
      )}

      {rejeitadas.length > 0 && (
        <div className="max-h-[36vh] overflow-y-auto">
          <p className="mb-1 text-[12px] font-medium text-[var(--text-secondary)]">
            Linhas rejeitadas
          </p>
          <DataTable
            data={rejeitadas}
            columns={rejCols}
            rowKey={(r) => `${r.line}-${r.cnpj}`}
            density="compact"
            pageSize={50}
          />
        </div>
      )}
    </div>
  )
}
