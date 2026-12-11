// O menu apontava para uma rota que era só um REDIRECIONADOR, e o destino dele tinha ficado
// para trás: "Configurações globais" → `/master-settings` → `/settings` → `/settings/empresa`.
// Quem clicava caía na tela de Empresa sem entender por quê, e a tela real do master ficou
// inalcançável pelo menu.
//
// O `tsc` não vê isso (href é string), o lint também não, e a página existe — então nenhuma
// verificação automática do projeto pegava. Estes testes fecham as duas frestas:
//   1. href do menu que não corresponde a página nenhuma;
//   2. href do menu que aponta para uma página cujo único conteúdo é redirecionar.
import { describe, it, expect } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { NAV } from '../components/layout/nav'

const APP = join(__dirname, '..', 'app', '(app)')
// Algumas telas de tela-cheia moram FORA do grupo (app) (sem sidebar/max-w), na raiz app/.
// Ex.: /pesquisar-produto (PESQPROD). O href do menu ainda é válido — a página existe lá.
const APP_ROOT = join(__dirname, '..', 'app')

/** Todos os hrefs do menu, incluindo os filhos. */
function hrefsDoMenu(): string[] {
  const out: string[] = []
  for (const grupo of NAV) {
    for (const item of grupo.items) {
      out.push(item.href)
      for (const filho of item.children ?? []) out.push(filho.href)
    }
  }
  return out
}

/** Caminho do arquivo de página para um href, se existir. */
function arquivoDaPagina(href: string): string | null {
  const rel = href.replace(/^\//, '')
  for (const cand of [
    join(APP, rel, 'page.tsx'), join(APP, rel, 'page.ts'),
    join(APP_ROOT, rel, 'page.tsx'), join(APP_ROOT, rel, 'page.ts'),
  ]) {
    if (existsSync(cand)) return cand
  }
  return null
}

/**
 * Para onde a página redireciona, ou `null` se ela é uma tela de verdade.
 *
 * Redirecionar não é o problema — `/payments` → `/payments/mensalidades` é o padrão do Next e
 * está certo. O problema é a CORRENTE: `/master-settings` mandava para `/settings`, que mandava
 * para `/settings/empresa`. Dois saltos, e o destino final não tinha nada a ver com o menu.
 */
function destinoDoRedirect(caminho: string): string | null {
  const fonte = readFileSync(caminho, 'utf8')
  const m = /(?:redirect|router\.replace)\(\s*['"`]([^'"`]+)['"`]/.exec(fonte)
  if (!m) return null
  // Uma tela de verdade tem JSX; um stub de redirect devolve `null` ou nada.
  if (/return\s*\(?\s*</.test(fonte)) return null
  return m[1]
}

describe('rotas do menu lateral', () => {
  const hrefs = hrefsDoMenu()

  it('o menu não está vazio (senão os testes abaixo não provam nada)', () => {
    expect(hrefs.length).toBeGreaterThan(10)
  })

  it('todo item do menu aponta para uma página que existe', () => {
    const orfas = hrefs.filter((h) => !h.startsWith('http') && !arquivoDaPagina(h))
    expect(orfas).toEqual([])
  })

  it('nenhum item do menu leva a uma corrente de mais de um redirecionamento', () => {
    // Foi exatamente este o bug: `/master-settings` → `/settings` → `/settings/empresa`.
    // A página existia e respondia, então nada acusava — só o usuário, caindo na tela errada.
    const correntes: string[] = []
    for (const href of hrefs) {
      const arq = arquivoDaPagina(href)
      if (!arq) continue
      const destino = destinoDoRedirect(arq)
      if (!destino) continue                       // tela de verdade: nada a checar
      const arqDestino = arquivoDaPagina(destino)
      if (!arqDestino) {
        correntes.push(`${href} → ${destino} (destino não existe)`)
      } else if (destinoDoRedirect(arqDestino)) {
        correntes.push(`${href} → ${destino} → ${destinoDoRedirect(arqDestino)}`)
      }
    }
    expect(correntes).toEqual([])
  })

  it('"Configurações globais" leva à tela que o master realmente edita', () => {
    const item = NAV.flatMap((g) => g.items).find(
      (i) => i.label === 'Configurações globais',
    )
    expect(item?.href).toBe('/settings/sistema')
  })
})
