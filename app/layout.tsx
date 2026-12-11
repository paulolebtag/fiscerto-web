import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "@/contexts/AuthContext";
import { TenantProvider } from "@/contexts/TenantContext";
import { Toaster } from "@/components/ui/sonner";
import { ThemeProvider } from "@/components/ui/theme-provider";
import { BrandingProvider } from "@/components/providers/BrandingProvider";
import { RealtimeProvider } from "@/components/providers/RealtimeProvider";
import { PendenciasProvider } from "@/contexts/PendenciasContext";
import { Analytics } from "@/components/analytics/Analytics";
import { CookieConsent } from "@/components/analytics/CookieConsent";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Fiscerto — Seu hub de contabilidade",
  description: "Seu hub de contabilidade",
};

// GA4 (G8.3): id vem da env. O bootstrap do Consent Mode v2 é inline no <head> pra rodar
// ANTES do gtag.js (ordem garantida) — tudo negado por padrão (LGPD: opt-in), restaura a
// escolha salva, e configura o GA com send_page_view:false (o page_view é manual no Analytics).
const GA_ID = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID;
const gaConsentBootstrap = GA_ID
  ? `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}window.gtag=gtag;`
    + `gtag('consent','default',{ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied',analytics_storage:'denied',wait_for_update:500});`
    + `try{if(localStorage.getItem('hf_cookie_consent')==='granted'){gtag('consent','update',{analytics_storage:'granted'});}}catch(e){}`
    + `gtag('js',new Date());gtag('config','${GA_ID}',{anonymize_ip:true,send_page_view:false});`
  : "";

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <head>
        {/* Anti-flash: aplica a paleta salva antes do paint (espelha o next-themes p/ .dark) */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var p=localStorage.getItem('hf_palette');if(p)document.documentElement.setAttribute('data-palette',p)}catch(e){}`,
          }}
        />
        {/* Bootstrap do Consent Mode do GA4 — só quando há Measurement ID configurado. */}
        {gaConsentBootstrap && (
          <script dangerouslySetInnerHTML={{ __html: gaConsentBootstrap }} />
        )}
      </head>
      <body className={`${inter.variable} ${jetbrainsMono.variable} font-sans antialiased`}>
        <Analytics />
        <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false}>
          <AuthProvider>
            <TenantProvider>
              <RealtimeProvider>
                {/* dentro do Realtime de propósito: as pendências acendem por evento */}
                <PendenciasProvider>
                <BrandingProvider>
                  {children}
                  <Toaster richColors position="top-right" />
                  <CookieConsent />
                </BrandingProvider>
                </PendenciasProvider>
              </RealtimeProvider>
            </TenantProvider>
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
