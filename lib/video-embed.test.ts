// P6.3 — o que pode e o que NÃO pode virar `<iframe src>`.
// Isto é fronteira de segurança: uma URL errada aqui vira execução de script na sessão do
// usuário. Por isso o teste cobre mais o que deve ser RECUSADO do que o que deve passar.
import { describe, it, expect } from 'vitest'
import { urlDeEmbed, duracaoLegivel } from './video-embed'

describe('urlDeEmbed — formatos que as pessoas realmente colam', () => {
  it('link normal do YouTube', () => {
    expect(urlDeEmbed('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe(
      'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ',
    )
  })

  it('link encurtado youtu.be', () => {
    expect(urlDeEmbed('https://youtu.be/dQw4w9WgXcQ')).toBe(
      'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ',
    )
  })

  it('link já em formato embed', () => {
    expect(urlDeEmbed('https://www.youtube.com/embed/dQw4w9WgXcQ')).toContain('/embed/dQw4w9WgXcQ')
  })

  it('ignora parâmetros extras da barra de endereço', () => {
    expect(urlDeEmbed('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42s&list=PL1')).toBe(
      'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ',
    )
  })

  it('Vimeo por id numérico', () => {
    expect(urlDeEmbed('https://vimeo.com/123456789')).toBe('https://player.vimeo.com/video/123456789')
  })
})

describe('urlDeEmbed — o que precisa ser RECUSADO', () => {
  it.each([
    ['javascript:alert(1)', 'protocolo perigoso'],
    ['data:text/html,<script>alert(1)</script>', 'data: url'],
    ['https://exemplo-malicioso.com/video', 'host desconhecido'],
    ['https://youtube.com.attacker.io/watch?v=abc', 'host que só PARECE youtube'],
    ['não é url', 'texto solto'],
    ['', 'vazio'],
  ])('recusa %s (%s)', (entrada) => {
    expect(urlDeEmbed(entrada)).toBeNull()
  })

  it('recusa nulo e indefinido sem estourar', () => {
    expect(urlDeEmbed(null)).toBeNull()
    expect(urlDeEmbed(undefined)).toBeNull()
  })

  it('recusa id com caractere fora do alfabeto seguro', () => {
    // o id entra numa URL: aspas ou barra ali viram outra coisa
    expect(urlDeEmbed('https://www.youtube.com/watch?v=abc"><img')).toBeNull()
  })

  it('recusa Vimeo com id não numérico', () => {
    expect(urlDeEmbed('https://vimeo.com/channels/algo')).toBeNull()
  })
})

describe('duracaoLegivel', () => {
  it('formata minutos e segundos', () => {
    expect(duracaoLegivel(754)).toBe('12:34')
  })

  it('preenche o zero à esquerda', () => {
    expect(duracaoLegivel(65)).toBe('1:05')
  })

  it('duração ausente não vira "0:00"', () => {
    expect(duracaoLegivel(null)).toBe('')
    expect(duracaoLegivel(0)).toBe('')
  })
})
