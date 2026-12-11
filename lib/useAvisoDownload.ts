import * as React from 'react'
import { toast } from 'sonner'
import type { NfDownloadRequest } from './types'
import { detectarTransicoesTerminais, fraseTransicao } from './download-status'

/**
 * DT-12.5-web — dispara toast a cada VIRADA ativo → terminal (concluido/falhou), respeitando as
 * regras testadas em `download-status.test.ts`. Idempotente por (request_id, status), memória
 * viva enquanto o componente está montado.
 *
 * ⚠️ `rows` precisa ser `null` enquanto a lista NÃO foi carregada — nunca `[]`.
 *
 * Incidente 21/09 (300 toasts num F5): o consumidor começava com `[]`, então o efeito rodava uma
 * vez com a lista VAZIA e gravava `[]` como baseline; quando a lista real chegava (com todo o
 * histórico já concluído), a comparação `[] → 300 terminais` via TODOS como "novos" e disparava
 * 300 toasts. Lista vazia é um estado legítimo, mas NÃO serve de baseline: o baseline tem que ser
 * a 1ª resposta REAL do servidor. Por isso o `null` — ele é o único marcador de "ainda não sei o
 * estado", e enquanto ele estiver lá nada é comparado nem avisado.
 */
export function useAvisoDownload(rows: readonly NfDownloadRequest[] | null) {
  // `null` = ainda não vimos nenhuma lista do servidor ⇒ a 1ª que chegar só ensina o estado.
  const prevRef = React.useRef<readonly NfDownloadRequest[] | null>(null)
  // Guarda `${request_id}:${status}` para não reavisar a MESMA virada se o backend voltar a
  // publicar (aconteceu no Desktop: notify + refetch pode trazer a mesma lista duas vezes seguidas).
  const jaAvisadosRef = React.useRef<Set<string>>(new Set())

  React.useEffect(() => {
    // Ainda não carregou: não compara, não aprende, não avisa.
    if (rows == null) return

    const transicoes = detectarTransicoesTerminais(prevRef.current, rows)
    for (const t of transicoes) {
      const chave = `${t.request_id}:${t.para}`
      if (jaAvisadosRef.current.has(chave)) continue
      jaAvisadosRef.current.add(chave)
      const frase = fraseTransicao(t)
      if (t.para === 'concluido') toast.success(frase)
      else toast.error(frase)
    }
    prevRef.current = rows
  }, [rows])

  // Reset quando o "escopo" da lista muda (ex.: outro tenant). Volta ao estado "não sei nada":
  // a próxima lista do servidor vira baseline de novo, sem avisar o histórico dela.
  const resetar = React.useCallback(() => {
    prevRef.current = null
    jaAvisadosRef.current = new Set()
  }, [])

  return { resetar }
}
