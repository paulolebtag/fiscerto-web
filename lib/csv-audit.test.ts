import { describe, it, expect } from 'vitest'
import {
  autoMapAudit,
  mapeamentoValido,
  montarLinhasAudit,
  linhasParaPayloadAudit,
  type ParsedCsv,
} from './csv-audit'

describe('csv-audit — auto-mapeamento', () => {
  it('casa Descrição/NCM/CFOP/CST/PIS/COFINS por label e alias, ignorando acento/caixa', () => {
    const headers = ['Descrição', 'Cód', 'EAN', 'NCM', 'CFOP', 'CST', 'PIS', 'COFINS', 'Valor']
    const m = autoMapAudit(headers)
    expect(m.xprod).toBe('Descrição')
    expect(m.ncm).toBe('NCM')
    expect(m.cfop).toBe('CFOP')
    expect(m.csosn).toBe('CST')
    expect(m.pis).toBe('PIS')
    expect(m.cofins).toBe('COFINS')
    expect(m.cean).toBe('EAN')
    expect(m.cprod).toBe('Cód')
    expect(m.vprod).toBe('Valor')
    // sem correspondência → vazio
    expect(m.cest).toBe('')
  })

  it('Descrição casa por vários sinônimos', () => {
    expect(autoMapAudit(['Produto']).xprod).toBe('Produto')
    expect(autoMapAudit(['Mercadoria']).xprod).toBe('Mercadoria')
    expect(autoMapAudit(['descricao do item']).xprod).toBe('descricao do item')
  })
})

describe('csv-audit — obrigatoriedade', () => {
  it('só Descrição é obrigatória', () => {
    expect(mapeamentoValido({ xprod: 'Descrição' })).toBe(true)
    expect(mapeamentoValido({ ncm: 'NCM' })).toBe(false)
    expect(mapeamentoValido({})).toBe(false)
  })
})

const parsed = (rows: Record<string, string>[]): ParsedCsv => ({
  headers: ['desc', 'ncm', 'cfop'],
  rows,
})
const map = { xprod: 'desc', ncm: 'ncm', cfop: 'cfop' }

describe('csv-audit — montar linhas + payload', () => {
  it('linha com descrição vira ok e entra no payload; campos vazios são omitidos', () => {
    const linhas = montarLinhasAudit(
      parsed([{ desc: 'PARAFUSO 6MM', ncm: '73181500', cfop: '5102' }]),
      map,
    )
    expect(linhas[0].status).toBe('ok')
    const payload = linhasParaPayloadAudit(linhas)
    expect(payload).toEqual([{ xprod: 'PARAFUSO 6MM', ncm: '73181500', cfop: '5102' }])
  })

  it('linha sem descrição é marcada e NÃO entra no payload', () => {
    const linhas = montarLinhasAudit(parsed([{ desc: '', ncm: '73181500', cfop: '' }]), map)
    expect(linhas[0].status).toBe('sem_descricao')
    expect(linhasParaPayloadAudit(linhas)).toEqual([])
  })

  it('campo não mapeado nunca aparece no payload (evita coluna fantasma)', () => {
    const linhas = montarLinhasAudit(parsed([{ desc: 'CANETA AZUL', ncm: '', cfop: '' }]), map)
    expect(linhasParaPayloadAudit(linhas)).toEqual([{ xprod: 'CANETA AZUL' }])
  })
})
