import { describe, it, expect } from "vitest";
import { buildCsp, buildSecurityHeaders } from "./security-headers";

/**
 * Espelha tests/gherkin/F1.1-headers-csp.feature — cada cenário tem um teste equivalente.
 */

const DESTINOS = {
  api: "https://n8n.example.com",
  device: "https://api.example.com",
  realtime: "wss://api.example.com/ws/browser",
};

function header(headers: { key: string; value: string }[], nome: string) {
  return headers.find((h) => h.key.toLowerCase() === nome.toLowerCase())?.value;
}

function diretiva(csp: string, nome: string) {
  const parte = csp.split(";").map((p) => p.trim()).find((p) => p.startsWith(nome + " "));
  return parte?.slice(nome.length + 1).trim();
}

describe("headers clássicos", () => {
  const h = buildSecurityHeaders(DESTINOS);

  it("HSTS obriga HTTPS por pelo menos um ano, incluindo subdomínios", () => {
    const v = header(h, "Strict-Transport-Security")!;
    const maxAge = Number(/max-age=(\d+)/.exec(v)![1]);
    expect(maxAge).toBeGreaterThanOrEqual(31536000);
    expect(v).toContain("includeSubDomains");
  });

  it("anti-clickjacking via X-Frame-Options e frame-ancestors", () => {
    expect(header(h, "X-Frame-Options")).toBe("SAMEORIGIN");
    expect(diretiva(buildCsp(DESTINOS), "frame-ancestors")).toBe("'self'");
  });

  it("navegador não adivinha tipo de conteúdo", () => {
    expect(header(h, "X-Content-Type-Options")).toBe("nosniff");
  });

  it("referrer não vaza caminho para terceiros", () => {
    expect(header(h, "Referrer-Policy")).toBe("strict-origin-when-cross-origin");
  });

  it("câmera, microfone e geolocalização negados", () => {
    const v = header(h, "Permissions-Policy")!;
    for (const cap of ["camera", "microphone", "geolocation"]) {
      expect(v).toContain(`${cap}=()`);
    }
  });
});

describe("CSP — o que o app precisa de verdade", () => {
  it("logo do tenant é URL arbitrária: img-src aceita qualquer https", () => {
    const img = diretiva(buildCsp(DESTINOS), "img-src")!;
    expect(img).toContain("https:");
    expect(img).toContain("data:");
    expect(img).toContain("blob:");
  });

  it("script inline do anti-flash da paleta continua permitido", () => {
    expect(diretiva(buildCsp(DESTINOS), "script-src")).toContain("'unsafe-inline'");
  });

  it("connect-src contém self e cada destino configurado", () => {
    const c = diretiva(buildCsp(DESTINOS), "connect-src")!;
    expect(c).toContain("'self'");
    expect(c).toContain(DESTINOS.api);
    expect(c).toContain(DESTINOS.device);
    expect(c).toContain("wss://api.example.com");
  });

  it("destino não configurado não vira 'undefined' nem entrada vazia", () => {
    const c = diretiva(buildCsp({ api: DESTINOS.api }), "connect-src")!;
    expect(c).not.toContain("undefined");
    expect(c.split(/\s+/).filter((x) => x === "")).toHaveLength(0);
  });

  it("bloqueios sem exceção", () => {
    const csp = buildCsp(DESTINOS);
    expect(diretiva(csp, "object-src")).toBe("'none'");
    expect(diretiva(csp, "base-uri")).toBe("'self'");
    expect(diretiva(csp, "form-action")).toBe("'self'");
  });

  it("F1.2 — o padrão agora é ENFORCE, não Report-Only", () => {
    // Mudou de propósito em 2026-09-01. Report-Only por padrão era o estado de transição do
    // F1.1; ficar nele indefinidamente é ter o header sem ter a proteção.
    const h = buildSecurityHeaders(DESTINOS);
    expect(header(h, "Content-Security-Policy")).toBeTruthy();
    expect(header(h, "Content-Security-Policy-Report-Only")).toBeUndefined();
  });

  it("`enforce: false` ainda devolve Report-Only (para testar política mais dura)", () => {
    const h = buildSecurityHeaders(DESTINOS, { enforce: false });
    expect(header(h, "Content-Security-Policy-Report-Only")).toBeTruthy();
    expect(header(h, "Content-Security-Policy")).toBeUndefined();
  });

  it("as violações têm para onde ir (era o que faltava para promover)", () => {
    // Sem `report-uri`/`report-to` a CSP só reclama no console de quem abrir o DevTools — e as
    // violações que derrubam produção acontecem no navegador dos outros.
    const csp = buildCsp(DESTINOS);
    expect(diretiva(csp, "report-uri")).toBe("/api/csp-report");
    expect(diretiva(csp, "report-to")).toBe("csp");
  });

  it("o grupo citado no report-to é declarado no header Reporting-Endpoints", () => {
    // `report-to` apontando para um grupo inexistente é ignorado EM SILÊNCIO, e o silêncio
    // pareceria "ninguém está violando nada".
    const h = buildSecurityHeaders(DESTINOS);
    expect(header(h, "Reporting-Endpoints")).toContain('csp="/api/csp-report"');
  });

  it("worker-src permite blob: (senão só quebra depois do enforce)", () => {
    expect(diretiva(buildCsp(DESTINOS), "worker-src")).toContain("blob:");
  });

  it("GA4 liberado: gtag.js no script-src, coleta no connect-src (G8.3)", () => {
    const csp = buildCsp(DESTINOS);
    expect(diretiva(csp, "script-src")).toContain("https://www.googletagmanager.com");
    const c = diretiva(csp, "connect-src")!;
    expect(c).toContain("https://www.google-analytics.com");
    expect(c).toContain("https://*.analytics.google.com");
    // o pixel de coleta cai no img-src, que já aceita qualquer https
    expect(diretiva(csp, "img-src")).toContain("https:");
    // e não quebrou o inline do anti-flash
    expect(diretiva(csp, "script-src")).toContain("'unsafe-inline'");
  });

  it("Turnstile liberado: script + frame de challenges.cloudflare.com (A2.5)", () => {
    const csp = buildCsp(DESTINOS);
    expect(diretiva(csp, "script-src")).toContain("https://challenges.cloudflare.com");
    expect(diretiva(csp, "frame-src")).toContain("https://challenges.cloudflare.com");
    expect(diretiva(csp, "frame-src")).toContain("'self'");
  });

  it("a CSP não tem diretiva duplicada", () => {
    const nomes = buildCsp(DESTINOS)
      .split(";")
      .map((p) => p.trim().split(" ")[0])
      .filter(Boolean);
    expect(new Set(nomes).size).toBe(nomes.length);
  });
});
