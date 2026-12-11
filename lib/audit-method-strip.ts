/**
 * Esconde do NÃO-admin COMO o NCM foi obtido (o "método"/origem) nas respostas de auditoria.
 *
 * POR QUÊ: a coluna "Regra" e o rótulo "aprendido (IA)" já somem da tela para quem não é admin de
 * sistema (ReviewView/DashboardView). Mas esconder na UI não basta — pela regra de ouro do projeto,
 * o dado sigiloso não pode nem TRAFEGAR para quem não pode vê-lo (senão lê-se pela aba de rede).
 * Este strip roda no **proxy** (server-side, o JS do navegador nunca recebe o campo).
 *
 * O QUE É SIGILOSO: o NOME do método — `item_ncm_source`/`ncm_source` (learned/grok/master_name/
 * token…), as duas sugestões do motor (`item_suggestions`: classificador + Grok, com confiança) e o
 * `ncm_source` aninhado no detalhe de adequação. O QUE NÃO É: o NCM resolvido, a adequação, os
 * status e os buckets "certos/incertos" — resultado, não método.
 *
 * COMO: não apagamos `item_ncm_source` (a UI e os buckets usam `'none'` = "não resolvido" e a
 * presença = "resolvido"). Trocamos qualquer valor de método por um sentinela NEUTRO `'resolved'`:
 * preserva a lógica (resolvido × incerto) sem revelar QUAL método. `'none'` é mantido (não é método).
 *
 * O gate é por USUÁRIO (master admin), nunca por tenant — decidido por quem chama, com o token.
 */

/** Sentinela neutro que substitui o método real para o não-admin. Não é um método; só diz "resolvido". */
const ORIGEM_NEUTRA = 'resolved'

/** Rotas de auditoria cujas respostas podem carregar itens e/ou report_payload com método. */
export const ROTAS_AUDITORIA_COM_METODO = new Set([
  'fiscal-audit/get',
  'fiscal-audit/review',
  'fiscal-audit/ignore',
  'fiscal-audit/finalize',
  'fiscal-audit/apply-scenario',
  'fiscal-audit/choose-ncm',
])

function neutralizarOrigem(valor: unknown): unknown {
  // Mantém null e 'none' (não são método); qualquer outro valor de origem vira o sentinela neutro.
  if (valor == null || valor === 'none') return valor
  return ORIGEM_NEUTRA
}

function limparItem(item: Record<string, unknown>): void {
  if ('item_ncm_source' in item) item.item_ncm_source = neutralizarOrigem(item.item_ncm_source)
  // As duas sugestões (classificador × Grok) são método puro — fora inteiras.
  if ('item_suggestions' in item) item.item_suggestions = null
  // `ncm_source` aninhado no detalhe de adequação.
  const det = item.item_adequacao_detail
  if (det && typeof det === 'object' && 'ncm_source' in (det as Record<string, unknown>)) {
    ;(det as Record<string, unknown>).ncm_source = neutralizarOrigem(
      (det as Record<string, unknown>).ncm_source,
    )
  }
  // Motor v2 (F11/F7): de onde veio a certeza (`evidencia`: memoria_ia, busca, gtin…), quem
  // validou a memória (`selo`) e por que o item foi à busca (`motivo_busca`) — tudo método.
  // Fora inteiros. A `quarentena` (a PERGUNTA ao contador) fica: é o que a tela pergunta.
  if (det && typeof det === 'object') {
    for (const k of CAMPOS_DE_METODO_NO_DETALHE) delete (det as Record<string, unknown>)[k]
  }
}

/** Chaves do detalhe de adequação que dizem COMO o motor chegou ao NCM.
 *  `p8` (28/09): qual heurística do motor de certeza respondeu (regra de nome, vizinhos, palavra
 *  principal, quantidade) — método puro. */
const CAMPOS_DE_METODO_NO_DETALHE = ['evidencia', 'selo', 'motivo_busca', 'p8'] as const

function limparBreakdown(row: Record<string, unknown>): void {
  if ('ncm_source' in row) row.ncm_source = neutralizarOrigem(row.ncm_source)
}

/**
 * Recebe o corpo já parseado da resposta e devolve uma cópia sem o método, para NÃO-admin.
 * Idempotente e defensivo: aceita qualquer shape, mexe só nos campos que reconhece.
 * Retorna o mesmo objeto (mutado) — o chamador re-serializa.
 */
export function esconderMetodoAuditoria(corpo: unknown): unknown {
  if (!corpo || typeof corpo !== 'object') return corpo
  const raiz = corpo as Record<string, unknown>

  // items[] (fiscal-audit/get)
  if (Array.isArray(raiz.items)) {
    for (const it of raiz.items) {
      if (it && typeof it === 'object') limparItem(it as Record<string, unknown>)
    }
  }

  // report.report_payload.items_breakdown[] (embutido no get e nas respostas de review/etc.)
  const report = raiz.report as Record<string, unknown> | undefined | null
  const payload =
    report && typeof report === 'object'
      ? (report.report_payload as Record<string, unknown> | undefined | null)
      : undefined
  if (payload && Array.isArray(payload.items_breakdown)) {
    for (const row of payload.items_breakdown) {
      if (row && typeof row === 'object') limparBreakdown(row as Record<string, unknown>)
    }
  }

  return raiz
}
