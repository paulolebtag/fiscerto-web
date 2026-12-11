// Guarda contra um erro que eu cometi DUAS vezes no mesmo dia: usar `<Icon name="pin">` e
// `<Icon name="message-circle">`, nomes que não existem no set.
//
// O `tsc` não pega — o `name` aceita string — e o React não reclama: a página simplesmente
// renderiza um espaço em branco. Só se descobre olhando a tela, e mesmo assim é fácil não notar
// um ícone faltando ao lado de um texto.
//
// Este teste varre o código de verdade e falha citando o arquivo e o nome inválido.
import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

const RAIZ = join(__dirname, '..')
const PASTAS = ['app', 'components']
const IGNORAR = new Set(['node_modules', '.next', 'dist'])

function arquivos(dir: string): string[] {
  const saida: string[] = []
  for (const nome of readdirSync(dir)) {
    if (IGNORAR.has(nome)) continue
    const caminho = join(dir, nome)
    if (statSync(caminho).isDirectory()) saida.push(...arquivos(caminho))
    else if (nome.endsWith('.tsx') || nome.endsWith('.ts')) saida.push(caminho)
  }
  return saida
}

/** Nomes declarados no ICONS de components/ui/icon.tsx. */
function nomesDisponiveis(): Set<string> {
  const fonte = readFileSync(join(RAIZ, 'components/ui/icon.tsx'), 'utf8')
  const nomes = new Set<string>()
  for (const m of fonte.matchAll(/^ {2}"?([a-zA-Z0-9-]+)"?:\s/gm)) nomes.add(m[1])
  return nomes
}

describe('nomes de ícone usados no app', () => {
  it('o set de ícones foi lido corretamente', () => {
    const disponiveis = nomesDisponiveis()
    // sanity: se a extração quebrar, o teste passaria vazio e não protegeria nada
    expect(disponiveis.size).toBeGreaterThan(30)
    expect(disponiveis.has('bell')).toBe(true)
  })

  it('todo <Icon name="..."> aponta para um ícone que existe', () => {
    const disponiveis = nomesDisponiveis()
    const invalidos: string[] = []

    for (const pasta of PASTAS) {
      for (const arquivo of arquivos(join(RAIZ, pasta))) {
        const fonte = readFileSync(arquivo, 'utf8')
        for (const m of fonte.matchAll(/<Icon\s+name="([^"]+)"/g)) {
          const nome = m[1]
          if (!disponiveis.has(nome)) {
            invalidos.push(`${arquivo.replace(RAIZ, '')}: "${nome}"`)
          }
        }
      }
    }

    expect(invalidos).toEqual([])
  })
})


// ---------------------------------------------------------------------------
// Prop `icon` que aceita ReactNode e recebe STRING.
//
// `EmptyState` (e outros do DS) declaram `icon?: React.ReactNode`. String É um ReactNode
// válido, então o `tsc` aprova e o React renderiza a PALAVRA: apareceu "users" escrito dentro
// do círculo do estado vazio, em produção, na tela de indicação.
//
// É primo do teste acima: lá o nome do ícone não existia e nada aparecia; aqui o nome existe,
// mas foi passado no lugar errado e aparece como texto.
// ---------------------------------------------------------------------------
describe('prop icon com string literal', () => {
  it('nenhum componente do DS recebe `icon="..."` como texto', () => {
    const problemas: string[] = []
    for (const arq of arquivos(join(RAIZ, 'app')).concat(arquivos(join(RAIZ, 'components')))) {
      const fonte = readFileSync(arq, 'utf8')
      // Só interessa em componentes cuja prop `icon` é ReactNode (não os que pedem o NOME).
      for (const comp of ['EmptyState', 'PageHeader', 'Section']) {
        const re = new RegExp('<' + comp + '[^>]*?icon="([^"]+)"', 'gs')
        for (const m of fonte.matchAll(re)) {
          problemas.push(arq.replace(RAIZ, '') + ': <' + comp + ' icon="' + m[1] + '">')
        }
      }
    }
    expect(problemas).toEqual([])
  })
})
