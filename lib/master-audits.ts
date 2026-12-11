/**
 * E16 — lógica pura do painel de suporte master (auditorias de todos os clientes).
 *
 * A autorização (if-master) e o cross-tenant vivem no BACKEND. Aqui só: clampar o teto de página
 * (regra da casa — nenhuma listagem devolve tudo), rótulos de status e conformidade para exibição.
 * Nenhuma regra de negócio.
 */

/** Teto de itens por página (o servidor também impõe; isto é UX + defesa). */
export const TETO_PAGINA = 50;

export interface AuditoriaMaster {
  audit_id: string;
  audit_tenant_id: number;
  tenant_name: string | null;
  company_nome: string | null;
  audit_numero_nf: string | null;
  audit_source?: string | null;
  audit_status: string;
  audit_created_at: string | null;
  audit_qtd_itens: number | null;
  audit_adequacao_pct?: number | null;
  audit_avg_score?: number | null;
  audit_emit_nome: string | null;
}

export interface ParamsListaMaster {
  tenant_id: number;
  page: number;
  page_size: number;
  q?: string;
}

/** Monta e sanitiza os parâmetros do pedido: página ≥ 1, page_size em [1, TETO], q aparado. */
export function montarParamsListaMaster(entrada: {
  tenantId: number;
  page?: number;
  pageSize?: number;
  q?: string;
}): ParamsListaMaster {
  // Só cai no default quando ausente/NaN; um 0 EXPLÍCITO é clampado para o mínimo (1), não trocado.
  const brutoPage = entrada.page;
  const page = Math.max(1, Math.floor(Number.isFinite(brutoPage as number) ? (brutoPage as number) : 1));
  const brutoSize = entrada.pageSize;
  const sizeNum = Math.floor(Number.isFinite(brutoSize as number) ? (brutoSize as number) : TETO_PAGINA);
  const page_size = Math.min(TETO_PAGINA, Math.max(1, sizeNum));
  const q = (entrada.q ?? "").trim();
  const out: ParamsListaMaster = { tenant_id: entrada.tenantId, page, page_size };
  if (q) out.q = q;
  return out;
}

export type VarianteBadge = "neutral" | "success" | "warning" | "info" | "danger" | "primary";

const STATUS: Record<string, { label: string; variant: VarianteBadge }> = {
  pending: { label: "Pendente", variant: "warning" },
  processing: { label: "Processando", variant: "info" },
  evaluated: { label: "Pronta para revisão", variant: "primary" },
  reviewed: { label: "Finalizada", variant: "success" },
  error: { label: "Erro", variant: "danger" },
  archived: { label: "Arquivada", variant: "neutral" },
};

/** Rótulo + variante de Badge para o status; status desconhecido volta neutro com o texto cru. */
export function statusLabelMaster(status: string): { label: string; variant: VarianteBadge } {
  return STATUS[status] ?? { label: status, variant: "neutral" };
}

/** "83%" ou "—". Usa a adequação; cai no score só quando a auditoria está finalizada. */
export function rotuloConformidade(a: AuditoriaMaster): string {
  const pct =
    a.audit_adequacao_pct != null
      ? Number(a.audit_adequacao_pct)
      : a.audit_status === "reviewed" && a.audit_avg_score != null
      ? Number(a.audit_avg_score)
      : null;
  return pct == null ? "—" : `${Math.round(pct)}%`;
}
