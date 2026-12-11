/**
 * RV-12 — Exportar o relatório de uma auditoria em CSV (apresentação pura).
 *
 * Toda a decisão de conformidade/NCM já vem pronta do backend (ReviewViewData); aqui só
 * formatamos o que já foi calculado. Nenhuma regra de negócio mora neste arquivo.
 *
 * ⚠️ NÃO exporta `item_ncm_source` (o "como" do NCM é sigiloso — Ajuste 1, esconde a origem
 *    de não-master). Exportamos o NCM declarado e o apurado, mais o "por quê" público quando vier.
 */

import { toCsv, type CsvColumn } from "./csv";
import type { ReviewItem, ReviewViewData } from "@/components/fiscal-audit/ReviewView";

/** Só dígitos — para comparar NCMs vindos com/sem pontuação. */
function soDigitos(v: string | null | undefined): string {
  return (v ?? "").replace(/\D/g, "");
}

function moeda(v: number | null | undefined): string {
  if (v == null) return "";
  return Number(v).toFixed(2).replace(".", ",");
}

function numero(v: number | null | undefined): string {
  if (v == null) return "";
  return String(v).replace(".", ",");
}

/**
 * "Sim" quando o NCM apurado existe e difere do declarado; "Não" quando são iguais;
 * vazio quando não há apurado (auditoria antiga, ou item não resolvido).
 */
export function divergenciaNcm(item: ReviewItem): string {
  const apurado = soDigitos(item.item_resolved_ncm);
  if (!apurado) return "";
  const declarado = soDigitos(item.item_ncm);
  return apurado === declarado ? "Não" : "Sim";
}

/** Colunas do CSV da auditoria, na ordem de leitura. Sem a origem do NCM (sigilosa). */
export const colunasExportAuditoria: CsvColumn<ReviewItem>[] = [
  { label: "Item", value: (r) => r.item_nitem },
  { label: "Código", value: (r) => r.item_cprod ?? "" },
  { label: "GTIN/EAN", value: (r) => r.item_cean ?? "" },
  { label: "Descrição", value: (r) => r.item_xprod },
  { label: "NCM declarado", value: (r) => soDigitos(r.item_ncm) },
  { label: "NCM apurado", value: (r) => soDigitos(r.item_resolved_ncm) },
  { label: "Divergência NCM", value: (r) => divergenciaNcm(r) },
  { label: "CEST declarado", value: (r) => soDigitos(r.item_cest) },
  { label: "CEST apurado", value: (r) => soDigitos(r.item_resolved_cest) },
  { label: "CFOP", value: (r) => r.item_cfop ?? "" },
  { label: "PIS", value: (r) => r.item_pis ?? "" },
  { label: "COFINS", value: (r) => r.item_cofins ?? "" },
  { label: "Quantidade", value: (r) => numero(r.item_qcom) },
  { label: "Valor unitário", value: (r) => moeda(r.item_vuncom) },
  { label: "Valor total", value: (r) => moeda(r.item_vprod) },
  { label: "Adequação (%)", value: (r) => numero(r.item_adequacao_pct) },
  { label: "Avaliação", value: (r) => r.item_eval_category ?? "" },
  { label: "Ignorado no relatório", value: (r) => (r.item_ignored ? "Sim" : "Não") },
];

/** CSV completo da auditoria (BOM UTF-8 + delimitador ';' do lib/csv). */
export function csvDaAuditoria(data: ReviewViewData): string {
  return toCsv(data.items ?? [], colunasExportAuditoria);
}

/** Tira o que o Windows não aceita em nome de arquivo e aparas de borda. */
function limparNome(v: string): string {
  return v
    .replace(/[/\\:*?"<>|]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Nome sugerido: `auditoria_<empresa>_NF<numero>_<AAAA-MM-DD>.csv`.
 * Usa a data de emissão quando houver; senão, a data de hoje.
 */
export function nomeArquivoExportAuditoria(
  data: ReviewViewData,
  hoje: Date = new Date()
): string {
  const empresa = limparNome(data.audit?.company_nome ?? "empresa") || "empresa";
  const nf = limparNome(data.audit?.audit_numero_nf ?? "") || "sem-nf";
  const emissao = data.audit?.audit_data_emissao
    ? new Date(data.audit.audit_data_emissao)
    : hoje;
  const d = isNaN(emissao.getTime()) ? hoje : emissao;
  const iso = d.toISOString().slice(0, 10);
  return `auditoria_${empresa}_NF${nf}_${iso}.csv`;
}
