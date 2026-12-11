'use client'

import { useState, useEffect, Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { toast } from 'sonner'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { PasswordInput } from '@/components/auth/PasswordInput'
import { api } from '@/lib/api'
import { AuthResponse, Tenant, User } from '@/lib/types'
import { CheckCircle, Loader2 } from 'lucide-react'

const schema = z.object({
  email: z.string().email('Email inválido'),
  password: z.string().min(1, 'Senha obrigatória'),
  tos: z.literal(true, { message: 'Aceite os Termos de Serviço para continuar' }),
})
type FormData = z.infer<typeof schema>

function DeviceAuthForm() {
  const searchParams = useSearchParams()
  const connectionUid = searchParams.get('connection_uid') || ''

  const [loading, setLoading] = useState(false)
  const [success, setSuccess] = useState(false)
  const [authResult, setAuthResult] = useState<AuthResponse | null>(null)  // login feito, aguardando escolha de workspace (>1 tenant)
  const [tosUrl, setTosUrl] = useState('https://example.com/terms')

  useEffect(() => {
    api.get<{ tos_url?: string }>('/system-config', { auth: false })
      .then(d => { if (d.tos_url) setTosUrl(d.tos_url) })
      .catch(() => {})
  }, [])

  const { register, handleSubmit, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
  })

  const onSubmit = async (data: FormData) => {
    if (!connectionUid) {
      toast.error('connection_uid ausente na URL')
      return
    }
    setLoading(true)
    try {
      const res = await api.post<AuthResponse>('/auth/login', { email: data.email, password: data.password }, { auth: false })

      if (!res.tenants || res.tenants.length === 0) {
        toast.error('Nenhum workspace encontrado para este usuário.')
        return
      }

      // Com 1 workspace, autoriza direto. Com VÁRIOS, o usuário ESCOLHE qual — pegar tenants[0]
      // cegamente amarrava o Desktop ao workspace errado (o Desktop abria num tenant diferente do
      // que o usuário esperava). O isolamento entre contas se mantém: a lista só tem os workspaces
      // do próprio usuário (vinda do login dele).
      if (res.tenants.length === 1) {
        await authorizeDevice(res, res.tenants[0])
      } else {
        setAuthResult(res)
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Erro ao autenticar')
    } finally {
      setLoading(false)
    }
  }

  // Vincula a conexão do Desktop ao workspace ESCOLHIDO (envia tenant_uid + tenant_id).
  //
  // A2.7: o token de sessão vive num cookie HttpOnly e o JS NÃO o enxerga mais (`res.token` vem
  // vazio). Então não batemos mais direto na Api daqui — chamamos a rota server-side
  // `/api/device-auth-authorize` (mesma origem, o navegador anexa o cookie sozinho), que lê o token
  // do cookie e repassa à Api. Funciona em qualquer navegador: o login desta página gravou o cookie
  // no navegador em que o link foi aberto.
  const authorizeDevice = async (res: AuthResponse, tenant: Tenant) => {
    setLoading(true)
    try {
      const resp = await fetch('/api/device-auth-authorize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          // Sem token aqui: ele é lido do cookie HttpOnly pelo servidor. tenant_* identificam o
          // workspace; user_* são fallback (a validação no N8N tem precedência).
          tenant_uid: tenant.tenant_uid,
          tenant_id: tenant.tenant_id,
          user_id: res.user.user_id,
          user_name: res.user.user_name,
          user_email: res.user.user_email,
          connection_uid: connectionUid,
        }),
      })
      if (!resp.ok) {
        // Surface a mensagem real da Api (ex.: "Usuário não autorizado para este workspace",
        // "Token ausente") em vez de um erro genérico — ajuda a diagnosticar recusas do device-auth.
        let msg = 'Não foi possível autorizar este workspace. Verifique se você tem acesso a ele.'
        try { const b = await resp.json(); if (b?.message) msg = b.message } catch { /* corpo não-JSON */ }
        // 404 da Api = o connection_uid saiu da pool: o Desktop desconectou ou o link passou dos 5 min
        // de validade (WebSocketTimeoutMinutes). A mensagem crua ("ConnectionUid ou TenantUid não
        // encontrado") não diz o que fazer; o único caminho é gerar um link novo no Desktop.
        if (resp.status === 404) {
          msg = 'Este link de conexão expirou. Volte ao Fiscerto Desktop e clique em Entrar de novo para gerar um link novo.'
        }
        throw new Error(msg)
      }
      setSuccess(true)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Erro ao autorizar o dispositivo')
    } finally {
      setLoading(false)
    }
  }

  // Retorno do login com Google. O `Google-Callback` agora preserva o `connection_uid` (via `state`
  // assinado) e volta para CÁ com `?token=…`. Antes, o Google jogava o usuário no `/auth/callback`
  // (dashboard) e o dispositivo NUNCA era autorizado — só o e-mail/senha funcionava. Aqui: o token
  // vira cookie HttpOnly (igual ao `/auth/callback`), buscamos user+tenants e completamos o
  // `authorizeDevice` (1 workspace → direto; vários → seletor).
  useEffect(() => {
    const token = searchParams.get('token')
    if (!token) return
    ;(async () => {
      setLoading(true)
      try {
        await fetch('/api/session', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token }),
        })
        const me = await api.get<{ user: User; tenants: Tenant[] }>('/auth/me')
        if (!me.tenants || me.tenants.length === 0) {
          toast.error('Nenhum workspace encontrado para este usuário.')
          return
        }
        const res = { token, user: me.user, tenants: me.tenants } as AuthResponse
        if (me.tenants.length === 1) await authorizeDevice(res, me.tenants[0])
        else setAuthResult(res)
      } catch (err: unknown) {
        toast.error(err instanceof Error ? err.message : 'Falha ao autenticar com Google')
      } finally {
        setLoading(false)
      }
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const handleGoogleLogin = () => {
    const apiUrl = process.env.NEXT_PUBLIC_API_URL
    const redirect = encodeURIComponent(`/device-authentication?connection_uid=${connectionUid}`)
    window.location.href = `${apiUrl}/auth/google?redirect=${redirect}`
  }

  if (success) {
    return (
      <Card>
        <CardContent className="py-10">
          <div className="flex flex-col items-center gap-4 text-center">
            <div className="h-16 w-16 rounded-full bg-green-100 flex items-center justify-center">
              <CheckCircle className="h-9 w-9 text-green-600" />
            </div>
            <div>
              <p className="text-lg font-semibold">Autenticado com sucesso!</p>
              <p className="text-sm text-muted-foreground mt-1">Você pode fechar esta janela e voltar ao console.</p>
            </div>
          </div>
        </CardContent>
      </Card>
    )
  }

  if (authResult) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Escolha o workspace</CardTitle>
          <CardDescription>
            Sua conta tem acesso a mais de um workspace. Selecione qual autorizar neste dispositivo.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {authResult.tenants.map((t) => (
            <Button
              key={t.tenant_uid}
              variant="outline"
              className="w-full justify-start"
              disabled={loading}
              onClick={() => authorizeDevice(authResult, t)}
            >
              {t.tenant_name}
            </Button>
          ))}
          {loading && (
            <p className="flex items-center gap-2 text-sm text-muted-foreground pt-1">
              <Loader2 className="h-4 w-4 animate-spin" /> Autorizando…
            </p>
          )}
        </CardContent>
      </Card>
    )
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Autenticação do Dispositivo</CardTitle>
        <CardDescription>
          Entre com sua conta Fiscerto para autorizar o console local.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {!connectionUid && (
          <div className="mb-4 p-3 rounded-md bg-destructive/10 text-destructive text-sm">
            Parâmetro <code>connection_uid</code> não encontrado na URL. Reabra o link a partir do console.
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="space-y-1">
            <Label htmlFor="email">Email</Label>
            <Input id="email" type="email" placeholder="seu@email.com" {...register('email')} />
            {errors.email && <p className="text-xs text-destructive">{errors.email.message}</p>}
          </div>

          <div className="space-y-1">
            <Label htmlFor="password">Senha</Label>
            <PasswordInput id="password" placeholder="••••••••" {...register('password')} />
            {errors.password && <p className="text-xs text-destructive">{errors.password.message}</p>}
          </div>

          <div className="flex items-start gap-2">
            <input
              type="checkbox"
              id="tos"
              {...register('tos')}
              className="mt-0.5 rounded"
            />
            <label htmlFor="tos" className="text-sm text-muted-foreground cursor-pointer">
              Li e aceito os{' '}
              <a href={tosUrl} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
                Termos de Serviço
              </a>
            </label>
          </div>
          {errors.tos && <p className="text-xs text-destructive">{errors.tos.message}</p>}

          <Button type="submit" className="w-full" disabled={loading || !connectionUid}>
            {loading ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Autenticando...</> : 'Entrar e Autorizar'}
          </Button>
        </form>

        <div className="relative my-4">
          <div className="absolute inset-0 flex items-center">
            <span className="w-full border-t" />
          </div>
          <div className="relative flex justify-center text-xs uppercase">
            <span className="bg-background px-2 text-muted-foreground">ou</span>
          </div>
        </div>

        <Button variant="outline" className="w-full" onClick={handleGoogleLogin} type="button" disabled={!connectionUid}>
          <svg className="mr-2 h-4 w-4" viewBox="0 0 24 24">
            <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
            <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
            <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
            <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
          </svg>
          Entrar com Google
        </Button>
      </CardContent>
    </Card>
  )
}

export default function DeviceAuthenticationPage() {
  return (
    <Suspense fallback={<div className="flex items-center justify-center py-10"><Loader2 className="h-6 w-6 animate-spin" /></div>}>
      <DeviceAuthForm />
    </Suspense>
  )
}
