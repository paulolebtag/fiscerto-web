// Bus mínimo para abrir a busca global (Ctrl/⌘+K) a partir de um botão visível na topbar.
// Mesmo padrão de módulo-bus usado em credits-bus.ts: sem estado React, só notificação.
// U7.2 — a paleta já existia, mas só abria por atalho; o botão dá descoberta visual.

type Listener = () => void;

const listeners = new Set<Listener>();

export const commandPaletteBus = {
  /** Pede para a paleta abrir. */
  open() {
    listeners.forEach((l) => l());
  },
  /** Inscreve um ouvinte de "abrir"; retorna o unsubscribe. */
  subscribe(l: Listener): () => void {
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  },
};
