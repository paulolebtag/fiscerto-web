import { describe, it, expect } from "vitest";
import {
  cepCompleto,
  ehFormatoConhecido,
  formatarEndereco,
  normalizarCep,
  parseEndereco,
} from "./endereco";

describe("U7.4 — formatar endereço", () => {
  it("junta as quatro partes", () => {
    expect(
      formatarEndereco({
        logradouro: "Rua das Flores",
        numero: "123",
        complemento: "Apto 4",
        bairro: "Centro",
      }),
    ).toBe("Rua das Flores, 123, Apto 4 — Centro");
  });

  it("pedaço vazio não vira vírgula solta", () => {
    // O contrário produziria "Rua X, , — " na tela do cliente.
    expect(formatarEndereco({ logradouro: "Rua X", numero: "", complemento: "", bairro: "" }))
      .toBe("Rua X");
    expect(formatarEndereco({ logradouro: "Rua X", numero: "10", bairro: "Centro" }))
      .toBe("Rua X, 10 — Centro");
  });

  it("só bairro também funciona", () => {
    expect(formatarEndereco({ bairro: "Centro" })).toBe("Centro");
  });

  it("tudo vazio vira string vazia", () => {
    expect(formatarEndereco({})).toBe("");
  });

  it("ignora espaço em volta", () => {
    expect(formatarEndereco({ logradouro: "  Rua X  ", numero: " 10 " })).toBe("Rua X, 10");
  });
});

describe("parseEndereco — o que importa é NÃO PERDER DADO", () => {
  it("volta inteiro o que esta tela escreveu", () => {
    const partes = {
      logradouro: "Rua das Flores",
      numero: "123",
      complemento: "Apto 4",
      bairro: "Centro",
    };
    expect(parseEndereco(formatarEndereco(partes))).toEqual(partes);
  });

  it("texto livre antigo vai INTEIRO para logradouro, sem inventar separação", () => {
    // Adivinhar aqui transformaria endereço de cliente em dado sutilmente errado.
    const p = parseEndereco("Fazenda Santa Rita zona rural s/n");
    expect(p.logradouro).toBe("Fazenda Santa Rita zona rural s/n");
    expect(p.numero).toBe("");
    expect(p.bairro).toBe("");
  });

  it("nada é descartado quando há vírgulas demais", () => {
    const p = parseEndereco("Rua X, 10, Bloco B, Apto 2 — Centro");
    expect(p.complemento).toBe("Bloco B, Apto 2");
    expect(formatarEndereco(p)).toBe("Rua X, 10, Bloco B, Apto 2 — Centro");
  });

  it("vazio e nulo não estouram", () => {
    for (const v of ["", "   ", null, undefined]) {
      expect(parseEndereco(v)).toEqual({
        logradouro: "",
        numero: "",
        complemento: "",
        bairro: "",
      });
    }
  });

  it("bairro sem o resto", () => {
    expect(parseEndereco("Centro").logradouro).toBe("Centro");
  });
});

describe("ehFormatoConhecido", () => {
  it("reconhece o que nós escrevemos", () => {
    expect(ehFormatoConhecido("Rua X, 10, Apto 1 — Centro")).toBe(true);
    expect(ehFormatoConhecido("")).toBe(true);
  });

  it("texto livre não é formato conhecido — e a UI usa isso para avisar", () => {
    expect(ehFormatoConhecido("Fazenda Santa Rita, zona rural,")).toBe(false);
  });
});

describe("CEP", () => {
  it("tira máscara", () => {
    expect(normalizarCep("74000-000")).toBe("74000000");
    expect(normalizarCep("74.000-000")).toBe("74000000");
    expect(normalizarCep(" 74000 000 ")).toBe("74000000");
  });

  it("corta o que passa de 8", () => {
    expect(normalizarCep("740000001234")).toBe("74000000");
  });

  it("não estoura com vazio", () => {
    expect(normalizarCep(null)).toBe("");
    expect(normalizarCep(undefined)).toBe("");
  });

  it("só busca com os 8 dígitos", () => {
    // Buscar com menos é gastar chamada para receber erro.
    expect(cepCompleto("74000-000")).toBe(true);
    expect(cepCompleto("7400")).toBe(false);
    expect(cepCompleto("")).toBe(false);
  });
});
