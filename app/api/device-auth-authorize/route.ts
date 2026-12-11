import { NextRequest, NextResponse } from 'next/server'
import { NOME_COOKIE, pareceJwt } from '@/lib/session-cookie'

/**
 * Autoriza o dispositivo (console local) a partir do NAVEGADOR — ponte server-side.
 *
 * POR QUE ESTA ROTA EXISTE (regressão do A2.7): a página `/device-authentication` fazia o POST
 * DIRETO na Api (`/webhook/device-auth`) mandando `res.token` do login. Depois do A2.7 o proxy
 * `/api/n8n` passou a TIRAR o token da resposta de login e guardá-lo num cookie HttpOnly — logo
 * `res.token` chega SEMPRE vazio ao JavaScript, e a Api recusava com "Token de autenticação
 * ausente". O token não é mais visível ao JS de propósito; então quem fala com a Api tem de ser o
 * servidor, que enxerga o cookie.
 *
 * FUNCIONA EM QUALQUER NAVEGADOR: o segredo do pareamento é o `connection_uid` (na URL do console)
 * e a prova de identidade é o cookie de sessão. Como a própria página faz o login (email+senha ou
 * Google) ANTES de autorizar, o cookie nasce no navegador em que o link foi aberto — colar o link
 * num navegador novo e logar ali funciona igual. Nada depende de uma sessão pré-existente.
 *
 * SEGURANÇA: o token nunca transita pelo JS nem pelo corpo do request do cliente. O tenant só entra
 * como identificador; a Api revalida no N8N (device-auth-validate) que o usuário do token pertence
 * ao tenant antes de amarrar a conexão (SEC-11). Esta rota não decide nada — só transporta.
 */

const DEVICE_API_URL =
  process.env.DEVICE_API_URL ||
  process.env.NEXT_PUBLIC_DEVICE_API_URL ||
  'https://api.example.com'

interface CorpoAutorizacao {
  connection_uid?: unknown
  tenant_uid?: unknown
  tenant_id?: unknown
  user_id?: unknown
  user_name?: unknown
  user_email?: unknown
}

export async function POST(req: NextRequest) {
  // 1. Token vem do cookie HttpOnly — nunca do corpo. Sem cookie = sem sessão neste navegador.
  const token = req.cookies.get(NOME_COOKIE)?.value
  if (!token || !pareceJwt(token)) {
    return NextResponse.json(
      { message: 'Sessão não encontrada. Faça login novamente nesta janela e tente de novo.' },
      { status: 401 },
    )
  }

  let body: CorpoAutorizacao
  try {
    body = (await req.json()) as CorpoAutorizacao
  } catch {
    return NextResponse.json({ message: 'Corpo inválido.' }, { status: 400 })
  }

  if (typeof body.connection_uid !== 'string' || !body.connection_uid.trim()) {
    return NextResponse.json({ message: 'connection_uid ausente na requisição.' }, { status: 400 })
  }

  // 2. Repassa para a Api com o token AUTORITATIVO do cookie. tenant_uid/tenant_id identificam o
  //    workspace escolhido; user_* são fallback (a validação no N8N tem precedência sobre eles).
  try {
    const resp = await fetch(`${DEVICE_API_URL}/webhook/device-auth`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        token,
        connection_uid: body.connection_uid,
        tenant_uid: body.tenant_uid,
        tenant_id: body.tenant_id,
        user_id: body.user_id,
        user_name: body.user_name,
        user_email: body.user_email,
      }),
      cache: 'no-store',
    })

    // Espelha o status e a mensagem real da Api (ex.: "Usuário não autorizado para este workspace")
    // para a página conseguir mostrar o motivo em vez de um erro genérico.
    let corpo: unknown = null
    try { corpo = await resp.json() } catch { /* corpo não-JSON: segue com null */ }
    return NextResponse.json(corpo ?? { ok: resp.ok }, { status: resp.status })
  } catch {
    // Api fora do ar / rede: fail-closed, não finge sucesso.
    return NextResponse.json(
      { message: 'Não foi possível falar com o servidor de autorização. Tente novamente.' },
      { status: 502 },
    )
  }
}
