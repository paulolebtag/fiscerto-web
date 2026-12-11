import { api } from '@/lib/api'

/**
 * Leitura de um CATÁLOGO página a página.
 *
 * Catálogo aqui é a lista que alimenta um campo de formulário — atividades de um estado,
 * categorias de atividade. Ela é diferente de uma tabela na tela em dois pontos:
 *
 *  1. o usuário precisa da lista INTEIRA. Um seletor que mostra 50 de 400 não é "paginado":
 *     é um seletor onde a opção certa some, e ninguém descobre por quê;
 *  2. em compensação, ela é pequena e muda pouco.
 *
 * Por isso o backend passou a ter um TETO (a regra da casa: nenhuma query pode devolver o que
 * quer que a tabela tenha virado) e quem chama passou a ler página a página até acabar. O
 * resultado é o mesmo de antes para quem usa a tela; o que deixou de existir é a possibilidade
 * de uma consulta sem limite.
 *
 * `maxPaginas` é rede de segurança contra laço infinito: um backend que responda `has_more`
 * sempre true travaria a tela. Preferimos uma lista incompleta e um aviso no console a uma
 * página congelada.
 */
export async function buscarCatalogo<T>(
  caminho: string,
  campo: string,
  opcoes: { tamanhoPagina?: number; maxPaginas?: number } = {},
): Promise<T[]> {
  const tamanhoPagina = opcoes.tamanhoPagina ?? 500
  const maxPaginas = opcoes.maxPaginas ?? 10
  const todos: T[] = []
  let offset = 0

  for (let pagina = 0; pagina < maxPaginas; pagina++) {
    const separador = caminho.includes('?') ? '&' : '?'
    const resposta = await api.get<Record<string, unknown>>(
      `${caminho}${separador}limit=${tamanhoPagina}&offset=${offset}`,
    )
    const lote = resposta?.[campo]
    // Formato inesperado (ou backend ainda não paginado devolvendo outra coisa): para aqui em
    // vez de girar. Melhor devolver o que veio do que insistir às cegas.
    if (!Array.isArray(lote)) break
    todos.push(...(lote as T[]))

    // `has_more` ausente = backend antigo, que devolveu tudo de uma vez: encerra na 1ª volta.
    if (resposta.has_more !== true) return todos
    offset += tamanhoPagina

    if (pagina === maxPaginas - 1) {
      console.warn(
        `[catalogo] teto de ${maxPaginas} páginas atingido em ${caminho}; a lista pode estar incompleta.`,
      )
    }
  }

  return todos
}
