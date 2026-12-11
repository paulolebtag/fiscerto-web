import { describe, it, expect } from "vitest";
import {
  normalizeBrandInput,
  resolveBrandDisplay,
  selectEffectiveBrand,
  MAX_BRAND_TITLE,
  DEFAULT_BRAND_TITLE,
  DEFAULT_BRAND_SYMBOL,
} from "./branding";

/**
 * Espelha tests/gherkin/whitelabel-cabecalho.feature — cada cenário tem um teste equivalente.
 * TDD: escrito ANTES da implementação de lib/branding.ts.
 */

describe("normalizeBrandInput — modo", () => {
  it("modo desconhecido cai no padrão logo_text", () => {
    expect(normalizeBrandInput({ mode: "banana" }).brandMode).toBe("logo_text");
  });
  it("modo vazio cai no padrão logo_text", () => {
    expect(normalizeBrandInput({ mode: "" }).brandMode).toBe("logo_text");
    expect(normalizeBrandInput({}).brandMode).toBe("logo_text");
  });
  it("modo wordmark é aceito", () => {
    expect(normalizeBrandInput({ mode: "wordmark" }).brandMode).toBe("wordmark");
  });
  it("modo é case-insensitive e sem espaços", () => {
    expect(normalizeBrandInput({ mode: "  WORDMARK  " }).brandMode).toBe("wordmark");
  });
});

describe("normalizeBrandInput — título", () => {
  it("apara as pontas", () => {
    expect(normalizeBrandInput({ title: "  Contabilidade Silva  " }).brandTitle).toBe(
      "Contabilidade Silva"
    );
  });
  it("corta acima de 24 caracteres", () => {
    const t = normalizeBrandInput({ title: "Contabilidade Silva e Associados Ltda" }).brandTitle;
    expect(Array.from(t!).length).toBe(24);
  });
  it("preserva exatamente 24 caracteres", () => {
    const t = normalizeBrandInput({ title: "A".repeat(24) }).brandTitle;
    expect(Array.from(t!).length).toBe(24);
  });
  it("conta por code point (emoji não corta no meio)", () => {
    const t = normalizeBrandInput({ title: "😀".repeat(25) }).brandTitle;
    expect(Array.from(t!).length).toBe(24);
  });
  it("remove quebras de linha e controle", () => {
    expect(normalizeBrandInput({ title: "Silva\n\tContábil" }).brandTitle).toBe("Silva Contábil");
  });
  it("preserva pontuação válida como & e - (não é caractere de controle)", () => {
    expect(normalizeBrandInput({ title: "Silva & Cia - MEI" }).brandTitle).toBe("Silva & Cia - MEI");
  });
  it("título só de espaços vira null", () => {
    expect(normalizeBrandInput({ title: "   " }).brandTitle).toBeNull();
    expect(normalizeBrandInput({}).brandTitle).toBeNull();
  });
});

describe("normalizeBrandInput — URLs", () => {
  it('a string "null" vira null', () => {
    expect(normalizeBrandInput({ wordmarkUrl: "null" }).wordmarkUrl).toBeNull();
    expect(normalizeBrandInput({ logoUrl: "null" }).logoUrl).toBeNull();
  });
  it("URL válida é aparada e preservada", () => {
    expect(normalizeBrandInput({ wordmarkUrl: "  https://ex.com/logo.png  " }).wordmarkUrl).toBe(
      "https://ex.com/logo.png"
    );
  });
  it("o limite de título é 24", () => {
    expect(MAX_BRAND_TITLE).toBe(24);
  });
});

describe("resolveBrandDisplay — o que a sidebar renderiza", () => {
  it("modo wordmark com imagem renderiza a imagem larga", () => {
    const d = resolveBrandDisplay({
      brandMode: "wordmark",
      brandTitle: null,
      wordmarkUrl: "https://ex.com/w.png",
      logoUrl: null,
    });
    expect(d.kind).toBe("wordmark");
    if (d.kind === "wordmark") expect(d.src).toBe("https://ex.com/w.png");
  });

  it("modo wordmark SEM imagem cai para símbolo + título", () => {
    const d = resolveBrandDisplay({
      brandMode: "wordmark",
      brandTitle: "Silva Contábil",
      wordmarkUrl: null,
      logoUrl: null,
    });
    expect(d.kind).toBe("logo_text");
    if (d.kind === "logo_text") expect(d.title).toBe("Silva Contábil");
  });

  it("modo logo_text com título e logo usa os dois", () => {
    const d = resolveBrandDisplay({
      brandMode: "logo_text",
      brandTitle: "Silva Contábil",
      wordmarkUrl: null,
      logoUrl: "https://ex.com/s.png",
    });
    expect(d.kind).toBe("logo_text");
    if (d.kind === "logo_text") {
      expect(d.title).toBe("Silva Contábil");
      expect(d.symbolSrc).toBe("https://ex.com/s.png");
    }
  });

  it("modo logo_text sem título/logo usa os padrões", () => {
    const d = resolveBrandDisplay({
      brandMode: "logo_text",
      brandTitle: null,
      wordmarkUrl: null,
      logoUrl: null,
    });
    expect(d.kind).toBe("logo_text");
    if (d.kind === "logo_text") {
      expect(d.title).toBe(DEFAULT_BRAND_TITLE);
      expect(d.title).toBe("fiscerto.com");
      expect(d.symbolSrc).toBe(DEFAULT_BRAND_SYMBOL);
    }
  });
});

describe("selectEffectiveBrand — herança pai→filho", () => {
  const own = {
    brandMode: "logo_text" as const,
    brandTitle: "Minha Contabilidade",
    wordmarkUrl: null,
    logoUrl: null,
  };

  it("tenant filho herda o modo/wordmark do pai e marca como herdado", () => {
    const parent = {
      brandMode: "wordmark" as const,
      brandTitle: null,
      wordmarkUrl: "https://pai.com/w.png",
      logoUrl: null,
    };
    const eff = selectEffectiveBrand(own, parent);
    expect(eff.brandMode).toBe("wordmark");
    expect(eff.wordmarkUrl).toBe("https://pai.com/w.png");
    expect(eff.inherited).toBe(true);
  });

  it("tenant sem pai usa a própria marca e não é herdado", () => {
    const eff = selectEffectiveBrand(own, null);
    expect(eff.brandMode).toBe("logo_text");
    expect(eff.brandTitle).toBe("Minha Contabilidade");
    expect(eff.inherited).toBe(false);
  });
});
