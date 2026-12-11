/**
 * Leitura das mensagens do canal realtime do navegador (Feat-26).
 *
 * Vivia dentro do `RealtimeProvider` e por isso nunca teve teste. Está aqui fora porque um canal
 * WS aberto recebe lixo — proxy, extensão de navegador, keep-alive de infraestrutura — e lixo não
 * pode virar re-busca nem quebrar a topbar. Regra: o que não for reconhecido é descartado em
 * silêncio.
 *
 * Contrato (a Api monta em BrowserHub.BuildDataChangedJson, tudo minúsculo):
 *   { type: 'data-changed', kind, company_id? }
 *
 * Especificação: tests/gherkin/U7.8b-creditos-realtime.feature
 */

/** `credits` (U7.8b), `support` (P6.1f) e `audit` (U7.7) são só do navegador: o Desktop não tem barrinha de saldo, então o evento
 *  não passa pelo enum protobuf `DataKind` — e por isso não mexe no contrato §7. */
export const REALTIME_KINDS = ['companies', 'downloads', 'files', 'credits', 'support', 'audit'] as const

export type RealtimeKind = (typeof REALTIME_KINDS)[number]

export interface RealtimeEvent {
  kind: RealtimeKind
  company_id?: string | null
}

function isKind(v: unknown): v is RealtimeKind {
  return typeof v === 'string' && (REALTIME_KINDS as readonly string[]).includes(v)
}

export function parseEvent(data: unknown): RealtimeEvent | null {
  if (typeof data !== 'string') return null

  let msg: unknown
  try {
    msg = JSON.parse(data)
  } catch {
    return null
  }

  // `typeof null === 'object'` — sem o primeiro teste, `null` passaria e estouraria abaixo.
  if (!msg || typeof msg !== 'object') return null

  const m = msg as Record<string, unknown>
  if (m.type !== 'data-changed') return null
  if (!isKind(m.kind)) return null

  return {
    kind: m.kind,
    company_id: typeof m.company_id === 'string' ? m.company_id : null,
  }
}
