// PESQPROD — Pesquisar Produto. Cliente de API da feature (só apresentação/UX; toda regra de
// negócio — busca, cobrança, classificação — vive no backend N8N+Postgres).
import { api } from "@/lib/api";
import type { ReviewViewData, ReviewItem } from "@/components/fiscal-audit/ReviewView";

export interface ProdutoSugestao {
  product_id: string;
  description: string;
  ncm: string | null;
  cest: string | null;
  gtin: string | null;
  brand: string | null;
  category: string | null;
  has_image: boolean;
}

// Espelha public.preview_audit_charge (reason ∈ ok|insufficient_tenant|insufficient_child|insufficient_parent).
export interface AuditChargePreview {
  new_count: number;
  unit_price: number;
  unit_cost: number;
  total: number;
  payer_kind: string;
  balance: number;
  reason: string;
  sufficient: boolean;
  error?: string;
}

// Resposta de /produtos/consulta. ok=false = sem saldo (auditoria retida na fila de crédito).
export interface ConsultaResult {
  ok: boolean;
  audit_id?: string;
  item_id?: string;
  charged_count?: number;
  reason?: string;
  needed?: number;
  balance?: number;
  new_count?: number;
}

export type { ReviewViewData, ReviewItem };

/** Sugestões do catálogo (sem custo, sem escrever). GTIN 8–14 dígitos casa exato primeiro. */
export function suggestProdutos(tenantId: number, q: string) {
  return api.post<{ produtos: ProdutoSugestao[] }>("/produtos/suggest", {
    tenant_id: tenantId,
    q,
  });
}

/** Preview do custo da consulta para a empresa escolhida (reusa preview_audit_charge). */
export function precheckConsulta(tenantId: number, companyId: string, xprod: string) {
  return api.post<AuditChargePreview>("/produtos/consulta-precheck", {
    tenant_id: tenantId,
    company_id: companyId,
    xprod,
  });
}

/** Cria a consulta (auditoria search de 1 item), cobra se novo e classifica. */
export function consultarProduto(
  tenantId: number,
  companyId: string,
  xprod: string,
  cean?: string | null,
) {
  return api.post<ConsultaResult>("/produtos/consulta", {
    tenant_id: tenantId,
    company_id: companyId,
    xprod,
    cean: cean ?? "",
  });
}

/** Ficha do produto consultado — reusa GET /fiscal-audit/get (não cria contrato novo). */
export async function getFichaConsulta(tenantId: number, auditId: string) {
  const data = await api.get<ReviewViewData>(
    `/fiscal-audit/get?audit_id=${encodeURIComponent(auditId)}&tenant_id=${tenantId}`,
  );
  const item = (data.items ?? [])[0] ?? null;
  return { data, item };
}
