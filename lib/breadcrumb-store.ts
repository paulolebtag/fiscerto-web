// U7.6 — override de rótulo de breadcrumb por segmento (ex.: um UUID na URL vira o NOME da entidade).
// A página que carregou a entidade registra `set(segment, label)`; o AppTopbar lê o override no lugar
// do UUID truncado. Store leve (padrão do credits-bus), sem provider/context. Só front.

import { useEffect } from 'react'

const labels = new Map<string, string>()

/**
 * U7.5 — detalhes para o tooltip da aba (`{rótulo, valor}`), por segmento.
 *
 * Fica aqui, junto do rótulo, de propósito: é a MESMA página que já sabe o nome da entidade que
 * também sabe o CNPJ, a NF e a contagem. Buscar de novo só para o tooltip seria uma requisição
 * por aba pairada, para mostrar dado que já estava carregado.
 */
export interface LinhaDetalhe {
  rotulo: string
  valor: string
}
const detalhes = new Map<string, LinhaDetalhe[]>()
const listeners = new Set<() => void>()
let version = 0

function emit(): void {
  version++
  for (const l of Array.from(listeners)) l()
}

export const breadcrumbStore = {
  set(segment: string, label: string): void {
    if (!segment || !label) return
    if (labels.get(segment) !== label) {
      labels.set(segment, label)
      emit()
    }
  },
  get(segment: string): string | undefined {
    return labels.get(segment)
  },
  setDetalhes(segment: string, linhas: LinhaDetalhe[]): void {
    if (!segment || !linhas?.length) return
    // Comparo por conteúdo: um array novo a cada render da página dispararia `emit()` em loop.
    const atual = detalhes.get(segment)
    if (atual && JSON.stringify(atual) === JSON.stringify(linhas)) return
    detalhes.set(segment, linhas)
    emit()
  },
  getDetalhes(segment: string): LinhaDetalhe[] | undefined {
    return detalhes.get(segment)
  },
  subscribe(l: () => void): () => void {
    listeners.add(l)
    return () => {
      listeners.delete(l)
    }
  },
  // token de snapshot p/ useSyncExternalStore (muda a cada registro).
  getVersion(): number {
    return version
  },
}

/**
 * Registra o rótulo de um segmento de breadcrumb (ex.: UUID → nome da empresa/nota).
 * Chame no topo do componente da página (antes de qualquer early-return).
 */
export function useBreadcrumbLabel(segment?: string | null, label?: string | null): void {
  useEffect(() => {
    if (!segment || !label) return
    breadcrumbStore.set(segment, label)
  }, [segment, label])
}

/**
 * Registra os detalhes que o tooltip da aba mostra (U7.5).
 *
 * Passe `null` nos valores que ainda não carregaram — linhas vazias são descartadas, então o
 * tooltip nunca mostra "CNPJ: —" enquanto a página busca.
 */
export function useTabDetails(
  segment?: string | null,
  linhas?: (LinhaDetalhe | null | undefined)[] | null,
): void {
  const limpas = (linhas ?? []).filter(
    (l): l is LinhaDetalhe => !!l && !!l.rotulo && !!String(l.valor ?? '').trim(),
  )
  const chave = JSON.stringify(limpas)
  useEffect(() => {
    if (!segment || limpas.length === 0) return
    breadcrumbStore.setDetalhes(segment, limpas)
    // `chave` (string) na dependência: o array é recriado a cada render e reexecutaria sempre.
  }, [segment, chave]) // eslint-disable-line react-hooks/exhaustive-deps
}
