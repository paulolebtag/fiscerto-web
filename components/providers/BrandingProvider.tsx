'use client'

import { useEffect } from 'react'
import { useTenant } from '@/contexts/TenantContext'
import type { Tenant, TenantRelationship } from '@/lib/types'
import { selectEffectiveBrand, type BrandMode } from '@/lib/branding'

export const PALETTES = ['mono', 'blue', 'green', 'cream'] as const
export type Palette = (typeof PALETTES)[number]

/**
 * Pai primário de um tenant filho: o vínculo (não arquivado) mais antigo.
 * Espelha a regra do backend (`API-Tenant-Branding-M2M`), que usa
 * `ORDER BY rel_date_creation ASC, rel_id ASC` — assim web e Desktop mostram a mesma marca.
 */
export function primaryParent(tenant: Tenant | null | undefined): TenantRelationship | null {
  const parents = tenant?.tenant_parents ?? []
  if (parents.length === 0) return null
  return [...parents].sort(
    (a, b) =>
      (a.rel_date_creation ?? '').localeCompare(b.rel_date_creation ?? '') ||
      a.rel_id.localeCompare(b.rel_id)
  )[0]
}

export interface EffectiveBranding {
  theme: Palette
  logoUrl: string | null
  brandMode: BrandMode        // 'logo_text' (símbolo + título) | 'wordmark' (imagem larga)
  brandTitle: string | null   // título custom do Modo A (null = fallback "hubfiscal.digital")
  wordmarkUrl: string | null  // imagem larga do Modo B
  inherited: boolean          // true = veio do pai (tenant filho não personaliza)
  parentName: string | null
}

/**
 * Branding efetivo (whitelabel): se o tenant tem pai, a paleta/logo do PAI mandam —
 * o pai selecionado no contexto (`/select-parent`) ou, na falta dele, o pai primário.
 * Tenant sem pai usa o próprio. Apenas apresentação: quem decide de verdade é o backend
 * (`API-Tenant-Branding-M2M` para o Desktop; `API-Tenant-Branding-Save` recusa salvar em filho).
 */
export function effectiveBranding(
  tenant: Tenant | null | undefined,
  selectedParent?: TenantRelationship | null
): EffectiveBranding {
  const parent = selectedParent ?? primaryParent(tenant)
  // Marca do cabeçalho (2 modos), com herança pai→filho — lógica pura testada em lib/branding.ts.
  const brand = selectEffectiveBrand(
    {
      brandMode: (tenant?.tenant_brand_mode as BrandMode) ?? 'logo_text',
      brandTitle: tenant?.tenant_brand_title ?? null,
      wordmarkUrl: tenant?.tenant_wordmark_url ?? null,
      logoUrl: tenant?.tenant_logo_url ?? null,
    },
    parent
      ? {
          brandMode: (parent.rel_parent_tenant_brand_mode as BrandMode) ?? 'logo_text',
          brandTitle: parent.rel_parent_tenant_brand_title ?? null,
          wordmarkUrl: parent.rel_parent_tenant_wordmark_url ?? null,
          logoUrl: parent.rel_parent_tenant_logo_url ?? null,
        }
      : null
  )
  if (parent) {
    return {
      theme: normalizePalette(parent.rel_parent_tenant_theme),
      logoUrl: cleanUrl(parent.rel_parent_tenant_logo_url),
      brandMode: brand.brandMode,
      brandTitle: brand.brandTitle,
      wordmarkUrl: brand.wordmarkUrl,
      inherited: true,
      parentName: parent.rel_parent_tenant_name ?? null,
    }
  }
  return {
    theme: normalizePalette(tenant?.tenant_theme),
    logoUrl: cleanUrl(tenant?.tenant_logo_url),
    brandMode: brand.brandMode,
    brandTitle: brand.brandTitle,
    wordmarkUrl: brand.wordmarkUrl,
    inherited: false,
    parentName: null,
  }
}

function normalizePalette(p: string | null | undefined): Palette {
  return (PALETTES as readonly string[]).includes(p ?? '') ? (p as Palette) : 'blue'
}

/** O backend às vezes devolve a string "null" no logo. */
function cleanUrl(url: string | null | undefined): string | null {
  const v = (url ?? '').trim()
  return !v || v === 'null' ? null : v
}

/**
 * Aplica a paleta whitelabel: seta [data-palette] no <html> (re-tinge toda a UI,
 * pois todos os tokens derivam de --primary-*) e persiste em localStorage (anti-flash
 * no próximo boot, via script inline no layout). 'blue' é o fallback/padrão.
 */
export function applyPalette(p: string | null | undefined): Palette {
  const val: Palette = (PALETTES as readonly string[]).includes(p ?? '') ? (p as Palette) : 'blue'
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-palette', val)
    try {
      localStorage.setItem('hf_palette', val)
    } catch {
      /* ignore */
    }
  }
  return val
}

/** Aplica a paleta efetiva (do pai, se houver) quando o tenant/pai resolve ou troca. */
export function BrandingProvider({ children }: { children: React.ReactNode }) {
  const { selectedTenant, selectedParent } = useTenant()
  useEffect(() => {
    if (!selectedTenant) return
    applyPalette(effectiveBranding(selectedTenant, selectedParent).theme)
  }, [selectedTenant, selectedParent])
  return <>{children}</>
}
