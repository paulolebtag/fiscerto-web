import { describe, it, expect } from "vitest";
import { montarSubscribe, esperaDoBackoff } from "./realtime-handshake";

describe("A2.6b — handshake do WS manda ticket, nunca o token", () => {
  it("monta o subscribe com o ticket", () => {
    const p = montarSubscribe("abc123", 7, "uuid-do-tenant");
    expect(p).toEqual({
      type: "subscribe",
      ticket: "abc123",
      tenant_id: 7,
      tenant_uid: "uuid-do-tenant",
    });
  });

  it("NUNCA inclui um campo `token`", () => {
    // O ponto do item. Se alguém reintroduzir o token "só para o caso de", este teste cai.
    const p = montarSubscribe("abc123", 7, null);
    expect(Object.keys(p ?? {})).not.toContain("token");
  });

  it("sem ticket não monta nada — e quem chama não conecta", () => {
    // Sem degradação graciosa: cair para o token bastaria derrubar a emissão para a credencial
    // forte voltar a trafegar.
    expect(montarSubscribe(null, 7, "u")).toBeNull();
    expect(montarSubscribe("", 7, "u")).toBeNull();
    expect(montarSubscribe("   ", 7, "u")).toBeNull();
  });

  it("sem tenant não monta nada", () => {
    expect(montarSubscribe("abc", null, "u")).toBeNull();
    expect(montarSubscribe("abc", 0, "u")).toBeNull();
    expect(montarSubscribe("abc", -3, "u")).toBeNull();
    expect(montarSubscribe("abc", Number.NaN, "u")).toBeNull();
  });

  it("tenant_uid ausente vira null, não `undefined`", () => {
    // `undefined` some no JSON.stringify e o backend receberia um campo a menos sem querer.
    const p = montarSubscribe("abc", 7, undefined);
    expect(p?.tenant_uid).toBeNull();
    expect(JSON.stringify(p)).toContain('"tenant_uid":null');
  });

  it("tira espaço em volta do ticket", () => {
    expect(montarSubscribe("  abc  ", 7, null)?.ticket).toBe("abc");
  });
});

describe("backoff de reconexão", () => {
  it("dobra a cada tentativa", () => {
    expect(esperaDoBackoff(1)).toBe(2000);
    expect(esperaDoBackoff(2)).toBe(4000);
    expect(esperaDoBackoff(3)).toBe(8000);
  });

  it("não passa de 30s", () => {
    expect(esperaDoBackoff(10)).toBe(30000);
    expect(esperaDoBackoff(1000)).toBe(30000);
  });

  it("não devolve espera negativa nem instantânea demais", () => {
    expect(esperaDoBackoff(0)).toBe(1000);
    expect(esperaDoBackoff(-5)).toBe(1000);
  });
});
