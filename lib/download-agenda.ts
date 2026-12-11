/**
 * Agendamento de download: que datas uma execução vai buscar, e quando ela roda.
 *
 * ⚠️ **ESPELHO DE `public.ndr_schedule_run_range`** (Postgres/2026-09-16-dt08-agendamentos-execucao.sql)
 * e de `AgendaCalculo.PeriodoDaExecucao` no Desktop. Os três precisam concordar: o mesmo
 * agendamento configurado na web e conferido no Desktop não pode prometer períodos diferentes.
 *
 * Isto é **só prévia de tela**. Quem decide de verdade continua sendo a função do banco — o
 * cliente manda apenas "agendamento X, horário Y". Se divergirem, o banco vence e a tela é que
 * está mentindo; por isso mudança lá precisa ser espelhada aqui e no Desktop.
 */

/** As 3 opções aprovadas (DT-08 fase 4). O backend aceita desde 16/09. */
export const PERIODOS_AGENDAMENTO = [
  {
    value: 'mes_anterior',
    label: 'Mês anterior inteiro',
    hint: 'Recomendado — quando o agendamento roda, o mês passado já fechou.',
  },
  { value: 'mes_atual_ate_dia', label: 'Do dia 1 até hoje', hint: 'A competência em andamento.' },
  {
    value: 'mes_anterior_e_atual',
    label: 'Mês anterior + o atual até hoje',
    hint: 'Pega notas que entraram atrasadas no mês passado.',
  },
] as const

/** Períodos que agendamentos ANTIGOS ainda podem ter. Não oferecemos mais, mas continuam válidos. */
const CONHECIDOS = [
  'mes_atual', 'mes_atual_ate_dia', 'mes_anterior_e_atual',
  'ultimos_15dias', 'ultimos_7dias', 'ultimas_24h',
]

function soData(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate())
}

/**
 * Datas que uma execução no dia `dia` vai buscar. Cópia fiel do `CASE` da função do banco.
 */
export function periodoDaExecucao(
  periodo: string | null | undefined,
  prevMonth: boolean,
  dia: Date,
): { inicio: Date; fim: Date } {
  const p = (periodo ?? '').trim()
  const base = soData(dia)
  const primeiroDoMes = new Date(base.getFullYear(), base.getMonth(), 1)
  const primeiroDoAnterior = new Date(base.getFullYear(), base.getMonth() - 1, 1)
  const ultimoDoAnterior = new Date(base.getFullYear(), base.getMonth(), 0)
  const menos = (n: number) => new Date(base.getFullYear(), base.getMonth(), base.getDate() - n)

  let inicio: Date
  if (p === 'mes_anterior' || p === 'mes_anterior_e_atual') inicio = primeiroDoAnterior
  else if (p === 'mes_atual' && prevMonth) inicio = primeiroDoAnterior
  else if (p === 'mes_atual' || p === 'mes_atual_ate_dia') inicio = primeiroDoMes
  else if (p === 'ultimos_15dias') inicio = menos(15)
  else if (p === 'ultimos_7dias') inicio = menos(7)
  else if (p === 'ultimas_24h') inicio = menos(1)
  else inicio = primeiroDoAnterior // sem período: mês anterior

  // Só o "mês anterior inteiro" termina no último dia do mês passado; o resto vai até o dia.
  const fim = p === 'mes_anterior' || !CONHECIDOS.includes(p) ? ultimoDoAnterior : base
  return { inicio, fim }
}

/**
 * Quando o agendamento roda pela próxima vez. null se faltar dia ou hora.
 * Dia maior que o mês (31 em setembro) roda no último dia — mesma regra do banco e do Desktop.
 */
export function proximoHorario(
  diasDoMes: readonly number[] | null | undefined,
  runTime: string | null | undefined,
  agora: Date = new Date(),
): Date | null {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec((runTime ?? '').trim())
  if (!m) return null
  const [hh, mm] = [Number(m[1]), Number(m[2])]
  const dias = [...new Set((diasDoMes ?? []).filter((d) => d >= 1 && d <= 31))]
  if (dias.length === 0) return null

  const hoje = soData(agora)
  for (let i = 0; i <= 62; i++) {
    const d = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + i)
    const ultimo = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()
    if (!dias.some((x) => Math.min(x, ultimo) === d.getDate())) continue
    const quando = new Date(d.getFullYear(), d.getMonth(), d.getDate(), hh, mm)
    if (quando > agora) return quando
  }
  return null
}

const fmt = (d: Date) =>
  `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`

/**
 * A frase do "O que vai acontecer" — igual à do Desktop. Responde, ANTES de salvar, quando roda
 * e que datas vai buscar. Sem ela, "Mês anterior inteiro" num agendamento do dia 5 é adivinhação
 * (foi a reclamação do sócio no DT-05).
 */
export function resumoAgendamento(
  diasDoMes: readonly number[] | null | undefined,
  runTime: string | null | undefined,
  periodo: string | null | undefined,
  agora: Date = new Date(),
): string {
  const dias = [...new Set((diasDoMes ?? []).filter((d) => d >= 1 && d <= 31))].sort((a, b) => a - b)
  if (dias.length === 0) return 'Escolha os dias do mês para ver o que será buscado.'
  if (!runTime?.trim()) return 'Informe o horário de execução.'

  const prox = proximoHorario(dias, runTime, agora)
  if (!prox) return 'Horário inválido. Use HH:mm (ex.: 08:00).'

  const quando =
    dias.length === 1
      ? `Todo dia ${dias[0]}, às ${runTime}`
      : `Nos dias ${dias.join(', ')}, às ${runTime}`
  const { inicio, fim } = periodoDaExecucao(periodo, false, prox)
  const hora = `${String(prox.getHours()).padStart(2, '0')}:${String(prox.getMinutes()).padStart(2, '0')}`
  return `${quando}. Próxima execução: ${fmt(prox)} ${hora} → vai buscar de ${fmt(inicio)} a ${fmt(fim)}.`
}
