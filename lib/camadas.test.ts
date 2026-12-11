// U7.5-BUG — o tooltip aparecia cortado pela metade, escondido atrás da barra de abas.
//
// A causa não era posicionamento (persegui `side` uma vez, à toa): eram DUAS escalas de z-index
// convivendo no mesmo app. O shadcn põe `z-50` em todo overlay portalado; os tokens do Hubfiscal
// definem `--z-sticky: 100`. Qualquer barra sticky, portanto, pinta POR CIMA de qualquer tooltip.
//
// Pior: a `.hf-tooltip` da `components.css` já usava `--z-tooltip` (1200). O DS tinha duas
// implementações do MESMO componente discordando sobre a própria camada.
//
// Este teste existe porque o erro volta sozinho: basta alguém colar a versão nova de um
// componente shadcn (que vem com `z-50` de fábrica) por cima do arquivo.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const RAIZ = join(__dirname, '..')
const ler = (p: string) => readFileSync(join(RAIZ, p), 'utf8')

/**
 * Lê TODOS os tokens de camada de uma vez, com regex LITERAL.
 *
 * A primeira versão montava a regex com `new RegExp(\`--z-${nome}:\s*(\d+)\`)` e não casava
 * nunca: num template literal, `\s` perde a barra e vira só `s`. É a mesma armadilha do `\b` que
 * já virou byte 0x08 em heredoc aqui três vezes — por isso agora a regex é literal, e o teste
 * exige encontrar pelo menos um token (senão um erro de leitura passaria como "tudo certo").
 */
function camadas(): Record<string, number> {
  const fonte = ler('app/styles/tokens.css')
  const saida: Record<string, number> = {}
  for (const [, nome, valor] of fonte.matchAll(/--z-([a-z]+):\s*(\d+)/g)) {
    if (!(nome in saida)) saida[nome] = Number(valor)
  }
  return saida
}

describe('camadas (z-index) do Design System', () => {
  it('o tooltip usa o token --z-tooltip, não o z-50 do shadcn', () => {
    const fonte = ler('components/ui/tooltip.tsx')
    const classe = fonte.slice(fonte.indexOf('TooltipPrimitive.Content'))
    expect(classe).toContain('z-[var(--z-tooltip)]')
    expect(classe).not.toMatch(/"z-50 /)
  })

  it('--z-tooltip está acima de --z-sticky (senão o conserto não conserta nada)', () => {
    const z = camadas()
    expect(Object.keys(z).length).toBeGreaterThan(3)
    expect(z.tooltip).toBeGreaterThan(z.sticky)
    expect(z.tooltip).toBeGreaterThan(z.modal)
  })

  it('as duas implementações de tooltip concordam sobre a camada', () => {
    // A `.hf-tooltip` (CSS puro) e o componente React precisam ficar na MESMA camada — foi a
    // divergência entre as duas que escondeu o bug.
    expect(ler('app/styles/components.css')).toContain('z-index: var(--z-tooltip)')
    expect(ler('components/ui/tooltip.tsx')).toContain('z-[var(--z-tooltip)]')
  })

  it('nenhuma barra sticky do app crava um z numérico', () => {
    // Um z cravado maior que o token voltaria a cobrir o tooltip, e o token deixaria de ser a
    // fonte da verdade sem ninguém perceber.
    for (const arq of ['components/layout/AppTopbar.tsx', 'components/layout/WorkTabs.tsx']) {
      const fonte = ler(arq)
      expect(fonte).toContain('z-[var(--z-sticky)]')
      expect(fonte).not.toMatch(/sticky[^"]*\sz-\d{2,}/)
    }
  })
})
