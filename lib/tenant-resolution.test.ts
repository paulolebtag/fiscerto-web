import { describe, it, expect } from "vitest";
import { mesmaLista, precisaConfigurar, precisaOnboarding, resolverTenant } from "./tenant-resolution";
import type { Tenant } from "./types";

const t = (id: number, slug = `t-${id}`) => ({ tenant_id: id, tenant_slug: slug } as Tenant);

describe("P6.4 — resolver o workspace", () => {
  it("abre o guardado quando ele ainda vale", () => {
    const r = resolverTenant([t(1), t(2)], "2");
    expect(r.tenant?.tenant_id).toBe(2);
    expect(r.limparEscolha).toBe(false);
  });

  it("sem nada guardado e um só workspace, abre ele", () => {
    expect(resolverTenant([t(7)], null).tenant?.tenant_id).toBe(7);
  });

  it("🔴 O BECO SEM SAÍDA: escolha morta + um só workspace", () => {
    // Era aqui que o app abria com TODAS as telas vazias, sem erro e sem redirecionamento —
    // o `else if` nunca rodava porque havia algo guardado.
    const r = resolverTenant([t(7)], "999");
    expect(r.tenant?.tenant_id).toBe(7);
    expect(r.limparEscolha).toBe(true);
  });

  it("escolha morta + vários workspaces: quem decide é a pessoa", () => {
    // Escolher por ela seria pior: abriria o workspace errado sem avisar.
    const r = resolverTenant([t(1), t(2)], "999");
    expect(r.tenant).toBeNull();
    expect(r.limparEscolha).toBe(true);
  });

  it("sem workspace nenhum (é o caso de quem acabou de se cadastrar)", () => {
    const r = resolverTenant([], "5");
    expect(r.tenant).toBeNull();
    expect(r.limparEscolha).toBe(true);
  });

  it("não estoura com lista nula", () => {
    expect(resolverTenant(null, null).tenant).toBeNull();
    expect(resolverTenant(undefined, "1").tenant).toBeNull();
  });

  it("guardado com lixo não vira id 0 nem NaN", () => {
    for (const lixo of ["abc", "", "  ", "null", "undefined"]) {
      const r = resolverTenant([t(7)], lixo);
      expect(r.tenant?.tenant_id).toBe(7); // cai no único, em vez de travar
    }
  });

  it("só manda limpar quando havia algo guardado", () => {
    expect(resolverTenant([t(1), t(2)], null).limparEscolha).toBe(false);
    expect(resolverTenant([], null).limparEscolha).toBe(false);
  });
});

describe("precisaConfigurar", () => {
  it("reconhece o rascunho criado no cadastro", () => {
    expect(precisaConfigurar(t(1, "workspace-abc123"))).toBe(true);
  });

  it("workspace já nomeado não pede configuração de novo", () => {
    expect(precisaConfigurar(t(1, "contabilidade-silva"))).toBe(false);
  });

  it("não estoura sem tenant ou sem slug", () => {
    expect(precisaConfigurar(null)).toBe(false);
    expect(precisaConfigurar(undefined)).toBe(false);
    expect(precisaConfigurar({ tenant_id: 1 } as Tenant)).toBe(false);
  });
});

describe("E10 P1 — precisaOnboarding (gate do onboarding obrigatório)", () => {
  const base = (over: Partial<Tenant> = {}): Tenant =>
    ({
      tenant_id: 1,
      tenant_user_role: "admin",
      tenant_is_blocked: false,
      tenant_is_archived: false,
      onboarding_pending: true,
      ...over,
    } as Tenant);

  it("admin de conta ativa com pendência: mostra o gate", () => {
    expect(precisaOnboarding(base())).toBe(true);
  });

  it("sem a flag do backend (endpoint antigo) NÃO trava", () => {
    expect(precisaOnboarding(base({ onboarding_pending: undefined }))).toBe(false);
    expect(precisaOnboarding(base({ onboarding_pending: false }))).toBe(false);
  });

  it("só admin vê — normal e agents_admin passam direto", () => {
    expect(precisaOnboarding(base({ tenant_user_role: "normal" }))).toBe(false);
    expect(precisaOnboarding(base({ tenant_user_role: "agents_admin" }))).toBe(false);
  });

  it("conta bloqueada ou arquivada não mostra o gate", () => {
    expect(precisaOnboarding(base({ tenant_is_blocked: true }))).toBe(false);
    expect(precisaOnboarding(base({ tenant_is_archived: true }))).toBe(false);
  });

  it("não estoura sem tenant", () => {
    expect(precisaOnboarding(null)).toBe(false);
    expect(precisaOnboarding(undefined)).toBe(false);
  });
});

describe("mesmaLista — evita o app piscar sem motivo", () => {
  it("array novo com o mesmo conteúdo é a mesma lista", () => {
    // `refreshUser()` devolve um array NOVO a cada chamada; sem isto o contexto zerava a seleção
    // e o app inteiro mostrava spinner sem nada ter mudado.
    expect(mesmaLista([t(1), t(2)], [t(1), t(2)])).toBe(true);
  });

  it("ordem diferente é lista diferente", () => {
    // Conservador de propósito: reordenar pode mudar qual é "o primeiro" em outras telas.
    expect(mesmaLista([t(1), t(2)], [t(2), t(1)])).toBe(false);
  });

  it("tamanho diferente é lista diferente", () => {
    expect(mesmaLista([t(1)], [t(1), t(2)])).toBe(false);
  });

  it("nulo e vazio são a mesma coisa", () => {
    expect(mesmaLista(null, [])).toBe(true);
    expect(mesmaLista(undefined, null)).toBe(true);
  });
});
