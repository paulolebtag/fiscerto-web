// Testa lib/catalogo.ts — a leitura página a página dos catálogos que alimentam os seletores
// de formulário (atividades, categorias de atividade).
//
// Os casos aqui não são hipotéticos: cada um é um jeito de a lista chegar INCOMPLETA sem que
// nada exploda. Um seletor com a opção faltando não parece um bug — parece que o sistema não
// tem aquela atividade.
import { describe, it, expect, beforeEach, vi } from 'vitest'

const get = vi.fn()
vi.mock('@/lib/api', () => ({ api: { get: (p: string) => get(p) } }))

// Import estático depois do mock: o vi.mock é içado pelo vitest, então isto é seguro.
import { buscarCatalogo } from './catalogo'

beforeEach(() => { get.mockReset() })

describe('buscarCatalogo', () => {
  it('junta as páginas até has_more virar falso', async () => {
    get.mockResolvedValueOnce({ activities: [1, 2], has_more: true })
    get.mockResolvedValueOnce({ activities: [3], has_more: false })

    const r = await buscarCatalogo<number>('/activities-list?uf=GO', 'activities', {
      tamanhoPagina: 2,
    })

    expect(r).toEqual([1, 2, 3])
    expect(get).toHaveBeenNthCalledWith(1, '/activities-list?uf=GO&limit=2&offset=0')
    expect(get).toHaveBeenNthCalledWith(2, '/activities-list?uf=GO&limit=2&offset=2')
  })

  it('usa `?` quando o caminho ainda não tem query string', async () => {
    get.mockResolvedValueOnce({ categories: [], has_more: false })
    await buscarCatalogo('/activity-category-list', 'categories')
    expect(get).toHaveBeenCalledWith('/activity-category-list?limit=500&offset=0')
  })

  it('encerra na primeira volta contra um backend ainda não paginado (sem has_more)', async () => {
    // Sem esta guarda o laço giraria pedindo offsets que o backend ignora, devolvendo a MESMA
    // lista repetida N vezes — e o seletor mostraria cada atividade 10 vezes.
    get.mockResolvedValue({ activities: [1, 2, 3] })
    const r = await buscarCatalogo<number>('/activities-list', 'activities')
    expect(r).toEqual([1, 2, 3])
    expect(get).toHaveBeenCalledTimes(1)
  })

  it('para quando o campo não é lista, em vez de girar às cegas', async () => {
    get.mockResolvedValue({ erro: 'xpto', has_more: true })
    const r = await buscarCatalogo('/activities-list', 'activities')
    expect(r).toEqual([])
    expect(get).toHaveBeenCalledTimes(1)
  })

  it('respeita o teto de páginas mesmo com has_more sempre verdadeiro', async () => {
    // Backend teimoso: has_more nunca fica falso. Sem teto a tela congelava.
    get.mockResolvedValue({ activities: [1], has_more: true })
    const avisos = vi.spyOn(console, 'warn').mockImplementation(() => {})

    const r = await buscarCatalogo<number>('/activities-list', 'activities', {
      tamanhoPagina: 1, maxPaginas: 3,
    })

    expect(get).toHaveBeenCalledTimes(3)
    expect(r).toEqual([1, 1, 1])
    expect(avisos).toHaveBeenCalled()
    avisos.mockRestore()
  })
})
