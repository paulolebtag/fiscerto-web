import { describe, it, expect } from 'vitest'
import { periodoDaExecucao, proximoHorario, resumoAgendamento } from './download-agenda'

// Os MESMOS casos do teste do Desktop (tests/csharp/teste_agenda_periodo), derivados do SQL de
// public.ndr_schedule_run_range. Se um dia divergirem, um dos três está mentindo para o usuário.
const d = (s: string) => {
  const [a, m, x] = s.split('-').map(Number)
  return new Date(a, m - 1, x)
}
const iso = (x: Date) =>
  `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`

describe('periodoDaExecucao — espelho da função do banco', () => {
  const dia = d('2026-09-22')
  const casos: [string, string | null, boolean, string, string][] = [
    ['mes_anterior (recomendado)', 'mes_anterior', false, '2026-08-01', '2026-08-31'],
    ['mes_atual_ate_dia', 'mes_atual_ate_dia', false, '2026-09-01', '2026-09-22'],
    ['mes_anterior_e_atual', 'mes_anterior_e_atual', false, '2026-08-01', '2026-09-22'],
    // legado: agendamentos já criados continuam valendo
    ['mes_atual (legado)', 'mes_atual', false, '2026-09-01', '2026-09-22'],
    ['mes_atual + prev_month (legado)', 'mes_atual', true, '2026-08-01', '2026-09-22'],
    ['ultimos_15dias (legado)', 'ultimos_15dias', false, '2026-09-07', '2026-09-22'],
    ['ultimos_7dias (legado)', 'ultimos_7dias', false, '2026-09-15', '2026-09-22'],
    ['ultimas_24h (legado)', 'ultimas_24h', false, '2026-09-21', '2026-09-22'],
    // o ELSE do SQL: sem período / desconhecido => mês anterior INTEIRO
    ['null', null, false, '2026-08-01', '2026-08-31'],
    ['desconhecido', 'periodo_inventado', false, '2026-08-01', '2026-08-31'],
  ]
  for (const [nome, periodo, prev, ini, fim] of casos) {
    it(nome, () => {
      const r = periodoDaExecucao(periodo, prev, dia)
      expect([iso(r.inicio), iso(r.fim)]).toEqual([ini, fim])
    })
  }

  it('virada de ano', () => {
    const r = periodoDaExecucao('mes_anterior', false, d('2027-01-01'))
    expect([iso(r.inicio), iso(r.fim)]).toEqual(['2026-12-01', '2026-12-31'])
  })
  it('fevereiro de 28 dias', () => {
    const r = periodoDaExecucao('mes_anterior', false, d('2026-03-01'))
    expect([iso(r.inicio), iso(r.fim)]).toEqual(['2026-02-01', '2026-02-28'])
  })
  it('fevereiro bissexto (29)', () => {
    const r = periodoDaExecucao('mes_anterior', false, d('2028-03-01'))
    expect([iso(r.inicio), iso(r.fim)]).toEqual(['2028-02-01', '2028-02-29'])
  })
})

describe('proximoHorario', () => {
  const agora = new Date(2026, 8, 22, 10, 0) // 22/09/2026 10:00

  it('dia 5 às 08:00 → mês que vem', () => {
    const p = proximoHorario([5], '08:00', agora)
    expect(iso(p!)).toBe('2026-10-05')
  })
  it('hoje às 23:00 ainda cabe hoje', () => {
    const p = proximoHorario([22], '23:00', agora)
    expect(iso(p!)).toBe('2026-09-22')
  })
  it('hoje às 08:00 já passou → mês que vem', () => {
    const p = proximoHorario([22], '08:00', agora)
    expect(iso(p!)).toBe('2026-10-22')
  })
  it('dia 31 em mês de 30 dias roda no último dia', () => {
    const p = proximoHorario([31], '08:00', new Date(2026, 10, 1, 0, 0)) // novembro
    expect(iso(p!)).toBe('2026-11-30')
  })
  it('sem hora ou sem dia devolve null', () => {
    expect(proximoHorario([5], '', agora)).toBeNull()
    expect(proximoHorario([], '08:00', agora)).toBeNull()
    expect(proximoHorario([5], '25:00', agora)).toBeNull()
  })
})

describe('resumoAgendamento — a frase da tela', () => {
  const agora = new Date(2026, 8, 22, 10, 0)

  it('diz quando roda E que datas vai buscar', () => {
    const t = resumoAgendamento([5], '08:00', 'mes_anterior', agora)
    expect(t).toContain('Todo dia 5, às 08:00')
    expect(t).toContain('05/10/2026 08:00')
    expect(t).toContain('01/09/2026 a 30/09/2026')   // executando em out., busca setembro inteiro
  })
  it('vários dias', () => {
    expect(resumoAgendamento([5, 20], '08:00', 'mes_anterior', agora)).toContain('Nos dias 5, 20')
  })
  it('sem dias, pede os dias em vez de mostrar conta errada', () => {
    expect(resumoAgendamento([], '08:00', 'mes_anterior', agora)).toContain('Escolha os dias')
  })
  it('sem horário, pede o horário', () => {
    expect(resumoAgendamento([5], '', 'mes_anterior', agora)).toContain('Informe o horário')
  })
})
