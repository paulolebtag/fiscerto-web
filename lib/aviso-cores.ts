/**
 * Paleta dos avisos (comunicados). Um aviso pode ser personalizado com uma COR de fundo, escolhida
 * de um conjunto FECHADO — assim o banner fica estilizado sem virar um seletor livre de cor (que
 * quebraria o contraste e o tema claro/escuro). A cor é guardada por CHAVE (`blue`, `green`…), nunca
 * como hex: o mapeamento para tokens do Design System mora aqui, então segue tema e acessibilidade.
 *
 * Duas leituras da mesma cor:
 *  - `banner`: fundo sólido saturado + texto claro — para o carrossel da tela inicial (destaque).
 *  - `soft`:   fundo suave + faixa lateral colorida — para os cards da lista de Avisos (denso).
 */

import type { CSSProperties } from "react";

export type AvisoCor = "neutral" | "blue" | "green" | "amber" | "red" | "cyan";

export const AVISO_COR_PADRAO: AvisoCor = "neutral";

interface CorSpec {
  key: AvisoCor;
  label: string;
  /** Família de token do DS (—<fam>-50/600/700). `null` = neutro (usa tokens de superfície). */
  fam: "primary" | "success" | "warning" | "danger" | "info" | null;
}

const SPECS: Record<AvisoCor, CorSpec> = {
  neutral: { key: "neutral", label: "Neutro", fam: null },
  blue: { key: "blue", label: "Azul", fam: "primary" },
  green: { key: "green", label: "Verde", fam: "success" },
  amber: { key: "amber", label: "Âmbar", fam: "warning" },
  red: { key: "red", label: "Vermelho", fam: "danger" },
  cyan: { key: "cyan", label: "Ciano", fam: "info" },
};

/** Ordem de exibição no seletor. */
export const AVISO_CORES: AvisoCor[] = ["neutral", "blue", "green", "amber", "red", "cyan"];

/** Normaliza um valor vindo do banco/entrada para uma cor válida (fallback = neutro). */
export function normalizarCor(v: unknown): AvisoCor {
  return typeof v === "string" && v in SPECS ? (v as AvisoCor) : AVISO_COR_PADRAO;
}

export function corLabel(cor: AvisoCor): string {
  return SPECS[normalizarCor(cor)].label;
}

/** Amostra para o seletor de cor (bolinha). */
export function corSwatch(cor: AvisoCor): CSSProperties {
  const { fam } = SPECS[normalizarCor(cor)];
  return fam
    ? { background: `var(--${fam}-600)` }
    : { background: "var(--bg-subtle)", border: "1px solid var(--border-default)" };
}

/** Estilo do BANNER (carrossel): fundo sólido + texto claro; neutro usa superfície + texto normal. */
export function corBanner(cor: AvisoCor): CSSProperties {
  const { fam } = SPECS[normalizarCor(cor)];
  if (!fam) {
    return {
      background: "var(--bg-surface)",
      color: "var(--text-primary)",
      border: "1px solid var(--border-default)",
    };
  }
  return {
    background: `linear-gradient(135deg, var(--${fam}-600), var(--${fam}-700))`,
    color: "#fff",
    border: "1px solid transparent",
  };
}

/** Estilo do CARD suave (lista): fundo tênue + faixa lateral colorida. */
export function corSoft(cor: AvisoCor): CSSProperties {
  const { fam } = SPECS[normalizarCor(cor)];
  if (!fam) {
    return { borderLeft: "3px solid var(--border-default)" };
  }
  return {
    background: `var(--${fam}-50)`,
    borderLeft: `3px solid var(--${fam}-600)`,
  };
}

/** Sobre um banner colorido, o texto secundário/botão precisa de um branco esmaecido. */
export function bannerEhEscuro(cor: AvisoCor): boolean {
  return SPECS[normalizarCor(cor)].fam !== null;
}
