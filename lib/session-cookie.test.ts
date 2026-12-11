import { describe, it, expect } from "vitest";
import {
  NOME_COOKIE,
  ROTAS_QUE_EMITEM_SESSAO,
  ROTAS_QUE_ENCERRAM_SESSAO,
  opcoesCookie,
  pareceJwt,
  separarToken,
} from "./session-cookie";

const JWT = "aaa.bbb.ccc";

describe("A2.7 — opções do cookie de sessão", () => {
  it("é HttpOnly — sem isso é só um localStorage com outro nome", () => {
    expect(opcoesCookie(true).httpOnly).toBe(true);
    expect(opcoesCookie(false).httpOnly).toBe(true);
  });

  it("é Secure em produção", () => {
    expect(opcoesCookie(true).secure).toBe(true);
  });

  it("NÃO é Secure em desenvolvimento", () => {
    // Em http://localhost um cookie Secure não é guardado e ninguém loga na própria máquina.
    expect(opcoesCookie(false).secure).toBe(false);
  });

  it("é SameSite=lax, não strict", () => {
    // `strict` quebraria o retorno do OAuth do Google; `lax` ainda barra POST cross-site.
    expect(opcoesCookie(true).sameSite).toBe("lax");
  });

  it("vale para o site inteiro", () => {
    expect(opcoesCookie(true).path).toBe("/");
  });

  it("expira junto com o token (72h)", () => {
    // Cookie que vive mais que o token deixa o usuário numa sessão que parece válida e não é.
    expect(opcoesCookie(true).maxAge).toBe(72 * 60 * 60);
  });
});

describe("separarToken — o JS não pode receber o token", () => {
  it("tira o token do corpo e devolve o resto", () => {
    const { token, corpo } = separarToken({ token: JWT, user: { id: 1 }, tenants: [] });
    expect(token).toBe(JWT);
    expect(corpo).toEqual({ user: { id: 1 }, tenants: [] });
  });

  it("o corpo devolvido NÃO tem mais o campo token", () => {
    // Se vazasse, o front poderia guardá-lo de volta no localStorage e o item viraria enfeite.
    const { corpo } = separarToken({ token: JWT, user: { id: 1 } });
    expect(Object.keys(corpo as object)).not.toContain("token");
    expect(JSON.stringify(corpo)).not.toContain(JWT);
  });

  it("corpo sem token passa intacto", () => {
    const original = { user: { id: 1 } };
    const { token, corpo } = separarToken(original);
    expect(token).toBeNull();
    expect(corpo).toBe(original);
  });

  it("não estoura com corpo estranho", () => {
    for (const v of [null, undefined, "texto", 42, [], [{ token: JWT }]]) {
      expect(() => separarToken(v)).not.toThrow();
      expect(separarToken(v).token).toBeNull();
    }
  });

  it("token vazio ou só espaço não conta", () => {
    expect(separarToken({ token: "" }).token).toBeNull();
    expect(separarToken({ token: "   " }).token).toBeNull();
  });

  it("token não-string não conta", () => {
    expect(separarToken({ token: 123 }).token).toBeNull();
    expect(separarToken({ token: { a: 1 } }).token).toBeNull();
  });

  it("não muta o objeto original", () => {
    const original: Record<string, unknown> = { token: JWT, user: 1 };
    separarToken(original);
    expect(original.token).toBe(JWT);
  });
});

describe("pareceJwt", () => {
  it("aceita três partes não vazias", () => {
    expect(pareceJwt(JWT)).toBe(true);
  });

  it("recusa o que não tem cara de JWT", () => {
    // Evita gravar no cookie de sessão qualquer string que apareça num campo chamado `token`.
    for (const v of ["", "abc", "a.b", "a.b.c.d", "..", "a..c", null, undefined]) {
      expect(pareceJwt(v)).toBe(false);
    }
  });
});

describe("rotas", () => {
  it("login e os dois registros emitem sessão", () => {
    expect(ROTAS_QUE_EMITEM_SESSAO.has("auth/login")).toBe(true);
    expect(ROTAS_QUE_EMITEM_SESSAO.has("auth/register")).toBe(true);
    expect(ROTAS_QUE_EMITEM_SESSAO.has("auth/register-client")).toBe(true);
  });

  it("logout encerra", () => {
    expect(ROTAS_QUE_ENCERRAM_SESSAO.has("auth/logout")).toBe(true);
  });

  it("uma rota qualquer não mexe no cookie", () => {
    expect(ROTAS_QUE_EMITEM_SESSAO.has("companies-list")).toBe(false);
    expect(ROTAS_QUE_ENCERRAM_SESSAO.has("companies-list")).toBe(false);
  });

  it("o nome do cookie não colide com o legado do localStorage", () => {
    expect(NOME_COOKIE).not.toContain("trm_");
  });
});
