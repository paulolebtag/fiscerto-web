'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'

const SECONDS = 3

/**
 * Nome da empresa clicável. Ao clicar abre um modal com contador de 3s:
 * - não interagir → ao zerar, vai para a página da empresa;
 * - "Ir agora" → vai na hora;
 * - "Cancelar" ou fechar (clicar fora / Esc) → NÃO vai.
 */
export function CompanyLink({ companyId, name }: { companyId: string | null; name: string | null }) {
  const router = useRouter()
  const [open, setOpen] = React.useState(false)
  const [count, setCount] = React.useState(SECONDS)

  const go = React.useCallback(() => {
    if (!companyId) return
    setOpen(false)
    router.push(`/companies/${companyId}`)
  }, [companyId, router])

  // contagem regressiva enquanto o modal está aberto
  React.useEffect(() => {
    if (!open) return
    setCount(SECONDS)
    const t = setInterval(() => setCount((c) => (c <= 1 ? 0 : c - 1)), 1000)
    return () => clearInterval(t)
  }, [open])

  // ao zerar (e ainda aberto) → navega
  React.useEffect(() => {
    if (open && count === 0) go()
  }, [open, count, go])

  if (!companyId || !name) {
    return <span className="text-[var(--text-tertiary)]">—</span>
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="text-left font-medium text-[var(--text-link)] underline-offset-2 hover:underline"
      >
        {name}
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Deseja ir para a página da empresa?</DialogTitle>
            <DialogDescription>
              Indo para <span className="font-medium text-foreground">{name}</span> em{' '}
              <span className="hf-tabular font-semibold text-foreground">{count}s</span>…
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={go}>Ir agora</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
