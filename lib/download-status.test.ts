import { describe, it, expect } from 'vitest'
import {
  contarEmAndamento,
  detectarTransicoesTerminais,
  ehTerminalNotificavel,
  estaAtivo,
  fraseTransicao,
  textoDetalhesErro,
} from './download-status'
import type { NfDownloadRequest, NfDownloadStatus } from './types'

/** Fábrica compacta — todos os campos que a lib NÃO lê ficam vazios. */
function req(
  request_id: string,
  status: NfDownloadStatus,
  extras: Partial<NfDownloadRequest> = {},
): NfDownloadRequest {
  return {
    request_id,
    company_id: 'c1',
    company_nome: 'ACME',
    kind: 'now',
    name: null,
    method: 'sefaz',
    status,
    date_start: null,
    date_end: null,
    situacao: null,
    modelo: null,
    days_of_month: [],
    run_time: null,
    periodo: null,
    prev_month_check: false,
    is_active: true,
    last_run_status: null,
    last_run_at: null,
    result_count: null,
    result_message: null,
    executed_at: null,
    created_at: '2026-09-19T00:00:00Z',
    ...extras,
  } as NfDownloadRequest
}

describe('download-status — classificação', () => {
  it('ativo vs terminal', () => {
    expect(estaAtivo('pendente')).toBe(true)
    expect(estaAtivo('em_execucao')).toBe(true)
    expect(estaAtivo('concluido')).toBe(false)
    expect(estaAtivo('falhou')).toBe(false)
    expect(estaAtivo('cancelado')).toBe(false)
    expect(estaAtivo(null)).toBe(false)
    expect(estaAtivo(undefined)).toBe(false)
  })
  it('cancelado NÃO é terminal notificável (é ação humana, não notícia)', () => {
    expect(ehTerminalNotificavel('concluido')).toBe(true)
    expect(ehTerminalNotificavel('falhou')).toBe(true)
    expect(ehTerminalNotificavel('cancelado')).toBe(false)
    expect(ehTerminalNotificavel('em_execucao')).toBe(false)
  })
})

describe('detectarTransicoesTerminais — a regra chave', () => {
  it('1ª lista (prev=null) NUNCA avisa, mesmo com terminais', () => {
    const out = detectarTransicoesTerminais(null, [
      req('a', 'concluido'),
      req('b', 'falhou'),
    ])
    expect(out).toEqual([])
  })

  /**
   * ⚠️ ARMADILHA REAL (incidente 21/09 — um F5 disparou ~300 toasts).
   *
   * Lista VAZIA é um baseline legítimo: um item terminal que não estava em `prev` É notícia (o
   * pedido pode ter nascido terminal). Por isso `[] → [terminais]` devolve TODOS — e está certo.
   *
   * A consequência é do CONSUMIDOR: quem usa isto NUNCA pode adotar `[]` como baseline "inicial"
   * antes da 1ª resposta do servidor, senão o histórico inteiro vira aviso. É por isso que o
   * `useAvisoDownload` exige `null` enquanto não carregou. Este teste existe para que ninguém
   * "conserte" a função aqui (mascarando o sintoma) em vez de manter o `null` no consumidor.
   */
  it('[] como prev devolve TODOS os terminais — por isso o consumidor usa null antes de carregar', () => {
    const historico = [req('a', 'concluido'), req('b', 'falhou'), req('c', 'concluido')]
    expect(detectarTransicoesTerminais([], historico)).toHaveLength(3)
    // e com null (o marcador de "ainda não carregou") não avisa nada:
    expect(detectarTransicoesTerminais(null, historico)).toEqual([])
  })

  it('ativo → concluido AVISA', () => {
    const out = detectarTransicoesTerminais(
      [req('a', 'em_execucao')],
      [req('a', 'concluido', { result_count: 5 })],
    )
    expect(out).toHaveLength(1)
    expect(out[0]).toMatchObject({ request_id: 'a', para: 'concluido', result_count: 5 })
  })

  it('ativo → falhou AVISA e leva o motivo', () => {
    const out = detectarTransicoesTerminais(
      [req('a', 'em_execucao')],
      [req('a', 'falhou', { result_message: 'Certificado expirado' })],
    )
    expect(out[0]).toMatchObject({ request_id: 'a', para: 'falhou', result_message: 'Certificado expirado' })
  })

  it('já terminal antes → NÃO reavisa (idempotência)', () => {
    const out = detectarTransicoesTerminais(
      [req('a', 'concluido')],
      [req('a', 'concluido')],
    )
    expect(out).toEqual([])
  })

  it('pendente → em_execucao NÃO avisa (transição intermediária)', () => {
    const out = detectarTransicoesTerminais(
      [req('a', 'pendente')],
      [req('a', 'em_execucao')],
    )
    expect(out).toEqual([])
  })

  it('ativo → cancelado NÃO avisa (cancelado = ação humana)', () => {
    const out = detectarTransicoesTerminais(
      [req('a', 'em_execucao')],
      [req('a', 'cancelado')],
    )
    expect(out).toEqual([])
  })

  it('múltiplas em uma re-busca — todas viram avisos independentes', () => {
    const out = detectarTransicoesTerminais(
      [req('a', 'em_execucao'), req('b', 'pendente'), req('c', 'em_execucao')],
      [req('a', 'concluido', { result_count: 3 }), req('b', 'concluido', { result_count: 1 }), req('c', 'falhou', { result_message: 'x' })],
    )
    expect(out.map((t) => `${t.request_id}:${t.para}`)).toEqual([
      'a:concluido', 'b:concluido', 'c:falhou',
    ])
  })

  it('pedido nasce já terminal (raro, corrida do backend) — AVISA', () => {
    // Não estava em `prev` = notícia nova.
    const out = detectarTransicoesTerminais(
      [req('outro', 'em_execucao')],
      [req('outro', 'em_execucao'), req('novo', 'concluido', { result_count: 2 })],
    )
    expect(out).toHaveLength(1)
    expect(out[0]).toMatchObject({ request_id: 'novo', para: 'concluido' })
  })
})

describe('contarEmAndamento — 12.7', () => {
  it('conta pendente + em_execucao; ignora terminais', () => {
    const rows = [
      req('a', 'em_execucao'),
      req('b', 'pendente'),
      req('c', 'concluido'),
      req('d', 'falhou'),
      req('e', 'cancelado'),
    ]
    expect(contarEmAndamento(rows)).toBe(2)
  })
  it('lista vazia → 0', () => {
    expect(contarEmAndamento([])).toBe(0)
  })
})

describe('fraseTransicao — texto do toast', () => {
  it('concluido singular', () => {
    expect(
      fraseTransicao({ request_id: 'x', para: 'concluido', company_nome: 'OTONIEL', result_count: 1, result_message: null }),
    ).toBe('OTONIEL: 1 nota baixada')
  })
  it('concluido plural', () => {
    expect(
      fraseTransicao({ request_id: 'x', para: 'concluido', company_nome: 'OTONIEL', result_count: 6, result_message: null }),
    ).toBe('OTONIEL: 6 notas baixadas')
  })
  it('concluido com 0 notas', () => {
    expect(
      fraseTransicao({ request_id: 'x', para: 'concluido', company_nome: 'ACME', result_count: 0, result_message: null }),
    ).toBe('ACME: download concluído (sem notas)')
  })
  it('falhou com motivo — usa o TITULO do glossário, não a mensagem crua', () => {
    expect(
      fraseTransicao({
        request_id: 'x', para: 'falhou', company_nome: 'ACME', result_count: null,
        result_message: 'Pesquisar retornou 400',       // cru, técnico: só suporte
        error_title: 'SEFAZ recusou a consulta',        // glossário: o que o contador lê
      }),
    ).toBe('ACME: download falhou — SEFAZ recusou a consulta')
  })
  it('a mensagem crua NUNCA aparece no toast', () => {
    // Regressao 21/09: o toast mostrava "download falhou — Pesquisar retornou 400". Texto tecnico
    // no rosto do contador não diz se o problema é dele, da SEFAZ ou nosso.
    const frase = fraseTransicao({
      request_id: 'x', para: 'falhou', company_nome: 'ACME', result_count: null,
      result_message: 'Pesquisar retornou 400', error_title: null,
    })
    expect(frase).not.toContain('Pesquisar retornou 400')
    expect(frase).toBe('ACME: download falhou')
  })
  it('falhou sem motivo', () => {
    expect(
      fraseTransicao({ request_id: 'x', para: 'falhou', company_nome: 'ACME', result_count: null, result_message: null }),
    ).toBe('ACME: download falhou')
  })
  it('sem nome da empresa (contexto de tela por empresa)', () => {
    expect(
      fraseTransicao({ request_id: 'x', para: 'concluido', company_nome: null, result_count: 4, result_message: null }),
    ).toBe('4 notas baixadas')
  })
})

describe('textoDetalhesErro — texto copiável para o suporte', () => {
  const base = {
    request_id: '39ac1e3c-0000-4000-8000-000000000000',
    company_nome: 'SUPERMERCADO J LIDER LTDA',
    method: 'certificado' as const,
    date_start: '2026-09-01',
    date_end: '2026-09-21',
    executed_at: '2026-09-21T20:05:42Z',
    result_message: 'O servico de download nao esta rodando neste computador (http://127.0.0.1:50051).',
    error_code: 'DOWNLOADER_FORA_DO_AR',
    error_title: 'Busca interrompida no computador',
    error_hint: 'O programa que baixa as notas parou de responder neste computador.',
  }

  it('datas em formato BR — o mesmo texto do Desktop, não ISO cru', () => {
    const t = textoDetalhesErro(base)
    expect(t).toContain('Período: 01/09/2026 a 21/09/2026')
    expect(t).not.toContain('T00:00:00')   // o contador não lê ISO
  })

  it('período não escorrega de dia por fuso', () => {
    // `new Date('2026-09-01T00:00:00Z')` no Brasil (UTC-3) cai em 31/08. Período fiscal é data de
    // calendário, não instante: mostrar 31/08 faria o contador achar que pediu o mês errado.
    const t = textoDetalhesErro({ ...base, date_start: '2026-09-01T00:00:00.000Z' })
    expect(t).toContain('01/09/2026')
    expect(t).not.toContain('31/08/2026')
  })

  it('aceita data-só sem hora', () => {
    expect(textoDetalhesErro({ ...base, date_start: '2026-09-01', date_end: '2026-09-21' }))
      .toContain('Período: 01/09/2026 a 21/09/2026')
  })

  it('leva o técnico E o humanístico — o suporte precisa dos dois', () => {
    const t = textoDetalhesErro(base)
    expect(t).toContain('SUPERMERCADO J LIDER LTDA')
    expect(t).toContain('39ac1e3c-0000-4000-8000-000000000000')
    expect(t).toContain('DOWNLOADER_FORA_DO_AR')
    expect(t).toContain('Busca interrompida no computador')
    // a mensagem CRUA aparece aqui — e só aqui: é o motivo de "Detalhes do erro" existir
    expect(t).toContain('http://127.0.0.1:50051')
  })

  it('pedido antigo, sem classificação: ainda entrega a mensagem crua', () => {
    const t = textoDetalhesErro({
      ...base, error_code: null, error_title: null, error_hint: null,
    })
    expect(t).toContain('Falha não classificada')
    expect(t).toContain('http://127.0.0.1:50051')
  })

  it('sem detalhe técnico nenhum: diz isso em vez de deixar vazio', () => {
    const t = textoDetalhesErro({ ...base, result_message: null })
    expect(t).toContain('não registrou detalhe técnico')
  })
})

// DT-24.4 — cancelar em execução
describe('cancelando (DT-24.4)', () => {
  it('é ativo: o Desktop ainda vai parar e confirmar', () => {
    // Se virasse terminal aqui, a tela pararia de acompanhar justamente quando o contador mais
    // quer ver o desfecho -- e o "Cancelando…" ficaria eterno sem ninguém notar.
    expect(estaAtivo('cancelando')).toBe(true)
  })

  it('não é notícia de toast: quem cancelou já sabe', () => {
    expect(ehTerminalNotificavel('cancelando')).toBe(false)
  })

  it('a virada para cancelado também não vira toast', () => {
    // `cancelado` é ação humana, não notícia -- regra que já valia para o cancelamento de
    // pendente e continua valendo para o de em execução.
    expect(ehTerminalNotificavel('cancelado')).toBe(false)
  })
})
