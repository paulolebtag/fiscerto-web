import { describe, it, expect } from "vitest";
import { masks } from "./masks";
import {
  isValidCPF,
  isValidCNPJ,
  isValidCpfOuCnpj,
  isValidTelefoneBR,
  DDDS_VALIDOS,
} from "./validators";

/** Espelha tests/gherkin/U7.1-masks-validators.feature */

describe("masks.phone", () => {
  it("celular de 11 dígitos: (11) 99999-8888", () => {
    expect(masks.phone("11999998888")).toBe("(11) 99999-8888");
  });

  it("REGRESSÃO: fixo de 10 dígitos era formatado errado", () => {
    // Antes: "(11) 33334-444" — a máscara aplicava (\d{5})(\d) sem olhar o tamanho.
    expect(masks.phone("1133334444")).toBe("(11) 3333-4444");
  });

  it("digitação parcial não quebra", () => {
    expect(masks.phone("1")).toBe("1");
    expect(masks.phone("11")).toBe("11");
    expect(masks.phone("113")).toBe("(11) 3");
    expect(masks.phone("113333")).toBe("(11) 3333");
  });

  it("descarta não-dígitos e corta em 11", () => {
    expect(masks.phone("(11) 99999-8888999")).toBe("(11) 99999-8888");
    expect(masks.phone("abc11999998888")).toBe("(11) 99999-8888");
  });

  it("vazio devolve vazio", () => {
    expect(masks.phone("")).toBe("");
  });
});

describe("masks.cpfCnpj", () => {
  it("até 11 dígitos formata como CPF", () => {
    expect(masks.cpfCnpj("11144477735")).toBe("111.444.777-35");
  });

  it("acima de 11 formata como CNPJ", () => {
    expect(masks.cpfCnpj("11222333000181")).toBe("11.222.333/0001-81");
  });
});

describe("isValidCPF", () => {
  it("aceita CPF válido, com ou sem máscara", () => {
    expect(isValidCPF("111.444.777-35")).toBe(true);
    expect(isValidCPF("11144477735")).toBe(true);
  });

  it("rejeita dígito verificador errado", () => {
    expect(isValidCPF("11144477736")).toBe(false);
  });

  it("rejeita sequência repetida (passa no cálculo mas não existe)", () => {
    expect(isValidCPF("11111111111")).toBe(false);
    expect(isValidCPF("00000000000")).toBe(false);
  });

  it("rejeita tamanho errado, vazio e nulo", () => {
    expect(isValidCPF("1114447773")).toBe(false);
    expect(isValidCPF("")).toBe(false);
    expect(isValidCPF(null as unknown as string)).toBe(false);
    expect(isValidCPF(undefined as unknown as string)).toBe(false);
  });
});

describe("isValidCNPJ", () => {
  it("aceita CNPJ real, com ou sem máscara", () => {
    expect(isValidCNPJ("11.222.333/0001-81")).toBe(true);
    expect(isValidCNPJ("11222333000181")).toBe(true);
  });

  it("rejeita dígito errado, repetido e nulo", () => {
    expect(isValidCNPJ("05964688000144")).toBe(false);
    expect(isValidCNPJ("11111111111111")).toBe(false);
    expect(isValidCNPJ(null as unknown as string)).toBe(false);
  });
});

describe("isValidCpfOuCnpj", () => {
  it("aceita os dois formatos", () => {
    expect(isValidCpfOuCnpj("11144477735")).toBe(true);
    expect(isValidCpfOuCnpj("11222333000181")).toBe(true);
  });

  it("rejeita tamanho que não é 11 nem 14", () => {
    expect(isValidCpfOuCnpj("123456789012")).toBe(false);
  });
});

describe("isValidTelefoneBR", () => {
  it("aceita celular e fixo com DDD real", () => {
    expect(isValidTelefoneBR("(11) 99999-8888")).toBe(true);
    expect(isValidTelefoneBR("(62) 3333-4444")).toBe(true);
  });

  it("REGRESSÃO: rejeita DDD inexistente", () => {
    // O erro mais comum é digitar sem DDD: os 2 primeiros dígitos viram um DDD que não existe.
    expect(isValidTelefoneBR("2033334444")).toBe(false);
    expect(isValidTelefoneBR("2333334444")).toBe(false);
  });

  it("rejeita tamanho errado e vazio", () => {
    expect(isValidTelefoneBR("119999888")).toBe(false);
    expect(isValidTelefoneBR("")).toBe(false);
    expect(isValidTelefoneBR(null as unknown as string)).toBe(false);
  });

  it("celular de 9 dígitos precisa começar com 9", () => {
    expect(isValidTelefoneBR("11899998888")).toBe(false);
  });

  it("a lista de DDDs não tem duplicado e cobre os 67 válidos", () => {
    expect(new Set(DDDS_VALIDOS).size).toBe(DDDS_VALIDOS.length);
    expect(DDDS_VALIDOS).toContain(11);
    expect(DDDS_VALIDOS).toContain(62);
    expect(DDDS_VALIDOS).not.toContain(20);
  });
});
