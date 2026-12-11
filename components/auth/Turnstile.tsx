"use client";

import * as React from "react";

// Site key pública do Cloudflare Turnstile (A2.5). Vem da env — sem ela, o widget não
// renderiza e o cadastro segue sem captcha (feature desligada). A validação de verdade é
// no backend (flow N8N de registro); o token daqui é só o que o backend confere.
const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

/** true quando há site key configurada — o cadastro usa isso pra exigir o token (fail-closed). */
export const TURNSTILE_ENABLED = !!SITE_KEY;

declare global {
  interface Window {
    turnstile?: {
      render: (el: HTMLElement, opts: Record<string, unknown>) => string;
      reset: (id?: string) => void;
      remove: (id?: string) => void;
    };
  }
}

const SCRIPT_SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

function ensureScript(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined") return reject(new Error("no window"));
    if (window.turnstile) return resolve();
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src^="https://challenges.cloudflare.com/turnstile"]',
    );
    if (existing) {
      existing.addEventListener("load", () => resolve());
      existing.addEventListener("error", () => reject(new Error("turnstile load error")));
      return;
    }
    const s = document.createElement("script");
    s.src = SCRIPT_SRC;
    s.async = true;
    s.defer = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("turnstile load error"));
    document.head.appendChild(s);
  });
}

/**
 * Widget do Cloudflare Turnstile. Chama onToken(token) no sucesso e onToken(null) quando
 * expira/erra (o pai deve limpar o token e voltar a bloquear o submit). Render nada se não
 * houver site key.
 */
export function Turnstile({
  onToken,
  theme = "auto",
}: {
  onToken: (token: string | null) => void;
  theme?: "auto" | "light" | "dark";
}) {
  const ref = React.useRef<HTMLDivElement>(null);
  const widgetId = React.useRef<string | null>(null);
  // Guarda o callback num ref pra o efeito de render rodar só uma vez (sem depender da
  // identidade da função). A sincronização vai num efeito — nunca escrever ref durante o render.
  const cbRef = React.useRef(onToken);
  React.useEffect(() => {
    cbRef.current = onToken;
  }, [onToken]);

  React.useEffect(() => {
    if (!SITE_KEY) return;
    let cancelled = false;

    ensureScript()
      .then(() => {
        if (cancelled || !ref.current || !window.turnstile) return;
        widgetId.current = window.turnstile.render(ref.current, {
          sitekey: SITE_KEY,
          theme,
          callback: (token: string) => cbRef.current(token),
          "expired-callback": () => cbRef.current(null),
          "error-callback": () => cbRef.current(null),
        });
      })
      .catch(() => cbRef.current(null));

    return () => {
      cancelled = true;
      if (widgetId.current && window.turnstile?.remove) {
        try {
          window.turnstile.remove(widgetId.current);
        } catch {
          /* widget já removido */
        }
      }
    };
  }, [theme]);

  if (!SITE_KEY) return null;
  return <div ref={ref} className="flex justify-center" />;
}
