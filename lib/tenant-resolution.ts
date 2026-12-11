import type { Tenant } from '@/lib/types'

/**
 * P6.4 — qual workspace abrir, e quando exigir configuração.
 *
 * Extraído do `TenantContext` para poder ser testado: a lógica antiga tinha um **beco sem saída**
 * que nenhuma tela acusava.
 *
 * ## O beco
 *
 * ```js
 * if (stored) { ... }                       // guardou um id
 * else if (tenants.length === 1) { ... }    // ← só roda quando NÃO há nada guardado
 * ```
 *
 * Se o id guardado ficasse **inválido** — a pessoa saiu do tenant, o tenant foi arquivado, ou
 * outro usuário usou o mesmo navegador — e ela tivesse **exatamente um** workspace, o `else if`
 * nunca rodava. Ficava sem tenant selecionado. E o layout também não socorria, porque ele só
 * redireciona quando há **mais de um** (`tenants.length > 1`).
 *
 * Resultado: app aberto, menu inteiro, **todas as telas vazias** — sem erro, sem mensagem, sem
 * nada para clicar. O tipo de falha que vira "o sistema não abre pra mim" no telefone.
 */

export interface ResolucaoTenant {
  /** O workspace a abrir. `null` = a pessoa precisa escolher (ou não tem nenhum). */
  tenant: Tenant | null
  /** A escolha guardada não vale mais e deve ser apagada, para não repetir o problema amanhã. */
  limparEscolha: boolean
}

export function resolverTenant(
  tenants: Tenant[] | null | undefined,
  guardado: string | null | undefined,
): ResolucaoTenant {
  const lista = tenants ?? []
  if (lista.length === 0) return { tenant: null, limparEscolha: !!guardado }

  const id = guardado ? Number(guardado) : NaN
  const escolhido = Number.isFinite(id) ? lista.find((t) => t.tenant_id === id) ?? null : null
  if (escolhido) return { tenant: escolhido, limparEscolha: false }

  // Aqui está o conserto: **mesmo tendo algo guardado**, se só existe um workspace, abre ele.
  // Guardar uma escolha morta não pode impedir a única escolha possível.
  if (lista.length === 1) return { tenant: lista[0], limparEscolha: !!guardado }

  // Vários workspaces e nenhuma escolha válida: quem decide é a pessoa (o layout leva ao seletor).
  return { tenant: null, limparEscolha: !!guardado }
}

/**
 * O workspace ainda é o rascunho criado no cadastro?
 *
 * O backend cria com slug `workspace-…` e a pessoa dá nome depois, em `/setup`. Esta checagem
 * existia **só no retorno do login do Google** — quem entrasse por qualquer outro caminho (recarregar
 * a página com a sessão válida, por exemplo) chegava ao painel com o workspace inacabado e nunca
 * mais era levado à configuração.
 */
export function precisaConfigurar(tenant: Tenant | null | undefined): boolean {
  return slugEhRascunho(tenant?.tenant_slug)
}

/**
 * O identificador ainda é o do rascunho (`workspace-…`)?
 *
 * Exportada para as telas de configuração usarem **a mesma regra** do portão acima. Quem salvasse
 * mantendo o `workspace-78` sugerido gravava com sucesso (o backend aceita), voltava ao painel e
 * era mandado de volta ao `/setup` pelo portão — um laço sem fim, sem nenhuma mensagem de erro.
 */
export function slugEhRascunho(slug: string | null | undefined): boolean {
  return !!slug?.startsWith('workspace-')
}

/**
 * E10 P1 — o admin precisa passar pelo onboarding obrigatório (documento do escritório + telefone)?
 *
 * A DECISÃO É DO BACKEND: quem responde "está pendente?" é o `/auth/me`, que devolve
 * `tenant.onboarding_pending` já calculado (tenant_onboarding_completed_at IS NULL **ou** o usuário
 * logado ainda não tem telefone). Aqui só combinamos essa flag com as condições de exibição do
 * gate — que também são reforçadas no servidor antes de qualquer gravação (revalida admin + DV):
 *
 *   - a conta existe e **não** está bloqueada nem arquivada;
 *   - o papel do usuário nesta conta é **admin** (só o dono/administrador preenche);
 *   - o backend marcou `onboarding_pending`.
 *
 * Fail-safe: sem a flag (endpoint antigo) tratamos como **não** pendente — nunca travamos o app
 * por falta de informação.
 */
export function precisaOnboarding(tenant: Tenant | null | undefined): boolean {
  if (!tenant) return false
  if (tenant.tenant_is_blocked || tenant.tenant_is_archived) return false
  if (tenant.tenant_user_role !== 'admin') return false
  return tenant.onboarding_pending === true
}

/**
 * Mesma lista de workspaces? Compara por **conteúdo**, não por identidade do array.
 *
 * O `refreshUser()` devolve um array novo a cada chamada, e o efeito do contexto zerava a seleção
 * a cada um deles — o app inteiro piscava um spinner sem nada ter mudado de verdade.
 */
export function mesmaLista(a: Tenant[] | null | undefined, b: Tenant[] | null | undefined): boolean {
  const x = a ?? []
  const y = b ?? []
  if (x.length !== y.length) return false
  return x.every((t, i) => t.tenant_id === y[i].tenant_id)
}
