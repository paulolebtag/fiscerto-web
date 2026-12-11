// U7.8b — espelha tests/gherkin/U7.8b-creditos-realtime.feature
//
// `parseEvent` vivia dentro do RealtimeProvider e por isso nunca foi testado. Um canal WS aberto
// recebe lixo (proxy, extensão de navegador, mensagem de keep-alive); lixo não pode virar re-busca
// nem quebrar a topbar. Extraí para cá para poder provar isso.
import { describe, it, expect } from 'vitest'
import { parseEvent } from './realtime-events'

describe('parseEvent — o que o canal do browser aceita', () => {
  it('reconhece o evento de crédito (U7.8b)', () => {
    expect(parseEvent('{"type":"data-changed","kind":"credits"}')).toEqual({
      kind: 'credits',
      company_id: null,
    })
  })

  it('crédito ignora company_id: crédito é do tenant, não da empresa', () => {
    const evt = parseEvent('{"type":"data-changed","kind":"credits","company_id":"abc"}')
    expect(evt?.kind).toBe('credits')
  })

  it('reconhece o evento de auditoria (U7.7)', () => {
    expect(parseEvent('{"type":"data-changed","kind":"audit"}')?.kind).toBe('audit')
  })

  it('reconhece o evento de chamado (P6.1f)', () => {
    expect(parseEvent('{"type":"data-changed","kind":"support"}')?.kind).toBe('support')
  })

  it.each(['companies', 'downloads', 'files'])('não quebra o kind já existente: %s', k => {
    expect(parseEvent(`{"type":"data-changed","kind":"${k}"}`)?.kind).toBe(k)
  })

  it('descarta kind desconhecido', () => {
    expect(parseEvent('{"type":"data-changed","kind":"foo"}')).toBeNull()
  })

  it('descarta mensagem de outro type', () => {
    expect(parseEvent('{"type":"pong","kind":"credits"}')).toBeNull()
  })

  it('texto que não é JSON não derruba nada', () => {
    expect(parseEvent('isto não é json')).toBeNull()
  })

  it('descarta JSON que não é objeto', () => {
    expect(parseEvent('"credits"')).toBeNull()
  })

  it('descarta null — a armadilha do typeof null === "object"', () => {
    expect(parseEvent('null')).toBeNull()
  })

  it('descarta kind com caixa diferente (o contrato é minúsculo)', () => {
    expect(parseEvent('{"type":"data-changed","kind":"CREDITS"}')).toBeNull()
  })

  it('descarta kind que não é texto', () => {
    expect(parseEvent('{"type":"data-changed","kind":123}')).toBeNull()
  })

  it('company_id que não é texto vira nulo em vez de estourar', () => {
    const evt = parseEvent('{"type":"data-changed","kind":"files","company_id":42}')
    expect(evt).toEqual({ kind: 'files', company_id: null })
  })

  it('entrada que não é string é descartada (o onmessage pode entregar Blob)', () => {
    expect(parseEvent(new ArrayBuffer(8) as unknown as string)).toBeNull()
  })
})
