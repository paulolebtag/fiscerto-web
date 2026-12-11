'use client'

import { useEffect, useState } from 'react'
import { useTenant } from '@/contexts/TenantContext'
import { api } from '@/lib/api'
import { toast } from 'sonner'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Field } from '@/components/ui/field'
import { Spinner } from '@/components/ui/spinner'
import { PageHeader } from '@/components/ui/page-header'
import { applyPalette, effectiveBranding, type Palette } from '@/components/providers/BrandingProvider'
import {
  MAX_BRAND_TITLE,
  normalizeBrandInput,
  resolveBrandDisplay,
  type BrandMode,
} from '@/lib/branding'

const PALETTE_OPTIONS: { value: Palette; label: string; desc: string }[] = [
  { value: 'blue', label: 'Azul', desc: 'Padrão Fiscerto' },
  { value: 'green', label: 'Verde', desc: 'Esmeralda' },
  { value: 'cream', label: 'Amarelo / creme', desc: 'Dourado quente' },
  { value: 'mono', label: 'Preto & branco', desc: 'Neutro' },
]

const BRAND_MODE_OPTIONS: { value: BrandMode; label: string; desc: string }[] = [
  { value: 'logo_text', label: 'Símbolo + texto', desc: 'Logo quadrado + um título editável.' },
  { value: 'wordmark', label: 'Imagem larga', desc: 'Uma imagem única ocupando a faixa toda.' },
]

export default function SettingsAparenciaPage() {
  const { selectedTenant, selectedParent, setSelectedTenant } = useTenant()
  const isAdmin = selectedTenant?.tenant_user_role === 'admin'
  // Whitelabel: tenant com pai herda paleta/logo do parceiro e não personaliza.
  // O backend também recusa (403) — aqui é só UX.
  const branding = effectiveBranding(selectedTenant, selectedParent)

  const [theme, setTheme] = useState<Palette>('blue')
  const [logoUrl, setLogoUrl] = useState('')
  const [brandMode, setBrandMode] = useState<BrandMode>('logo_text')
  const [brandTitle, setBrandTitle] = useState('')
  const [wordmarkUrl, setWordmarkUrl] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!selectedTenant) return
    setTheme((selectedTenant.tenant_theme as Palette) || 'blue')
    const url = selectedTenant.tenant_logo_url
    setLogoUrl(!url || url === 'null' ? '' : url)   // filtra a string "null" que às vezes vem do backend
    setBrandMode((selectedTenant.tenant_brand_mode as BrandMode) || 'logo_text')
    setBrandTitle(selectedTenant.tenant_brand_title ?? '')
    const wm = selectedTenant.tenant_wordmark_url
    setWordmarkUrl(!wm || wm === 'null' ? '' : wm)
  }, [selectedTenant])

  // Ao sair sem salvar, restaura a paleta commitada (localStorage) — não vaza o preview.
  useEffect(() => {
    return () => {
      try {
        document.documentElement.setAttribute('data-palette', localStorage.getItem('hf_palette') || 'blue')
      } catch {
        /* ignore */
      }
    }
  }, [])

  const pick = (p: Palette) => {
    setTheme(p)
    document.documentElement.setAttribute('data-palette', p) // preview ao vivo (não commita)
  }

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedTenant) return
    setSaving(true)
    // Normaliza igual ao backend (o back reforça de novo — regra de ouro). Ver lib/branding.ts.
    const norm = normalizeBrandInput({
      mode: brandMode,
      title: brandTitle,
      wordmarkUrl,
      logoUrl,
    })
    try {
      await api.post('/tenant-branding', {
        tenant_id: selectedTenant.tenant_id,
        theme,
        logo_url: norm.logoUrl,
        brand_mode: norm.brandMode,
        brand_title: norm.brandTitle,
        wordmark_url: norm.wordmarkUrl,
      })
      applyPalette(theme) // commita (localStorage + data-palette)
      setSelectedTenant({
        ...selectedTenant,
        tenant_theme: theme,
        tenant_logo_url: norm.logoUrl,
        tenant_brand_mode: norm.brandMode,
        tenant_brand_title: norm.brandTitle,
        tenant_wordmark_url: norm.wordmarkUrl,
      })
      toast.success('Aparência salva!')
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível salvar a aparência')
    } finally {
      setSaving(false)
    }
  }

  if (branding.inherited) {
    return (
      <div className="max-w-2xl">
        <PageHeader
          title="Aparência"
          description="A identidade visual desta conta é definida pelo seu parceiro."
        />
        <Card>
          <CardHeader>
            <CardTitle>Definida por {branding.parentName ?? 'seu parceiro'}</CardTitle>
            <CardDescription>
              Esta conta é um cliente de {branding.parentName ?? 'outro tenant'} e herda a paleta e o logo dele.
              Para alterar, fale com seu parceiro.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={branding.logoUrl || '/symbol-hub-fiscal.svg'}
                alt=""
                className="h-8 w-8 shrink-0 rounded-[var(--radius-sm)] object-contain"
              />
              <span className="flex items-center gap-1.5">
                <span
                  data-palette={branding.theme}
                  className="h-5 w-5 rounded-full border border-[var(--border-subtle)]"
                  style={{ background: 'var(--primary-600)' }}
                />
                <span
                  data-palette={branding.theme}
                  className="h-5 w-5 rounded-full border border-[var(--border-subtle)]"
                  style={{ background: 'var(--primary-300)' }}
                />
              </span>
              <span className="text-[12px] text-[var(--text-tertiary)]">
                {PALETTE_OPTIONS.find((o) => o.value === branding.theme)?.label ?? branding.theme}
              </span>
            </div>
          </CardContent>
        </Card>
      </div>
    )
  }

  if (!isAdmin) {
    return (
      <div className="max-w-2xl">
        <PageHeader title="Aparência" description="Personalize a identidade visual do seu tenant." />
        <Card>
          <CardContent className="py-4 text-[13px] text-[var(--text-tertiary)]">
            Apenas administradores do tenant podem alterar a aparência.
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="max-w-2xl">
      <PageHeader
        title="Aparência"
        description="Escolha a paleta de cores e o logo que aparecem para você e seus clientes (tenants filhos)."
      />

      <form onSubmit={save}>
        <Card>
          <CardHeader>
            <CardTitle>Paleta de cores</CardTitle>
            <CardDescription>Aplicada em toda a interface. A pré-visualização é imediata.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {PALETTE_OPTIONS.map((opt) => {
                const selected = theme === opt.value
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => pick(opt.value)}
                    aria-pressed={selected}
                    className={
                      'flex flex-col items-start gap-2 rounded-[var(--radius-md)] border p-3 text-left transition-colors ' +
                      (selected
                        ? 'border-[var(--primary-500)] bg-[var(--surface-primary)] text-[var(--on-primary)]'
                        : 'border-[var(--border-default)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)]')
                    }
                  >
                    <span className="flex items-center gap-1.5">
                      <span
                        data-palette={opt.value}
                        className="h-5 w-5 rounded-full border border-[var(--border-subtle)]"
                        style={{ background: 'var(--primary-600)' }}
                      />
                      <span
                        data-palette={opt.value}
                        className="h-5 w-5 rounded-full border border-[var(--border-subtle)]"
                        style={{ background: 'var(--primary-300)' }}
                      />
                    </span>
                    <span className="text-[12.5px] font-medium">{opt.label}</span>
                    <span className="text-[11px] text-[var(--text-tertiary)]">{opt.desc}</span>
                  </button>
                )
              })}
            </div>
          </CardContent>
        </Card>

        <Card className="mt-4">
          <CardHeader>
            <CardTitle>Logo</CardTitle>
            <CardDescription>Aparece no topo do menu lateral. Cole a URL de uma imagem (PNG/SVG).</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Field label="URL do logo" hint="Deixe em branco para usar o símbolo padrão do Fiscerto.">
              <Input
                value={logoUrl}
                onChange={(e) => setLogoUrl(e.target.value)}
                placeholder="https://..."
                autoComplete="off"
              />
            </Field>
            <div className="flex items-center gap-2.5 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={logoUrl.trim() || '/symbol-hub-fiscal.svg'}
                alt="Prévia do logo"
                className="h-8 w-8 shrink-0 rounded-[var(--radius-sm)] object-contain"
              />
              <span className="text-[12px] text-[var(--text-tertiary)]">
                {logoUrl.trim() ? 'Prévia do logo' : 'Sem logo — usando símbolo padrão do Fiscerto'}
              </span>
            </div>
          </CardContent>
        </Card>

        <Card className="mt-4">
          <CardHeader>
            <CardTitle>Cabeçalho da marca</CardTitle>
            <CardDescription>
              Escolha como sua marca aparece no topo do menu — para você e seus clientes.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {BRAND_MODE_OPTIONS.map((opt) => {
                const selected = brandMode === opt.value
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setBrandMode(opt.value)}
                    aria-pressed={selected}
                    className={
                      'flex flex-col items-start gap-1 rounded-[var(--radius-md)] border p-3 text-left transition-colors ' +
                      (selected
                        ? 'border-[var(--primary-500)] bg-[var(--surface-primary)] text-[var(--on-primary)]'
                        : 'border-[var(--border-default)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)]')
                    }
                  >
                    <span className="text-[12.5px] font-medium">{opt.label}</span>
                    <span
                      className={
                        'text-[11px] ' +
                        (selected ? 'text-[var(--on-primary)]/80' : 'text-[var(--text-tertiary)]')
                      }
                    >
                      {opt.desc}
                    </span>
                  </button>
                )
              })}
            </div>

            {brandMode === 'logo_text' ? (
              <Field
                label="Título"
                hint={`Substitui "fiscerto.com". Deixe em branco para o padrão. O símbolo é o logo acima.`}
              >
                <div className="relative">
                  <Input
                    value={brandTitle}
                    onChange={(e) => setBrandTitle(e.target.value.slice(0, MAX_BRAND_TITLE))}
                    maxLength={MAX_BRAND_TITLE}
                    placeholder="fiscerto.com"
                    autoComplete="off"
                  />
                  <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[11px] text-[var(--text-tertiary)]">
                    {Array.from(brandTitle).length}/{MAX_BRAND_TITLE}
                  </span>
                </div>
              </Field>
            ) : (
              <Field
                label="Imagem larga (URL)"
                hint="Ocupa a faixa inteira, sem texto. Ideal ~216×40px (proporção ~5,5:1); PNG/SVG."
              >
                <Input
                  value={wordmarkUrl}
                  onChange={(e) => setWordmarkUrl(e.target.value)}
                  placeholder="https://..."
                  autoComplete="off"
                />
              </Field>
            )}

            {/* Prévia fiel: mesmo slot (216px) e mesma lógica de render da sidebar. */}
            <div>
              <div className="mb-1.5 text-[11px] text-[var(--text-tertiary)]">Prévia no menu</div>
              <div className="w-[216px] max-w-full rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
                {(() => {
                  const d = resolveBrandDisplay(
                    normalizeBrandInput({
                      mode: brandMode,
                      title: brandTitle,
                      wordmarkUrl,
                      logoUrl,
                    })
                  )
                  if (d.kind === 'wordmark') {
                    // eslint-disable-next-line @next/next/no-img-element
                    return <img src={d.src} alt="" className="h-9 w-full min-w-0 object-contain object-left" />
                  }
                  return (
                    <div className="flex items-center gap-2.5">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={d.symbolSrc} alt="" className="h-7 w-7 shrink-0 object-contain" />
                      <div className="truncate text-[13px] font-semibold tracking-[-0.01em] text-foreground">
                        {d.title === 'fiscerto.com' ? (
                          <>
                            fiscerto<span className="text-[var(--text-tertiary)]">.com</span>
                          </>
                        ) : (
                          d.title
                        )}
                      </div>
                    </div>
                  )
                })()}
              </div>
            </div>
          </CardContent>
        </Card>

        <div className="mt-4 flex items-center justify-end">
          <Button type="submit" disabled={saving}>
            {saving && <Spinner size={12} />}
            {saving ? 'Salvando...' : 'Salvar aparência'}
          </Button>
        </div>
      </form>
    </div>
  )
}
