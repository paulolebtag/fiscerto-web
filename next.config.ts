import type { NextConfig } from "next";
import { buildSecurityHeaders } from "./lib/security-headers";

/**
 * Headers de segurança (F1.1). A construção vive em `lib/security-headers.ts` para poder ser
 * testada (`lib/security-headers.test.ts`, 13 testes).
 *
 * A CSP está em **Report-Only** de propósito: promover direto para enforce derrubou a produção
 * do projeto irmão. Ela vira enforce no F1.2, depois de olhar os relatórios do navegador.
 */
const nextConfig: NextConfig = {
  async headers() {
    return [
      {
        source: "/:path*",
        headers: buildSecurityHeaders({
          api: process.env.NEXT_PUBLIC_API_URL,
          device: process.env.NEXT_PUBLIC_DEVICE_API_URL,
          realtime: process.env.NEXT_PUBLIC_REALTIME_URL,
        }),
      },
    ];
  },
};

export default nextConfig;
