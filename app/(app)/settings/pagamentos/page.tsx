'use client'

import { useEffect, useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { useTenant } from '@/contexts/TenantContext'
import { api } from '@/lib/api'
import { toast } from 'sonner'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Field } from '@/components/ui/field'
import { Badge } from '@/components/ui/badge'
import { Spinner } from '@/components/ui/spinner'
import { PageHeader } from '@/components/ui/page-header'

type MpStatus = {
  configured: boolean
  is_sandbox: boolean
  token_last4: string | null
  account_email: string | null
  public_key: string | null
  webhook_secret_set: boolean
  configured_at: string | null
  validated_at: string | null
}

export default function SettingsPagamentosPage() {
  const { selectedTenant } = useTenant()
  const isAdmin = selectedTenant?.tenant_user_role === 'admin'

  const [status, setStatus] = useState<MpStatus | null>(null)
  const [loadingStatus, setLoadingStatus] = useState(true)
  const [accessToken, setAccessToken] = useState('')
  const [publicKey, setPublicKey] = useState('')
  const [webhookSecret, setWebhookSecret] = useState('')
  const [showToken, setShowToken] = useState(false)
  const [tokenError, setTokenError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!selectedTenant) return
    setLoadingStatus(true)
    api
      .get<MpStatus>(`/tenants/mp-keys/status?tenant_id=${selectedTenant.tenant_id}`)
      .then((s) => setStatus(s))
      .catch(() => {
        /* sem integração ainda (ou ainda não publicada) — segue como não configurado */
      })
      .finally(() => setLoadingStatus(false))
  }, [selectedTenant])

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedTenant) return
    setTokenError('')
    const tk = accessToken.trim()
    if (!tk) {
      setTokenError('Informe o Access Token do Mercado Pago')
      return
    }
    if (!/^(TEST-|APP_USR-)/.test(tk)) {
      setTokenError('Token deve começar com TEST- (teste) ou APP_USR- (produção)')
      return
    }
    setSaving(true)
    try {
      const res = await api.post<{ success: boolean; mp: MpStatus }>('/tenants/mp-keys', {
        tenant_id: selectedTenant.tenant_id,
        access_token: tk,
        public_key: publicKey.trim(),
        webhook_secret: webhookSecret.trim() || undefined,
      })
      toast.success(
        res.mp?.is_sandbox
          ? 'Chave de teste validada no Mercado Pago e salva com segurança!'
          : 'Chave de produção validada no Mercado Pago e salva com segurança!'
      )
      setStatus(res.mp)
      setAccessToken('')
      setWebhookSecret('')
      setShowToken(false)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível validar/salvar a chave')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="max-w-2xl">
      <PageHeader
        title="Mercado Pago"
        description="Conecte a conta do Mercado Pago que receberá os créditos e mensalidades dos seus clientes (tenants filhos)."
      />

      {/* Status atual da integração */}
      {loadingStatus ? (
        <Card>
          <CardContent className="flex items-center gap-2 py-4 text-[13px] text-[var(--text-tertiary)]">
            <Spinner size={12} /> Verificando integração...
          </CardContent>
        </Card>
      ) : status?.configured ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              Conta conectada
              <Badge variant={status.is_sandbox ? 'warning' : 'success'}>
                {status.is_sandbox ? 'Sandbox (teste)' : 'Produção'}
              </Badge>
            </CardTitle>
            <CardDescription>
              {status.account_email ? `Conta: ${status.account_email}` : 'Conta do Mercado Pago configurada.'}
              {status.token_last4 ? ` · token …${status.token_last4}` : ''}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex items-center gap-2 pt-0 text-[13px] text-[var(--text-tertiary)]">
            Assinatura do webhook
            <Badge variant={status.webhook_secret_set ? 'success' : 'neutral'}>
              {status.webhook_secret_set ? 'Configurada' : 'Não configurada'}
            </Badge>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="py-4 text-[13px] text-[var(--text-tertiary)]">
            Nenhuma conta do Mercado Pago conectada ainda.
          </CardContent>
        </Card>
      )}

      {/* Formulário (somente admin) */}
      {!isAdmin ? (
        <Card className="mt-4">
          <CardContent>
            <p className="text-[13px] text-[var(--text-tertiary)]">
              Apenas administradores do tenant podem configurar o Mercado Pago.
            </p>
          </CardContent>
        </Card>
      ) : (
        <Card className="mt-4">
          <CardHeader>
            <CardTitle>{status?.configured ? 'Atualizar chaves' : 'Conectar conta'}</CardTitle>
            <CardDescription>
              As chaves ficam em <strong>Suas integrações → Credenciais</strong> no painel do Mercado Pago. O Access
              Token é validado ao vivo antes de salvar e guardado <strong>criptografado</strong> — nunca é exibido de
              volta.
            </CardDescription>
          </CardHeader>
          <form onSubmit={save}>
            <CardContent className="space-y-4">
              <Field
                label="Access Token"
                required
                hint="Começa com APP_USR- (produção) ou TEST- (teste)"
                error={tokenError || undefined}
              >
                <div className="relative">
                  <Input
                    type={showToken ? 'text' : 'password'}
                    value={accessToken}
                    onChange={(e) => {
                      setAccessToken(e.target.value)
                      setTokenError('')
                    }}
                    placeholder="APP_USR-... ou TEST-..."
                    aria-invalid={!!tokenError}
                    autoComplete="off"
                    className="pr-8"
                  />
                  <button
                    type="button"
                    onClick={() => setShowToken((s) => !s)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--text-tertiary)] transition-colors hover:text-foreground"
                    aria-label={showToken ? 'Ocultar token' : 'Mostrar token'}
                  >
                    {showToken ? <EyeOff size={13} /> : <Eye size={13} />}
                  </button>
                </div>
              </Field>

              <Field label="Public Key" hint="Usada no checkout (não é segredo)">
                <Input
                  value={publicKey}
                  onChange={(e) => setPublicKey(e.target.value)}
                  placeholder="APP_USR-... ou TEST-..."
                  autoComplete="off"
                />
              </Field>

              <Field
                label="Webhook secret"
                hint="Opcional — assinatura (x-signature) das notificações do Mercado Pago"
              >
                <Input
                  type="password"
                  value={webhookSecret}
                  onChange={(e) => setWebhookSecret(e.target.value)}
                  placeholder="Opcional"
                  autoComplete="off"
                />
              </Field>
            </CardContent>
            <div className="flex items-center justify-end gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-4 py-3">
              <Button type="submit" disabled={saving}>
                {saving && <Spinner size={12} />}
                {saving ? 'Validando no Mercado Pago...' : 'Validar e salvar'}
              </Button>
            </div>
          </form>
        </Card>
      )}
    </div>
  )
}
