import * as React from 'react'
import {
  useRealtimeInvalidation,
  type RealtimeKind,
} from '@/components/providers/RealtimeProvider'

/**
 * DT-12.6-web — mantém o conjunto de abas "com novidade" (pontinho) na tela da empresa.
 *
 * Recebe um mapa `kind → tab` (ex.: `downloads → 'baixar-notas'`, `files → 'arquivos'`) e a aba
 * atualmente ativa. Regras:
 *  - Evento chegou para uma aba que NÃO está ativa → marca com selo.
 *  - Evento chegou para a aba ATIVA → não marca (o conteúdo dela já está visível e sendo re-fetch).
 *  - Trocar para a aba → apaga o selo dela.
 *
 * O selo é volátil (some ao trocar de página / re-mount). Consciente: se o usuário sai da tela de
 * empresa e volta, é como abrir "pela 1ª vez"; o valor de sinalizar continua sendo "chegou coisa
 * enquanto eu estava em OUTRA aba desta empresa".
 */
export function useSelosNasAbas<TTab extends string>(
  mapa: Readonly<Record<RealtimeKind, TTab | null>>,
  activeTab: TTab,
): {
  temSelo: (tab: TTab) => boolean
  limparAba: (tab: TTab) => void
} {
  const [comSelo, setComSelo] = React.useState<Set<TTab>>(new Set())

  // Assina todos os kinds que interessam. Uma assinatura por kind — o hook é estável e cacheia.
  const kinds = React.useMemo(
    () => (Object.keys(mapa) as RealtimeKind[]).filter((k) => mapa[k] !== null),
    [mapa],
  )

  // Precisamos de referências estáveis para `useRealtimeInvalidation`: o hook aceita função
  // instável (ele mantém o handler numa ref), então só passar o callback já resolve.
  // Não dá para chamar `useRealtimeInvalidation` num loop dinâmico — o número de hooks tem que ser
  // fixo. Como sabemos os kinds ('companies'|'downloads'|'files'|'credits'|'support'|'audit'),
  // instanciamos cada um explicitamente e cada um decide se importa via `mapa[kind]`.
  const marcarSeNaoAtiva = React.useCallback(
    (kind: RealtimeKind) => {
      const alvo = mapa[kind]
      if (!alvo) return
      // Marca em batch — usar function-updater evita depender de `activeTab` na closure e virar
      // stale quando o usuário troca de aba antes do próximo tick do WS.
      if (alvo === activeTab) return
      setComSelo((prev) => {
        if (prev.has(alvo)) return prev
        const n = new Set(prev)
        n.add(alvo)
        return n
      })
    },
    [mapa, activeTab],
  )

  useRealtimeInvalidation('companies', () => marcarSeNaoAtiva('companies'))
  useRealtimeInvalidation('downloads', () => marcarSeNaoAtiva('downloads'))
  useRealtimeInvalidation('files', () => marcarSeNaoAtiva('files'))
  useRealtimeInvalidation('credits', () => marcarSeNaoAtiva('credits'))
  useRealtimeInvalidation('support', () => marcarSeNaoAtiva('support'))
  useRealtimeInvalidation('audit', () => marcarSeNaoAtiva('audit'))

  // Trocou para uma aba com selo → tira o selo. Não faço isso via `onValueChange` para não obrigar
  // o consumidor a lembrar (esquecimento silencioso viraria pontinho eterno).
  React.useEffect(() => {
    setComSelo((prev) => {
      if (!prev.has(activeTab)) return prev
      const n = new Set(prev)
      n.delete(activeTab)
      return n
    })
  }, [activeTab])

  const temSelo = React.useCallback((tab: TTab) => comSelo.has(tab), [comSelo])
  const limparAba = React.useCallback(
    (tab: TTab) =>
      setComSelo((prev) => {
        if (!prev.has(tab)) return prev
        const n = new Set(prev)
        n.delete(tab)
        return n
      }),
    [],
  )

  // Consumido apenas para evitar warning de "kinds unused" durante o dev.
  void kinds

  return { temSelo, limparAba }
}
