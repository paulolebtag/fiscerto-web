/**
 * G8.2 — eventos de conversão.
 *
 * Continuação do G8.3 (GA4 + Consent Mode), não uma segunda camada de analytics: o gtag e o
 * consentimento já existem em `lib/consent.ts` e `components/analytics/Analytics.tsx`.
 *
 * DUAS RESTRIÇÕES QUE MOLDARAM TUDO AQUI:
 *
 * 1. **Consentimento primeiro.** Com o consentimento negado — ou ainda não dado — o evento nem
 *    é enviado. O Consent Mode sozinho apenas manda o GA não usar cookie; continuaria havendo
 *    tráfego. Para LGPD com opt-in, a leitura honesta é não enviar.
 *
 * 2. **O pagamento acontece FORA do navegador.** O checkout abre em outra aba e quem confirma é
 *    o webhook da MercadoPago, no servidor; o app não tem página de retorno. Por isso `purchase`
 *    não é disparado "no sucesso": ele é disparado quando a tela **observa** um depósito novo no
 *    extrato. E é justamente por isso que a deduplicação por id existe — sem ela, cada F5 viraria
 *    uma venda no relatório.
 *
 * O que NÃO entra em evento nenhum: e-mail, CNPJ, nome de empresa, id de tenant. Analytics aqui
 * mede funil; ligar comportamento a um cliente identificável é outra coisa, e não é esta.
 */

import { getConsent } from './consent'

export type EventoConversao = 'sign_up' | 'begin_checkout' | 'purchase' | 'audit_created'

const CHAVE_REPORTADOS = 'hf_conv_reportadas'

/**
 * Teto da lista de ids já reportados.
 *
 * É `localStorage` do usuário, não banco: sem teto, uma conta antiga acumularia milhares de ids
 * e o `JSON.parse` a cada carga ficaria caro. 200 cobre com folga qualquer janela real de
 * depósitos, e o que sai é sempre o mais antigo — que já não corre risco de ser reenviado.
 */
export const MAX_REPORTADOS = 200

/**
 * Só depósitos recentes viram conversão.
 *
 * Sem esta janela, no PRIMEIRO acesso depois do deploy o extrato inteiro seria reportado de uma
 * vez: o histórico de meses viraria uma enxurrada de "vendas de hoje" e os números do mês
 * nasceriam mentindo. 7 dias cobre a demora entre pagar e voltar ao sistema.
 */
export const JANELA_DIAS = 7

/** O evento pode ser enviado? Consentimento explícito, e nada além disso. */
export function podeEnviar(consent: string | null | undefined): boolean {
  return consent === 'granted'
}

/** Ids já reportados. Lixo no armazenamento vira lista vazia — nunca estoura. */
export function lerReportados(armazem: Pick<Storage, 'getItem'>): string[] {
  try {
    const v = JSON.parse(armazem.getItem(CHAVE_REPORTADOS) ?? '[]')
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

/** Marca um id como reportado, respeitando o teto (sai o mais antigo). */
export function marcarReportado(
  armazem: Pick<Storage, 'getItem' | 'setItem'>,
  id: string,
): string[] {
  const atuais = lerReportados(armazem)
  if (!id || atuais.includes(id)) return atuais
  const proximos = [...atuais, id].slice(-MAX_REPORTADOS)
  try {
    armazem.setItem(CHAVE_REPORTADOS, JSON.stringify(proximos))
  } catch {
    // Modo privado: o pior que acontece é o evento repetir. Quebrar a tela seria pior.
  }
  return proximos
}

export interface Deposito {
  id: string
  type: string
  amount: number
  date: string
}

/**
 * Quais depósitos do extrato ainda merecem virar `purchase`.
 *
 * Puro de propósito: é a regra mais delicada do G8.2 (dinheiro contado a mais é relatório que
 * mente), então ela é testável sem navegador, sem GA e sem rede.
 */
export function depositosAReportar(
  ledger: Deposito[] | null | undefined,
  reportados: string[],
  agora: Date = new Date(),
): Deposito[] {
  const limite = agora.getTime() - JANELA_DIAS * 24 * 60 * 60 * 1000
  const vistos = new Set(reportados)
  const saida: Deposito[] = []
  for (const e of ledger ?? []) {
    if (!e || e.type !== 'deposit') continue
    if (!e.id || vistos.has(e.id)) continue
    // Valor não-positivo não é venda: `refund_done` chega com 0, e um número estranho viraria
    // uma conversão de R$ 0 no relatório.
    if (!(Number(e.amount) > 0)) continue
    const t = new Date(e.date).getTime()
    if (!Number.isFinite(t) || t < limite) continue
    vistos.add(e.id)   // o mesmo id repetido na resposta não vira dois eventos
    saida.push(e)
  }
  return saida
}

/**
 * Parâmetros do evento, já sem nada pessoal.
 *
 * A lista de campos permitidos é fechada: acrescentar dado ao evento tem de ser uma decisão
 * consciente, não o efeito colateral de alguém espalhar um objeto inteiro aqui dentro.
 */
export function montarParametros(
  evento: EventoConversao,
  dados?: { value?: number; id?: string },
): Record<string, unknown> {
  const p: Record<string, unknown> = {}
  if (typeof dados?.value === 'number' && Number.isFinite(dados.value) && dados.value > 0) {
    p.value = Number(dados.value.toFixed(2))
    p.currency = 'BRL'
  }
  if (evento === 'purchase' && dados?.id) p.transaction_id = dados.id
  return p
}

/**
 * Envia o evento — se houver consentimento e se o gtag existir.
 *
 * Nunca estoura: bloqueador de anúncios impedindo o gtag de carregar é o caso comum, não a
 * exceção, e uma tela não pode quebrar porque a medição falhou.
 */
export function enviar(
  evento: EventoConversao,
  dados?: { value?: number; id?: string },
): boolean {
  if (typeof window === 'undefined') return false
  if (!podeEnviar(getConsent())) return false
  const gtag = window.gtag
  if (typeof gtag !== 'function') return false
  try {
    gtag('event', evento, montarParametros(evento, dados))
    return true
  } catch {
    return false
  }
}

/**
 * Reporta as compras que a tela acabou de observar no extrato.
 *
 * Marca ANTES de enviar: se o envio falhar, perde-se uma medição; se marcar depois e o envio
 * duplicar, conta-se venda a mais. Entre os dois erros, subnotificar é o menos danoso.
 */
export function reportarCompras(
  ledger: Deposito[] | null | undefined,
  armazem: Pick<Storage, 'getItem' | 'setItem'>,
  agora?: Date,
): number {
  if (!podeEnviar(getConsent())) return 0
  const novos = depositosAReportar(ledger, lerReportados(armazem), agora)
  for (const d of novos) {
    marcarReportado(armazem, d.id)
    enviar('purchase', { value: Number(d.amount), id: d.id })
  }
  return novos.length
}
