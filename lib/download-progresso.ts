/**
 * Texto de progresso de um download: porcentagem, ritmo e quando deve terminar.
 *
 * Nasceu de um caso real (21/09/2026): um período de 4 dias de um supermercado tinha 5.143 notas e
 * levou ~2h. A tela mostrava só "Em execução" o tempo todo — o Paulo perguntou "será que travou?".
 * Saber que faltam 2 horas é diferente de não saber nada.
 *
 * Função pura, e espelhada no Desktop (`MontarTextoProgresso`): o mesmo download aberto nos dois
 * lugares não pode dizer coisas diferentes.
 */

/** Antes disto o ritmo é ruído: 3 notas em 2s viram "180/min" e uma estimativa absurda. */
const AMOSTRA_MINIMA_SEGUNDOS = 30
const AMOSTRA_MINIMA_ITENS = 25

export interface ProgressoCalculado {
  /** 0–100, arredondado. null quando não há total conhecido (barra indeterminada). */
  pct: number | null
  /** Itens por minuto, arredondado. null enquanto a amostra for pequena demais. */
  porMinuto: number | null
  /** Segundos restantes estimados. null sem amostra ou sem total. */
  restamSegundos: number | null
  /** Linha pronta para a tela. Nunca vazia. */
  texto: string
}

function milhar(n: number): string {
  return n.toLocaleString('pt-BR')
}

/** "por volta das 23:40" — hora do relógio de quem lê, que é como as pessoas pensam em prazo. */
function horaDeTermino(agora: Date, restamSegundos: number): string {
  const fim = new Date(agora.getTime() + restamSegundos * 1000)
  const p = (n: number) => String(n).padStart(2, '0')
  const mesmoDia = fim.toDateString() === agora.toDateString()
  const hora = `${p(fim.getHours())}:${p(fim.getMinutes())}`
  return mesmoDia ? `termina por volta das ${hora}` : `termina amanhã, por volta das ${hora}`
}

/** "2 h 10 min", "18 min", "40 s" — sem "01:23:45", que é jeito de máquina falar. */
function duracaoHumana(segundos: number): string {
  if (segundos < 60) return `${Math.max(1, Math.round(segundos))} s`
  const min = Math.round(segundos / 60)
  if (min < 60) return `${min} min`
  const h = Math.floor(min / 60)
  const m = min % 60
  return m === 0 ? `${h} h` : `${h} h ${m} min`
}

export function calcularProgresso(
  current: number | null | undefined,
  total: number | null | undefined,
  iniciadoEm: string | null | undefined,
  etapa?: string | null,
  agora: Date = new Date(),
): ProgressoCalculado {
  const cur = Number.isFinite(current as number) ? Math.max(0, current as number) : null
  let tot = Number.isFinite(total as number) && (total as number) > 0 ? (total as number) : null

  // BAIXADO MAIOR QUE O TOTAL = o total está errado, e não há o que salvar dele.
  //
  // Visto três vezes em 28–29/09: "7.962 de 7.862", "15.357/15.157", "57.203 de 56.803 (100%)" —
  // sempre umas 200 a mais. O total vem da contagem da consulta; o ZIP entrega notas que aquela
  // consulta não listou. Não atrapalha o download, mas envenena tudo que se calcula em cima:
  // a porcentagem trava em "100%" com 400 notas ainda entrando, e a barra enche antes da hora.
  //
  // Um denominador que já se provou errado não merece confiança parcial: descartamos o total e
  // caímos no modo "sem total conhecido" — barra indeterminada e a contagem honesta do que já
  // veio. Dizer "57.203 baixadas" e não saber o fim é melhor que dizer "100%" e estar errado.
  if (cur !== null && tot !== null && cur > tot) tot = null

  // Sem total não há porcentagem nem estimativa — a barra fica indeterminada e o texto diz só a
  // etapa. Inventar "50%" aqui seria mentir com cara de precisão.
  if (cur === null) {
    return { pct: null, porMinuto: null, restamSegundos: null, texto: (etapa || 'Em execução').trim() }
  }

  const pct = tot !== null ? Math.min(100, Math.round((cur / tot) * 100)) : null
  const base = tot !== null ? `${milhar(cur)} de ${milhar(tot)}` : `${milhar(cur)} baixadas`
  const comPct = pct !== null ? `${base} (${pct}%)` : base

  const t0 = iniciadoEm ? new Date(iniciadoEm) : null
  const decorrido = t0 && !Number.isNaN(t0.getTime()) ? (agora.getTime() - t0.getTime()) / 1000 : null

  // Amostra pequena: mostra o quanto já foi, mas NÃO arrisca estimativa. "faltam 9 horas" no
  // primeiro segundo assusta e costuma estar errado.
  if (decorrido === null || decorrido < AMOSTRA_MINIMA_SEGUNDOS || cur < AMOSTRA_MINIMA_ITENS) {
    return { pct, porMinuto: null, restamSegundos: null, texto: comPct }
  }

  const porSegundo = cur / decorrido
  const porMinuto = Math.max(1, Math.round(porSegundo * 60))
  if (tot === null || porSegundo <= 0) {
    return { pct, porMinuto, restamSegundos: null, texto: `${comPct} · ~${milhar(porMinuto)}/min` }
  }

  const restamSegundos = Math.max(0, Math.round((tot - cur) / porSegundo))
  const cauda = restamSegundos <= 30
    ? 'quase terminando'
    : `faltam ${duracaoHumana(restamSegundos)}, ${horaDeTermino(agora, restamSegundos)}`

  return {
    pct,
    porMinuto,
    restamSegundos,
    texto: `${comPct} · ~${milhar(porMinuto)}/min · ${cauda}`,
  }
}
