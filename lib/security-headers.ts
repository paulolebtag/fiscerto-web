/**
 * Headers de segurança do app (F1.1).
 *
 * O `next.config.ts` estava vazio: sem HSTS, sem anti-clickjacking, sem CSP. Este módulo é a
 * fonte única desses headers — separado do config para poder ser **testado** (lib/security-headers.test.ts).
 *
 * Duas decisões que vieram de dor alheia (playbook do Fiscal Rural):
 *  1. A CSP nasce em **Report-Only**. Lá ela foi promovida direto a enforce e derrubou a produção,
 *     porque o Next não propaga nonce aos próprios scripts inline. Vira enforce no F1.2, depois de
 *     ler os relatórios.
 *  2. `img-src` aceita **qualquer https**: o logo do whitelabel é uma URL que o próprio tenant
 *     cadastra (hoje um há apontando para o gstatic). Lista fixa quebraria o logo de todo mundo.
 */

export interface DestinosExternos {
  /** Base do N8N (o proxy /api/n8n fala com ele pelo servidor, mas o browser pode chamar direto em alguns pontos). */
  api?: string;
  /** API do device/Desktop. */
  device?: string;
  /** Canal realtime (wss). */
  realtime?: string;
}

/** Extrai a origem (esquema + host) de uma URL; devolve null se não der para entender. */
function origem(url?: string): string | null {
  const v = (url ?? "").trim();
  if (!v) return null;
  try {
    const u = new URL(v);
    return `${u.protocol}//${u.host}`;
  } catch {
    return null;
  }
}

// Google Analytics 4 (G8.3): o gtag.js vem do googletagmanager e os pings vão pro
// google-analytics/analytics.google. Liberado aqui pra a CSP não quebrar o GA quando
// virar enforce (F1.2). img-src já aceita qualquer https (pixel de coleta coberto).
const GA_SCRIPT = "https://www.googletagmanager.com";
const GA_CONNECT = [
  "https://www.googletagmanager.com",
  "https://www.google-analytics.com",
  "https://*.google-analytics.com",
  "https://*.analytics.google.com",
];

// Cloudflare Turnstile (A2.5): api.js vem de challenges.cloudflare.com e o widget é um
// iframe do mesmo host (por isso frame-src). Sem site key configurada o widget nem carrega,
// mas liberar aqui deixa a CSP pronta pro enforce (F1.2).
const TURNSTILE = "https://challenges.cloudflare.com";

// P6.3 Academia — os vídeos NÃO são hospedados aqui: o banco guarda só a URL do provedor e a
// tela embute um <iframe>. Sem estes domínios no frame-src o player fica em branco, e o erro
// só aparece com a CSP em enforce (F1.2) — ou seja, tarde demais.
const PLAYERS_VIDEO = [
  "https://www.youtube.com",
  "https://www.youtube-nocookie.com",
  "https://player.vimeo.com",
].join(" ");

export function buildCsp(destinos: DestinosExternos = {}): string {
  const conecta = [
    "'self'",
    origem(destinos.api),
    origem(destinos.device),
    origem(destinos.realtime),
    ...GA_CONNECT,
    TURNSTILE,
  ].filter(Boolean) as string[];

  const diretivas: Record<string, string> = {
    "default-src": "'self'",
    // 'unsafe-inline' é obrigatório: o <head> tem o script anti-flash que aplica a paleta antes
    // do paint. 'unsafe-eval' fica de fora — se algo quebrar, aparece no relatório antes do enforce.
    "script-src": `'self' 'unsafe-inline' ${GA_SCRIPT} ${TURNSTILE}`,
    "style-src": "'self' 'unsafe-inline'",
    // Logo do tenant + fotos de produto (MinIO) são URLs arbitrárias.
    "img-src": "'self' data: blob: https:",
    "font-src": "'self' data:",
    "connect-src": [...new Set(conecta)].join(" "),
    "media-src": "'self'",
    // Turnstile renderiza o desafio num iframe de challenges.cloudflare.com.
    "frame-src": `'self' ${TURNSTILE} ${PLAYERS_VIDEO}`,
    "frame-ancestors": "'self'",
    "object-src": "'none'",
    "base-uri": "'self'",
    "form-action": "'self'",
    // Sem isto, `worker-src` cai no `default-src 'self'` e um worker criado a partir de blob:
    // (o Next usa em alguns caminhos) morre — só que só em enforce, quando já é tarde.
    "worker-src": "'self' blob:",
    // F1.2 — para onde as violações são reportadas. A CSP ficou semanas em Report-Only SEM isto:
    // as violações só existiam no console de quem abrisse o DevTools, e as que derrubam produção
    // acontecem no navegador dos OUTROS, num fluxo que ninguém reproduz localmente.
    // `report-uri` é obsoleto mas é o que a maioria ainda envia; `report-to` é o substituto.
    // Os dois juntos, de propósito — cobrir só um deixa metade dos navegadores em silêncio,
    // e silêncio aqui se parece com "nenhuma violação".
    "report-uri": "/api/csp-report",
    "report-to": "csp",
  };

  return Object.entries(diretivas)
    .map(([k, v]) => `${k} ${v}`)
    .join("; ");
}

export function buildSecurityHeaders(
  destinos: DestinosExternos = {},
  opcoes: { enforce?: boolean } = {},
): { key: string; value: string }[] {
  return [
    {
      key: "Strict-Transport-Security",
      value: "max-age=31536000; includeSubDomains",
    },
    { key: "X-Frame-Options", value: "SAMEORIGIN" },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    {
      key: "Permissions-Policy",
      value: "camera=(), microphone=(), geolocation=(), interest-cohort=()",
    },
    // Declara o grupo "csp" citado no `report-to` da política. Sem este header o `report-to`
    // é ignorado em silêncio — e a impressão seria de que ninguém está violando nada.
    {
      key: "Reporting-Endpoints",
      value: 'csp="/api/csp-report"',
    },
    {
      // F1.2 — ENFORCE por padrão (2026-09-01). O que autorizou a virada:
      //  . toda origem externa que o código referencia está na política (auditado host a host:
      //    youtube, vimeo, turnstile, GA, n8n, device, realtime);
      //  . `script-src` e `style-src` mantêm `'unsafe-inline'`. O que derrubou a produção do
      //    projeto irmão foi promover uma política com nonce, que o Next não propaga aos
      //    próprios scripts inline — situação que aqui não existe;
      //  . e agora existe coleta: se algo quebrar, aparece em `csp_reports` com contador, em vez
      //    de depender de alguém estar com o DevTools aberto na hora.
      // `enforce: false` continua servindo para testar uma política mais dura sem arriscar.
      key: opcoes.enforce === false
        ? "Content-Security-Policy-Report-Only"
        : "Content-Security-Policy",
      value: buildCsp(destinos),
    },
  ];
}
