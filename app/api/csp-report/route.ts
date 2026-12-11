/**
 * F1.2 — recebe as violações da CSP do navegador e as encaminha ao N8N.
 *
 * Por que existe uma rota própria em vez de apontar o `report-uri` direto para o N8N:
 *
 *  1. **A chave do gateway não pode ir para o navegador.** O `report-uri` é público — está no
 *     header, qualquer um lê. Aqui a chave é injetada no servidor, como no proxy `/api/n8n`.
 *  2. **O navegador não repete.** Se o destino falha, o relatório se perde. Então este endpoint
 *     nunca devolve erro: responde 204 sempre e engole o problema, porque um retry inexistente
 *     não melhora nada e um 500 só encheria o console de quem está navegando.
 *
 * Este endpoint é **público por natureza** — o navegador reporta sem sessão. A defesa não é
 * autenticação: é o formato (o flow N8N corta tamanhos, exige diretiva de uma lista fechada e
 * faz `ON CONFLICT DO UPDATE` que só incrementa). Lixo enviado à mão vira, no pior caso, uma
 * linha a mais com contador.
 */

// Mesma base e mesmo header do proxy `/api/n8n` — copiado de lá, não deduzido:
// errar o nome do header daria 403 em silêncio, e relatório perdido não reclama.
const N8N_BASE = process.env.N8N_INTERNAL_URL || 'https://n8n.example.com/webhook'
const CHAVE = process.env.N8N_FISCAL_AUDIT_LIST_KEY

/** Acima disto não é relatório de CSP — é alguém tentando usar o endpoint como depósito. */
const MAX_BYTES = 16 * 1024

export async function POST(req: Request) {
  try {
    const bruto = await req.text()
    if (!bruto || bruto.length > MAX_BYTES) return new Response(null, { status: 204 })
    if (!CHAVE) return new Response(null, { status: 204 })

    // `JSON.parse` aqui só para não repassar corpo inválido adiante; o N8N valida o conteúdo.
    let corpo: unknown
    try {
      corpo = JSON.parse(bruto)
    } catch {
      return new Response(null, { status: 204 })
    }

    // Sem `await`: o navegador não espera resposta útil e segurar a conexão só atrasa a página.
    // O `catch` vazio é deliberado — perder um relatório é aceitável; quebrar a navegação não.
    void fetch(`${N8N_BASE}/csp-report`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-API-Key': CHAVE },
      body: JSON.stringify(corpo),
    }).catch(() => {})

    return new Response(null, { status: 204 })
  } catch {
    return new Response(null, { status: 204 })
  }
}
