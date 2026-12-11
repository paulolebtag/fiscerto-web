import { describe, it, expect } from "vitest";
import {
  MUNICIPIOS,
  acharMunicipio,
  munKey,
  municipioPorCodigo,
  municipiosByUf,
  normalizarNomeMunicipio,
} from "./municipios";

describe("U7.3 — lista canônica", () => {
  it("tem os municípios do Brasil", () => {
    // 5.570 é o número oficial; a lista foi gerada do IBGE.
    expect(MUNICIPIOS.length).toBeGreaterThan(5500);
  });

  it("não tem código IBGE repetido", () => {
    const codigos = new Set(MUNICIPIOS.map((m) => m.codigo_ibge));
    expect(codigos.size).toBe(MUNICIPIOS.length);
  });

  it("filtra por UF", () => {
    const go = municipiosByUf("GO");
    expect(go.length).toBeGreaterThan(200);
    expect(go.every((m) => m.uf === "GO")).toBe(true);
  });

  it("UF em minúscula funciona igual", () => {
    expect(municipiosByUf("go").length).toBe(municipiosByUf("GO").length);
  });
});

describe("normalizarNomeMunicipio", () => {
  it("iguala acento, caixa e espaço", () => {
    const alvo = normalizarNomeMunicipio("São Paulo");
    expect(normalizarNomeMunicipio("SAO PAULO")).toBe(alvo);
    expect(normalizarNomeMunicipio("  são   paulo ")).toBe(alvo);
    expect(normalizarNomeMunicipio("SÃO PAULO")).toBe(alvo);
  });

  it("não estoura com vazio", () => {
    expect(normalizarNomeMunicipio(null)).toBe("");
    expect(normalizarNomeMunicipio(undefined)).toBe("");
    expect(normalizarNomeMunicipio("")).toBe("");
  });
});

describe("acharMunicipio — é o que impedia o dado de sumir", () => {
  it("acha mesmo com acento e caixa diferentes", () => {
    expect(acharMunicipio("SP", "SAO PAULO")?.nome).toBe("São Paulo");
    expect(acharMunicipio("sp", "são paulo")?.nome).toBe("São Paulo");
  });

  it("exige a UF — nome sozinho escolheria o estado errado", () => {
    // "Bom Jesus" existe em vários estados; sem UF, casar com o primeiro seria pior que não achar.
    expect(acharMunicipio(null, "Bom Jesus")).toBeNull();
    expect(acharMunicipio("", "Goiânia")).toBeNull();
  });

  it("não casa município de outra UF", () => {
    expect(acharMunicipio("GO", "São Paulo")).toBeNull();
  });

  it("devolve null para nome que não existe", () => {
    expect(acharMunicipio("GO", "Cidade Que Não Existe")).toBeNull();
  });

  it("não estoura com entrada vazia", () => {
    expect(acharMunicipio("GO", null)).toBeNull();
    expect(acharMunicipio("GO", "   ")).toBeNull();
  });
});

describe("munKey — a chave canônica (fr_munkey)", () => {
  it("devolve o código IBGE", () => {
    expect(munKey("GO", "Goiânia")).toBe(5208707);
  });

  it("a chave é a mesma escrevendo de qualquer jeito", () => {
    expect(munKey("GO", "GOIANIA")).toBe(munKey("GO", "Goiânia"));
    expect(munKey("go", "  goiania ")).toBe(munKey("GO", "Goiânia"));
  });

  it("nomes iguais em UFs diferentes têm chaves diferentes", () => {
    const a = munKey("PI", "Bom Jesus");
    const b = munKey("RS", "Bom Jesus");
    expect(a).not.toBeNull();
    expect(b).not.toBeNull();
    expect(a).not.toBe(b);
  });

  it("devolve null quando não reconhece", () => {
    expect(munKey("GO", "Xique-Xique-Que-Não-Existe")).toBeNull();
  });
});

describe("municipioPorCodigo", () => {
  it("acha pelo código", () => {
    expect(municipioPorCodigo(5208707)?.nome).toBe("Goiânia");
  });

  it("aceita código como texto (é assim que a API do CNPJ devolve)", () => {
    expect(municipioPorCodigo("5208707")?.nome).toBe("Goiânia");
  });

  it("não estoura com lixo", () => {
    for (const v of [null, undefined, 0, "", "abc", NaN]) {
      expect(municipioPorCodigo(v as never)).toBeNull();
    }
  });
});
