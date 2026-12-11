// RV-14 — filtros + exportação de "Minhas auditorias". Cenários em
// tests/gherkin/RV-14-filtros-minhas-auditorias.feature (cenário ⇄ teste pelo nome).
import { describe, it, expect } from "vitest";
import {
  competenciaValor,
  competenciaLabel,
  empresasDistintas,
  competenciasDistintas,
  filtrarAuditorias,
  csvDaListaAuditorias,
  nomeArquivoListaAuditorias,
  type AuditListRow,
} from "./audit-list";

function row(over: Partial<AuditListRow> = {}): AuditListRow {
  return {
    audit_id: Math.random().toString(36).slice(2),
    audit_numero_nf: "1",
    audit_emit_nome: "EMIT",
    audit_emit_cnpj: "0",
    audit_data_emissao: "2026-10-01T00:00:00.000Z",
    audit_valor_total: 10,
    audit_qtd_itens: 1,
    audit_status: "reviewed",
    audit_created_at: "2026-10-05T12:00:00.000Z",
    audit_company_id: "A",
    company_nome: "EMPRESA A",
    ...over,
  };
}

function linhas(csv: string): string[] {
  return csv.replace(/^﻿/, "").split("\r\n");
}

describe("RV-14 filtros e exportação de Minhas auditorias", () => {
  it("Competência sai da data de emissão", () => {
    const c = competenciaValor(row({ audit_data_emissao: "2026-10-01T00:00:00.000Z" }));
    expect(c).toBe("2026-10");
    expect(competenciaLabel(c!)).toBe("10/2026");
  });

  it("Sem data de emissão não tem competência", () => {
    expect(competenciaValor(row({ audit_data_emissao: null }))).toBeNull();
  });

  it("Empresas distintas sem repetir", () => {
    const rows = [
      row({ audit_company_id: "A", company_nome: "EMPRESA A" }),
      row({ audit_company_id: "A", company_nome: "EMPRESA A" }),
      row({ audit_company_id: "B", company_nome: "EMPRESA B" }),
    ];
    expect(empresasDistintas(rows)).toHaveLength(2);
  });

  it("Competências distintas em ordem decrescente", () => {
    const rows = [
      row({ audit_data_emissao: "2026-09-15T00:00:00Z" }),
      row({ audit_data_emissao: "2026-10-02T00:00:00Z" }),
      row({ audit_data_emissao: "2026-09-20T00:00:00Z" }),
    ];
    expect(competenciasDistintas(rows)).toEqual(["2026-10", "2026-09"]);
  });

  it("Filtrar por empresa", () => {
    const rows = [row({ audit_company_id: "A" }), row({ audit_company_id: "B" })];
    const r = filtrarAuditorias(rows, { empresa: "A" });
    expect(r).toHaveLength(1);
    expect(r[0].audit_company_id).toBe("A");
  });

  it("Filtrar por competência", () => {
    const rows = [
      row({ audit_data_emissao: "2026-09-10T00:00:00Z" }),
      row({ audit_data_emissao: "2026-10-10T00:00:00Z" }),
    ];
    const r = filtrarAuditorias(rows, { competencia: "2026-10" });
    expect(r).toHaveLength(1);
    expect(competenciaValor(r[0])).toBe("2026-10");
  });

  it("Filtros combinados", () => {
    const rows = [
      row({ audit_company_id: "A", audit_data_emissao: "2026-09-10T00:00:00Z" }),
      row({ audit_company_id: "A", audit_data_emissao: "2026-10-10T00:00:00Z" }),
      row({ audit_company_id: "B", audit_data_emissao: "2026-10-10T00:00:00Z" }),
    ];
    const r = filtrarAuditorias(rows, { empresa: "A", competencia: "2026-10" });
    expect(r).toHaveLength(1);
    expect(r[0].audit_company_id).toBe("A");
    expect(competenciaValor(r[0])).toBe("2026-10");
  });

  it("Sem filtro devolve tudo", () => {
    const rows = [row(), row(), row(), row(), row()];
    expect(filtrarAuditorias(rows, {})).toHaveLength(5);
  });

  it("Exporta a lista em CSV", () => {
    const csv = csvDaListaAuditorias([row(), row()]);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(linhas(csv)).toHaveLength(3); // 1 cabeçalho + 2 linhas
  });

  it("Nome do arquivo reflete os filtros", () => {
    const nome = nomeArquivoListaAuditorias(
      { empresa: "A", competencia: "2026-10" },
      "SUPERISTON"
    );
    expect(nome).toContain("SUPERISTON");
    expect(nome).toContain("2026-10");
    expect(nome.endsWith(".csv")).toBe(true);
  });
});
