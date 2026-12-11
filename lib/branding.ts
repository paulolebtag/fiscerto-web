/**
 * Lógica pura de whitelabel do cabeçalho da sidebar (2 modos de marca).
 * Espelha tests/gherkin/whitelabel-cabecalho.feature.
 *
 * ⚠️ Contrato compartilhado: `normalizeBrandInput` é a validação/saneamento que o FRONT usa para UX
 * e que o BACKEND (flow `API-Tenant-Branding-Save`) DEVE reforçar byte a byte — o back nunca confia
 * no front (CLAUDE.md, regra de ouro). Sem React aqui de propósito, para ser 100% testável.
 */

export const BRAND_MODES = ["logo_text", "wordmark"] as const;
export type BrandMode = (typeof BRAND_MODES)[number];

/** Limite de caracteres (code points) do título do Modo A. */
export const MAX_BRAND_TITLE = 24;
/** Título padrão quando o tenant não personaliza (o "hubfiscal.digital" de hoje). */
export const DEFAULT_BRAND_TITLE = "fiscerto.com";
/** Símbolo padrão quando não há logo. */
export const DEFAULT_BRAND_SYMBOL = "/symbol-hub-fiscal.svg";

export interface BrandFields {
  brandMode: BrandMode;
  brandTitle: string | null;
  wordmarkUrl: string | null;
  logoUrl: string | null;
}

export interface RawBrandInput {
  mode?: string | null;
  title?: string | null;
  wordmarkUrl?: string | null;
  logoUrl?: string | null;
}

/** Modo válido, case-insensitive e sem espaços; qualquer coisa fora do enum vira o padrão. */
export function normalizeBrandMode(mode: string | null | undefined): BrandMode {
  const v = (mode ?? "").toString().trim().toLowerCase();
  return v === "wordmark" ? "wordmark" : "logo_text";
}

/**
 * Apara/colapsa espaços, troca caracteres de controle (code point < 0x20 ou 0x7F) por espaço, e
 * corta em MAX_BRAND_TITLE code points. Vazio → null. Filtra por code point (sem regex de controle)
 * para não corromper caracteres válidos como "&" ou "-".
 */
export function clampBrandTitle(title: string | null | undefined): string | null {
  if (title == null) return null;
  let cleaned = "";
  for (const ch of String(title)) {
    const code = ch.codePointAt(0) ?? 0;
    cleaned += code < 0x20 || code === 0x7f ? " " : ch;
  }
  const s = cleaned.replace(/\s+/g, " ").trim();
  if (!s) return null;
  const cps = Array.from(s); // conta por code point (emoji não corta no meio)
  return cps.length > MAX_BRAND_TITLE ? cps.slice(0, MAX_BRAND_TITLE).join("") : s;
}

/** URL aparada; vazia ou a string literal "null" (que o backend às vezes devolve) → null. */
export function cleanBrandUrl(url: string | null | undefined): string | null {
  const v = (url ?? "").toString().trim();
  return !v || v === "null" ? null : v;
}

/** Saneamento/validação dos campos crus (front UX + espelho do back). */
export function normalizeBrandInput(raw: RawBrandInput | null | undefined): BrandFields {
  return {
    brandMode: normalizeBrandMode(raw?.mode),
    brandTitle: clampBrandTitle(raw?.title),
    wordmarkUrl: cleanBrandUrl(raw?.wordmarkUrl),
    logoUrl: cleanBrandUrl(raw?.logoUrl),
  };
}

export type BrandDisplay =
  | { kind: "wordmark"; src: string }
  | { kind: "logo_text"; symbolSrc: string; title: string };

/**
 * Decide o que a sidebar exibe, com todos os fallbacks:
 * - Modo "wordmark" COM imagem → a imagem larga.
 * - Modo "wordmark" SEM imagem → cai para símbolo + título (Modo A).
 * - Modo "logo_text" → símbolo (ou padrão) + título (ou "hubfiscal.digital").
 */
export function resolveBrandDisplay(b: BrandFields): BrandDisplay {
  const wordmark = cleanBrandUrl(b.wordmarkUrl);
  if (b.brandMode === "wordmark" && wordmark) {
    return { kind: "wordmark", src: wordmark };
  }
  return {
    kind: "logo_text",
    symbolSrc: cleanBrandUrl(b.logoUrl) ?? DEFAULT_BRAND_SYMBOL,
    title: clampBrandTitle(b.brandTitle) ?? DEFAULT_BRAND_TITLE,
  };
}

export interface EffectiveBrand extends BrandFields {
  inherited: boolean;
}

/**
 * Herança whitelabel: se há pai, a marca do PAI manda (o filho não personaliza); senão a própria.
 * Normaliza a fonte escolhida para o display já vir seguro. `inherited` diz de onde veio.
 */
export function selectEffectiveBrand(
  own: BrandFields,
  parent: BrandFields | null | undefined
): EffectiveBrand {
  const src = parent ?? own;
  const n = normalizeBrandInput({
    mode: src.brandMode,
    title: src.brandTitle,
    wordmarkUrl: src.wordmarkUrl,
    logoUrl: src.logoUrl,
  });
  return { ...n, inherited: parent != null };
}
