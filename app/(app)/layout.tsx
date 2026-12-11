'use client'

import { useEffect } from 'react'
import { useRouter, usePathname } from 'next/navigation'
import { useAuth } from '@/contexts/AuthContext'
import { useTenant } from '@/contexts/TenantContext'
import { precisaConfigurar } from '@/lib/tenant-resolution'
import { Sidebar } from '@/components/layout/Sidebar'
import { AppTopbar } from '@/components/layout/AppTopbar'
import { EmailBanner } from '@/components/layout/EmailBanner'
import { WorkTabs } from '@/components/layout/WorkTabs'
import { ReferralAttach } from '@/components/layout/ReferralAttach'
import { DownloadNotifier } from '@/components/layout/DownloadNotifier'
import { ParentCreditAlert } from '@/components/layout/ParentCreditAlert'
import { DelinquencyBanner } from '@/components/layout/DelinquencyBanner'
import { TrialBanner } from '@/components/layout/TrialBanner'
import { TrialGate } from '@/components/layout/TrialGate'
import { OnboardingGate } from '@/components/onboarding/OnboardingGate'
import { MaintenanceGate } from '@/components/layout/MaintenanceGate'
import { Spinner } from '@/components/ui/spinner'

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, tenants, loading } = useAuth()
  const { selectedTenant, tenantResolved, selectedParent, parentResolved, isSubTenant } = useTenant()
  const router = useRouter()
  const pathname = usePathname()

  useEffect(() => {
    if (loading) return
    if (!user) {
      router.push('/login')
      return
    }
    if (!tenantResolved) return
    if (tenants.length === 0 && pathname !== '/onboarding') {
      router.push('/onboarding')
      return
    }
    if (!selectedTenant && tenants.length > 1 && pathname !== '/select-tenant') {
      router.push('/select-tenant')
      return
    }
    // P6.4 — workspace ainda no rascunho do cadastro (slug `workspace-…`) volta para a
    // configuração. Esta checagem existia SÓ no retorno do login do Google: quem entrasse por
    // qualquer outro caminho — recarregar a página com a sessão válida, por exemplo — chegava ao
    // painel com o workspace inacabado e nunca mais era levado ao `/setup`.
    if (precisaConfigurar(selectedTenant) && pathname !== '/setup') {
      router.push('/setup')
      return
    }
    if (!parentResolved) return
    if (
      selectedTenant &&
      isSubTenant &&
      (selectedTenant.tenant_parents?.length ?? 0) > 1 &&
      !selectedParent &&
      pathname !== '/select-parent'
    ) {
      router.push('/select-parent')
    }
  }, [user, loading, tenantResolved, selectedTenant, tenants, pathname, router, parentResolved, selectedParent, isSubTenant])

  if (loading || !tenantResolved || !parentResolved) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[var(--bg-canvas)]">
        <Spinner size={20} />
      </div>
    )
  }

  if (!user) return null

  return (
    <MaintenanceGate>
    <TrialGate>
    <OnboardingGate>
    <div className="min-h-dvh bg-[var(--bg-canvas)] md:grid md:grid-cols-[248px_1fr]">
      {/* Sidebar — só desktop (em mobile o hamburger no topbar abre Sheet) */}
      <Sidebar className="sticky top-0 hidden md:flex" />

      <div className="flex min-h-dvh min-w-0 flex-col">
        <AppTopbar />
        <DelinquencyBanner />
        <TrialBanner />
        <ParentCreditAlert />
        {user && !user.user_email_verified && <EmailBanner />}
        {/* U7.5 — abas de trabalho. Some sozinha quando não há nada aberto, para não roubar
            espaço de quem só usa listas. */}
        <WorkTabs />
        {/* G8.1: invisivel. Fecha a atribuicao da indicacao no 1o acesso com tenant. */}
        <ReferralAttach />
        {/* DT-12.5-web: invisível. Toast global quando um download termina, em qualquer tela. */}
        <DownloadNotifier />
        <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-6 md:px-7 md:py-7">
          {children}
        </main>
      </div>
    </div>
    </OnboardingGate>
    </TrialGate>
    </MaintenanceGate>
  )
}
