'use client'

import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import Link from 'next/link'
import Image from 'next/image'
import { useAuth } from '@/contexts/AuthContext'
import { useTenant } from '@/contexts/TenantContext'
import { api } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icon'
import { formatBRL } from '@/lib/masks'

/**
 * E9 F4 — porteiro de tela cheia do TRIAL EXPIRADO.
 *
 * A decisão do estado é do backend (public.account_state via /account/status). Quando a conta está
 * 'expirado', o usuário comum vê a tela marketeira em vez do app, até assinar. Rotas de escape
 * ficam liberadas para ele conseguir resolver: assinar (/settings/plano), estorno (/payments/*) e
 * trocar de workspace (/select-tenant); o logout está na própria tela. O MASTER nunca é travado.
 * Fail-open: se o status falhar, não bloqueia.
 */
const ALLOW = ['/settings/plano', '/payments', '/select-tenant']

type AccountStatus = {
  state: 'trial' | 'ativo' | 'expirado' | 'bloqueado'
  monthly_fee: number
  credits: number
  consultant_url: string | null
  consultant_message: string | null
}

export function TrialGate({ children }: { children: React.ReactNode }) {
  const { user, logout } = useAuth()
  const { selectedTenant } = useTenant()
  const pathname = usePathname()
  const [acc, setAcc] = useState<AccountStatus | null>(null)

  useEffect(() => {
    if (!selectedTenant) {
      setAcc(null)
      return
    }
    api
      .get<AccountStatus>(`/account/status?tenant_id=${selectedTenant.tenant_id}`)
      .then(setAcc)
      .catch(() => setAcc(null))
  }, [selectedTenant])

  const isMaster = !!user?.user_is_master_admin
  const expirado = acc?.state === 'expirado'
  const allowed = ALLOW.some((p) => pathname?.startsWith(p))

  if (!expirado || isMaster || allowed) return <>{children}</>

  const fee = formatBRL(acc!.monthly_fee)
  const temCredito = (acc!.credits ?? 0) > 0
  const consultUrl = acc!.consultant_url || 'https://wa.me/5562993815020'
  const consultMsg =
    acc!.consultant_message ||
    'Fale com um consultor e agende uma apresentação para liberar seu acesso.'

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-[var(--bg-canvas)] px-6 py-10 text-center">
      <div className="flex flex-col items-center gap-5 md:flex-row md:items-center md:gap-8 md:text-left">
        <Image
          src="/paulo-lebtag.jpg"
          alt="Paulo Lebtag — Fiscerto"
          width={160}
          height={160}
          className="h-36 w-36 shrink-0 rounded-full object-cover shadow-[var(--shadow-md)] md:h-40 md:w-40"
          priority
        />
        <div className="max-w-lg">
          <h1 className="text-2xl font-semibold text-foreground">
            Seu período de teste terminou
          </h1>
          <p className="mt-2 text-[14px] leading-relaxed text-[var(--text-secondary)]">
            {consultMsg}
          </p>
          <p className="mt-3 text-[14px] text-foreground">
            Assine a mensalidade de <strong>{fee}/mês</strong> para voltar a usar o Fiscerto —
            cadastro de empresas, auditoria e download de notas.
          </p>

          <div className="mt-5 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:justify-start">
            <Button asChild size="lg">
              <Link href="/settings/plano">
                <Icon name="creditCard" size={15} /> Assinar mensalidade
              </Link>
            </Button>
            <Button asChild variant="outline" size="lg">
              <a href={consultUrl} target="_blank" rel="noopener noreferrer">
                <Icon name="smartphone" size={15} /> Falar com o consultor
              </a>
            </Button>
          </div>
        </div>
      </div>

      {/* Créditos não usados: caminho de estorno (até 7 dias do depósito, se não consumido) */}
      {temCredito && (
        <div className="w-full max-w-md rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-4 text-left">
          <p className="text-[13px] font-medium text-foreground">
            Você tem {formatBRL(acc!.credits)} em créditos não usados.
          </p>
          <p className="mt-1 text-[12.5px] leading-relaxed text-[var(--text-secondary)]">
            Se preferir não continuar, pode pedir o estorno dos créditos não consumidos em até
            7 dias do depósito.
          </p>
          <Button asChild variant="outline" size="sm" className="mt-3">
            <Link href="/payments/estornos">
              <Icon name="arrowLeft" size={13} /> Pedir estorno
            </Link>
          </Button>
        </div>
      )}

      <button
        type="button"
        onClick={logout}
        className="text-[12.5px] text-[var(--text-tertiary)] underline underline-offset-2 hover:text-foreground"
      >
        Sair da conta
      </button>
    </div>
  )
}
