'use client'

import { createContext, useContext, useEffect, useRef, useState, ReactNode } from 'react'
import { Tenant, TenantRelationship } from '@/lib/types'
import { mesmaLista, resolverTenant } from '@/lib/tenant-resolution'
import { useAuth } from './AuthContext'

interface TenantContextType {
  selectedTenant: Tenant | null
  tenantResolved: boolean
  setSelectedTenant: (tenant: Tenant) => void
  selectedParent: TenantRelationship | null
  parentResolved: boolean
  setSelectedParent: (rel: TenantRelationship) => void
  isSubTenant: boolean
}

const TenantContext = createContext<TenantContextType | null>(null)

export function TenantProvider({ children }: { children: ReactNode }) {
  const { tenants, loading } = useAuth()
  const [selectedTenant, setSelectedTenantState] = useState<Tenant | null>(null)
  const [tenantResolved, setTenantResolved] = useState(false)
  const [selectedParent, setSelectedParentState] = useState<TenantRelationship | null>(null)
  const [parentResolved, setParentResolved] = useState(false)

  // A lista JÁ resolvida na última vez. Existe porque `refreshUser()` devolve um array NOVO a
  // cada chamada: sem comparar por conteúdo, este efeito zerava a seleção a cada refresh e o app
  // inteiro piscava um spinner sem nada ter mudado de verdade.
  const listaAnterior = useRef<Tenant[] | null>(null)

  // Resolve o workspace: a escolha guardada, ou o único que existe.
  useEffect(() => {
    if (loading) return
    if (listaAnterior.current !== null && mesmaLista(listaAnterior.current, tenants)) return
    listaAnterior.current = tenants ?? []

    setSelectedParentState(null)
    setParentResolved(false)

    const { tenant, limparEscolha } = resolverTenant(
      tenants,
      localStorage.getItem('trm_tenant_id'),
    )
    // Escolha morta sai do armazenamento: deixá-la ali faria o mesmo problema voltar amanhã.
    if (limparEscolha) localStorage.removeItem('trm_tenant_id')

    setSelectedTenantState(tenant)
    if (!tenant) setParentResolved(true)
    setTenantResolved(true)
  }, [tenants, loading])

  // Resolve parent when tenant changes
  useEffect(() => {
    if (!tenantResolved) return
    setSelectedParentState(null)
    setParentResolved(false)

    if (!selectedTenant || !selectedTenant.tenant_parents?.length) {
      setParentResolved(true)
      return
    }

    // Check localStorage first
    const storedRelId = localStorage.getItem('trm_parent_rel_id')
    if (storedRelId) {
      const found = selectedTenant.tenant_parents.find(p => p.rel_id === storedRelId)
      if (found) {
        setSelectedParentState(found)
        setParentResolved(true)
        return
      }
    }

    // Auto-select if only 1 parent
    if (selectedTenant.tenant_parents.length === 1) {
      const onlyParent = selectedTenant.tenant_parents[0]
      setSelectedParentState(onlyParent)
      localStorage.setItem('trm_parent_rel_id', onlyParent.rel_id)
      setParentResolved(true)
      return
    }

    // Multiple parents, no stored choice → layout redirects to /select-parent
    setParentResolved(true)
  }, [selectedTenant, tenantResolved])

  const setSelectedTenant = (tenant: Tenant) => {
    localStorage.setItem('trm_tenant_id', String(tenant.tenant_id))
    localStorage.removeItem('trm_parent_rel_id')
    setSelectedTenantState(tenant)
  }

  const setSelectedParent = (rel: TenantRelationship) => {
    localStorage.setItem('trm_parent_rel_id', rel.rel_id)
    setSelectedParentState(rel)
  }

  const isSubTenant = !!(selectedTenant && (selectedTenant.tenant_parents?.length ?? 0) > 0)

  return (
    <TenantContext.Provider value={{
      selectedTenant,
      tenantResolved,
      setSelectedTenant,
      selectedParent,
      parentResolved,
      setSelectedParent,
      isSubTenant,
    }}>
      {children}
    </TenantContext.Provider>
  )
}

export function useTenant() {
  const ctx = useContext(TenantContext)
  if (!ctx) throw new Error('useTenant must be used within TenantProvider')
  return ctx
}

export type { TenantContextType }
