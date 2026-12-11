import { describe, it, expect } from 'vitest'
import { calcularProgresso } from './download-progresso'

// O caso REAL que originou tudo (21/09): 5.143 notas em 4 dias de um supermercado.
// Medido no log: 1.445 notas em 20 minutos.
const AGORA = new Date('2026-09-21T22:10:00-03:00')
const HA_20MIN = '2026-09-22T00:50:00.000Z'   // 21:50 BRT = 20 min antes

describe('calcularProgresso — o caso real do download de 5.143 notas', () => {
  it('diz quanto falta, em quanto tempo e a que horas termina', () => {
    const r = calcularProgresso(1445, 5143, HA_20MIN, null, AGORA)
    expect(r.pct).toBe(28)
    expect(r.porMinuto).toBe(72)            // 1445 / 20min
    expect(r.texto).toContain('1.445 de 5.143 (28%)')
    expect(r.texto).toContain('/min')
    expect(r.texto).toContain('faltam')
    expect(r.texto).toContain('termina por volta das')
  })

  it('usa linguagem de gente, não de máquina', () => {
    const r = calcularProgresso(1445, 5143, HA_20MIN, null, AGORA)
    expect(r.texto).not.toMatch(/\d{2}:\d{2}:\d{2}/)   // nada de "ETA 01:23:45"
    expect(r.texto).toMatch(/\d+ (h|min|s)/)
  })
})

describe('calcularProgresso — o que NÃO pode acontecer', () => {
  it('não arrisca estimativa nos primeiros segundos', () => {
    // 3 notas em 2s dariam "90/min" e uma previsão absurda — melhor não dizer nada.
    const r = calcularProgresso(3, 5143, '2026-09-22T01:09:58.000Z', null, AGORA)
    expect(r.pct).toBe(0)
    expect(r.porMinuto).toBeNull()
    expect(r.restamSegundos).toBeNull()
    expect(r.texto).not.toContain('faltam')
  })

  it('não inventa porcentagem quando não há total', () => {
    const r = calcularProgresso(1445, null, HA_20MIN, 'Baixando notas', AGORA)
    expect(r.pct).toBeNull()
    expect(r.texto).not.toContain('%')
    expect(r.texto).toContain('1.445 baixadas')
  })

  it('sem progresso nenhum, mostra a etapa e mais nada', () => {
    const r = calcularProgresso(null, null, null, 'Iniciando consulta...', AGORA)
    expect(r.texto).toBe('Iniciando consulta...')
    expect(r.pct).toBeNull()
  })

  it('sem etapa e sem progresso, não fica vazio', () => {
    expect(calcularProgresso(null, null, null, null, AGORA).texto).toBe('Em execução')
  })

  it('descarta o total furado quando o current o ultrapassa (vira indeterminado)', () => {
    // Decisão 28-29/09 (documentada no lib): "7.962 de 7.862", "57.203 de 56.803" — o total vem da
    // contagem da consulta e o ZIP entrega notas que ela não listou. Um denominador já provado
    // errado não merece confiança parcial: descarta e cai no modo sem-total (barra indeterminada),
    // contando honestamente o que veio. Dizer "100%" com 400 notas ainda entrando era pior.
    const r = calcularProgresso(5200, 5143, HA_20MIN, null, AGORA)
    expect(r.pct).toBeNull()
    expect(r.texto).toContain('5.200 baixadas')
    expect(r.texto).not.toContain('%')
    expect(r.restamSegundos).toBeNull()
  })

  it('aguenta data de início inválida sem quebrar', () => {
    const r = calcularProgresso(1445, 5143, 'nao-e-data', null, AGORA)
    expect(r.pct).toBe(28)
    expect(r.porMinuto).toBeNull()
  })
})

describe('calcularProgresso — formatação', () => {
  it('separa milhar em português', () => {
    expect(calcularProgresso(1445, 5143, HA_20MIN, null, AGORA).texto).toContain('1.445 de 5.143')
  })

  it('no fim, diz "quase terminando" em vez de "faltam 3 s"', () => {
    const r = calcularProgresso(5100, 5143, HA_20MIN, null, AGORA)
    expect(r.texto).toContain('quase terminando')
  })

  it('avisa quando vai virar o dia', () => {
    // 100 notas em 20 min (5/min) com 20.000 restantes => ~66 h
    const r = calcularProgresso(100, 20100, HA_20MIN, null, AGORA)
    expect(r.texto).toContain('amanhã')
  })
})
