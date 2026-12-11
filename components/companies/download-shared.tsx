'use client'

import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Combobox, type ComboboxOption } from '@/components/ui/combobox'
import { Progress } from '@/components/ui/progress'
import { Spinner } from '@/components/ui/spinner'
import type { DataTableColumn } from '@/components/ui/data-table'
import { textoDetalhesErro } from '@/lib/download-status'
import { calcularProgresso } from '@/lib/download-progresso'
import type {
  Company,
  NfDownloadMethod,
  NfDownloadStatus,
  NfSituacao,
  NfModelo,
  NfPeriodo,
  NfDownloadRequest,
} from '@/lib/types'

/** Uma empresa pode baixar se tiver ao menos 1 método completo no sistema local. */
export function companyCanDownload(c: {
  has_cert_file: boolean
  has_cert_senha: boolean
  has_sefaz_usuario: boolean
  has_sefaz_senha: boolean
}): boolean {
  return (c.has_cert_file && c.has_cert_senha) || (c.has_sefaz_usuario && c.has_sefaz_senha)
}

/** Date -> 'YYYY-MM-DD' (local, sem fuso). */
export function toISODate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export const METHOD_LABEL: Record<NfDownloadMethod, string> = {
  certificado: 'Certificado digital (saída)',
  sefaz: 'Login SEFAZ (entrada+saída)',
  nfse: 'NFS-e Nacional (serviços)',
}
/** Rótulo curto p/ a coluna "Método" da tabela. */
export const METHOD_SHORT: Record<NfDownloadMethod, string> = {
  certificado: 'Certificado digital',
  sefaz: 'Login SEFAZ',
  nfse: 'NFS-e Nacional',
}
export const STATUS_LABEL: Record<NfDownloadStatus, string> = {
  pendente: 'Pendente',
  em_execucao: 'Em execução',
  cancelando: 'Cancelando…',
  concluido: 'Concluído',
  parcial: 'Parcial',
  falhou: 'Falhou',
  cancelado: 'Cancelado',
}
export const STATUS_VARIANT: Record<NfDownloadStatus, 'neutral' | 'info' | 'success' | 'danger' | 'warning'> = {
  pendente: 'warning',
  em_execucao: 'info',
  cancelando: 'warning',
  concluido: 'success',
  // Âmbar, não verde nem vermelho: as notas vieram E falta um pedaço. Verde esconderia o que
  // falta; vermelho apagaria as 15.357 notas que chegaram (foi o que o contador leu em 28/09).
  parcial: 'warning',
  falhou: 'danger',
  cancelado: 'neutral',
}
export const SITUACAO_LABEL: Record<NfSituacao, string> = {
  autorizadas: 'Autorizadas',
  canceladas: 'Canceladas',
  autorizadas_canceladas: 'Autorizadas e canceladas',
}
export const MODELO_LABEL: Record<NfModelo, string> = {
  '55': '55 — NF-e',
  '65': '65 — NFC-e',
  '57': '57 — CT-e',
  '55_65': '55 e 65 — NF-e e NFC-e',
}
// As 3 primeiras são as opções atuais (DT-08 fase 4); as 4 de baixo são LEGADO — agendamentos
// criados antes continuam com elas, e sem o rótulo o chip de período sumia da linha.
export const PERIODO_LABEL: Record<NfPeriodo, string> = {
  mes_anterior: 'Mês anterior inteiro',
  mes_atual_ate_dia: 'Do dia 1 até hoje',
  mes_anterior_e_atual: 'Mês anterior + atual',
  mes_atual: 'Mês atual',
  ultimos_15dias: 'Últimos 15 dias',
  ultimos_7dias: 'Últimos 7 dias',
  ultimas_24h: 'Últimas 24 horas',
}

interface MethodRadioProps {
  value: NfDownloadMethod | undefined
  onChange: (v: NfDownloadMethod) => void
  certAvail: boolean
  sefazAvail: boolean
  error?: string
}

/** Seletor do método de busca — cada opção desabilitada se a credencial não existir no sistema local. */
export function MethodRadio({ value, onChange, certAvail, sefazAvail, error }: MethodRadioProps) {
  const options: {
    value: NfDownloadMethod
    title: string
    desc: string
    avail: boolean
  }[] = [
    {
      value: 'sefaz',
      title: 'Via acesso à SEFAZ',
      desc: 'Notas de entrada e saída. Requer usuário e senha SEFAZ cadastrados no sistema local.',
      avail: sefazAvail,
    },
    {
      value: 'certificado',
      title: 'Via certificado digital',
      desc: 'Notas de saída. Requer certificado digital e senha do certificado no sistema local.',
      avail: certAvail,
    },
    {
      value: 'nfse',
      title: 'NFS-e — Portal Nacional (serviços)',
      desc: 'Notas de serviço (prestadas e tomadas) do Ambiente de Dados Nacional. Usa o mesmo certificado digital.',
      avail: certAvail,
    },
  ]

  return (
    <Field label="Método de busca" required error={error}>
      <RadioGroup
        value={value ?? ''}
        onValueChange={(v) => onChange(v as NfDownloadMethod)}
        className="flex flex-col gap-1.5"
      >
        {options.map((opt) => (
          <label
            key={opt.value}
            htmlFor={`method-${opt.value}`}
            aria-disabled={!opt.avail}
            className={`flex items-start gap-2 rounded-[var(--radius-md)] border border-[var(--border-default)] p-2 ${
              opt.avail ? 'cursor-pointer hover:bg-[var(--bg-subtle)]' : 'cursor-not-allowed opacity-60'
            }`}
          >
            <RadioGroupItem id={`method-${opt.value}`} value={opt.value} disabled={!opt.avail} className="mt-0.5" />
            <span className="min-w-0">
              <span className="flex items-center gap-1.5 text-[13px] font-medium">
                {opt.title}
                <Badge variant={opt.avail ? 'success' : 'neutral'}>
                  {opt.avail ? 'Disponível' : 'Indisponível'}
                </Badge>
              </span>
              <span className="block text-[11px] text-[var(--text-tertiary)]">{opt.desc}</span>
            </span>
          </label>
        ))}
      </RadioGroup>
    </Field>
  )
}

// ---- formatação ----
export function fmtDateTime(iso: string | null): string {
  if (!iso) return '—'
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
}
export function fmtDate(iso: string | null): string {
  if (!iso) return '—'
  // DT-13: o backend manda ora só a data ("2026-06-01"), ora o ISO inteiro
  // ("2026-06-01T00:00:00.000Z"). No segundo caso, concatenar 'T00:00:00' dava data inválida e a
  // tela caía no `return iso`, mostrando o ISO cru ao usuário. Ficar só com os 10 primeiros
  // caracteres resolve os dois — e usa a data LITERAL, sem fuso, que é o que o usuário escolheu
  // (converter de UTC puxaria 01/06 para 31/05 no horário de Brasília).
  const d = new Date(iso.slice(0, 10) + 'T00:00:00')
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('pt-BR')
}

/** Chip rotulado (LABEL + valor) usado na coluna "Configuração". */
function ConfigChip({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <span className="inline-flex items-baseline gap-1 rounded-[var(--radius-sm)] border border-[var(--border-default)] bg-[var(--bg-subtle)] px-1.5 py-px text-[11.5px] whitespace-nowrap">
      <span className="text-[10px] font-semibold uppercase tracking-[0.03em] text-[var(--text-tertiary)]">{label}</span>
      {value}
    </span>
  )
}

/** Célula "Configuração" — adapta os campos ao tipo (baixar agora × agendamento). */
function ConfigCell({ r }: { r: NfDownloadRequest }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      {r.kind === 'schedule' && r.name && <span className="truncate text-[13px] font-medium">{r.name}</span>}
      <div className="flex flex-wrap gap-1">
        {r.kind === 'now' ? (
          <>
            {r.modelo && <ConfigChip label="Modelo" value={MODELO_LABEL[r.modelo]} />}
            {r.situacao && <ConfigChip label="Situação" value={SITUACAO_LABEL[r.situacao]} />}
            <ConfigChip label="Período" value={`${fmtDate(r.date_start)} – ${fmtDate(r.date_end)}`} />
          </>
        ) : (
          <>
            <ConfigChip label="Dias" value={r.days_of_month.join(', ') || '—'} />
            <ConfigChip label="Horário" value={r.run_time?.slice(0, 5) || '—'} />
            {r.periodo && <ConfigChip label="Período" value={PERIODO_LABEL[r.periodo]} />}
            <ConfigChip label="Mês anterior" value={r.prev_month_check ? 'Sim' : 'Não'} />
          </>
        )}
      </div>
    </div>
  )
}

/**
 * DT-12.3 — célula de "em execução" com a etapa reportada pelo Downloader (via Api → nf-downloads-report).
 * Barra determinada quando há N/M ("Baixando 12 de 30"); indeterminada (anda sozinha) quando só há texto
 * de etapa ("Resolvendo captcha…"). O texto e a barra somem quando o download vira terminal (o backend
 * zera ndr_progress_* e a linha volta ao badge estático).
 */
function DownloadProgressCell({ r }: { r: NfDownloadRequest }) {
  // Recalcula a cada segundo: sem isto o "faltam 2 h" congela no valor de quando a linha chegou,
  // e um número parado é pior que nenhum — parece que travou, que é exatamente o medo daqui.
  const [, tick] = useState(0)
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 1000)
    return () => clearInterval(id)
  }, [])

  const p = calcularProgresso(
    r.progress_current, r.progress_total, r.progress_started_at, r.progress_message,
  )
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <span className="flex min-w-0 items-center gap-1 text-[11.5px] text-[var(--text-secondary)]">
        <Spinner size={10} className="shrink-0 text-[var(--primary-600)]" />
        <span className="truncate">{r.progress_message || 'Em execução'}</span>
      </span>
      <Progress value={p.pct ?? 0} indeterminate={p.pct === null} className="h-1" />
      {/* O número é o que responde "falta muito?". A barra sozinha não responde. */}
      <span className="hf-tabular text-[11px] leading-snug text-[var(--text-tertiary)]">
        {p.texto}
      </span>
    </div>
  )
}

/**
 * Célula do download que trouxe PARTE das notas.
 *
 * Por que não é verde nem vermelho: as duas cores mentem. Verde esconde que falta período;
 * vermelho apaga o trabalho que foi feito — em 28/09 um trimestre trouxe 15.357 notas, encheu o
 * catálogo da empresa de 2.698 para 3.310 produtos, e a tela dizia "Falhou · Erro inesperado".
 *
 * O texto responde as duas perguntas que o contador faz nessa hora, nesta ordem: **o que eu já
 * tenho** e **o que falta**. A terceira — "e agora?" — o app responde sozinho: ele rebaixa só o
 * pedaço que faltou, poucos minutos depois.
 *
 * ⚠️ A promessa é condicional de propósito. A nova tentativa roda no computador do contador; se
 * ele fechar o aplicativo antes, ela não acontece. Dizer "vamos buscar" sem o "com o aplicativo
 * aberto" seria prometer o que não se pode cumprir — e é assim que se perde a confiança na tela.
 */
function DownloadParcialCell({ r }: { r: NfDownloadRequest }) {
  const faltando = formatarPeriodosQueFaltaram(r.periodos_faltando)
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <Badge variant="warning">{STATUS_LABEL.parcial}</Badge>
      <span className="text-[11px] leading-snug text-[var(--text-secondary)]">
        {(r.result_count ?? 0).toLocaleString('pt-BR')} nota(s) já vieram
        {faltando ? <> · falta {faltando}</> : null}
      </span>
      <span className="text-[11px] leading-snug text-[var(--text-tertiary)]">
        O aplicativo busca o que faltou em alguns minutos, se estiver aberto.
      </span>
    </div>
  )
}

/**
 * "2026-05-20..2026-05-31;2026-06-01..2026-06-02" → "20/05 a 31/05 e mais 1 período".
 *
 * O valor cru é formato de máquina (vira `data_inicial` de um pedido novo). Imprimir isso na tela
 * seria jogar no contador a mesma string que o sistema usa para conversar consigo mesmo.
 */
function formatarPeriodosQueFaltaram(bruto: string | null | undefined): string | null {
  if (!bruto) return null
  const janelas = bruto
    .split(';')
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => p.split('..'))
    .filter((p) => p.length === 2)
  if (janelas.length === 0) return null

  const curto = (iso: string) => {
    const [a, m, d] = iso.split('-')
    return a && m && d ? `${d}/${m}` : iso
  }
  const primeira = `${curto(janelas[0][0])} a ${curto(janelas[0][1])}`
  // Só a primeira por extenso: a coluna é estreita, e a lista inteira vira ruído. Quem precisar
  // do detalhe tem o período do pedido logo ao lado.
  return janelas.length === 1
    ? primeira
    : `${primeira} e mais ${janelas.length - 1} período(s)`
}

/**
 * Celula de FALHA com o motivo em portugues de gente.
 *
 * Antes daqui o contador via so um badge "Falhou" -- e "falhou" nao diz se o problema e dele
 * (senha errada, certificado vencido), da SEFAZ (portal fora do ar) ou nosso. O backend classifica
 * a mensagem tecnica do Downloader num cenario do glossario (GLOSSARIO_ERROS_DOWNLOAD.md) e manda
 * `error_title` (curto) + `error_hint` (o que fazer).
 *
 * A mensagem CRUA (`result_message`, ex.: "Pesquisar retornou 400") NAO vai na celula nem no
 * toast: e' texto tecnico, assusta sem informar. Mas ela nao fica escondida -- vive atras de
 * "Detalhes do erro", copiavel, para o contador mandar ao suporte.
 *
 * O texto vai na propria celula, nao num Tooltip: o Tooltip do DS usa z-50 e some atras de
 * qualquer sticky (z 100) -- ver `reference_tooltip_z50_ignora_token`.
 */
function DownloadErrorCell({ r }: { r: NfDownloadRequest }) {
  const titulo = (r.error_title ?? '').trim()
  const hint = (r.error_hint ?? '').trim()
  // Pedido antigo (anterior ao glossario) nao tem classificacao: cai no rotulo "Falhou" de antes,
  // mas o "Detalhes do erro" continua ali -- a mensagem crua existe desde sempre e e' o que o
  // suporte precisa.
  return (
    <div className="flex min-w-0 flex-col items-start gap-1">
      <Badge variant="danger">{titulo || STATUS_LABEL.falhou}</Badge>
      {hint && (
        <span className="text-[11px] leading-snug text-[var(--text-secondary)]">{hint}</span>
      )}
      <DetalhesErroDialog r={r} />
    </div>
  )
}

/**
 * "Detalhes do erro" — o texto completo, copiável, para o contador mandar ao suporte.
 *
 * As duas necessidades brigam: a célula precisa de uma frase curta em português de gente, e o
 * suporte precisa do detalhe técnico exato. A saída é não escolher — o resumo fica na célula, o
 * técnico fica aqui atrás de um clique. Por isso a mensagem crua aparece para QUALQUER usuário
 * neste modal (e não só para admin): quem abre "Detalhes" está pedindo o detalhe.
 */
function DetalhesErroDialog({ r }: { r: NfDownloadRequest }) {
  const [aberto, setAberto] = useState(false)
  const texto = textoDetalhesErro(r)

  async function copiar() {
    try {
      await navigator.clipboard.writeText(texto)
      toast.success('Detalhes copiados')
    } catch {
      // clipboard bloqueado (http, permissão): o texto está à vista para copiar na mão.
      toast.error('Não foi possível copiar. Selecione o texto e copie manualmente.')
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setAberto(true)}
        className="w-fit text-[11px] underline underline-offset-2 text-[var(--text-tertiary)] hover:text-[var(--text-secondary)]"
      >
        Detalhes do erro
      </button>
      <Dialog open={aberto} onOpenChange={setAberto}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{r.error_title || 'Detalhes do erro'}</DialogTitle>
            {r.error_hint && <DialogDescription>{r.error_hint}</DialogDescription>}
          </DialogHeader>
          <pre className="hf-mono max-h-80 overflow-auto whitespace-pre-wrap rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--bg-canvas)] p-3 text-[11px] leading-relaxed text-[var(--text-secondary)]">
            {texto}
          </pre>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAberto(false)}>Fechar</Button>
            <Button onClick={copiar}>Copiar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}

/** Colunas da lista de solicitações — compartilhadas entre a aba da empresa e a tela global. */
export function buildRequestColumns(opts: {
  showCompany?: boolean
  isAdmin: boolean
  onCancel: (r: NfDownloadRequest) => void
  onToggle: (r: NfDownloadRequest) => void
  /** DT-20 — excluir agendamento. Opcional: a tela que não passar não mostra o botão. */
  onDelete?: (r: NfDownloadRequest) => void
  onCompanyClick?: (r: NfDownloadRequest) => void
}): DataTableColumn<NfDownloadRequest>[] {
  const cols: DataTableColumn<NfDownloadRequest>[] = []

  if (opts.showCompany) {
    cols.push({
      key: 'company',
      header: 'Empresa',
      width: 200,
      cell: (r) =>
        opts.onCompanyClick ? (
          <button
            type="button"
            onClick={() => opts.onCompanyClick!(r)}
            className="truncate text-left font-medium text-[var(--text-link)] hover:underline"
          >
            {r.company_nome || '—'}
          </button>
        ) : (
          <span className="truncate font-medium">{r.company_nome || '—'}</span>
        ),
    })
  }

  cols.push(
    {
      key: 'kind',
      header: 'Tipo',
      width: 130,
      cell: (r) =>
        r.kind === 'schedule' ? <Badge variant="info">Agendamento</Badge> : <Badge variant="neutral">Baixar agora</Badge>,
    },
    {
      key: 'method',
      header: 'Método',
      width: 150,
      cell: (r) => <span className="whitespace-nowrap text-[13px]">{METHOD_SHORT[r.method]}</span>,
    },
    {
      key: 'config',
      header: 'Configuração',
      cell: (r) => <ConfigCell r={r} />,
    },
    {
      key: 'status',
      header: 'Status',
      // 240 (era 168): a celula de falha agora carrega o motivo do glossario, nao so o badge.
      width: 240,
      cell: (r) => {
        if (r.kind === 'schedule') {
          return <Badge variant={r.is_active ? 'success' : 'neutral'}>{r.is_active ? 'Ativo' : 'Pausado'}</Badge>
        }
        // DT-12.3 — em execução com etapa reportada: barra + texto no lugar do badge estático.
        if (r.status === 'em_execucao' && (r.progress_message || (r.progress_total ?? 0) > 0)) {
          return <DownloadProgressCell r={r} />
        }
        // Falha: mostra o MOTIVO traduzido pelo glossário, não só "Falhou".
        if (r.status === 'falhou') return <DownloadErrorCell r={r} />
        // Veio parte: o badge sozinho não diz o que falta nem que o app vai buscar de novo.
        if (r.status === 'parcial') return <DownloadParcialCell r={r} />
        return <Badge variant={STATUS_VARIANT[r.status]}>{STATUS_LABEL[r.status]}</Badge>
      },
    },
    {
      key: 'resultado',
      header: 'Resultado',
      width: 120,
      cell: (r) => (
        <span className="hf-tabular text-[var(--text-secondary)]">
          {r.result_count != null ? `${r.result_count} notas` : '—'}
        </span>
      ),
    },
    {
      key: 'criado',
      header: 'Solicitado em',
      width: 140,
      // Coluna de ordenação padrão da tabela (mais recente primeiro) — clicar inverte.
      sortValue: (r) => (r.created_at ? new Date(r.created_at) : null),
      cell: (r) => (
        <span className="text-[11px] text-[var(--text-tertiary)]">{fmtDateTime(r.created_at)}</span>
      ),
    },
    {
      key: 'quando',
      header: 'Última execução',
      width: 140,
      sortValue: (r) => {
        const v = r.kind === 'schedule' ? r.last_run_at : r.executed_at
        return v ? new Date(v) : null
      },
      cell: (r) => (
        <span className="text-[11px] text-[var(--text-tertiary)]">
          {r.kind === 'schedule' ? fmtDateTime(r.last_run_at) : fmtDateTime(r.executed_at)}
        </span>
      ),
    },
  )

  if (opts.isAdmin) {
    cols.push({
      key: 'actions',
      header: '',
      width: 170,
      align: 'right',
      cell: (r) => (
        <div className="flex justify-end gap-1">
          {/* DT-24.4: em execução também cancela. `cancelando` não — já foi pedido, e um 2º
              clique só geraria ruído sem parar nada mais rápido. */}
          {r.kind === 'now' && (r.status === 'pendente' || r.status === 'em_execucao') && (
            <Button size="sm" variant="ghost" onClick={() => opts.onCancel(r)}>
              Cancelar
            </Button>
          )}
          {r.kind === 'schedule' && (
            <Button size="sm" variant="ghost" onClick={() => opts.onToggle(r)}>
              {r.is_active ? 'Pausar' : 'Ativar'}
            </Button>
          )}
          {r.kind === 'schedule' && opts.onDelete && (
            <Button size="sm" variant="ghost" className="text-[var(--danger-600)]" onClick={() => opts.onDelete!(r)}>
              Excluir
            </Button>
          )}
        </div>
      ),
    })
  }

  return cols
}

/** Select de empresa (com busca) — empresas sem credenciais no sistema local ficam desabilitadas. */
export function CompanyPickerField({
  companies,
  value,
  onChange,
  error,
}: {
  companies: Company[]
  value: string
  onChange: (v: string) => void
  error?: string
}) {
  const options: ComboboxOption<string>[] = companies.map((c) => {
    const ok = companyCanDownload(c)
    const tip = ok ? undefined : 'Sem credenciais cadastradas no sistema local do contador'
    return {
      value: c.company_id,
      label: (
        <span title={tip} className="flex items-center gap-1.5">
          {c.company_nome}
          {!ok && <span className="text-[11px] text-[var(--text-tertiary)]">— sem credenciais</span>}
        </span>
      ),
      searchText: `${c.company_nome} ${c.company_cnpj ?? ''}`,
      disabled: !ok,
    }
  })

  return (
    <Field label="Empresa" required error={error}>
      <Combobox
        options={options}
        value={value || null}
        onValueChange={(v) => onChange(v ?? '')}
        placeholder="Selecionar empresa…"
        searchPlaceholder="Buscar empresa por nome ou CNPJ…"
        emptyText="Nenhuma empresa"
      />
    </Field>
  )
}
