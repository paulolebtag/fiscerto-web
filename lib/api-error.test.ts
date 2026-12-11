// B5.3 — o erro de API precisa preservar status e corpo.
// Antes, `!res.ok` lançava um Error puro: a mensagem sobrevivia, mas `needed`/`balance` (o
// quanto falta) eram descartados — a tela dizia "erro" quando podia dizer "faltam R$ 12,00".
import { describe, it, expect } from 'vitest'
import { ApiError } from './api'

describe('ApiError', () => {
  it('preserva status e corpo', () => {
    const e = new ApiError('Sem saldo', 402, { needed: 12, balance: 3 })
    expect(e.status).toBe(402)
    expect(e.data).toEqual({ needed: 12, balance: 3 })
  })

  it('continua sendo um Error — catch antigo não quebra', () => {
    const e = new ApiError('Sem saldo', 402, {})
    expect(e).toBeInstanceOf(Error)
    // este é o padrão usado em dezenas de catch pelo app
    expect(e instanceof Error ? e.message : 'outro').toBe('Sem saldo')
  })

  it('402 é reconhecido como falta de saldo', () => {
    expect(new ApiError('x', 402, {}).semSaldo).toBe(true)
  })

  it.each([400, 401, 403, 404, 409, 500])('%d não é falta de saldo', (status) => {
    expect(new ApiError('x', status, {}).semSaldo).toBe(false)
  })

  it('tem name próprio para aparecer legível em log', () => {
    expect(new ApiError('x', 500, {}).name).toBe('ApiError')
  })
})
