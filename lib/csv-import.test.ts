import { describe, it, expect } from 'vitest'
import {
  autoMap,
  montarLinhas,
  linhasParaPayload,
  norm,
  type ParsedCsv,
} from './csv-import'

describe('csv-import — auto-mapeamento', () => {
  it('casa colunas por label e por alias, ignorando acento/caixa', () => {
    const headers = ['Razão Social', 'CNPJ', 'Estado', 'Regime', 'Município', 'coluna X']
    const m = autoMap(headers)
    expect(m.company_nome).toBe('Razão Social')
    expect(m.company_cnpj).toBe('CNPJ')
    expect(m.company_uf).toBe('Estado')
    expect(m.company_regime_federal).toBe('Regime')
    expect(m.company_municipio).toBe('Município')
    // sem correspondência → vazio
    expect(m.company_endereco).toBe('')
  })

  it('norm remove acento e pontuação', () => {
    expect(norm('Razão-Social')).toBe('razao social')
    expect(norm('E-MAIL')).toBe('e mail')
  })
})

const parsed = (rows: Record<string, string>[]): ParsedCsv => ({
  headers: ['nome', 'cnpj', 'uf', 'regime'],
  rows,
})
const map = {
  company_nome: 'nome',
  company_cnpj: 'cnpj',
  company_uf: 'uf',
  company_regime_federal: 'regime',
}

describe('csv-import — validação por linha', () => {
  it('aceita linha completa e válida', () => {
    const l = montarLinhas(
      parsed([{ nome: 'ACME LTDA', cnpj: '11.222.333/0001-81', uf: 'GO', regime: 'simples' }]),
      map,
    )
    expect(l[0].status).toBe('ok')
  })

  it('rejeita CNPJ inválido, UF desconhecida, regime não reconhecido e nome vazio', () => {
    const l = montarLinhas(
      parsed([
        { nome: 'X', cnpj: '11.111.111/1111-11', uf: 'GO', regime: 'simples' }, // dv inválido
        { nome: 'Y', cnpj: '11.222.333/0001-81', uf: 'ZZ', regime: 'simples' }, // uf inválida
        { nome: 'Z', cnpj: '11.222.333/0001-81', uf: 'GO', regime: 'mei' }, // regime inválido
        { nome: '', cnpj: '11.222.333/0001-81', uf: 'GO', regime: 'real' }, // nome vazio
      ]),
      map,
    )
    expect(l.map((x) => x.status)).toEqual([
      'cnpj_invalido',
      'uf_invalida',
      'regime_invalido',
      'nome_vazio',
    ])
  })

  it('marca duplicada no próprio arquivo (2ª ocorrência do mesmo CNPJ)', () => {
    const l = montarLinhas(
      parsed([
        { nome: 'A', cnpj: '11.222.333/0001-81', uf: 'GO', regime: 'simples' },
        { nome: 'B', cnpj: '11222333000181', uf: 'SP', regime: 'presumido' },
      ]),
      map,
    )
    expect(l[0].status).toBe('ok')
    expect(l[1].status).toBe('duplicado')
  })
})

describe('csv-import — payload', () => {
  it('só as válidas viram objeto, com CNPJ/IE só dígitos e regime normalizado', () => {
    const l = montarLinhas(
      parsed([
        { nome: 'ACME LTDA', cnpj: '11.222.333/0001-81', uf: 'go', regime: 'Simples' },
        { nome: 'ruim', cnpj: '000', uf: 'GO', regime: 'simples' },
      ]),
      map,
    )
    const p = linhasParaPayload(l)
    expect(p).toHaveLength(1)
    expect(p[0]).toMatchObject({
      company_nome: 'ACME LTDA',
      company_cnpj: '11222333000181',
      company_uf: 'GO',
      company_regime_federal: 'simples',
    })
  })
})
