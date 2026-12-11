// E16 — lógica pura do painel de suporte master. Cenários em
// tests/gherkin/E16-painel-suporte-master.feature (cenário ⇄ teste pelo nome).
import { describe, it, expect } from "vitest";
import {
  montarParamsListaMaster,
  statusLabelMaster,
  rotuloConformidade,
  TETO_PAGINA,
  type AuditoriaMaster,
} from "./master-audits";

function aud(over: Partial<AuditoriaMaster> = {}): AuditoriaMaster {
  return {
    audit_id: "a1",
    audit_tenant_id: 7,
    tenant_name: "TENANT",
    company_nome: "EMPRESA",
    audit_numero_nf: "1",
    audit_status: "reviewed",
    audit_created_at: "2026-10-01T00:00:00Z",
    audit_qtd_itens: 3,
    audit_emit_nome: "EMIT",
    ...over,
  };
}

describe("E16 painel de suporte master", () => {
  it("Teto de página é respeitado", () => {
    expect(montarParamsListaMaster({ tenantId: 7, pageSize: 500 }).page_size).toBe(TETO_PAGINA);
  });

  it("Página mínima é 1", () => {
    expect(montarParamsListaMaster({ tenantId: 7, page: 0 }).page).toBe(1);
  });

  it("Page_size mínimo é 1", () => {
    expect(montarParamsListaMaster({ tenantId: 7, pageSize: 0 }).page_size).toBe(1);
  });

  it("Busca em branco não vai como filtro", () => {
    expect(montarParamsListaMaster({ tenantId: 7, q: "   " }).q).toBeUndefined();
  });

  it("Busca é aparada", () => {
    expect(montarParamsListaMaster({ tenantId: 7, q: "  superiston  " }).q).toBe("superiston");
  });

  it("Status conhecido vira rótulo e cor do DS", () => {
    expect(statusLabelMaster("reviewed")).toEqual({ label: "Finalizada", variant: "success" });
  });

  it("Status desconhecido não quebra", () => {
    expect(statusLabelMaster("xpto")).toEqual({ label: "xpto", variant: "neutral" });
  });

  it("Conformidade usa adequação; cai no score quando finalizada", () => {
    expect(rotuloConformidade(aud({ audit_adequacao_pct: null, audit_status: "reviewed", audit_avg_score: 83 }))).toBe("83%");
    expect(rotuloConformidade(aud({ audit_adequacao_pct: 91.4 }))).toBe("91%");
  });

  it("Sem conformidade mostra travessão", () => {
    expect(
      rotuloConformidade(aud({ audit_adequacao_pct: null, audit_status: "pending", audit_avg_score: null }))
    ).toBe("—");
  });
});
