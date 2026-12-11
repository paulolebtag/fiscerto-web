// U7.8(a) — bus SAME-TAB para o saldo de créditos.
// Quem debita/credita na própria aba (ex.: cobrança de auditoria, compra confirmada) chama
// `creditsBus.emit()`; o CreditsBadge (e quem mais quiser) escuta via `subscribe` e re-busca o saldo,
// sem reload. É só front — sem backend, sem contrato.
//
// O caso cross-aba / cross-usuário (master lançando crédito em OUTRA máquina) NÃO é coberto aqui:
// esse depende de push pelo canal WS (U7.8b), junto do `kind` novo do U7.7.

type Listener = () => void

const listeners = new Set<Listener>()

export const creditsBus = {
  /** Avisa que o saldo pode ter mudado nesta aba. */
  emit(): void {
    for (const l of Array.from(listeners)) {
      try {
        l()
      } catch {
        /* um listener quebrado não pode derrubar os outros */
      }
    }
  },
  /** Inscreve um listener; devolve a função de cancelamento. */
  subscribe(l: Listener): () => void {
    listeners.add(l)
    return () => {
      listeners.delete(l)
    }
  },
}
