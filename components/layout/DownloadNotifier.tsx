'use client'

import { useCallback, useEffect, useState } from 'react'
import { api } from '@/lib/api'
import { useTenant } from '@/contexts/TenantContext'
import { useRealtimeInvalidation } from '@/components/providers/RealtimeProvider'
import { useAvisoDownload } from '@/lib/useAvisoDownload'
import type { NfDownloadRequest } from '@/lib/types'

/**
 * DT-12.5-web — aviso GLOBAL de download concluído/falhou (toast).
 *
 * Fica montado no layout do app (sempre presente enquanto logado). Isso é o ponto: o cenário
 * real é o usuário estar em OUTRA tela quando o download termina. A 1ª versão pôs o toast DENTRO
 * do `DownloadNotesTab`, mas o Radix Tabs desmonta a aba inativa — com o usuário na aba
 * "Cadastro", o hook do toast nem existia e nada disparava (só o selo, que vive na página). Aqui,
 * como o Desktop v1.0.30, o aviso vale para o tenant inteiro, não só a empresa aberta.
 *
 * Não renderiza nada visual: escuta o realtime `downloads`, re-busca a lista do tenant e delega
 * ao `useAvisoDownload` (que compara a virada ativo→concluido/falhou e ignora a 1ª lista).
 */
export function DownloadNotifier() {
  const { selectedTenant } = useTenant()
  const tenantId = selectedTenant?.tenant_id ?? null
  // `null` = ainda não carregou. NUNCA começar com `[]`: lista vazia viraria baseline e a 1ª lista
  // real (todo o histórico já concluído) seria lida como "300 downloads acabaram agora" — foi
  // exatamente o incidente de 21/09 (F5 disparava ~300 toasts). Ver useAvisoDownload.
  const [rows, setRows] = useState<NfDownloadRequest[] | null>(null)

  const load = useCallback(() => {
    if (!tenantId) return
    api
      .get<{ requests: NfDownloadRequest[] }>(`/nf-downloads-list?tenant_id=${tenantId}`)
      .then((r) => setRows(r.requests ?? []))
      .catch(() => {
        /* silencioso: um erro de rede na sondagem de fundo não pode virar toast de erro */
      })
  }, [tenantId])

  const { resetar } = useAvisoDownload(rows)

  // Baseline por tenant: a 1ª lista do servidor só ensina o estado; trocar de conta volta para
  // "não carregado" (senão avisaria os terminais que já existiam na outra conta).
  useEffect(() => {
    setRows(null)
    resetar()
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantId])

  // Evento de download (web ou Desktop) → re-busca → o useAvisoDownload compara e avisa a virada.
  useRealtimeInvalidation('downloads', load)

  return null
}
