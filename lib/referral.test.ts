// G8.1 — o código de indicação atravessa TRÊS telas entre o clique no link e a conta existir
// (landing → cadastro → verificação → login). Quase tudo aqui é sobre não perder o código nessa
// travessia, e sobre não insistir eternamente quando o backend já disse não.
import { describe, it, expect } from 'vitest'
import {
  normalizarCodigo, codigoDaUrl, guardar, lerGuardado, limpar, CHAVE_REF,
  deveDesistir, montarLink, resumoEmTexto,
} from './referral'

function armazemFake(inicial: Record<string, string> = {}) {
  const dados = { ...inicial }
  return {
    dados,
    getItem: (k: string) => dados[k] ?? null,
    setItem: (k: string, v: string) => { dados[k] = v },
    removeItem: (k: string) => { delete dados[k] },
  }
}

function armazemQueEstoura() {
  return {
    getItem: () => { throw new Error('bloqueado') },
    setItem: () => { throw new Error('bloqueado') },
    removeItem: () => { throw new Error('bloqueado') },
  }
}

describe('normalizarCodigo', () => {
  it('sobe para maiúscula e joga fora o resto', () => {
    expect(normalizarCodigo(' hf7k2m9x ')).toBe('HF7K2M9X')
    expect(normalizarCodigo('hf-7k2m/9x')).toBe('HF7K2M9X')
  })

  it('corta em 12 — ninguém manda um megabyte de "código"', () => {
    expect(normalizarCodigo('A'.repeat(500))).toHaveLength(12)
  })

  it('nada vira string vazia, nunca null', () => {
    for (const v of [null, undefined, '', '   ', '###']) expect(normalizarCodigo(v)).toBe('')
  })
})

describe('codigoDaUrl', () => {
  it('lê ?ref=', () => {
    expect(codigoDaUrl('?ref=HF7K2M9X')).toBe('HF7K2M9X')
    expect(codigoDaUrl('ref=hf7k2m9x&utm_source=x')).toBe('HF7K2M9X')
  })

  it('aceita ?indicacao= também', () => {
    // É o que uma pessoa escreve à mão ao montar o link. Perder a atribuição por causa do nome
    // do parâmetro seria um jeito bobo de falhar.
    expect(codigoDaUrl('?indicacao=HF7K2M9X')).toBe('HF7K2M9X')
  })

  it('URL sem código não inventa nada', () => {
    expect(codigoDaUrl('?utm_source=instagram')).toBe('')
    expect(codigoDaUrl('')).toBe('')
    expect(codigoDaUrl(null)).toBe('')
  })
})

describe('guardar', () => {
  it('guarda o código para depois do cadastro', () => {
    const a = armazemFake()
    expect(guardar(a, 'hf7k2m9x')).toBe('HF7K2M9X')
    expect(a.dados[CHAVE_REF]).toBe('HF7K2M9X')
  })

  it('NÃO sobrescreve: primeiro a chegar ganha', () => {
    // Quem veio pelo link do João e depois passou pela landing genérica continua sendo indicação
    // do João — a mesma regra que o backend aplica com o UNIQUE.
    const a = armazemFake({ [CHAVE_REF]: 'PRIMEIRO1' })
    expect(guardar(a, 'SEGUNDO2')).toBe('PRIMEIRO1')
    expect(a.dados[CHAVE_REF]).toBe('PRIMEIRO1')
  })

  it('código vazio não apaga o que já estava guardado', () => {
    const a = armazemFake({ [CHAVE_REF]: 'HF7K2M9X' })
    expect(guardar(a, '')).toBe('')
    expect(a.dados[CHAVE_REF]).toBe('HF7K2M9X')
  })

  it('armazenamento bloqueado não derruba o cadastro', () => {
    // Perder a atribuição é ruim; quebrar o cadastro de quem navega em janela anônima é pior.
    expect(() => guardar(armazemQueEstoura(), 'HF7K2M9X')).not.toThrow()
    expect(guardar(armazemQueEstoura(), 'HF7K2M9X')).toBe('')
  })
})

describe('lerGuardado / limpar', () => {
  it('lê e limpa', () => {
    const a = armazemFake({ [CHAVE_REF]: 'HF7K2M9X' })
    expect(lerGuardado(a)).toBe('HF7K2M9X')
    limpar(a)
    expect(lerGuardado(a)).toBe('')
  })

  it('lixo guardado à mão sai SANITIZADO, não validado', () => {
    // `<script>` vira `SCRIPT`: inofensivo, e o backend recusa com `codigo_invalido`.
    // De propósito não conferimos o FORMATO aqui — quem sabe o que é um código válido é o
    // backend, e duplicar essa regra no front é justamente o que a regra de ouro proíbe.
    // O que o front garante é só que nada estranho chega ao banco.
    expect(lerGuardado(armazemFake({ [CHAVE_REF]: '<script>' }))).toBe('SCRIPT')
    expect(lerGuardado(armazemFake({ [CHAVE_REF]: '<>/"' }))).toBe('')
  })

  it('nenhum dos dois estoura com armazenamento bloqueado', () => {
    expect(lerGuardado(armazemQueEstoura())).toBe('')
    expect(() => limpar(armazemQueEstoura())).not.toThrow()
  })
})

describe('deveDesistir', () => {
  it('desiste do que não vai mudar', () => {
    for (const m of ['autoindicacao', 'ja_atribuido', 'codigo_invalido', 'fora_da_janela']) {
      expect(deveDesistir(m)).toBe(true)
    }
  })

  it('NÃO desiste de falha de rede nem de programa desligado', () => {
    // Rede cai e volta; programa desligado pode ser religado. Desistir aqui apagaria uma
    // indicação legítima por causa de um problema temporário.
    expect(deveDesistir('programa_desligado')).toBe(false)
    expect(deveDesistir('desconhecido')).toBe(false)
    expect(deveDesistir(null)).toBe(false)
    expect(deveDesistir('')).toBe(false)
  })
})

describe('montarLink', () => {
  it('monta o link de cadastro', () => {
    expect(montarLink('HF7K2M9X')).toBe('https://app.example.com/register?ref=HF7K2M9X')
  })

  it('respeita a origem do navegador (preview/localhost)', () => {
    expect(montarLink('HF7K2M9X', 'http://localhost:3000/'))
      .toBe('http://localhost:3000/register?ref=HF7K2M9X')
  })

  it('sem código não devolve link quebrado', () => {
    expect(montarLink('')).toBe('')
    expect(montarLink(null)).toBe('')
  })
})

describe('resumoEmTexto', () => {
  it('estado vazio ganha frase, não contagem', () => {
    // "0 pendentes · 0 recompensadas" lê como erro de carregamento.
    expect(resumoEmTexto({ pendentes: 0, recompensadas: 0, creditos_ganhos: 0 }))
      .toBe('Você ainda não tem indicações.')
    expect(resumoEmTexto(null)).toBe('Você ainda não tem indicações.')
  })

  it('singular e plural', () => {
    expect(resumoEmTexto({ pendentes: 1, recompensadas: 0, creditos_ganhos: 0 }))
      .toBe('1 aguardando o primeiro pagamento')
    expect(resumoEmTexto({ pendentes: 0, recompensadas: 1, creditos_ganhos: 50 }))
      .toBe('1 indicação já rendeu crédito')
    expect(resumoEmTexto({ pendentes: 2, recompensadas: 3, creditos_ganhos: 150 }))
      .toBe('3 indicações já renderam crédito · 2 aguardando o primeiro pagamento')
  })
})
