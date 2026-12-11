const API_URL = '/api/n8n'

// A2.7 — a sessão virou um cookie HttpOnly. O JavaScript NÃO consegue ler o token, nem o nosso:
// é esse o ponto. O navegador anexa o cookie sozinho (mesma origem) e o proxy `/api/n8n` o
// converte em `Authorization` antes de falar com o N8N.
//
// Antes esta função lia o `localStorage`, onde qualquer script da página — o nosso ou o de uma
// dependência comprometida — conseguia pegar uma credencial de 72h e levá-la embora. Agora não há
// o que pegar.

interface RequestOptions extends RequestInit {
  /**
   * @deprecated A2.7 — não faz mais nada. A sessão vai por cookie HttpOnly, que o navegador anexa
   * sozinho; não há mais header para incluir ou omitir. Mantida para não quebrar as chamadas que
   * já passam `auth: false`.
   */
  auth?: boolean
}

/**
 * Erro de API que PRESERVA o status e o corpo da resposta.
 *
 * Existe por causa do 402 (sem saldo): o backend responde quanto falta e qual é o saldo, e a
 * tela precisa desses números para mostrar "faltam R$ X" em vez de um "erro" genérico.
 * Estende Error de propósito — todo `catch (e) { e instanceof Error ? e.message : ... }` que já
 * existe continua funcionando sem mudança.
 */
export class ApiError extends Error {
  readonly status: number
  readonly data: unknown

  constructor(message: string, status: number, data: unknown) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.data = data
  }

  /** 402 = sem saldo. É a única resposta de erro que a UI trata como fluxo, não como falha. */
  get semSaldo(): boolean {
    return this.status === 402
  }
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { auth: _authIgnorado, ...fetchOptions } = options

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(fetchOptions.headers as Record<string, string> || {}),
  }

  const res = await fetch(`${API_URL}${path}`, {
    ...fetchOptions,
    headers,
    // Explícito de propósito: é o cookie de sessão que autentica agora. O default do fetch já é
    // este para mesma origem, mas deixar escrito evita que alguém "otimize" para 'omit' e derrube
    // a autenticação inteira sem entender por quê.
    credentials: 'same-origin',
  })

  const data = await res.json().catch(() => ({}))

  if (!res.ok) {
    // Antes isto lançava um Error puro e o CORPO era descartado. Quem bloqueia por saldo
    // responde 402 com `needed`/`balance` — sem esses campos a tela não consegue dizer quanto
    // falta, e o usuário recebe "erro" em vez de "faltam R$ X".
    throw new ApiError(
      data?.message || data?.error || `HTTP ${res.status}`,
      res.status,
      data,
    )
  }

  return data as T
}

export const api = {
  get: <T>(path: string, options?: RequestOptions) =>
    request<T>(path, { ...options, method: 'GET' }),

  post: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    request<T>(path, { ...options, method: 'POST', body: JSON.stringify(body) }),

  put: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    request<T>(path, { ...options, method: 'PUT', body: JSON.stringify(body) }),

  delete: <T>(path: string, options?: RequestOptions) =>
    request<T>(path, { ...options, method: 'DELETE' }),
}
