'use client'

/**
 * P6.1f — pendências que merecem um alerta na navegação.
 *
 * Hoje só o suporte: chamados esperando por você. O número é calculado no BACKEND (o
 * `support/list` já devolve `fila_aberta`) e aqui só somamos com os meus chamados que voltaram
 * marcados como "aguardando você".
 *
 * Atualiza por EVENTO, não por polling: o flow avisa o outro lado pelo canal WS (`kind=support`)
 * assim que um chamado é aberto ou respondido. O polling é o que o Fiscal Rural fazia; aqui já
 * temos o canal, então o alerta acende na hora.
 *
 * Fica em um contexto próprio (e não dentro da Sidebar) porque a mesma contagem vai servir para
 * o sino de notificações e para o título da aba depois.
 */

import * as React from 'react'
import { api } from '@/lib/api'
import { useTenant } from '@/contexts/TenantContext'
import { useRealtimeInvalidation } from '@/components/providers/RealtimeProvider'

interface Pendencias {
  /** chamados que estão esperando uma ação SUA (na sua fila ou aguardando sua resposta) */
  suporte: number
  /** U7.6b — estornos esperando decisão. Só o master decide, então só ele recebe > 0. */
  estornos: number
  /** U7.6b — avisos que ESTA pessoa ainda não leu (leitura é por usuário, não por tenant). */
  avisos: number
}

const VAZIO: Pendencias = { suporte: 0, estornos: 0, avisos: 0 }

/**
 * Além dos números, o contexto expõe duas ações usadas pela tela de Avisos (E14):
 * - `recarregarAvisos`: re-busca a contagem no backend (fonte da verdade) após marcar como lido.
 * - `zerarAvisos`: zera o badge na hora (otimista), antes da confirmação do servidor.
 */
interface PendenciasCtx extends Pendencias {
  recarregarAvisos: () => void
  zerarAvisos: () => void
}

const PendenciasContext = React.createContext<PendenciasCtx>({
  ...VAZIO,
  recarregarAvisos: () => {},
  zerarAvisos: () => {},
})

interface TicketResumo {
  lado: 'meu' | 'fila'
  ticket_status: string
}

export function PendenciasProvider({ children }: { children: React.ReactNode }) {
  const { selectedTenant } = useTenant()
  const [suporte, setSuporte] = React.useState(0)
  const [outros, setOutros] = React.useState({ estornos: 0, avisos: 0 })

  const recarregar = React.useCallback(() => {
    if (!selectedTenant) {
      setSuporte(0)
      return
    }
    api
      .post<{ tickets: TicketResumo[] }>('/support/list', {
        tenant_id: selectedTenant.tenant_id,
      })
      .then((r) => {
        const t = r.tickets ?? []
        // "esperando por mim" tem dois sentidos, e os dois contam:
        //   - chamado que EU abri e o suporte respondeu  -> 'waiting_user'
        //   - chamado que caiu na MINHA fila e ainda está aberto
        const meus = t.filter((x) => x.lado === 'meu' && x.ticket_status === 'waiting_user')
        const fila = t.filter((x) => x.lado === 'fila' && x.ticket_status !== 'closed')
        setSuporte(meus.length + fila.length)
      })
      .catch(() => {
        // silencioso de propósito: um badge que falha não pode virar toast de erro em toda
        // navegação. Se a contagem não vier, o usuário simplesmente não vê o número.
      })
  }, [selectedTenant])

  /**
   * U7.6b — os outros contadores vêm de UMA consulta (`nav/badges`), e a conta é feita no banco.
   * Contar no front exigiria baixar a lista inteira só para descobrir um número.
   *
   * ⚠️ O suporte continua no caminho antigo, de propósito: ele funciona e está provado, e trocar
   * o caminho de um recurso no ar só para ganhar consistência é risco sem retorno. Quando alguém
   * for mexer no suporte, a contagem dele deve migrar para cá.
   */
  const recarregarBadges = React.useCallback(() => {
    if (!selectedTenant) {
      setOutros({ estornos: 0, avisos: 0 })
      return
    }
    api
      .post<{ estornos_esperando: number; avisos_nao_lidos: number }>('/nav/badges', {
        tenant_id: selectedTenant.tenant_id,
      })
      .then((r) =>
        setOutros({
          estornos: Number(r.estornos_esperando) || 0,
          avisos: Number(r.avisos_nao_lidos) || 0,
        }),
      )
      // silencioso pelo mesmo motivo do suporte: badge que falha não pode virar toast em
      // toda navegação.
      .catch(() => {})
  }, [selectedTenant])

  React.useEffect(recarregar, [recarregar])
  React.useEffect(recarregarBadges, [recarregarBadges])

  // acende sozinho quando o outro lado abre ou responde um chamado
  useRealtimeInvalidation('support', recarregar)
  // Um estorno pedido/decidido move crédito, e o `kind=credits` já viaja por isso — então o
  // badge acende sem canal novo.
  useRealtimeInvalidation('credits', recarregarBadges)

  // E14: zera o badge de avisos na hora (otimista); o backend confirma via recarregarBadges.
  const zerarAvisos = React.useCallback(() => {
    setOutros((o) => ({ ...o, avisos: 0 }))
  }, [])

  const valor = React.useMemo(
    () => ({
      suporte,
      estornos: outros.estornos,
      avisos: outros.avisos,
      recarregarAvisos: recarregarBadges,
      zerarAvisos,
    }),
    [suporte, outros, recarregarBadges, zerarAvisos],
  )
  return <PendenciasContext.Provider value={valor}>{children}</PendenciasContext.Provider>
}

export function usePendencias(): PendenciasCtx {
  return React.useContext(PendenciasContext)
}
