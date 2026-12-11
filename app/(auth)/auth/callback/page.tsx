'use client'

import { Suspense, useEffect } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { Loader2 } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { api } from '@/lib/api'
import { precisaConfigurar } from '@/lib/tenant-resolution'
import { User, Tenant } from '@/lib/types'
import { toast } from 'sonner'

function CallbackHandler() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { login } = useAuth()

  useEffect(() => {
    const token = searchParams.get('token')
    const isNewAccount = searchParams.get('new_account') === '1'

    if (!token) {
      toast.error('Falha na autenticação com Google')
      router.push('/login')
      return
    }

    // A2.7 — o token chega pela URL (o N8N redireciona para cá com ele) e por isso o JS
    // inevitavelmente o enxerga aqui. Converter em cookie HttpOnly na hora é o melhor possível:
    // a exposição passa de 72h no localStorage para alguns segundos em memória.
    // ⚠️ Redução de dano, não correção — enquanto o token vier na URL ele passa pelo histórico do
    // navegador. Corrigir de verdade é o flow do Google devolver um código de troca.
    fetch('/api/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    })
      .then(() => api.get<{ user: User; tenants: Tenant[] }>('/auth/me'))
      .then(res => {
        login({ token, user: res.user, tenants: res.tenants })
        // P6.4 — a regra de "workspace ainda no rascunho" agora vive no guard do layout, que
        // vale para TODO caminho de entrada. Aqui ela continua só para evitar um salto a mais
        // (dashboard → setup) logo depois do login; a fonte da verdade é o guard.
        const singleTenant = res.tenants.length === 1 ? res.tenants[0] : null
        const tenantNeedsSetup = precisaConfigurar(singleTenant)
        if ((isNewAccount || tenantNeedsSetup) && res.tenants.length === 1) {
          // New Google user — redirect to setup to configure workspace name/slug/logo
          router.push('/setup')
        } else if (res.tenants.length <= 1) {
          router.push('/dashboard')
        } else {
          router.push('/select-tenant')
        }
      })
      .catch(() => {
        void fetch('/api/session', { method: 'DELETE' }).catch(() => {})
        toast.error('Falha ao carregar dados do usuário')
        router.push('/login')
      })
  }, [searchParams, login, router])

  return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="flex flex-col items-center gap-3">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
        <p className="text-muted-foreground">Autenticando com Google...</p>
      </div>
    </div>
  )
}

export default function AuthCallbackPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    }>
      <CallbackHandler />
    </Suspense>
  )
}
