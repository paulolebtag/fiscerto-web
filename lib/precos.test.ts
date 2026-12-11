import { describe, it, expect } from 'vitest'
import { precoLegivel, quantidadeLegivel, quemPaga } from './precos'

describe('B5.5 — exibição de preço', () => {
  it('valor ausente vira travessão, nunca R$ 0,00', () => {
    // "R$ 0,00" seria lido como "é de graça" — o erro mais caro que esta tela pode cometer
    expect(precoLegivel(null)).toBe('—')
    expect(precoLegivel(undefined)).toBe('—')
    expect(precoLegivel(NaN)).toBe('—')
  })

  it('zero de verdade continua sendo zero', () => {
    // preço zerado é uma decisão comercial legítima (cortesia); não pode virar travessão
    expect(precoLegivel(0)).toContain('0,00')
  })

  it('formata em reais', () => {
    expect(precoLegivel(0.3)).toContain('0,30')
    expect(precoLegivel(200)).toContain('200,00')
  })

  it('quantidade ausente vira travessão e zero continua zero', () => {
    expect(quantidadeLegivel(null)).toBe('—')
    expect(quantidadeLegivel(undefined)).toBe('—')
    expect(quantidadeLegivel(0)).toBe('0')
    expect(quantidadeLegivel(100)).toBe('100')
  })

  it('diz de qual bolso sai', () => {
    expect(quemPaga('tenant')).toMatch(/sua conta/i)
    expect(quemPaga('child_relationship')).toMatch(/escrit/i)
    expect(quemPaga(undefined)).toBe('—')
    expect(quemPaga('coisa_nova')).toBe('—')
  })
})

describe('B5.5 — o arquivo não pode conter preço', () => {
  it('nenhum número com cara de tabela de preço no módulo', async () => {
    // O item inteiro é "tirar preço chumbado do front". Um fallback tipo `?? 0.30` aqui
    // reintroduziria o problema em silêncio — e passaria em todos os outros testes.
    const fs = await import('node:fs/promises')
    const src = await fs.readFile(new URL('./precos.ts', import.meta.url), 'utf-8')
    const codigo = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
    expect(codigo).not.toMatch(/\?\?\s*\d/)          // fallback numérico
    expect(codigo).not.toMatch(/\|\|\s*\d+\.\d/)     // idem, forma antiga
    expect(codigo).not.toMatch(/\b\d+\.\d{2}\b/)     // literal com cara de dinheiro
  })
})
