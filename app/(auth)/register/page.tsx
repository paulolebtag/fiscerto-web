'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { toast } from 'sonner'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { PasswordInput } from '@/components/auth/PasswordInput'
import { PasswordStrength, validatePassword } from '@/components/auth/PasswordStrength'
import { Turnstile, TURNSTILE_ENABLED } from '@/components/auth/Turnstile'
import { useAuth } from '@/contexts/AuthContext'
import { api } from '@/lib/api'
import { AuthResponse } from '@/lib/types'
import { codigoDaUrl, guardar } from '@/lib/referral'
import { enviar } from '@/lib/conversoes'

const schema = z.object({
  name: z.string().min(2, 'Nome deve ter ao menos 2 caracteres'),
  email: z.string().email('Email inválido'),
  password: z.string().refine(validatePassword, 'Senha não atende aos requisitos'),
  confirmPassword: z.string(),
  tosAccepted: z.literal(true, { message: 'Você deve aceitar os termos de uso' }),
}).refine(d => d.password === d.confirmPassword, {
  message: 'As senhas não coincidem',
  path: ['confirmPassword'],
})
type FormData = z.infer<typeof schema>

export default function RegisterPage() {
  const router = useRouter()
  const { login } = useAuth()
  const [loading, setLoading] = useState(false)
  const [password, setPassword] = useState('')
  const [tosUrl, setTosUrl] = useState('')
  // G8.1 — o código veio no link? E o programa está ligado? As duas respostas vêm de fora:
  // a primeira da URL, a segunda do `/system-config`. Nenhum número fica escrito aqui.
  const [codigoIndicacao, setCodigoIndicacao] = useState('')
  const [indicacaoAtiva, setIndicacaoAtiva] = useState(false)
  const [captchaToken, setCaptchaToken] = useState<string | null>(null)
  // O4.4c — cadastro bloqueado pelo master. Quando ligado, a tela troca o formulário de conta pela
  // fila de espera (nome/e-mail/telefone → `signup_waitlist`, sem criar conta). O flag é público
  // (vem do /system-config); o proxy também barra o /auth/register de verdade (o back não confia na tela).
  const [signupBlocked, setSignupBlocked] = useState(false)
  const [wl, setWl] = useState({ name: '', email: '', phone: '' })
  const [wlLoading, setWlLoading] = useState(false)
  const [wlSent, setWlSent] = useState(false)

  // G8.1 — guarda o código de indicação da URL.
  //
  // Aqui só se GUARDA. A atribuição acontece depois, no primeiro acesso com tenant
  // (`ReferralAttach`), porque neste momento ainda não existe conta para atribuir.
  //
  // Não vai junto no corpo do cadastro de propósito: o flow de registro é o caminho crítico de
  // criação de conta, e um campo a mais lá arrisca o cadastro inteiro por causa de um brinde.
  useEffect(() => {
    setCodigoIndicacao(guardar(window.localStorage, codigoDaUrl(window.location.search)))
  }, [])

  useEffect(() => {
    api.get<{ tos_url?: string; referral?: { habilitado?: boolean }; signup?: { blocked?: boolean } }>(
      '/system-config', { auth: false },
    )
      .then(d => {
        if (d.tos_url) setTosUrl(d.tos_url)
        setIndicacaoAtiva(d.referral?.habilitado === true)
        setSignupBlocked(d.signup?.blocked === true)
      })
      .catch(() => {})
  }, [])

  // O4.4c — entra na fila de espera (não cria conta). Público, sem token.
  const onWaitlist = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(wl.email)) {
      toast.error('Informe um e-mail válido.')
      return
    }
    setWlLoading(true)
    try {
      await api.post('/signup-waitlist', wl, { auth: false })
      setWlSent(true)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível entrar na fila. Tente mais tarde.')
    } finally {
      setWlLoading(false)
    }
  }

  const { register, handleSubmit, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
  })

  const onSubmit = async (data: FormData) => {
    // Fail-closed: com Turnstile habilitado, sem token não envia (o backend também barra).
    if (TURNSTILE_ENABLED && !captchaToken) {
      toast.error('Confirme que você não é um robô antes de continuar.')
      return
    }
    setLoading(true)
    try {
      const res = await api.post<AuthResponse>('/auth/register', {
        name: data.name,
        email: data.email,
        password: data.password,
        tos_accepted: true,
        turnstile_token: captchaToken,
      }, { auth: false })
      // G8.2 — a conta existe. Antes do `login`, que troca de tela: disparar depois do
      // `router.push` correria contra a desmontagem do componente.
      enviar('sign_up')
      login(res)
      router.push('/dashboard')
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Erro ao criar conta')
    } finally {
      setLoading(false)
    }
  }

  const handleGoogleRegister = () => {
    window.location.href = `${process.env.NEXT_PUBLIC_API_URL}/auth/google`
  }

  // O4.4c — cadastro bloqueado: mostra a fila de espera no lugar do formulário de conta.
  if (signupBlocked) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Cadastro temporariamente indisponível</CardTitle>
          <CardDescription>
            No momento não estamos abrindo novas contas. Deixe seu contato que avisamos assim que reabrir.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {wlSent ? (
            <div className="rounded-[var(--radius-md)] border border-[color-mix(in_oklab,var(--success-600)_25%,transparent)] bg-[var(--surface-success)] px-4 py-6 text-center">
              <p className="text-[14px] font-medium text-[var(--success-700)]">Tudo certo! Você está na fila.</p>
              <p className="mt-1 text-[13px] text-[var(--text-secondary)]">
                Assim que abrirmos novas contas, avisamos no e-mail que você informou.
              </p>
            </div>
          ) : (
            <form onSubmit={onWaitlist} className="space-y-4">
              <div className="space-y-1">
                <Label htmlFor="wl-name">Nome</Label>
                <Input id="wl-name" placeholder="Seu nome" value={wl.name}
                  onChange={e => setWl(s => ({ ...s, name: e.target.value }))} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="wl-email">Email</Label>
                <Input id="wl-email" type="email" placeholder="seu@email.com" value={wl.email}
                  onChange={e => setWl(s => ({ ...s, email: e.target.value }))} required />
              </div>
              <div className="space-y-1">
                <Label htmlFor="wl-phone">WhatsApp / telefone (opcional)</Label>
                <Input id="wl-phone" placeholder="(00) 00000-0000" value={wl.phone}
                  onChange={e => setWl(s => ({ ...s, phone: e.target.value }))} />
              </div>
              <Button type="submit" className="w-full" disabled={wlLoading}>
                {wlLoading ? 'Enviando...' : 'Entrar na fila de espera'}
              </Button>
            </form>
          )}
        </CardContent>
        <CardFooter className="justify-center">
          <p className="text-sm text-muted-foreground">
            Já tem conta?{' '}
            <Link href="/login" className="text-primary hover:underline font-medium">Entrar</Link>
          </p>
        </CardFooter>
      </Card>
    )
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Criar conta</CardTitle>
        <CardDescription>Crie sua conta no Fiscerto</CardDescription>
        {/* G8.1 — confirmação de que o link de indicação foi reconhecido.
            Só aparece com o programa LIGADO: prometer indicação num programa desligado seria
            mentira. E não mostra valor nenhum — quem ganha o crédito é quem indicou, não quem
            está criando a conta; anunciar um número aqui faria a pessoa esperar receber. */}
        {codigoIndicacao && indicacaoAtiva && (
          <p className="mt-2 rounded-[var(--radius-sm)] bg-[var(--surface-primary)] px-3 py-2 text-[12px] text-[var(--text-secondary)]">
            Você está criando sua conta pela indicação de um usuário do Fiscerto.
          </p>
        )}
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="space-y-1">
            <Label htmlFor="name">Nome</Label>
            <Input id="name" placeholder="Seu nome" {...register('name')} />
            {errors.name && <p className="text-xs text-destructive">{errors.name.message}</p>}
          </div>
          <div className="space-y-1">
            <Label htmlFor="email">Email</Label>
            <Input id="email" type="email" placeholder="seu@email.com" {...register('email')} />
            {errors.email && <p className="text-xs text-destructive">{errors.email.message}</p>}
          </div>
          <div className="space-y-1">
            <Label htmlFor="password">Senha</Label>
            <PasswordInput
              id="password"
              placeholder="••••••••"
              {...register('password', { onChange: e => setPassword(e.target.value) })}
            />
            <PasswordStrength password={password} />
            {errors.password && <p className="text-xs text-destructive">{errors.password.message}</p>}
          </div>
          <div className="space-y-1">
            <Label htmlFor="confirmPassword">Confirmar senha</Label>
            <PasswordInput id="confirmPassword" placeholder="••••••••" {...register('confirmPassword')} />
            {errors.confirmPassword && <p className="text-xs text-destructive">{errors.confirmPassword.message}</p>}
          </div>
          <div className="space-y-1">
            <div className="flex items-start gap-2">
              <input
                type="checkbox"
                id="tosAccepted"
                className="mt-0.5 h-4 w-4 cursor-pointer accent-primary"
                {...register('tosAccepted')}
              />
              <Label htmlFor="tosAccepted" className="text-sm leading-relaxed cursor-pointer font-normal">
                Concordo com os{' '}
                <a
                  href={tosUrl || '#'}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline text-primary font-medium"
                  onClick={e => { if (!tosUrl) e.preventDefault() }}
                >
                  termos de uso
                </a>
                {' '}do serviço
              </Label>
            </div>
            {errors.tosAccepted && <p className="text-xs text-destructive">{errors.tosAccepted.message}</p>}
          </div>
          <Turnstile onToken={setCaptchaToken} />

          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? 'Criando conta...' : 'Criar conta'}
          </Button>
        </form>

        <div className="relative my-4">
          <div className="absolute inset-0 flex items-center"><span className="w-full border-t" /></div>
          <div className="relative flex justify-center text-xs uppercase">
            <span className="bg-background px-2 text-muted-foreground">ou</span>
          </div>
        </div>

        <Button variant="outline" className="w-full" onClick={handleGoogleRegister} type="button">
          <svg className="mr-2 h-4 w-4" viewBox="0 0 24 24">
            <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
            <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
            <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
            <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
          </svg>
          Registrar com Google
        </Button>
      </CardContent>
      <CardFooter className="justify-center">
        <p className="text-sm text-muted-foreground">
          Já tem conta?{' '}
          <Link href="/login" className="text-primary hover:underline font-medium">Entrar</Link>
        </p>
      </CardFooter>
    </Card>
  )
}
