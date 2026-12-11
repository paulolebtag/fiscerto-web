// G8.2 — o teste que mais importa aqui é o de deduplicação: sem ele, cada F5 na tela de
// créditos vira uma venda no relatório, e o número do mês passa a mentir para cima.
//
// Em segundo lugar vem o consentimento: com "recusado" ou "ainda não respondeu", nada é
// enviado — não basta o Consent Mode mandar o GA não usar cookie.
import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest'
import {
  podeEnviar, lerReportados, marcarReportado, depositosAReportar, montarParametros,
  enviar, reportarCompras, MAX_REPORTADOS, JANELA_DIAS, type Deposito,
} from './conversoes'

function armazemFake(inicial: Record<string, string> = {}) {
  const dados = { ...inicial }
  return {
    dados,
    getItem: (k: string) => dados[k] ?? null,
    setItem: (k: string, v: string) => { dados[k] = v },
    removeItem: (k: string) => { delete dados[k] },
  }
}

const HOJE = new Date('2026-09-01T12:00:00Z')
const dep = (id: string, amount = 100, diasAtras = 0): Deposito => ({
  id,
  type: 'deposit',
  amount,
  date: new Date(HOJE.getTime() - diasAtras * 86400000).toISOString(),
})

/** Prepara `window` com consentimento e um gtag espião. */
function comGa(consent: 'granted' | 'denied' | null) {
  const enviados: unknown[][] = []
  const store: Record<string, string> = {}
  if (consent) store['hf_cookie_consent'] = consent
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store[k] ?? null,
    setItem: (k: string, v: string) => { store[k] = v },
    removeItem: (k: string) => { delete store[k] },
  })
  vi.stubGlobal('window', {
    localStorage: { getItem: (k: string) => store[k] ?? null },
    gtag: (...a: unknown[]) => { enviados.push(a) },
  })
  return enviados
}

afterEach(() => { vi.unstubAllGlobals() })

describe('consentimento', () => {
  it('só envia com consentimento explícito', () => {
    expect(podeEnviar('granted')).toBe(true)
    expect(podeEnviar('denied')).toBe(false)
    // Ainda não respondeu o banner: silêncio não é consentimento.
    expect(podeEnviar(null)).toBe(false)
    expect(podeEnviar(undefined)).toBe(false)
    expect(podeEnviar('')).toBe(false)
  })

  it('sem resposta do banner, nenhum evento sai', () => {
    const enviados = comGa(null)
    expect(enviar('sign_up')).toBe(false)
    expect(enviados).toEqual([])
  })

  it('com recusa, nenhum evento sai', () => {
    const enviados = comGa('denied')
    expect(enviar('purchase', { value: 100, id: 'x' })).toBe(false)
    expect(enviados).toEqual([])
  })

  it('com aceite, o evento sai', () => {
    const enviados = comGa('granted')
    expect(enviar('sign_up')).toBe(true)
    expect(enviados[0][0]).toBe('event')
    expect(enviados[0][1]).toBe('sign_up')
  })
})

describe('parâmetros do evento', () => {
  it('não carrega dado pessoal', () => {
    const p = montarParametros('purchase', { value: 100, id: 'dep-1' })
    const texto = JSON.stringify(p)
    for (const proibido of ['email', 'cnpj', 'tenant', 'nome', 'user']) {
      expect(texto.toLowerCase()).not.toContain(proibido)
    }
  })

  it('valor vem com moeda', () => {
    expect(montarParametros('begin_checkout', { value: 50 })).toEqual({
      value: 50, currency: 'BRL',
    })
  })

  it('valor inválido não vira parâmetro', () => {
    for (const v of [0, -10, NaN, Infinity]) {
      expect(montarParametros('purchase', { value: v })).not.toHaveProperty('value')
    }
  })

  it('transaction_id só existe em purchase', () => {
    expect(montarParametros('purchase', { value: 10, id: 'a' })).toHaveProperty('transaction_id')
    expect(montarParametros('sign_up', { id: 'a' })).not.toHaveProperty('transaction_id')
  })

  it('arredonda em 2 casas — centavo quebrado polui o relatório', () => {
    expect(montarParametros('purchase', { value: 33.333333 }).value).toBe(33.33)
  })
})

describe('quais depósitos viram compra', () => {
  it('depósito novo e recente conta', () => {
    expect(depositosAReportar([dep('a')], [], HOJE).map((d) => d.id)).toEqual(['a'])
  })

  it('depósito já reportado NÃO conta de novo', () => {
    // Este é o teste que impede cada F5 de virar uma venda.
    expect(depositosAReportar([dep('a')], ['a'], HOJE)).toEqual([])
  })

  it('dois depósitos diferentes contam duas vezes', () => {
    expect(depositosAReportar([dep('a'), dep('b')], [], HOJE).map((d) => d.id))
      .toEqual(['a', 'b'])
  })

  it('o mesmo id repetido na resposta vira UM evento', () => {
    expect(depositosAReportar([dep('a'), dep('a')], [], HOJE)).toHaveLength(1)
  })

  it('depósito antigo não vira conversão de hoje', () => {
    // No primeiro acesso após o deploy, o histórico inteiro viraria "vendas de hoje".
    expect(depositosAReportar([dep('a', 100, JANELA_DIAS + 1)], [], HOJE)).toEqual([])
    expect(depositosAReportar([dep('b', 100, JANELA_DIAS - 1)], [], HOJE)).toHaveLength(1)
  })

  it('só entradas do tipo deposit', () => {
    const outros = ['deduction', 'refund_lock', 'refund_unlock', 'refund_done']
      .map((t, i) => ({ ...dep('x' + i), type: t }))
    expect(depositosAReportar(outros, [], HOJE)).toEqual([])
  })

  it('valor zero ou negativo não é venda', () => {
    // `refund_done` chega com amount 0; um valor estranho viraria conversão de R$ 0.
    expect(depositosAReportar([dep('a', 0), dep('b', -5)], [], HOJE)).toEqual([])
  })

  it('data inválida não vira conversão', () => {
    expect(depositosAReportar([{ ...dep('a'), date: 'ontem' }], [], HOJE)).toEqual([])
  })

  it('extrato vazio ou ausente não estoura', () => {
    expect(depositosAReportar([], [], HOJE)).toEqual([])
    expect(depositosAReportar(null, [], HOJE)).toEqual([])
    expect(depositosAReportar(undefined, [], HOJE)).toEqual([])
  })
})

describe('memória do que já foi reportado', () => {
  it('guarda e lê', () => {
    const a = armazemFake()
    marcarReportado(a, 'x')
    expect(lerReportados(a)).toEqual(['x'])
  })

  it('não duplica', () => {
    const a = armazemFake()
    marcarReportado(a, 'x')
    marcarReportado(a, 'x')
    expect(lerReportados(a)).toEqual(['x'])
  })

  it('respeita o teto, descartando o mais antigo', () => {
    // É localStorage do usuário, não banco: sem teto isso cresce para sempre.
    const a = armazemFake({
      hf_conv_reportadas: JSON.stringify(
        Array.from({ length: MAX_REPORTADOS }, (_, i) => 'id' + i),
      ),
    })
    marcarReportado(a, 'novo')
    const lista = lerReportados(a)
    expect(lista).toHaveLength(MAX_REPORTADOS)
    expect(lista).toContain('novo')
    expect(lista).not.toContain('id0')
  })

  it('lixo guardado à mão vira lista vazia', () => {
    expect(lerReportados(armazemFake({ hf_conv_reportadas: 'não é json' }))).toEqual([])
    expect(lerReportados(armazemFake({ hf_conv_reportadas: '{"a":1}' }))).toEqual([])
  })

  it('armazenamento bloqueado não quebra', () => {
    const morto = {
      getItem: () => { throw new Error('bloqueado') },
      setItem: () => { throw new Error('bloqueado') },
    }
    expect(lerReportados(morto)).toEqual([])
    expect(() => marcarReportado(morto, 'x')).not.toThrow()
  })
})

describe('robustez do envio', () => {
  beforeEach(() => { vi.unstubAllGlobals() })

  it('sem gtag (bloqueador de anúncios) não estoura', () => {
    vi.stubGlobal('window', { gtag: undefined })
    vi.stubGlobal('localStorage', { getItem: () => 'granted' })
    expect(() => enviar('sign_up')).not.toThrow()
    expect(enviar('sign_up')).toBe(false)
  })

  it('gtag que estoura não derruba a tela', () => {
    vi.stubGlobal('localStorage', { getItem: () => 'granted' })
    vi.stubGlobal('window', { gtag: () => { throw new Error('boom') } })
    expect(enviar('sign_up')).toBe(false)
  })
})

describe('reportarCompras', () => {
  it('envia um purchase por depósito novo', () => {
    const enviados = comGa('granted')
    const a = armazemFake()
    expect(reportarCompras([dep('a', 100), dep('b', 50)], a, HOJE)).toBe(2)
    expect(enviados).toHaveLength(2)
    expect(enviados[0][2]).toMatchObject({ value: 100, currency: 'BRL', transaction_id: 'a' })
  })

  it('recarregar a tela não conta de novo', () => {
    const enviados = comGa('granted')
    const a = armazemFake()
    const extrato = [dep('a', 100)]
    reportarCompras(extrato, a, HOJE)
    reportarCompras(extrato, a, HOJE)   // F5
    expect(enviados).toHaveLength(1)
  })

  it('sem consentimento não marca nem envia', () => {
    // Importante: não pode marcar como reportado. Se marcasse, a venda ficaria perdida para
    // sempre caso a pessoa aceitasse os cookies logo depois.
    const enviados = comGa('denied')
    const a = armazemFake()
    expect(reportarCompras([dep('a')], a, HOJE)).toBe(0)
    expect(enviados).toEqual([])
    expect(lerReportados(a)).toEqual([])
  })
})
