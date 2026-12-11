import { describe, it, expect } from "vitest";
import {
  ROTAS_AUDITORIA_COM_METODO,
  esconderMetodoAuditoria,
} from "./audit-method-strip";

// Estes testes travam a promessa: para o NÃO-admin, nenhuma resposta de auditoria pode carregar
// o NOME do método (learned/grok/nome exato…), mas o resultado (NCM, adequação, "resolvido × incerto")
// tem de sobreviver intacto.

describe("esconderMetodoAuditoria — items[]", () => {
  it("troca o método por 'resolved', preservando o NCM e a adequação", () => {
    const corpo = {
      items: [
        {
          item_id: "1",
          item_resolved_ncm: "48181000",
          item_ncm_source: "learned",
          item_adequacao_pct: 67,
          item_suggestions: { classificador: { ncm: "48181000", confianca: 91 } },
          item_adequacao_detail: { ncm_source: "learned", matched: 3 },
        },
      ],
    };
    const out = esconderMetodoAuditoria(corpo) as typeof corpo;
    const it0 = out.items[0];
    expect(it0.item_ncm_source).toBe("resolved");
    expect(it0.item_suggestions).toBeNull();
    expect(it0.item_adequacao_detail.ncm_source).toBe("resolved");
    // Resultado intacto:
    expect(it0.item_resolved_ncm).toBe("48181000");
    expect(it0.item_adequacao_pct).toBe(67);
    expect(it0.item_adequacao_detail.matched).toBe(3);
  });

  it("tira do detalhe o rótulo de evidência, o selo e o motivo da busca, e mantém a pergunta", () => {
    const corpo = {
      items: [
        {
          item_ncm_source: "grok",
          item_adequacao_detail: {
            evidencia: "memoria_ia",
            selo: "gabarito",
            motivo_busca: "sem_selo",
            matched: 2,
            quarentena: { pergunta: "Resfriado ou congelado?", opcoes: [{ ncm: "02031900", rotulo: "resfriado" }] },
          },
        },
      ],
    };
    const out = esconderMetodoAuditoria(corpo) as { items: { item_adequacao_detail: Record<string, unknown> }[] };
    const det = out.items[0].item_adequacao_detail;
    expect(det).not.toHaveProperty("evidencia");
    expect(det).not.toHaveProperty("selo");
    expect(det).not.toHaveProperty("motivo_busca");
    expect(det.matched).toBe(2);
    expect(det.quarentena).toEqual({ pergunta: "Resfriado ou congelado?", opcoes: [{ ncm: "02031900", rotulo: "resfriado" }] });
  });

  it("preserva 'none' (não é método: significa 'não resolvido')", () => {
    const corpo = { items: [{ item_ncm_source: "none" }] };
    const out = esconderMetodoAuditoria(corpo) as typeof corpo;
    expect(out.items[0].item_ncm_source).toBe("none");
  });

  it("preserva null", () => {
    const corpo = { items: [{ item_ncm_source: null }] };
    const out = esconderMetodoAuditoria(corpo) as typeof corpo;
    expect(out.items[0].item_ncm_source).toBeNull();
  });

  it("tira o p8 (qual heurística do motor de certeza respondeu) do detalhe", () => {
    const corpo = {
      items: [{ item_adequacao_detail: { p8: { regra_nome: "34025000" }, resolved_ncm: "34025000" } }],
    };
    const out = esconderMetodoAuditoria(corpo) as {
      items: { item_adequacao_detail: Record<string, unknown> }[];
    };
    expect(out.items[0].item_adequacao_detail).not.toHaveProperty("p8");
    expect(out.items[0].item_adequacao_detail.resolved_ncm).toBe("34025000");
  });

  it("nenhum valor de método sobrevive — varre grok, master_name, token, gtin", () => {
    for (const metodo of ["grok", "master_name", "token", "gtin", "master_gtin", "regra_nome"]) {
      const out = esconderMetodoAuditoria({ items: [{ item_ncm_source: metodo }] }) as {
        items: { item_ncm_source: string }[];
      };
      expect(out.items[0].item_ncm_source).toBe("resolved");
    }
  });
});

describe("esconderMetodoAuditoria — report.report_payload.items_breakdown[]", () => {
  it("neutraliza o ncm_source do breakdown do DashboardView", () => {
    const corpo = {
      report: {
        report_payload: {
          items_breakdown: [
            { item_id: "1", ncm_source: "grok", adequacao_pct: 80 },
            { item_id: "2", ncm_source: "none" },
          ],
        },
      },
    };
    const out = esconderMetodoAuditoria(corpo) as typeof corpo;
    const rows = out.report.report_payload.items_breakdown;
    expect(rows[0].ncm_source).toBe("resolved");
    expect(rows[0].adequacao_pct).toBe(80); // resultado intacto
    expect(rows[1].ncm_source).toBe("none"); // incerto preservado
  });
});

describe("esconderMetodoAuditoria — robustez", () => {
  it("é idempotente (rodar de novo não muda nada)", () => {
    const corpo = { items: [{ item_ncm_source: "learned" }] };
    const a = esconderMetodoAuditoria(corpo);
    const b = esconderMetodoAuditoria(a);
    expect(b).toEqual(a);
  });

  it("aceita corpos sem os campos sem quebrar", () => {
    expect(esconderMetodoAuditoria(null)).toBeNull();
    expect(esconderMetodoAuditoria({})).toEqual({});
    expect(esconderMetodoAuditoria({ items: [] })).toEqual({ items: [] });
    expect(esconderMetodoAuditoria({ report: null })).toEqual({ report: null });
  });

  it("cobre exatamente as rotas de auditoria que carregam método", () => {
    expect(ROTAS_AUDITORIA_COM_METODO.has("fiscal-audit/get")).toBe(true);
    expect(ROTAS_AUDITORIA_COM_METODO.has("fiscal-audit/review")).toBe(true);
    expect(ROTAS_AUDITORIA_COM_METODO.has("fiscal-audit/finalize")).toBe(true);
    expect(ROTAS_AUDITORIA_COM_METODO.has("auth/login")).toBe(false);
  });
});
