'use client'

import { useCallback, useEffect, useState } from 'react'
import { api } from '@/lib/api'
import { toast } from 'sonner'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'

/**
 * O4.4c/d — gerência das filas de espera (só master).
 *
 * Lista quem está esperando cadastro (signup) e quem tentou adicionar créditos (credits), e deixa o
 * master **notificar** (dispara um e-mail pelo canal central `API-Email-Send`/Brevo e marca avisado)
 * ou **limpar** (marca avisado sem e-mail — para quando o master já avisou por fora). Marcar avisado
 * tira a pessoa da fila (some daqui), como o Paulo pediu.
 */
interface SignupRow {
  sw_id: string
  sw_name: string | null
  sw_email: string
  sw_phone: string | null
  sw_created_at: string
}
interface CreditsRow {
  cw_id: string
  cw_tenant_id: number | null
  cw_email: string | null
  cw_amount: number | null
  cw_created_at: string
}

const fmtData = (s: string) => {
  try {
    return new Date(s).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
  } catch {
    return s
  }
}

export function WaitlistManager() {
  const [signup, setSignup] = useState<SignupRow[]>([])
  const [credits, setCredits] = useState<CreditsRow[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState<string | null>(null) // id em ação

  const load = useCallback(() => {
    setLoading(true)
    api.get<{ signup?: SignupRow[]; credits?: CreditsRow[] }>('/waitlist-list')
      .then(r => {
        setSignup(r.signup ?? [])
        setCredits(r.credits ?? [])
      })
      .catch(() => toast.error('Erro ao carregar as filas de espera'))
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => { load() }, [load])

  const acao = async (kind: 'signup' | 'credits', id: string, action: 'notify' | 'clear') => {
    setBusy(id)
    try {
      await api.post('/waitlist-action', { kind, id, action })
      toast.success(action === 'notify' ? 'E-mail enviado e retirado da fila' : 'Retirado da fila')
      // some da lista sem recarregar tudo
      if (kind === 'signup') setSignup(s => s.filter(r => r.sw_id !== id))
      else setCredits(s => s.filter(r => r.cw_id !== id))
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Não foi possível concluir a ação')
    } finally {
      setBusy(null)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Filas de espera</CardTitle>
        <CardDescription>
          Pessoas aguardando enquanto o cadastro ou a adição de créditos estão bloqueados. &quot;Notificar&quot;
          manda um e-mail avisando que reabriu e tira da fila; &quot;Limpar&quot; só tira da fila (se você já
          avisou por fora).
          <Button variant="ghost" size="xs" className="ml-2" onClick={load} disabled={loading}>Atualizar</Button>
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {loading ? (
          <div className="flex items-center gap-2 text-[13px] text-[var(--text-secondary)]"><Spinner size={13} /> Carregando…</div>
        ) : (
          <>
            {/* Fila de cadastro */}
            <div>
              <h3 className="mb-2 text-[13px] font-semibold">Cadastro ({signup.length})</h3>
              {signup.length === 0 ? (
                <p className="text-[12.5px] text-[var(--text-tertiary)]">Ninguém na fila de cadastro.</p>
              ) : (
                <div className="space-y-2">
                  {signup.map(r => (
                    <div key={r.sw_id} className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] px-3 py-2">
                      <div className="min-w-0">
                        <div className="text-[13px] font-medium">{r.sw_name || '—'} · {r.sw_email}</div>
                        <div className="text-[11.5px] text-[var(--text-tertiary)]">
                          {r.sw_phone ? `${r.sw_phone} · ` : ''}{fmtData(r.sw_created_at)}
                        </div>
                      </div>
                      <div className="flex shrink-0 gap-2">
                        <Button size="xs" variant="outline" disabled={busy === r.sw_id} onClick={() => acao('signup', r.sw_id, 'notify')}>
                          {busy === r.sw_id && <Spinner size={11} />} Notificar
                        </Button>
                        <Button size="xs" variant="ghost" disabled={busy === r.sw_id} onClick={() => acao('signup', r.sw_id, 'clear')}>
                          Limpar
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Fila de créditos */}
            <div>
              <h3 className="mb-2 text-[13px] font-semibold">Créditos ({credits.length})</h3>
              {credits.length === 0 ? (
                <p className="text-[12.5px] text-[var(--text-tertiary)]">Ninguém na fila de créditos.</p>
              ) : (
                <div className="space-y-2">
                  {credits.map(r => (
                    <div key={r.cw_id} className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] px-3 py-2">
                      <div className="min-w-0">
                        <div className="text-[13px] font-medium">
                          {r.cw_email || `tenant ${r.cw_tenant_id ?? '—'}`}
                          {r.cw_amount ? ` · pretende R$ ${Number(r.cw_amount).toFixed(2)}` : ''}
                        </div>
                        <div className="text-[11.5px] text-[var(--text-tertiary)]">
                          tenant {r.cw_tenant_id ?? '—'} · {fmtData(r.cw_created_at)}
                        </div>
                      </div>
                      <div className="flex shrink-0 gap-2">
                        <Button size="xs" variant="outline" disabled={busy === r.cw_id} onClick={() => acao('credits', r.cw_id, 'notify')}>
                          {busy === r.cw_id && <Spinner size={11} />} Notificar
                        </Button>
                        <Button size="xs" variant="ghost" disabled={busy === r.cw_id} onClick={() => acao('credits', r.cw_id, 'clear')}>
                          Limpar
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  )
}
