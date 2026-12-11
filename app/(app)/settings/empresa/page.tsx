'use client'

import { useEffect, useState } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import { useTenant } from '@/contexts/TenantContext'
import { api } from '@/lib/api'
import { isValidSlug, sanitizeSlug } from '@/lib/validators'
import { toast } from 'sonner'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Field } from '@/components/ui/field'
import { Spinner } from '@/components/ui/spinner'
import { PageHeader } from '@/components/ui/page-header'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { ESTADOS_BR, ESTADO_DEFAULT, isEstadoEnabled } from '@/lib/estados'

export default function SettingsEmpresaPage() {
  const { refreshUser } = useAuth()
  const { selectedTenant, selectedParent, isSubTenant } = useTenant()
  const isAdmin = selectedTenant?.tenant_user_role === 'admin'

  const [tenantName, setTenantName] = useState('')
  const [tenantDescription, setTenantDescription] = useState('')
  const [tenantSlug, setTenantSlug] = useState('')
  const [tenantLogoUrl, setTenantLogoUrl] = useState('')
  const [tenantState, setTenantState] = useState<string>(ESTADO_DEFAULT)
  const [slugError, setSlugError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (selectedTenant) {
      setTenantName(selectedTenant.tenant_name)
      setTenantDescription(selectedTenant.tenant_description || '')
      setTenantSlug(selectedTenant.tenant_slug)
      const logo = selectedTenant.tenant_logo_url
      setTenantLogoUrl((logo && logo !== 'null') ? logo : '')
      setTenantState(selectedTenant.tenant_state || ESTADO_DEFAULT)
    }
  }, [selectedTenant])

  const saveEmpresa = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedTenant) return
    setSlugError('')
    if (!isValidSlug(tenantSlug)) {
      setSlugError('Slug deve conter apenas letras minúsculas, números e hífens')
      return
    }
    setSaving(true)
    try {
      await api.post('/tenants-update', {
        tenant_id: selectedTenant.tenant_id,
        name: tenantName,
        description: tenantDescription,
        slug: tenantSlug,
        logo_url: tenantLogoUrl || null,
        state: tenantState,
      })
      toast.success('Empresa atualizada!')
      await refreshUser()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Erro ao atualizar empresa')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="max-w-2xl">
      <PageHeader title="Empresa" description="Informações do seu tenant visíveis para os membros." />

      {isSubTenant && selectedParent ? (
        <Card>
          <CardHeader>
            <CardTitle>Dados do parceiro</CardTitle>
            <CardDescription>Informações do seu parceiro responsável.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Field label="Nome">
              <Input value={selectedParent.rel_parent_tenant_name} disabled readOnly />
            </Field>
            <Field label="Descrição">
              <Input value={selectedParent.rel_description ?? ''} disabled readOnly placeholder="—" />
            </Field>
          </CardContent>
        </Card>
      ) : !isAdmin ? (
        <Card>
          <CardContent>
            <p className="text-[13px] text-[var(--text-tertiary)]">
              Apenas administradores podem editar as configurações da empresa.
            </p>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <form onSubmit={saveEmpresa}>
            <CardContent className="space-y-4">
              <Field label="Nome" required>
                <Input value={tenantName} onChange={e => setTenantName(e.target.value)} required />
              </Field>
              <Field label="Descrição">
                <Input
                  value={tenantDescription}
                  onChange={e => setTenantDescription(e.target.value)}
                  placeholder="Opcional"
                />
              </Field>
              <Field
                label="Slug"
                required
                hint="Letras minúsculas, números e hífens"
                error={slugError || undefined}
              >
                <Input
                  value={tenantSlug}
                  onChange={e => { setTenantSlug(sanitizeSlug(e.target.value)); setSlugError('') }}
                  required
                  aria-invalid={!!slugError}
                />
              </Field>
              <Field label="Logo" hint="URL da imagem · 200×44px">
                <Input
                  type="url"
                  value={tenantLogoUrl}
                  onChange={e => setTenantLogoUrl(e.target.value)}
                  placeholder="https://..."
                />
              </Field>
              <Field label="Estado" required hint="Em breve atenderemos outros estados">
                <Select value={tenantState} onValueChange={setTenantState}>
                  <SelectTrigger>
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
              </Field>
            </CardContent>
            <div className="flex items-center justify-end gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-4 py-3">
              <Button type="submit" disabled={saving}>
                {saving && <Spinner size={12} />}
                {saving ? 'Salvando...' : 'Salvar'}
              </Button>
            </div>
          </form>
        </Card>
      )}
    </div>
  )
}
