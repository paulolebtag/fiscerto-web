/**
 * Hubfiscal Design System — Brazilian input masks
 * Use with <MaskedInput mask="cnpj|cpf|currency|date|phone" /> from
 * @/components/ui/masked-input.
 *
 * Each mask receives the raw user input and returns the formatted string.
 * Masks are pure: they do NOT validate, only format. Use Zod schemas in
 * forms for validation.
 */

export type MaskFn = (value: string) => string;

export const masks = {
  /** 00.000.000/0000-00 */
  cnpj: (v: string): string =>
    v
      .replace(/\D/g, "")
      .slice(0, 14)
      .replace(/^(\d{2})(\d)/, "$1.$2")
      .replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3")
      .replace(/\.(\d{3})(\d)/, ".$1/$2")
      .replace(/(\d{4})(\d)/, "$1-$2"),

  /** 000.000.000-00 */
  cpf: (v: string): string =>
    v
      .replace(/\D/g, "")
      .slice(0, 11)
      .replace(/(\d{3})(\d)/, "$1.$2")
      .replace(/(\d{3})(\d)/, "$1.$2")
      .replace(/(\d{3})(\d{1,2})$/, "$1-$2"),

  /** DD/MM/AAAA */
  date: (v: string): string =>
    v
      .replace(/\D/g, "")
      .slice(0, 8)
      .replace(/^(\d{2})(\d)/, "$1/$2")
      .replace(/^(\d{2}\/\d{2})(\d)/, "$1/$2"),

  /** Brazilian currency — 1.234,56 (without R$ prefix) */
  currency: (v: string): string => {
    const num = v.replace(/\D/g, "") || "0";
    const padded = num.padStart(3, "0");
    const reais = padded.slice(0, -2).replace(/^0+(?=\d)/, "");
    const cents = padded.slice(-2);
    return reais.replace(/\B(?=(\d{3})+(?!\d))/g, ".") + "," + cents;
  },

  /**
   * (11) 99999-9999 (celular) ou (11) 3333-4444 (fixo).
   *
   * O hífen depende do TAMANHO: a versão anterior aplicava `(\d{5})(\d)` sempre, então um fixo
   * de 10 dígitos saía como "(11) 33334-444". Agora 10 dígitos usam 4+4 e 11 usam 5+4.
   */
  phone: (v: string): string => {
    const d = v.replace(/\D/g, "").slice(0, 11);
    if (d.length <= 2) return d;
    if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
    if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
    return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  },

  /** CPF até 11 dígitos, CNPJ acima disso — decide pelo tamanho do que foi digitado. */
  cpfCnpj: (v: string): string => {
    const d = v.replace(/\D/g, "");
    return d.length <= 11 ? masks.cpf(v) : masks.cnpj(v);
  },

  /** 00000-000 */
  cep: (v: string): string =>
    v
      .replace(/\D/g, "")
      .slice(0, 8)
      .replace(/^(\d{5})(\d)/, "$1-$2"),

  /** 000.000.000.000 (Inscrição Estadual genérica — 12 dígitos) */
  ie: (v: string): string =>
    v
      .replace(/\D/g, "")
      .slice(0, 12)
      .replace(/^(\d{3})(\d)/, "$1.$2")
      .replace(/^(\d{3}\.\d{3})(\d)/, "$1.$2")
      .replace(/^(\d{3}\.\d{3}\.\d{3})(\d)/, "$1.$2"),
} satisfies Record<string, MaskFn>;

export type MaskName = keyof typeof masks;

/** Remove tudo que não for dígito — útil para enviar ao backend */
export const unmask = (v: string): string => (v || "").replace(/\D/g, "");

/** Formata um número como BRL (ex: 1234.56 → "R$ 1.234,56") */
export const formatBRL = (n: number, opts?: { withSymbol?: boolean }): string => {
  const withSymbol = opts?.withSymbol !== false;
  const value = n.toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return withSymbol ? `R$ ${value}` : value;
};

/** Parse "1.234,56" → 1234.56 */
export const parseBRL = (s: string): number => {
  const cleaned = s.replace(/[^\d,]/g, "").replace(",", ".");
  return Number(cleaned) || 0;
};
