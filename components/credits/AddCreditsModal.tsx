'use client'

import { useEffect, useState } from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { api } from '@/lib/api'
import { toast } from 'sonner'
import { enviar } from '@/lib/conversoes'

const PRESETS = [5, 50, 100, 250]

interface Props {
  onClose: () => void
  onSuccess: (newBalance: number) => void
  tenantId?: number | null
}

export function AddCreditsModal({ onClose, onSuccess, tenantId }: Props) {
  const [amount, setAmount] = useState<string>('')
  const [loading, setLoading] = useState(false)
  // O4.4d — adição de créditos bloqueada pelo master. Flag público (/system-config); o proxy também
  // barra o /payments/create de verdade. Aqui a UI troca os botões de pagar por "avise-me".
  const [creditsBlocked, setCreditsBlocked] = useState(false)
  const [wlLoading, setWlLoading] = useState(false)
  const [wlSent, setWlSent] = useState(false)

  useEffect(() => {
    api.get<{ credits?: { blocked?: boolean } }>('/system-config', { auth: false })
      .then(d => setCreditsBlocked(d.credits?.blocked === true))
      .catch(() => {})
  }, [])

  const entrarNaFila = async () => {
    setWlLoading(true)
    try {
      // Registra quem tentou (o backend pega tenant/usuário do token). O valor tentado é informativo.
      await api.post('/credits-waitlist', { tenant_id: tenantId, amount: parseFloat(amount) || null })
      setWlSent(true)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível entrar na fila.')
    } finally {
      setWlLoading(false)
    }
  }

  const handleCheckout = async (value: number) => {
    if (value < 5) {
      toast.error('Valor mínimo é R$ 5,00')
      return
    }
    setLoading(true)
    try {
      const res = await api.post<{ checkout_url: string }>('/payments/create', { amount: value, tenant_id: tenantId })
      // G8.2 — intenção de pagar. Enviado DEPOIS de a cobrança existir: clicar num botão que
      // falhou em seguida não é intenção de compra, é erro, e contaria abandono que não houve.
      enviar('begin_checkout', { value })
      window.open(res.checkout_url, '_blank')
      onClose()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Erro ao criar pagamento')
    } finally {
      setLoading(false)
    }
  }

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Adicionar créditos</DialogTitle>
        </DialogHeader>
        {creditsBlocked ? (
          <div className="space-y-4">
            {wlSent ? (
              <div className="rounded-lg border border-green-500/25 bg-green-500/5 px-4 py-6 text-center">
                <p className="text-sm font-medium text-green-600">Você está na fila.</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Assim que a adição de créditos reabrir, avisamos você.
                </p>
              </div>
            ) : (
              <>
                <p className="text-sm text-muted-foreground">
                  A adição de créditos está <strong>temporariamente indisponível</strong>. Deixe seu
                  interesse registrado que avisamos assim que reabrir.
                </p>
                <div className="space-y-2">
                  <Label>Valor que pretende adicionar (opcional)</Label>
                  <Input
                    type="number"
                    min="5"
                    step="0.01"
                    placeholder="Ex: 75.00"
                    value={amount}
                    onChange={e => setAmount(e.target.value)}
                  />
                </div>
                <Button onClick={entrarNaFila} disabled={wlLoading} className="w-full">
                  {wlLoading ? 'Enviando...' : 'Avise-me quando reabrir'}
                </Button>
              </>
            )}
          </div>
        ) : (
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Selecione um valor ou insira um valor personalizado:
          </p>
          <div className="grid grid-cols-4 gap-2">
            {PRESETS.map(p => (
              <Button
                key={p}
                variant="outline"
                onClick={() => handleCheckout(p)}
                disabled={loading}
                className="text-sm"
              >
                R$ {p}
              </Button>
            ))}
          </div>
          <div className="space-y-2">
            <Label>Valor personalizado (R$)</Label>
            <div className="flex gap-2">
              <Input
                type="number"
                min="5"
                step="0.01"
                placeholder="Ex: 75.00"
                value={amount}
                onChange={e => setAmount(e.target.value)}
              />
              <Button
                onClick={() => handleCheckout(parseFloat(amount))}
                disabled={loading || !amount}
              >
                Pagar
              </Button>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            Pagamento processado via MercadoPago. Os créditos serão adicionados automaticamente após confirmação.
          </p>
        </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
