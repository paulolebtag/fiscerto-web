/**
 * G8.1 — o lado do navegador do programa de indicação.
 *
 * O problema que este arquivo resolve: entre clicar no link de indicação e existir uma conta
 * para atribuir, passam **três telas** (landing → cadastro → verificação de e-mail → login). O
 * código precisa sobreviver a essa travessia, e só depois virar uma chamada ao backend.
 *
 * ⚠️ Aqui não mora nenhuma regra do programa. Quem decide se a indicação vale — janela, código
 * existente, autoindicação, já atribuído — é o `API-Referral-Attach`. Este arquivo carrega o
 * código e chama; se ele mentisse, o backend recusaria do mesmo jeito.
 */

/** Só o alfabeto do gerador (sem O, 0, I, 1, L) e no máximo 12. */
export function normalizarCodigo(bruto: string | null | undefined): string {
  return (bruto ?? '').toString().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12)
}

export const CHAVE_REF = 'hf_ref'

/**
 * Tira o código da URL.
 *
 * Aceita `?ref=` e `?indicacao=` — o segundo porque é o que uma pessoa escreve à mão ao montar
 * o link, e perder a atribuição por causa do nome do parâmetro seria um jeito bobo de falhar.
 */
export function codigoDaUrl(search: string | null | undefined): string {
  if (!search) return ''
  const sp = new URLSearchParams(search.startsWith('?') ? search : '?' + search)
  return normalizarCodigo(sp.get('ref') ?? sp.get('indicacao'))
}

/**
 * Guarda o código para depois do cadastro.
 *
 * Não sobrescreve um código já guardado: quem chegou pelo link do João e depois passou pela
 * landing genérica continua sendo indicação do João. Primeiro a chegar ganha — a mesma regra
 * que o backend aplica com o UNIQUE.
 */
export function guardar(
  armazem: Pick<Storage, 'getItem' | 'setItem'>,
  codigo: string | null | undefined,
): string {
  const c = normalizarCodigo(codigo)
  if (!c) return ''
  try {
    const jaTem = normalizarCodigo(armazem.getItem(CHAVE_REF))
    if (jaTem) return jaTem
    armazem.setItem(CHAVE_REF, c)
    return c
  } catch {
    // Modo privado / cookies bloqueados: perder a atribuição é ruim, quebrar o cadastro é pior.
    return ''
  }
}

export function lerGuardado(armazem: Pick<Storage, 'getItem'>): string {
  try {
    return normalizarCodigo(armazem.getItem(CHAVE_REF))
  } catch {
    return ''
  }
}

export function limpar(armazem: Pick<Storage, 'removeItem'>): void {
  try {
    armazem.removeItem(CHAVE_REF)
  } catch {
    /* idem: nunca derruba a tela por causa do armazenamento */
  }
}

/**
 * Motivos em que insistir não adianta.
 *
 * Distinguir "não deu certo agora" de "não vai dar certo nunca" é o que evita a tela tentar
 * atribuir a cada login para sempre. Erro de rede NÃO está aqui — esse merece nova tentativa.
 */
export const MOTIVOS_DEFINITIVOS = [
  'autoindicacao',
  'ja_atribuido',
  'codigo_invalido',
  'fora_da_janela',
] as const

export function deveDesistir(motivo: string | null | undefined): boolean {
  return (MOTIVOS_DEFINITIVOS as readonly string[]).includes((motivo ?? '').trim())
}

/** O link que a pessoa copia. O backend também monta o dele; este é o reserva da tela. */
export function montarLink(codigo: string | null | undefined, origem?: string): string {
  const c = normalizarCodigo(codigo)
  if (!c) return ''
  const base = (origem || 'https://app.example.com').replace(/\/+$/, '')
  // `/register`, nao `/cadastro`: e' a rota real do app. Eu tinha escrito `/cadastro`
  // nos DOIS lados (aqui e no flow) e o link de indicacao daria 404 -- o unico jeito de
  // descobrir seria alguem clicar.
  return base + '/register?ref=' + c
}

export interface ResumoIndicacoes {
  pendentes: number
  recompensadas: number
  creditos_ganhos: number
}

/**
 * Frase do topo da tela.
 *
 * Zero indicação não pode virar "0 pendentes · 0 recompensadas": número zero repetido lê como
 * erro de carregamento. Estado vazio merece uma frase, não uma contagem.
 */
export function resumoEmTexto(r: ResumoIndicacoes | null | undefined): string {
  const p = Number(r?.pendentes ?? 0)
  const g = Number(r?.recompensadas ?? 0)
  if (!p && !g) return 'Você ainda não tem indicações.'
  const partes: string[] = []
  if (g) partes.push(g === 1 ? '1 indicação já rendeu crédito' : `${g} indicações já renderam crédito`)
  if (p) partes.push(p === 1 ? '1 aguardando o primeiro pagamento' : `${p} aguardando o primeiro pagamento`)
  return partes.join(' · ')
}
