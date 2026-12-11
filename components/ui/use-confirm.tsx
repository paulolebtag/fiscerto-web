"use client"

import * as React from "react"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"

export type ConfirmOptions = {
  title: string
  description?: React.ReactNode
  confirmText?: string
  cancelText?: string
  /** "destructive" pinta o botão de confirmar em vermelho (deletes irreversíveis). */
  variant?: "default" | "destructive"
}

/**
 * Confirmação estilizada (DS / AlertDialog) — substitui o `window.confirm()` nativo.
 *
 *   const { confirm, confirmDialog } = useConfirm()
 *   const ok = await confirm({ title: "Arquivar?", description: "..." })
 *   if (!ok) return
 *   // ...ação
 *
 * Renderize `{confirmDialog}` uma vez dentro do JSX do componente.
 */
export function useConfirm() {
  const [state, setState] = React.useState<ConfirmOptions & { open: boolean }>({
    open: false,
    title: "",
  })
  const resolver = React.useRef<((value: boolean) => void) | null>(null)

  const confirm = React.useCallback((opts: ConfirmOptions) => {
    setState({ ...opts, open: true })
    return new Promise<boolean>((resolve) => {
      resolver.current = resolve
    })
  }, [])

  const settle = React.useCallback((result: boolean) => {
    resolver.current?.(result)
    resolver.current = null
    setState((s) => ({ ...s, open: false }))
  }, [])

  const confirmDialog = (
    <AlertDialog open={state.open} onOpenChange={(open) => { if (!open) settle(false) }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{state.title}</AlertDialogTitle>
          {state.description != null && (
            <AlertDialogDescription>{state.description}</AlertDialogDescription>
          )}
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={() => settle(false)}>
            {state.cancelText ?? "Cancelar"}
          </AlertDialogCancel>
          <AlertDialogAction
            variant={state.variant === "destructive" ? "destructive" : "default"}
            onClick={() => settle(true)}
          >
            {state.confirmText ?? "Confirmar"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )

  return { confirm, confirmDialog }
}
