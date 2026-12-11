/**
 * P6.3 — converte a URL que o admin colou na URL de EMBED do player.
 *
 * Existe porque ninguém cola link de embed: cola o link da barra do navegador
 * (`youtube.com/watch?v=...`) ou o encurtado (`youtu.be/...`). Embutir esses direto num iframe
 * não funciona — o YouTube recusa e a aula aparece em branco.
 *
 * Também é a última barreira antes do `<iframe src>`: só devolve URL de domínio conhecido. Se
 * um dia alguém gravar `javascript:` ou um host qualquer no banco, aqui vira `null` e a tela
 * mostra um link em vez de embutir. O backend já filtra `http(s)` na entrada; isto é o cinto
 * além do suspensório, porque o custo de errar aqui é execução de script na sessão do usuário.
 */

const YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'youtu.be',
  'www.youtube-nocookie.com',
])
const VIMEO_HOSTS = new Set(['vimeo.com', 'www.vimeo.com', 'player.vimeo.com'])

/** Só dígitos/letras/-/_ — o id vai para dentro de uma URL, então nada de caractere solto. */
function idSeguro(valor: string): string | null {
  const limpo = valor.trim().replace(/^\/+/, '').split('/')[0].split('?')[0]
  return /^[A-Za-z0-9_-]{5,64}$/.test(limpo) ? limpo : null
}

/** URL de embed, ou null quando não dá para embutir com segurança. */
export function urlDeEmbed(bruta: string | null | undefined): string | null {
  if (!bruta) return null

  let u: URL
  try {
    u = new URL(bruta)
  } catch {
    return null
  }
  // `javascript:` e `data:` nunca chegam a um iframe nosso
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null

  const host = u.hostname.toLowerCase()

  if (YOUTUBE_HOSTS.has(host)) {
    // youtu.be/<id>  ·  youtube.com/watch?v=<id>  ·  youtube.com/embed/<id>
    const id =
      host === 'youtu.be'
        ? idSeguro(u.pathname)
        : idSeguro(u.searchParams.get('v') ?? '') ??
          (u.pathname.startsWith('/embed/') ? idSeguro(u.pathname.slice(7)) : null)
    return id ? `https://www.youtube-nocookie.com/embed/${id}` : null
  }

  if (VIMEO_HOSTS.has(host)) {
    const id = idSeguro(u.pathname)
    return id && /^\d+$/.test(id) ? `https://player.vimeo.com/video/${id}` : null
  }

  return null
}

/** "12:34" a partir de segundos; vazio quando a duração não foi informada. */
export function duracaoLegivel(segundos: number | null | undefined): string {
  if (!segundos || segundos <= 0) return ''
  const m = Math.floor(segundos / 60)
  const s = segundos % 60
  return `${m}:${String(s).padStart(2, '0')}`
}
