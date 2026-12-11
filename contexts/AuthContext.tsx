'use client'

import { createContext, useCallback, useContext, useEffect, useState, ReactNode } from 'react'
import { User, Tenant, AuthResponse } from '@/lib/types'
import { api } from '@/lib/api'

interface AuthContextType {
  user: User | null
  tenants: Tenant[]
  /**
   * A2.7 — substitui o antigo `token`. A sessão agora é um cookie HttpOnly: **não existe token
   * legível pelo JavaScript**, então expor um campo `token` seria mentira. Quem só queria saber
   * "tem sessão?" (era o uso real) usa isto.
   */
  authenticated: boolean
  loading: boolean
  login: (data: AuthResponse) => void
  logout: () => void
  refreshUser: () => Promise<void>
}

const AuthContext = createContext<AuthContextType | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [tenants, setTenants] = useState<Tenant[]>([])
  const [authenticated, setAuthenticated] = useState(false)
  const [loading, setLoading] = useState(true)

  /** Limpa só o estado local. Não fala com o servidor — quem precisa disso é o `logout`. */
  const limparEstado = useCallback(() => {
    localStorage.removeItem('trm_token')   // resquício do modelo antigo; some com o tempo
    localStorage.removeItem('trm_tenant_id')
    localStorage.removeItem('trm_parent_rel_id')
    setAuthenticated(false)
    setUser(null)
    setTenants([])
  }, [])

  /**
   * Busca o usuário da sessão. **Deixa o erro estourar de propósito** — quem chama decide o que
   * fazer. Antes ele engolia a falha e chamava `logout()` por conta própria; com o A2.7 isso
   * virou bug de verdade: o `.catch` de quem chamava nunca rodava, e a tela abria como logada
   * mesmo sem sessão.
   */
  const refreshUser = useCallback(async () => {
    const data = await api.get<{ user: User; tenants: Tenant[] }>('/auth/me')
    setUser(data.user)
    setTenants(data.tenants ?? [])
  }, [])

  const logout = useCallback(() => {
    // Apaga o cookie HttpOnly — o JS não consegue apagá-lo sozinho, por definição. Best-effort:
    // dois caminhos chamam `logout()` SEM passar pelo backend (exclusão de conta e a sessão que
    // expira no meio do uso); sem isto o cookie sobreviveria à saída.
    void fetch('/api/session', { method: 'DELETE' }).catch(() => {})
    limparEstado()
  }, [limparEstado])

  useEffect(() => {
    // A2.7 — não há mais o que ler no `localStorage`. A pergunta "tem sessão?" passa a ser
    // respondida por quem sabe: o backend. É também mais correto que antes — havia token guardado
    // já expirado, e a tela abria como logada até a primeira chamada falhar.
    //
    // Falhou? Só limpa o estado local, **sem** chamar o backend: na página de login não há sessão
    // nenhuma, e disparar um DELETE em cada visita anônima seria barulho por nada.
    refreshUser()
      .then(() => setAuthenticated(true))
      .catch(() => limparEstado())
      .finally(() => setLoading(false))
  }, [refreshUser, limparEstado])

  const login = (data: AuthResponse) => {
    localStorage.removeItem('trm_tenant_id')
    // O `data.token` não vem mais: o proxy tira o token da resposta de login/registro e grava o
    // cookie HttpOnly antes de o corpo chegar aqui. Se ele viesse, guardar seria desfazer o item.
    setAuthenticated(true)
    setUser(data.user)
    setTenants(data.tenants ?? [])
    // Refresh to get tenant_parents / tenant_is_parent from /auth/me
    refreshUser().catch(() => {})
  }

  return (
    <AuthContext.Provider value={{ user, tenants, authenticated, loading, login, logout, refreshUser }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
