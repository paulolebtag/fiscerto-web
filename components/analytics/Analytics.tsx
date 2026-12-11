"use client";

import * as React from "react";
import Script from "next/script";
import { usePathname } from "next/navigation";

// Measurement ID vem da env (não hard-coded): o Paulo cola G-XXXX na Vercel e pronto.
// Sem ID → nada carrega, zero erro. G8.3.
const GA_ID = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID;

/**
 * Google Analytics 4 (parte cliente).
 *
 * O bootstrap do Consent Mode v2 (consent default = negado + gtag('config')) roda INLINE no
 * <head> (RootLayout), garantido antes de tudo — mesmo padrão do anti-flash da paleta. Aqui só:
 *  - carrega o gtag.js (afterInteractive), e
 *  - dispara page_view a cada troca de rota (App Router é client-side; send_page_view:false no config).
 * Enquanto o consent for "denied", o Consent Mode faz o GA rodar SEM cookies; o "Aceitar" do
 * banner dá o gtag('consent','update') via lib/consent.ts.
 */
export function Analytics() {
  const pathname = usePathname();

  React.useEffect(() => {
    if (!GA_ID || typeof window === "undefined" || typeof window.gtag !== "function") return;
    window.gtag("event", "page_view", {
      page_path: pathname + window.location.search,
      page_location: window.location.href,
      page_title: document.title,
    });
  }, [pathname]);

  if (!GA_ID) return null;

  return (
    <Script
      src={`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`}
      strategy="afterInteractive"
    />
  );
}
