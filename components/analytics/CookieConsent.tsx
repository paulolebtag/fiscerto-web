"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";
import { getConsent, setConsent, subscribeConsent } from "@/lib/consent";

// Link opcional pra política de privacidade (quando a página existir — onda L3.x).
const PRIVACY_URL = process.env.NEXT_PUBLIC_PRIVACY_URL;
// Sem GA configurado, não há cookie de análise pra consentir — banner nem aparece.
const GA_ID = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID;

/**
 * Banner de consentimento de cookies de análise (LGPD). G8.3.
 * Aparece só enquanto o usuário não decidiu; a escolha vai pro Consent Mode do GA (lib/consent.ts).
 * "Recusar" é tão fácil quanto "Aceitar" — exigência de opt-in válido.
 */
export function CookieConsent() {
  // Começa "decidido" pra não piscar no SSR/primeiro paint; o efeito corrige no cliente.
  const [decided, setDecided] = React.useState(true);

  React.useEffect(() => {
    const sync = () => setDecided(getConsent() !== null);
    sync();
    return subscribeConsent(sync);
  }, []);

  if (!GA_ID || decided) return null;

  return (
    <div
      role="dialog"
      aria-label="Aviso de cookies"
      aria-live="polite"
      className="fixed inset-x-3 bottom-3 z-[var(--z-toast)] mx-auto max-w-2xl rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-lg)] md:inset-x-auto md:right-4"
    >
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <p className="text-[13px] leading-relaxed text-[var(--text-secondary)]">
          Usamos cookies de análise (Google Analytics) para entender o uso e melhorar o Fiscerto.
          Nada é ativado até você aceitar.{" "}
          {PRIVACY_URL && (
            <a
              href={PRIVACY_URL}
              className="text-[var(--text-link)] underline-offset-2 hover:underline"
            >
              Política de privacidade
            </a>
          )}
        </p>
        <div className="flex shrink-0 gap-2">
          <Button variant="ghost" size="sm" onClick={() => setConsent("denied")}>
            Recusar
          </Button>
          <Button variant="default" size="sm" onClick={() => setConsent("granted")}>
            Aceitar
          </Button>
        </div>
      </div>
    </div>
  );
}
