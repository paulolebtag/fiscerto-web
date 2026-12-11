/**
 * RV-14 — filtros (empresa + competência) e exportação da lista "Minhas auditorias".
 *
 * Tudo aqui é apresentação pura: a lista já chega pronta do backend; filtramos e formatamos o que
 * já está no cliente. Nenhuma regra de negócio, nenhuma decisão de autorização.
 */

import { toCsv, type CsvColumn } from "./csv";

/** Shape mínimo que filtros/export usam — estrutural, casa com a AuditRow da página. */
export interface AuditListRow {
  audit_id: string;
  audit_numero_nf: string | null;
  audit_serie?: string | null;
  audit_modelo?: string | null;
  audit_emit_nome: string | null;
  audit_emit_cnpj: string | null;
  audit_emit_uf?: string | null;
  audit_data_emissao: string | null;
  audit_valor_total: number | null;
  audit_qtd_itens: number | null;
  audit_status: string;
  audit_adequacao_pct?: number | null;
  audit_avg_score?: number | null;
  audit_created_at: string;
  audit_company_id?: string | null;
  company_nome?: string | null;
}

export interface FiltroAuditorias {
  /** chave da empresa: company_id quando houver, senão company_nome. Vazio = todas. */
  empresa?: string;
  /** competência "AAAA-MM". Vazio = todas. */
  competencia?: string;
}

/** A chave de empresa usada no filtro (id preferido; nome como queda). */
export function chaveEmpresa(row: AuditListRow): string {
  return (row.audit_company_id ?? row.company_nome ?? "").trim();
}

/** Competência (AAAA-MM) da data de emissão, ou null se não houver/for inválida. */
export function competenciaValor(row: AuditListRow): string | null {
  const s = row.audit_data_emissao;
  if (!s) return null;
  const d = new Date(s);
  if (isNaN(d.getTime())) return null;
  const ano = d.getUTCFullYear();
  const mes = String(d.getUTCMonth() + 1).padStart(2, "0");
  return `${ano}-${mes}`;
}

/** "AAAA-MM" → "MM/AAAA" para exibir. */
export function competenciaLabel(valor: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec(valor);
  return m ? `${m[2]}/${m[1]}` : valor;
}

/** Empresas distintas presentes na lista, ordenadas por nome. */
export function empresasDistintas(
  rows: AuditListRow[]
): { chave: string; nome: string }[] {
  const mapa = new Map<string, string>();
  for (const r of rows) {
    const chave = chaveEmpresa(r);
    if (!chave) continue;
    if (!mapa.has(chave)) mapa.set(chave, (r.company_nome ?? chave).trim());
  }
  return [...mapa.entries()]
    .map(([chave, nome]) => ({ chave, nome }))
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
}

/** Competências distintas (AAAA-MM), mais recente primeiro. */
export function competenciasDistintas(rows: AuditListRow[]): string[] {
  const set = new Set<string>();
  for (const r of rows) {
    const c = competenciaValor(r);
    if (c) set.add(c);
  }
  return [...set].sort((a, b) => b.localeCompare(a));
}

/**
 * Aplica os filtros (empresa e/ou competência). Vazio em qualquer um = não filtra por ele.
 * Genérico para preservar o tipo de linha da página (que é mais largo que AuditListRow).
 */
export function filtrarAuditorias<T extends AuditListRow>(
  rows: T[],
  filtro: FiltroAuditorias
): T[] {
  const emp = (filtro.empresa ?? "").trim();
  const comp = (filtro.competencia ?? "").trim();
  return rows.filter((r) => {
    if (emp && chaveEmpresa(r) !== emp) return false;
    if (comp && competenciaValor(r) !== comp) return false;
    return true;
  });
}

const MODELO_LABEL: Record<string, string> = { "55": "NF-e", "65": "NFC-e" };

function moeda(v: number | null | undefined): string {
  if (v == null) return "";
  return Number(v).toFixed(2).replace(".", ",");
}

/** Colunas do CSV da lista de auditorias. */
export const colunasListaAuditoria: CsvColumn<AuditListRow>[] = [
  { label: "Nº NF", value: (r) => r.audit_numero_nf ?? "" },
  { label: "Série", value: (r) => r.audit_serie ?? "" },
  { label: "Modelo", value: (r) => (r.audit_modelo ? MODELO_LABEL[r.audit_modelo] ?? r.audit_modelo : "") },
  { label: "Emitente", value: (r) => r.audit_emit_nome ?? "" },
  { label: "CNPJ emitente", value: (r) => r.audit_emit_cnpj ?? "" },
  { label: "UF", value: (r) => r.audit_emit_uf ?? "" },
  { label: "Empresa", value: (r) => r.company_nome ?? "" },
  { label: "Competência", value: (r) => { const c = competenciaValor(r); return c ? competenciaLabel(c) : ""; } },
  { label: "Emissão", value: (r) => (r.audit_data_emissao ? new Date(r.audit_data_emissao).toLocaleDateString("pt-BR") : "") },
  { label: "Data da auditoria", value: (r) => (r.audit_created_at ? new Date(r.audit_created_at).toLocaleDateString("pt-BR") : "") },
  { label: "Valor total", value: (r) => moeda(r.audit_valor_total) },
  { label: "Itens", value: (r) => r.audit_qtd_itens ?? 0 },
  { label: "Conformidade (%)", value: (r) => {
      const pct = r.audit_adequacao_pct ?? (r.audit_status === "reviewed" ? r.audit_avg_score : null);
      return pct == null ? "" : String(Math.round(Number(pct)));
    } },
  { label: "Status", value: (r) => r.audit_status },
];

/** CSV da lista (BOM UTF-8 + ';' do lib/csv). */
export function csvDaListaAuditorias(rows: AuditListRow[]): string {
  return toCsv(rows, colunasListaAuditoria);
}

function limparNome(v: string): string {
  return v.replace(/[/\\:*?"<>|]/g, " ").replace(/\s+/g, " ").trim();
}

/** Nome sugerido do arquivo da lista, refletindo os filtros ativos. */
export function nomeArquivoListaAuditorias(
  filtro: FiltroAuditorias,
  nomeEmpresa?: string,
  hoje: Date = new Date()
): string {
  const partes = ["auditorias"];
  const emp = limparNome(nomeEmpresa ?? filtro.empresa ?? "");
  if (emp) partes.push(emp);
  if (filtro.competencia) partes.push(limparNome(filtro.competencia));
  const d = isNaN(hoje.getTime()) ? new Date() : hoje;
  partes.push(d.toISOString().slice(0, 10));
  return `${partes.join("_")}.csv`;
}
