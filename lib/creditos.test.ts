// DT-26 (b) — lógica pura da tela de créditos. Cenários em
// tests/gherkin/DT-26b-tela-creditos.feature (cenário ⇄ teste pelo nome).
import { describe, it, expect } from "vitest";
import { calcularValor, validarQuantidade, montarCheckout, MIN_BAIXAS } from "./creditos";

describe("DT-26b tela de compra de créditos", () => {
  it("Valor é quantidade vezes o preço unitário do backend", () => {
    expect(calcularValor(10, 1.5)).toBe(15);
  });

  it("Mínimo de 5 baixas", () => {
    const erro = validarQuantidade(4);
    expect(erro).not.toBeNull();
    expect(erro).toContain(String(MIN_BAIXAS));
  });

  it("Exatamente 5 baixas é válido", () => {
    expect(validarQuantidade(5)).toBeNull();
  });

  it("Quantidade não inteira é inválida", () => {
    expect(validarQuantidade(5.5)).not.toBeNull();
  });

  it("Quantidade zero ou negativa é inválida", () => {
    expect(validarQuantidade(0)).not.toBeNull();
    expect(validarQuantidade(-3)).not.toBeNull();
  });

  it("Valor com preço ausente é zero (não quebra)", () => {
    expect(calcularValor(10, null)).toBe(0);
    expect(calcularValor(10, undefined)).toBe(0);
  });

  it("Arredonda centavos corretamente", () => {
    expect(calcularValor(3, 0.3)).toBe(0.9);
    expect(calcularValor(7, 1.99)).toBe(13.93);
  });

  it("Monta o pedido de checkout com tenant e valor em R$ (shape do payments/create)", () => {
    // valor = quantidade × unit_price, calculado na tela; paga-se o valor e credita-se o mesmo.
    const valor = calcularValor(10, 1.5); // 15
    const corpo = montarCheckout(7, valor);
    expect(corpo).toEqual({ tenant_id: 7, amount: 15 });
  });
});
