'use client'

/**
 * G8.1 — fecha a atribuição da indicação depois que a conta existe.
 *
 * Por que existe um componente só para isto: o código chega na URL da LANDING, mas só pode ser
 * atribuído quando já há tenant — e entre uma coisa e outra a pessoa passa por cadastro,
 * verificação de e-mail e login. Este componente é o ponto onde as duas pontas se encontram.
 *
 * É invisível de propósito. Não mostra sucesso ("Indicação registrada!" no meio do dashboard é
 * ruído para quem não fez nada) nem erro — se a atribuição falhar, o pior que acontece é o
 * indicador não ganhar crédito, e interromper o primeiro acesso de alguém por causa disso seria
 * uma troca péssima.
 */

import { useEffect, useRef } from 'react'
import { api } from '@/lib/api'
import { useTenant } from '@/contexts/TenantContext'
import { deveDesistir, lerGuardado, limpar } from '@/lib/referral'

interface RespostaAttach {
  ok: boolean
  motivo: string | null
  mensagem: string
}

export function ReferralAttach() {
  const { selectedTenant } = useTenant()
  // Uma tentativa por tenant, por sessão. Sem isto, cada re-render do contexto (troca de aba,
  // refresh do usuário) dispararia a chamada de novo.
  const tentados = useRef<Set<number>>(new Set())

  useEffect(() => {
    if (!selectedTenant) return
    const tid = selectedTenant.tenant_id
    if (tentados.current.has(tid)) return

    const codigo = lerGuardado(window.localStorage)
    if (!codigo) return

    tentados.current.add(tid)
    api
      .post<RespostaAttach>('/referral/attach', { code: codigo, tenant_id: tid })
      .then((r) => {
        // Some do armazenamento quando deu certo OU quando insistir não vai mudar nada.
        // `programa_desligado` e falha de rede ficam guardados: podem funcionar amanhã.
        if (r?.ok || deveDesistir(r?.motivo)) limpar(window.localStorage)
      })
      .catch(() => {
        // Rede caiu: mantém o código guardado e tenta no próximo acesso.
      })
  }, [selectedTenant])

  return null
}
