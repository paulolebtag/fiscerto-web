// RV-12 — exportar relatório da auditoria (CSV). Cenários em
// tests/gherkin/RV-12-exportar-relatorio-auditoria.feature (cenário ⇄ teste pelo nome).
import { describe, it, expect } from "vitest";
import {
  csvDaAuditoria,
  divergenciaNcm,
  nomeArquivoExportAuditoria,
  colunasExportAuditoria,
} from "./audit-export";
import type { ReviewItem, ReviewViewData } from "@/components/fiscal-audit/ReviewView";

function item(over: Partial<ReviewItem> = {}): ReviewItem {
  return {
    item_id: "i1",
    item_nitem: 1,
    item_cprod: "C1",
    item_cean: null,
    item_xprod: "ARROZ",
    item_ncm: "22021000",
    item_cest: null,
    item_cfop: "5102",
    item_pis: null,
    item_cofins: null,
    item_qcom: 1,
    item_vuncom: 10,
    item_vprod: 10,
    item_eval_status: "ok",
    item_eval_category: null,
    validations: [],
    correction: null,
    ...over,
  } as ReviewItem;
}

function auditoria(items: ReviewItem[], auditOver: Record<string, unknown> = {}): ReviewViewData {
  return {
    audit: {
      audit_id: "a1",
      audit_numero_nf: "201054",
      audit_emit_nome: null,
      audit_emit_cnpj: null,
      audit_status: "reviewed",
      company_nome: "SUPERISTON",
      audit_data_emissao: "2026-10-01T00:00:00.000Z",
      ...auditOver,
    },
    items,
    report: null,
  } as ReviewViewData;
}

function linhas(csv: string): string[] {
  return csv.replace(/^﻿/, "").split("\r\n");
}

describe("RV-12 exportar relatório da auditoria", () => {
  it("Uma linha por item auditado", () => {
    const csv = csvDaAuditoria(auditoria([item(), item({ item_nitem: 2 }), item({ item_nitem: 3 })]));
    const ls = linhas(csv);
    expect(ls).toHaveLength(4); // 1 cabeçalho + 3 dados
  });

  it("O cabeçalho não expõe a origem do NCM", () => {
    const csv = csvDaAuditoria(auditoria([item()]));
    const header = linhas(csv)[0].toLowerCase();
    expect(header).not.toContain("origem");
    expect(header).not.toContain("ncm_source");
    expect(header).not.toContain("fonte");
  });

  it("Campos principais do item aparecem", () => {
    const csv = csvDaAuditoria(
      auditoria([item({ item_xprod: "FEIJAO", item_ncm: "09011110", item_resolved_ncm: "09012100" })])
    );
    const dados = linhas(csv)[1];
    expect(dados).toContain("FEIJAO");
    expect(dados).toContain("09011110");
    expect(dados).toContain("09012100");
  });

  it("Divergência de NCM é marcada", () => {
    expect(divergenciaNcm(item({ item_ncm: "22021000", item_resolved_ncm: "22029900" }))).toBe("Sim");
  });

  it("Sem divergência quando os NCMs são iguais", () => {
    expect(divergenciaNcm(item({ item_ncm: "22021000", item_resolved_ncm: "22021000" }))).toBe("Não");
  });

  it("NCM apurado ausente não marca divergência", () => {
    expect(divergenciaNcm(item({ item_ncm: "22021000", item_resolved_ncm: null }))).toBe("");
  });

  it("Compara NCM com e sem pontuação", () => {
    expect(divergenciaNcm(item({ item_ncm: "2202.10.00", item_resolved_ncm: "22021000" }))).toBe("Não");
  });

  it("Descrição com ponto-e-vírgula é escapada", () => {
    const csv = csvDaAuditoria(auditoria([item({ item_xprod: "ARROZ; FEIJAO" })]));
    expect(csv).toContain('"ARROZ; FEIJAO"');
  });

  it("BOM UTF-8 para acento abrir certo no Excel", () => {
    const csv = csvDaAuditoria(auditoria([item()]));
    expect(csv.charCodeAt(0)).toBe(0xfeff);
  });

  it("Nome do arquivo tem empresa e número da NF", () => {
    const nome = nomeArquivoExportAuditoria(auditoria([item()]));
    expect(nome).toContain("SUPERISTON");
    expect(nome).toContain("201054");
    expect(nome.endsWith(".csv")).toBe(true);
  });

  it("Nome do arquivo sem caracteres proibidos", () => {
    const nome = nomeArquivoExportAuditoria(
      auditoria([item()], { company_nome: "A/B: C*D", audit_numero_nf: "1" })
    );
    expect(nome).not.toMatch(/[/\\:*?"<>|]/);
  });

  it("A origem do NCM não está entre as colunas (defesa extra)", () => {
    const rotulos = colunasExportAuditoria.map((c) => c.label.toLowerCase()).join("|");
    expect(rotulos).not.toContain("origem");
    expect(rotulos).not.toContain("source");
  });
});
