import type { ReactNode } from 'react'

/**
 * L3.6 — os documentos legais ficam FORA da área logada, de propósito.
 *
 * A tela de cadastro linka para eles antes de existir sessão, e a LGPD espera que a política de
 * privacidade seja acessível a quem ainda não é cliente. Se dependessem de login, a pessoa teria
 * de aceitar termos que não consegue ler.
 */
export default function LegalLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-[var(--bg-canvas)] px-4 py-10">
      <article className="mx-auto w-full max-w-[760px] rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-6 py-8 md:px-10 md:py-12">
        {children}
      </article>
    </div>
  )
}
