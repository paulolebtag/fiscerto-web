import { NextRequest, NextResponse } from 'next/server'
import { NOME_COOKIE, opcoesCookie, pareceJwt } from '@/lib/session-cookie'

/**
 * A2.7 — cria e apaga o cookie HttpOnly de sessão.
 *
 * O caminho normal (login/registro) nem passa por aqui: o proxy `/api/n8n` já tira o token da
 * resposta e grava o cookie, então o JavaScript nunca vê a credencial. Esta rota existe para os
 * dois casos em que aquilo não alcança:
 *
 *  1. **Retorno do OAuth do Google.** O N8N redireciona para `/auth/callback?token=…`, então o
 *     token chega pela URL e o JS inevitavelmente o enxerga. O melhor possível aqui é converter
 *     em cookie na hora e tirar da URL — a exposição fica em segundos em vez de 72 horas.
 *     ⚠️ Isto é uma **redução de dano, não uma correção**: enquanto o token vier na URL, ele
 *     passa pelo histórico do navegador e pode aparecer em `Referer`. Corrigir de verdade é
 *     mudar o flow do Google para devolver um código de troca — item à parte.
 *  2. **`logout()` que não passa pelo backend** (exclusão de conta, e a sessão que expira sozinha
 *     quando o `/auth/me` falha). Sem isto o cookie sobreviveria à saída.
 *
 * Sobre o POST aceitar um token qualquer: ele só grava um cookie **no navegador de quem chamou**,
 * com uma credencial que a pessoa já tinha em mãos. Quem decide se ela vale continua sendo o
 * backend, a cada requisição. Não há privilégio novo aqui.
 */

export async function POST(req: NextRequest) {
  let token: unknown
  try {
    token = (await req.json())?.token
  } catch {
    return NextResponse.json({ error: 'corpo inválido' }, { status: 400 })
  }

  if (typeof token !== 'string' || !pareceJwt(token)) {
    return NextResponse.json({ error: 'token inválido' }, { status: 400 })
  }

  const res = NextResponse.json({ ok: true })
  res.cookies.set(NOME_COOKIE, token, opcoesCookie(process.env.NODE_ENV === 'production'))
  return res
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true })
  // `maxAge: 0` com as MESMAS opções (path/secure/sameSite) — cookie só é apagado por um Set-Cookie
  // que bata com o original. Um path diferente aqui deixaria o cookie vivo em silêncio.
  res.cookies.set(NOME_COOKIE, '', {
    ...opcoesCookie(process.env.NODE_ENV === 'production'),
    maxAge: 0,
  })
  return res
}
