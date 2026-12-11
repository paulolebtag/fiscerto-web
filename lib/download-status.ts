/**
 * DT-12 — utilidades puras sobre o status das solicitações de download.
 *
 * Ficam aqui fora de qualquer componente para poderem ser testadas isoladas: a lógica de "quando
 * avisar" e "quando marcar selo" mora numa transição de estado, e transição é a coisa que a
 * gente mais erra em UI. O Desktop v1.0.30 aprendeu isso na mão (`project_dt12_avisos_desktop`):
 * avisar pelo estado ATUAL faz a primeira lista repetir tudo que terminou enquanto o app estava
 * fechado. O gatilho é sempre a VIRADA.
 */
import type { NfDownloadRequest, NfDownloadStatus } from './types'

/** Uma solicitação "em andamento" ainda pode virar terminal. */
// `cancelando` E' ativo: o Desktop ainda vai parar e confirmar. Tirar daqui faria a tela parar
// de acompanhar justamente no momento em que o contador mais quer ver o desfecho.
export const STATUS_ATIVO: ReadonlyArray<NfDownloadStatus> = ['pendente', 'em_execucao', 'cancelando'] as const

/** Terminais interessantes de avisar. `cancelado` é ação humana — não é notícia. */
export const STATUS_TERMINAL: ReadonlyArray<NfDownloadStatus> = ['concluido', 'falhou'] as const

export function estaAtivo(s: NfDownloadStatus | null | undefined): boolean {
  return !!s && (STATUS_ATIVO as readonly string[]).includes(s)
}

export function ehTerminalNotificavel(s: NfDownloadStatus | null | undefined): boolean {
  return !!s && (STATUS_TERMINAL as readonly string[]).includes(s)
}

export interface TransicaoTerminal {
  request_id: string
  para: 'concluido' | 'falhou'
  company_nome: string | null
  result_count: number | null
  /** Cru, técnico. Só para suporte — ver `fraseTransicao`, que NÃO o usa. */
  result_message: string | null
  /** Glossário de erros: título curto, cabe no toast. Ausente em pedidos antigos. */
  error_title?: string | null
}

/**
 * Compara a lista anterior com a atual e devolve as solicitações que ACABARAM de virar terminais
 * (ativa → concluido/falhou). Idempotente por request_id: se `prev` já tinha aquele id como
 * terminal, não é notícia — foi vista antes.
 *
 * Convenção: `prev = null` significa "primeira lista da tela"; nesse caso devolve `[]` e cabe ao
 * chamador SÓ ARMAZENAR a lista (aprendizado). Sem isso, abrir a aba com 10 downloads antigos já
 * concluídos dispararia 10 avisos — o problema exato que o Desktop teve.
 */
export function detectarTransicoesTerminais(
  prev: readonly NfDownloadRequest[] | null,
  curr: readonly NfDownloadRequest[],
): TransicaoTerminal[] {
  if (prev === null) return [] // 1ª lista: só aprende
  const antes = new Map<string, NfDownloadStatus>()
  for (const r of prev) antes.set(r.request_id, r.status)
  const out: TransicaoTerminal[] = []
  for (const r of curr) {
    if (!ehTerminalNotificavel(r.status)) continue
    const antesStatus = antes.get(r.request_id)
    // Notícia: não existia antes (raro; o pedido nasceu já terminal por corrida do backend) OU
    // estava ativo. Se `prev` já tinha ele terminal, é a mesma notícia repetida — ignora.
    if (antesStatus !== undefined && !estaAtivo(antesStatus)) continue
    out.push({
      request_id: r.request_id,
      para: r.status as 'concluido' | 'falhou',
      company_nome: r.company_nome,
      result_count: r.result_count,
      result_message: r.result_message,
      error_title: r.error_title ?? null,
    })
  }
  return out
}

/** Quantos downloads estão em andamento agora (12.7 web — versão sem etapas). */
export function contarEmAndamento(rows: readonly NfDownloadRequest[]): number {
  let n = 0
  for (const r of rows) if (estaAtivo(r.status)) n += 1
  return n
}

/**
 * Frase pronta pro toast, com a empresa se houver. Curta de propósito — cabe no cardinal do
 * sonner sem cortar. Sem quebra de linha.
 */
export function fraseTransicao(t: TransicaoTerminal): string {
  const empresa = (t.company_nome ?? '').trim()
  const prefixo = empresa ? `${empresa}: ` : ''
  if (t.para === 'concluido') {
    const n = t.result_count ?? 0
    if (n === 0) return `${prefixo}download concluído (sem notas)`
    if (n === 1) return `${prefixo}1 nota baixada`
    return `${prefixo}${n} notas baixadas`
  }
  // falhou — o motivo vem do GLOSSARIO (curto, escrito para o contador). A mensagem crua do
  // Downloader ("Pesquisar retornou 400") NAO entra aqui: e' texto tecnico, assusta sem informar,
  // e fica em result_message para o suporte. Pedidos antigos nao tem titulo -> frase generica.
  const motivo = (t.error_title ?? '').trim()
  return motivo ? `${prefixo}download falhou — ${motivo}` : `${prefixo}download falhou`
}

/**
 * Data-só (`2026-09-01` ou `2026-09-01T00:00:00.000Z`) → `01/09/2026`.
 *
 * Fatia a string de propósito, sem `new Date()`: período fiscal é data de calendário, não instante.
 * `new Date('2026-09-01T00:00:00Z')` no Brasil (UTC-3) cai em 31/08 — o contador veria o mês errado.
 */
function fmtDataSo(v: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec((v ?? '').trim())
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '?'
}

/** Instante (ISO/UTC) → `21/09/2026 17:05` no fuso de quem lê. Aqui o fuso importa. */
function fmtInstante(v: string | null | undefined): string | null {
  if (!v) return null
  const d = new Date(v)
  if (Number.isNaN(d.getTime())) return null
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`
}

/**
 * Texto completo do erro, para o contador copiar e mandar ao suporte.
 *
 * Existe porque as duas necessidades brigam: a tela precisa de uma frase curta e em português de
 * gente, e o suporte precisa do detalhe técnico exato. A saída é não escolher — a célula mostra o
 * resumo, e este texto (atrás de "Detalhes do erro") carrega tudo, inclusive a mensagem crua.
 *
 * Função pura de propósito: o mesmo texto precisa existir igual no Desktop, e texto que o usuário
 * cola num chamado não pode variar entre as duas telas.
 */
export function textoDetalhesErro(
  r: Pick<
    NfDownloadRequest,
    | 'request_id' | 'company_nome' | 'method' | 'date_start' | 'date_end'
    | 'executed_at' | 'result_message' | 'error_code' | 'error_title' | 'error_hint'
  >,
): string {
  const l: string[] = ['Fiscerto — detalhes do erro', '']
  if (r.company_nome) l.push(`Empresa: ${r.company_nome}`)
  l.push(`Pedido: ${r.request_id}`)
  if (r.method) l.push(`Método: ${r.method}`)
  if (r.date_start || r.date_end) {
    l.push(`Período: ${fmtDataSo(r.date_start)} a ${fmtDataSo(r.date_end)}`)
  }
  const quando = fmtInstante(r.executed_at)
  if (quando) l.push(`Quando: ${quando}`)
  l.push('')
  l.push(`Resumo: ${r.error_title ?? 'Falha não classificada'}`)
  if (r.error_hint) l.push(`O que fazer: ${r.error_hint}`)
  if (r.error_code) l.push(`Código: ${r.error_code}`)
  l.push('')
  l.push('Mensagem técnica:')
  l.push(r.result_message?.trim() || '(o sistema não registrou detalhe técnico)')
  return l.join('\n')
}
