import { NextRequest, NextResponse } from 'next/server'

// Proxy same-origin da FOTO do produto (F1.2).
// Fluxo: browser → esta rota (Vercel) → webhook N8N (público) → MinIO (rede
// interna do EasyPanel, bucket privado `produtos`, objeto `<GTIN>.jpg`).
// O MinIO NUNCA é exposto ao browser; a credencial S3 vive só no N8N.
// Sem imagem / GTIN inválido → 404 (o front cai no empty-state).

const N8N_BASE = process.env.N8N_INTERNAL_URL || 'https://n8n.example.com/webhook'

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ gtin: string }> },
) {
  const { gtin } = await params
  // GTIN = só dígitos, 8–14 (EAN-8/12/13/14). "SEM GTIN" etc. → sem foto.
  const digits = (gtin || '').replace(/\D/g, '')
  if (digits.length < 8 || digits.length > 14) {
    return new NextResponse(null, { status: 404 })
  }

  try {
    const headers: Record<string, string> = {}
    // Opcional: só se o webhook do N8N estiver protegido por X-API-Key.
    const key = process.env.N8N_PRODUCT_IMAGE_KEY
    if (key) headers['X-API-Key'] = key

    const res = await fetch(`${N8N_BASE}/product-image?gtin=${digits}`, {
      headers,
      cache: 'no-store',
    })

    if (!res.ok) return new NextResponse(null, { status: 404 })

    const contentType = res.headers.get('content-type') || 'image/jpeg'
    const buf = await res.arrayBuffer()
    if (buf.byteLength === 0) return new NextResponse(null, { status: 404 })

    return new NextResponse(buf, {
      status: 200,
      headers: {
        'content-type': contentType,
        // Cacheia no browser/CDN — produto muda de foto raramente.
        'cache-control': 'public, max-age=86400, stale-while-revalidate=604800',
      },
    })
  } catch {
    return new NextResponse(null, { status: 404 })
  }
}
