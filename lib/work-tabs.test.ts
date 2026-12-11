import { describe, it, expect } from "vitest";
import {
  MAX_ABAS,
  abaDoCaminho,
  abrir,
  carregar,
  chaveDeArmazenamento,
  fechar,
  mover,
  proximoDestino,
  renomear,
  type Aba,
} from "./work-tabs";

const U = (n: number) => `0000000${n}-0000-4000-8000-000000000000`.slice(-36);
const aba = (n: number, titulo = "Auditoria"): Aba => ({
  href: `/audits/${U(n)}`,
  tipo: "auditoria",
  titulo,
});

describe("U7.5 — o que vira aba", () => {
  it("auditoria, empresa e relatório viram", () => {
    expect(abaDoCaminho(`/audits/${U(1)}`)?.tipo).toBe("auditoria");
    expect(abaDoCaminho(`/companies/${U(1)}`)?.tipo).toBe("empresa");
    expect(abaDoCaminho(`/relatorios/${U(1)}`)?.tipo).toBe("relatorio");
  });

  it("as duas listas também viram (pedido do Paulo, 31/08)", () => {
    // Eu tinha decidido o contrário; lista é contexto de trabalho ao qual se volta o tempo todo.
    expect(abaDoCaminho("/companies")?.titulo).toBe("Empresas");
    expect(abaDoCaminho("/audits")?.titulo).toBe("Auditorias");
    expect(abaDoCaminho("/companies")?.tipo).toBe("lista");
  });

  it("dashboard e configuração NÃO viram", () => {
    // Se todo clique virasse aba, a barra encheria de coisa que ninguém quer manter aberta.
    for (const p of ["/dashboard", "/settings/conta", "/", "/credits"]) {
      expect(abaDoCaminho(p)).toBeNull();
    }
  });

  it("ignora query string e barra no fim", () => {
    expect(abaDoCaminho(`/audits/${U(1)}?tab=x`)?.href).toBe(`/audits/${U(1)}`);
    expect(abaDoCaminho(`/audits/${U(1)}/`)?.href).toBe(`/audits/${U(1)}`);
  });

  it("id que não é uuid não vira aba", () => {
    expect(abaDoCaminho("/audits/123")).toBeNull();
    expect(abaDoCaminho("/audits/nova")).toBeNull();
  });

  it("não estoura com nulo", () => {
    expect(abaDoCaminho(null)).toBeNull();
    expect(abaDoCaminho(undefined)).toBeNull();
  });
});

describe("abrir", () => {
  it("abre uma nova", () => {
    expect(abrir([], aba(1))).toHaveLength(1);
  });

  it("abrir a MESMA coisa duas vezes não duplica", () => {
    // Pela busca, pelo link e pela lista tem de dar UMA aba.
    const a = abrir([], aba(1));
    expect(abrir(a, aba(1))).toHaveLength(1);
  });

  it("reabrir mantém o título já resolvido", () => {
    // Recolocar o rótulo genérico faria "Nota 12345" virar "Auditoria" na frente do usuário.
    const a = renomear(abrir([], aba(1)), aba(1).href, "Nota 12345");
    const b = abrir(a, aba(1));
    expect(b[0].titulo).toBe("Nota 12345");
  });

  it("respeita o teto, descartando a mais antiga", () => {
    let abas: Aba[] = [];
    for (let i = 1; i <= MAX_ABAS + 3; i++) abas = abrir(abas, aba(i));
    expect(abas).toHaveLength(MAX_ABAS);
    expect(abas.some((x) => x.href === aba(1).href)).toBe(false); // a mais antiga saiu
    expect(abas.at(-1)?.href).toBe(aba(MAX_ABAS + 3).href); // a nova ficou
  });
});

describe("fechar e para onde ir", () => {
  it("fecha só a indicada", () => {
    const abas = [aba(1), aba(2)];
    expect(fechar(abas, aba(1).href)).toEqual([aba(2)]);
  });

  it("fechar a ativa volta para a vizinha da ESQUERDA", () => {
    // Mandar sempre para a lista jogaria fora o contexto que as abas existem para preservar.
    const abas = [aba(1), aba(2), aba(3)];
    expect(proximoDestino(abas, aba(2).href, "/audits")).toBe(aba(1).href);
  });

  it("fechar a primeira vai para a que virou primeira", () => {
    const abas = [aba(1), aba(2)];
    expect(proximoDestino(abas, aba(1).href, "/audits")).toBe(aba(2).href);
  });

  it("fechar a última aba cai no fallback", () => {
    expect(proximoDestino([aba(1)], aba(1).href, "/audits")).toBe("/audits");
  });

  it("fechar algo que não está aberto cai no fallback", () => {
    expect(proximoDestino([aba(1)], aba(9).href, "/audits")).toBe("/audits");
  });
});

describe("renomear", () => {
  it("troca o título", () => {
    const abas = renomear([aba(1)], aba(1).href, "Nota 999");
    expect(abas[0].titulo).toBe("Nota 999");
  });

  it("título vazio não apaga o que já havia", () => {
    const abas = renomear([aba(1, "Nota 999")], aba(1).href, "   ");
    expect(abas[0].titulo).toBe("Nota 999");
  });

  it("devolve o MESMO array quando nada muda", () => {
    // Array novo a cada render dispara re-render em cadeia no React.
    const antes = [aba(1, "Nota 999")];
    expect(renomear(antes, aba(1).href, "Nota 999")).toBe(antes);
    expect(renomear(antes, "/audits/outro", "x")).toBe(antes);
  });
});

describe("armazenamento por tenant — é privacidade, não organização", () => {
  it("cada tenant tem a sua chave", () => {
    // O título carrega o NOME DA EMPRESA; chave única faria as abas do cliente A aparecerem no B.
    expect(chaveDeArmazenamento(7)).not.toBe(chaveDeArmazenamento(8));
  });

  it("sem tenant não guarda nada", () => {
    expect(chaveDeArmazenamento(null)).toBeNull();
    expect(chaveDeArmazenamento(undefined)).toBeNull();
    expect(chaveDeArmazenamento(Number.NaN)).toBeNull();
  });
});

describe("carregar o que estava guardado", () => {
  it("lê de volta o que foi salvo", () => {
    const abas = [aba(1, "Nota 1"), aba(2, "Nota 2")];
    expect(carregar(JSON.stringify(abas))).toEqual(abas);
  });

  it("lixo vira lista vazia, nunca estoura", () => {
    for (const v of [null, undefined, "", "{", "não é json", "123", '{"a":1}']) {
      expect(carregar(v)).toEqual([]);
    }
  });

  it("descarta entrada com rota que não é de aba", () => {
    // Impede que um valor adulterado no localStorage vire uma aba para qualquer rota.
    const sujo = JSON.stringify([{ href: "/settings/conta", tipo: "empresa", titulo: "x" }]);
    expect(carregar(sujo)).toEqual([]);
  });

  it("corta no teto mesmo se guardaram mais", () => {
    const muitas = Array.from({ length: MAX_ABAS + 5 }, (_, i) => aba(i + 1));
    expect(carregar(JSON.stringify(muitas))).toHaveLength(MAX_ABAS);
  });
});

describe("mover — arrastar e soltar", () => {
  const abas = [aba(1), aba(2), aba(3)];

  it("move para a direita", () => {
    const r = mover(abas, aba(1).href, aba(3).href);
    expect(r.map((a) => a.href)).toEqual([aba(2).href, aba(3).href, aba(1).href]);
  });

  it("move para a esquerda", () => {
    const r = mover(abas, aba(3).href, aba(1).href);
    expect(r.map((a) => a.href)).toEqual([aba(3).href, aba(1).href, aba(2).href]);
  });

  it("soltar na própria posição não muda nada", () => {
    expect(mover(abas, aba(2).href, aba(2).href)).toBe(abas);
  });

  it("href desconhecido não mexe em nada", () => {
    // Ex.: a aba foi fechada em outra janela no meio do arrasto.
    expect(mover(abas, "/audits/sumida", aba(1).href)).toBe(abas);
    expect(mover(abas, aba(1).href, "/audits/sumida")).toBe(abas);
  });

  it("não perde nem duplica aba", () => {
    const r = mover(abas, aba(1).href, aba(3).href);
    expect(r).toHaveLength(abas.length);
    expect(new Set(r.map((a) => a.href)).size).toBe(abas.length);
  });

  it("não muta o array original", () => {
    const antes = abas.map((a) => a.href);
    mover(abas, aba(1).href, aba(3).href);
    expect(abas.map((a) => a.href)).toEqual(antes);
  });
});
