'use client'

import { useEffect, useState, useCallback } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import { api } from '@/lib/api'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'

/**
 * O4.4b — porteiro do MODO MANUTENÇÃO (503 do sistema inteiro).
 *
 * A fonte da verdade é o backend: o setting `system_maintenance_mode` (system_settings) sai público no
 * `/system-config`, e o proxy `/api/n8n` devolve **503** em todas as rotas de dados quando está ligado.
 * Aqui é só a apresentação: quando ligado, TODOS veem a tela de manutenção em vez do app. O master (que
 * ligou pela tela Sistema) ganha um botão para **desligar** — porque com a manutenção no ar ele não
 * consegue mais navegar até `settings/sistema` (a rota `master-settings` é a única que passa livre).
 */
export function MaintenanceGate({ children }: { children: React.ReactNode }) {
  const { user } = useAuth()
  // Bypass da manutenção = ser MASTER ADMIN (independe do tenant selecionado; na /select-tenant o
  // tenant ainda é nulo). O proxy também barra por `user_is_master_admin`, então os dois batem.
  const isMaster = !!user?.user_is_master_admin

  const [maint, setMaint] = useState<{ ativo: boolean; mensagem: string }>({ ativo: false, mensagem: '' })
  const [desligando, setDesligando] = useState(false)

  const checar = useCallback(() => {
    api
      .get<{ maintenance?: { ativo: boolean; mensagem: string } }>('/system-config', { auth: false })
      .then((r) => setMaint(r.maintenance ?? { ativo: false, mensagem: '' }))
      .catch(() => {
        /* falha na checagem não bloqueia o app (fail-open, igual ao proxy) */
      })
  }, [])

  useEffect(() => {
    checar()
    const t = setInterval(checar, 30000) // re-checa a cada 30s (pega o ligar/desligar sem F5)
    return () => clearInterval(t)
  }, [checar])

  if (!maint.ativo) return <>{children}</>

  const desligar = async () => {
    setDesligando(true)
    try {
      await api.post('/master-settings', { key: 'system_maintenance_mode', value: 'false' })
      toast.success('Manutenção desligada')
      setMaint({ ativo: false, mensagem: '' })
    } catch {
      toast.error('Erro ao desligar a manutenção')
      setDesligando(false)
    }
  }

  // O master usa o sistema NORMALMENTE durante a manutenção — só ganha um banner no topo com o botão de
  // desligar. Apenas o usuário comum vê a tela de bloqueio.
  if (isMaster) {
    return (
      <>
        <div className="flex flex-wrap items-center justify-center gap-3 border-b border-[var(--warning-300)] bg-[var(--warning-100)] px-4 py-2 text-center text-[13px] text-[var(--warning-700)]">
          <span>🛠️ Modo manutenção ATIVO — só você (master) vê o sistema; os demais veem a tela de manutenção.</span>
          <Button size="sm" variant="outline" disabled={desligando} onClick={desligar}>
            {desligando && <Spinner size={12} />} Desligar
          </Button>
        </div>
        {children}
      </>
    )
  }

  // Usuário comum → tela de bloqueio.
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-[var(--bg-canvas)] px-6 text-center">
      <div className="text-5xl" aria-hidden>🛠️</div>
      <h1 className="text-xl font-semibold">Sistema em manutenção</h1>
      <p className="max-w-md text-[14px] opacity-70">
        {maint.mensagem || 'Estamos fazendo uma manutenção rápida. Volte em instantes.'}
      </p>
    </div>
  )
}
