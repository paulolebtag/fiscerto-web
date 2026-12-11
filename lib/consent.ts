// Consentimento de cookies de análise (LGPD: opt-in — nada roda até o "Aceitar"). G8.3.
// Fonte única do estado; o banner (CookieConsent) escreve, o Analytics/GA lê via Consent Mode v2.
// Sem dependência de React aqui — só localStorage + notificação, testável isolado.

export type ConsentValue = "granted" | "denied";

const KEY = "hf_cookie_consent";

type Listener = () => void;
const listeners = new Set<Listener>();

declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
    dataLayer?: unknown[];
  }
}

/** Escolha salva do usuário, ou null se ele ainda não decidiu (banner deve aparecer). */
export function getConsent(): ConsentValue | null {
  if (typeof window === "undefined") return null;
  try {
    const v = localStorage.getItem(KEY);
    return v === "granted" || v === "denied" ? v : null;
  } catch {
    return null;
  }
}

/** Persiste a escolha e atualiza o Consent Mode do GA em tempo real (sem reload). */
export function setConsent(v: ConsentValue): void {
  try {
    localStorage.setItem(KEY, v);
  } catch {
    /* modo privado / storage bloqueado: segue sem persistir */
  }
  if (typeof window !== "undefined" && typeof window.gtag === "function") {
    window.gtag("consent", "update", {
      analytics_storage: v === "granted" ? "granted" : "denied",
    });
  }
  listeners.forEach((l) => l());
}

/** Inscreve um ouvinte de mudança de consentimento; retorna o unsubscribe. */
export function subscribeConsent(l: Listener): () => void {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}
