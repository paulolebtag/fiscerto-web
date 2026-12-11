'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/contexts/AuthContext'
import { useTenant } from '@/contexts/TenantContext'
import { api } from '@/lib/api'
import { isValidSlug, sanitizeSlug } from '@/lib/validators'
import { slugEhRascunho } from '@/lib/tenant-resolution'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { ESTADOS_BR, ESTADO_DEFAULT, isEstadoEnabled } from '@/lib/estados'
import { Loader2 } from 'lucide-react'

export default function SetupPage() {
  const { refreshUser } = useAuth()
  const { selectedTenant } = useTenant()
  const router = useRouter()

  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [slug, setSlug] = useState('')
  const [logoUrl, setLogoUrl] = useState('')
  const [state, setState] = useState<string>(ESTADO_DEFAULT)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  // Pre-populate with existing tenant data
  useEffect(() => {
    if (!selectedTenant) return
    setName(selectedTenant.tenant_name || '')
    // Rascunho (`workspace-78`) entra vazio: é ele que o portão recusa, então repetir o valor
    // sugerido só levava a pessoa a salvar e cair de volta aqui.
    setSlug(slugEhRascunho(selectedTenant.tenant_slug) ? '' : (selectedTenant.tenant_slug || ''))
    setDescription(selectedTenant.tenant_description || '')
    const logo = selectedTenant.tenant_logo_url
    setLogoUrl((logo && logo !== 'null') ? logo : '')
    setState(selectedTenant.tenant_state || ESTADO_DEFAULT)
  }, [selectedTenant])

  function handleSlugChange(value: string) {
    setSlug(sanitizeSlug(value))
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')

    if (!name.trim()) {
      setError('Nome é obrigatório')
      return
    }
    if (!slug) {
      setError('Identificador é obrigatório')
      return
    }
    if (!isValidSlug(slug)) {
      setError('Identificador deve conter apenas letras minúsculas, números e hífens')
      return
    }
    // Mesma regra do portão em `precisaConfigurar`: salvar com o identificador do rascunho grava,
    // mas o portão devolve para cá em seguida. Barrar aqui evita o laço e diz o motivo.
    if (slugEhRascunho(slug)) {
      setError('Escolha um identificador seu — não vale começar com "workspace-". Ex.: minha-empresa')
      return
    }
    if (!selectedTenant) {
      setError('Nenhum workspace encontrado')
      return
    }

    setLoading(true)
    try {
      await api.post('/tenants-self-update', {
        tenant_id: selectedTenant.tenant_id,
        name: name.trim(),
        description: description.trim() || undefined,
        slug,
        logo_url: logoUrl.trim() || undefined,
        state,
      })
      await refreshUser()
      router.push('/dashboard')
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao salvar workspace'
      setError(msg)
    } finally {
      setLoading(false)
    }
  }

  function handleSkip() {
    router.push('/dashboard')
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>Configure seu workspace</CardTitle>
          <CardDescription>
            Personalize o nome e as informações do seu workspace antes de começar.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="name">Nome do workspace *</Label>
              <Input
                id="name"
                value={name}
                onChange={e => setName(e.target.value)}
                placeholder="Minha Empresa"
                disabled={loading}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="slug">
                Identificador *{' '}
                <span className="text-xs text-muted-foreground">(letras minúsculas, números e hífens)</span>
              </Label>
              <Input
                id="slug"
                value={slug}
                onChange={e => handleSlugChange(e.target.value)}
                placeholder="minha-empresa"
                disabled={loading}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="description">Descrição</Label>
              <Textarea
                id="description"
                value={description}
                onChange={e => setDescription(e.target.value)}
                placeholder="Descreva brevemente seu workspace"
                rows={2}
                disabled={loading}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="logo">URL da logo <span className="text-xs text-muted-foreground">(200×44px)</span></Label>
              <Input
                id="logo"
                type="url"
                value={logoUrl}
                onChange={e => setLogoUrl(e.target.value)}
                placeholder="https://..."
                disabled={loading}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="state">
                Estado *{' '}
                <span className="text-xs text-muted-foreground">(em breve atenderemos outros estados)</span>
              </Label>
              <Select value={state} onValueChange={setState} disabled={loading}>
                <SelectTrigger id="state">
                  <SelectValue placeholder="Selecione o estado" />
                </SelectTrigger>
                <SelectContent>
                  {ESTADOS_BR.map(uf => (
                    <SelectItem
                      key={uf.sigla}
                      value={uf.sigla}
                      disabled={!isEstadoEnabled(uf.sigla)}
                    >
                      {uf.nome} ({uf.sigla}){!isEstadoEnabled(uf.sigla) && ' — em breve'}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {error && <p className="text-sm text-destructive">{error}</p>}

            <Button type="submit" className="w-full" disabled={loading}>
              {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Salvar e continuar
            </Button>

            <Button
              type="button"
              variant="ghost"
              className="w-full text-muted-foreground"
              onClick={handleSkip}
              disabled={loading}
            >
              Pular por agora
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
