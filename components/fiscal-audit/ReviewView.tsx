"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import { api } from "@/lib/api";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Icon } from "@/components/ui/icon";
import { CopyableValue } from "@/components/ui/copyable-value";
import { useConfirm } from "@/components/ui/use-confirm";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Spinner } from "@/components/ui/spinner";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import {
  Accordion,
  AccordionItem,
  AccordionTrigger,
  AccordionContent,
} from "@/components/ui/accordion";
import { RejectItemSheet, type RejectableItem } from "./RejectItemSheet";
import { DashboardView, type ReportPayload } from "./DashboardView";
import { KPI } from "@/components/ui/kpi";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetBody,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import Link from "next/link";
import { useAuth } from "@/contexts/AuthContext";
import { PorqueCell, type PorqueDoNcm } from "@/components/fiscal-audit/PorqueDoNcm";

type Category =
  | "auto_approved"
  | "needs_review"
  | "approved_by_user"
  | "rejected_by_user"
  | "timeout_error";

interface Validation {
  val_id: string;
  val_type: "name_match" | "ean_match" | string;
  val_matched_gtin: string | null;
  val_matched_description: string | null;
  val_score: number | null;
  val_result: "match" | "divergent" | "inconclusive" | null;
  val_llm_reasoning: string | null;
}

interface Correction {
  corr_id: string;
  corr_corrected_xprod: string | null;
  corr_corrected_cean: string | null;
  corr_corrected_ncm: string | null;
  corr_corrected_cest: string | null;
  corr_corrected_cfop: string | null;
  corr_corrected_pis: string | null;
  corr_corrected_cofins: string | null;
  corr_comment: string;
  corr_created_at: string;
}

// ── Redesign NCM/Tax: contrato do motor avaliar_item ──────────────────
// Cobertura por campo: 'auditado' (comparado), 'pending' (sem informação ainda),
// 'na' (não aplicável, ex. CST no Simples — NÃO é lacuna). 'sem_info' nunca chega à web.
export type TaxCoverage = "auditado" | "pending" | "na";

// Cenário de tributação do NCM (item_tax_scenarios). Exibição apenas — fora do score.
// scenario_uuid = ncm_tax_uuid (uuid5 determinístico); NUNCA usar id numérico para aplicar.
export interface TaxScenario {
  scenario_uuid: string;
  is_base: boolean;
  atividade: string | null;
  beneficio: string | null;
  icms: number | null;
  cst_csosn: number | null;
  cfop: string | null;
  cest: string | null;
  pis_cst: number | null;
  amparo_icms: string | null;
}

export interface FieldDetail {
  field: string; // NCM | CFOP | CEST | CST | PIS | COFINS
  applicable: boolean;
  declared: string | null;
  expected: string | null;
  coverage: TaxCoverage;
  ok: boolean;
}

// item_tax_snapshot — shape ANINHADO (estadual/federal). Cada fonte é null quando ausente.
// Perfil tributário COMPLETO: estadual carrega o bloco ICMS+benefícios (ncm_tax_rules);
// federal carrega PIS/COFINS, IPI e os tributos da reforma CBS/IBS/IS (ncm_tax_federal).
// Campos opcionais (`?`) toleram snapshots antigos (de 19 campos) — ausente → "sem informação".
export interface TaxSnapshotEstadual {
  // --- chaves originais (preservadas; lidas em outros pontos do código) ---
  atividade: string | null;
  beneficio: string | null;
  icms: number | null;
  cfop: string | null;
  cst_csosn: number | null;
  cest: string | null;
  amparo_icms: string | null;
  scenario_uuid: string | null;
  // --- ICMS completo ---
  ad_rem_icms?: number | null;
  icms_pdv?: number | null;
  simb_pdv?: string | null;
  red_bc_icms?: number | null;
  red_bc_icms_st?: number | null;
  icms_st?: number | null;
  iva?: number | null;
  fcp?: number | null;
  antecipado?: string | null;
  desoneracao?: string | null;
  diferimento?: number | null;
  isencao?: number | null;
  codanp?: string | null;
  vigencia_inicial?: string | null;
  vigencia_final?: string | null;
}
export interface TaxSnapshotFederal {
  // --- chaves originais (preservadas) ---
  regime: string | null;
  cest: string | null;
  cst_piscofins_sai: number | null;
  pis_pct: number | null;
  cofins_pct: number | null;
  ipi_pct: number | null;
  cbs_cst: number | null;
  cbs_aliquota: number | null;
  ibs_estadual: number | null;
  ibs_municipal: number | null;
  fed_uuid: string | null;
  // --- PIS/COFINS completo ---
  cst_piscofins_ent?: number | null;
  nri?: number | null;
  amparo_piscofins?: string | null;
  // --- IPI completo ---
  cst_ipi_entrada?: number | null;
  cst_ipi_saida?: number | null;
  cod_enquadramento?: number | null;
  // --- CBS (reforma) ---
  cbs_cclastrib?: number | null;
  cbs_cclastrib_desc?: string | null;
  cbs_cst_desc?: string | null;
  cbs_reducao?: number | null;
  cbs_reducao_bc?: number | null;
  cbs_amparo?: string | null;
  cbs_vig_ini?: string | null;
  cbs_vig_fim?: string | null;
  // --- IBS (reforma) ---
  ibs_cclastrib?: number | null;
  ibs_cclastrib_desc?: string | null;
  ibs_cst?: number | null;
  ibs_cst_desc?: string | null;
  ibs_reducao?: number | null;
  ibs_reducao_bc?: number | null;
  ibs_amparo?: string | null;
  ibs_vig_ini?: string | null;
  ibs_vig_fim?: string | null;
  // --- IS / Imposto Seletivo (reforma) ---
  is_cclastrib?: number | null;
  is_cclastrib_desc?: string | null;
  is_cst?: number | null;
  is_cst_desc?: string | null;
  is_aliquota?: number | null;
  is_amparo?: string | null;
  is_vig_ini?: string | null;
  is_vig_fim?: string | null;
}
export interface TaxSnapshot {
  estadual: TaxSnapshotEstadual | null;
  federal: TaxSnapshotFederal | null;
}

export interface AdequacaoDetail {
  fields?: FieldDetail[];
  matched?: number;
  applicable?: number;
  tax_status?: "sem_ncm" | "sem_regra" | "auditado";
  tax_status_est?: "auditado" | "uf_sem_bloco" | "sem_regra";
  tax_status_fed?: "auditado" | "sem_regra";
  resolved_ncm?: string | null;
  ncm_source?: string | null;
  // Pergunta ao contador (quarentena): o nome não decide o NCM, ou a checagem não fechou.
  // Não é método — é a pergunta; aparece para qualquer usuário (textos neutros no banco).
  quarentena?: {
    id?: number | null;
    pergunta?: string | null;
    opcoes?: { ncm: string | null; rotulo?: string | null }[] | null;
  } | null;
}

/**
 * (PRE-05b) O que a pré-auditoria daquela empresa produziu.
 *
 * `feita: false` é informação, não ausência: duas auditorias com o mesmo percentual não valem o
 * mesmo se uma rodou com as abreviações confirmadas pelo contador e a outra no escuro.
 */
export interface PreAuditoriaResumo {
  feita?: boolean | null;
  status?: string | null;
  produtos?: number | null;
  pronta_em?: string | null;
  perguntas?: number | null;
  respondidas?: number | null;
  abreviacoes?: number | null;
  prefixos?: number | null;
}

export interface ReviewItem {
  item_id: string;
  item_nitem: number;
  item_cprod: string | null;
  item_cean: string | null;
  item_xprod: string;
  item_ncm: string | null;
  item_cest: string | null;
  item_cfop: string | null;
  item_pis: string | null;
  item_cofins: string | null;
  item_qcom: number | null;
  item_vuncom: number | null;
  item_vprod: number | null;
  item_eval_status: string;
  item_eval_category: Category | null;
  // Redesign NCM: preenchidos pelo motor Evaluate-Item (podem não vir em auditorias antigas)
  item_resolved_ncm?: string | null;
  item_resolved_cest?: string | null;
  item_ncm_source?: string | null;
  item_adequacao_pct?: number | null;
  item_dedup_count?: number | null;
  // (POR-03) O "por quê" do NCM — PÚBLICO, ao contrário do item_ncm_source (o "como"), que é
  // sigiloso. Resolvido na leitura pelo backend; opcional porque auditorias antigas podem não
  // trazer (e a tela simplesmente não mostra a linha).
  porque?: PorqueDoNcm | null;
  // F1.1 (Q2): item marcado como "ignorar no relatório" — sai do denominador
  // do % de conformidade e vira bucket próprio na tela.
  item_ignored?: boolean | null;
  // Shape aninhado (estadual/federal) — ver TaxSnapshot.
  item_tax_snapshot?: TaxSnapshot | null;
  // Cenários do NCM (exibição) + detalhe por campo com cobertura (avaliar_item).
  item_tax_scenarios?: TaxScenario[] | null;
  item_adequacao_detail?: AdequacaoDetail | null;
  // Duas sugestões (classificador × Grok) — preenchido pelo motor quando divergem
  item_suggestions?: {
    classificador?: { ncm?: string; ncm_fmt?: string; descricao?: string; confianca?: number } | null;
    grok?: { ncm?: string; descricao?: string; valido?: boolean; in_top10?: boolean } | null;
  } | null;
  validations: Validation[];
  correction: Correction | null;
}

export interface ReviewViewData {
  audit: {
    audit_id: string;
    audit_numero_nf: string | null;
    audit_emit_nome: string | null;
    audit_emit_cnpj: string | null;
    audit_status: string;
    // U7.5 — o endpoint sempre devolveu estes (o `load_audit` faz
    // `to_jsonb(a) || {company_nome}`, ou seja, TODAS as colunas da auditoria). O tipo é que
    // estava estreito. Opcionais para não quebrar quem monta esse objeto em outro lugar.
    company_nome?: string | null;
    audit_data_emissao?: string | null;
    audit_qtd_itens?: number | null;
    // AUDCSV — origem da auditoria: 'xml' (nota) | 'csv' (planilha). Vem do to_jsonb(a) do backend.
    audit_source?: string | null;
    audit_import_filename?: string | null;
    // (PRE-05b) Resumo da pré-auditoria da empresa, resolvido na leitura pelo backend.
    pre_auditoria?: PreAuditoriaResumo | null;
  } | null;
  items: ReviewItem[];
  items_by_category?: Record<Category, ReviewItem[]>;
  totals?: Record<Category, number>;
  report: {
    report_total_validations: number;
    report_aprovadas: number;
    report_desaprovadas: number;
    report_avg_score: number | null;
    report_conformity_pct: number | null;
    report_payload: ReportPayload | null;
  } | null;
}

interface ReviewResponse {
  success: boolean;
  all_reviewed: boolean;
  report?: {
    aprovadas: number;
    desaprovadas: number;
    total_validations: number;
    avg_score: number | null;
    conformity_pct: number | null;
  };
}

function fmtMoney(v: number | null | undefined) {
  if (v == null) return "—";
  return `R$ ${Number(v).toFixed(2).replace(".", ",")}`;
}

type BadgeVariant = React.ComponentProps<typeof Badge>["variant"];

// Como o NCM foi resolvido pelo motor (item_ncm_source) → rótulo + cor.
// O classificador é por tokens (bag-of-words), não embeddings → "por similaridade".
const NCM_SOURCE_META: Record<string, { label: string; variant: BadgeVariant }> = {
  master_gtin: { label: "via GTIN", variant: "success" },
  master_name: { label: "nome exato", variant: "success" },
  regra_nome: { label: "regra aprovada", variant: "success" },
  ncm_semantic: { label: "por similaridade", variant: "info" },
  learned: { label: "aprendido (IA)", variant: "info" },
  grok: { label: "via IA (busca na web)", variant: "warning" },
  manual: { label: "escolha do usuário", variant: "success" },
  none: { label: "não encontrado", variant: "danger" },
};

function adequacaoTone(pct: number): BadgeVariant {
  if (pct >= 85) return "success";
  if (pct >= 60) return "warning";
  return "danger";
}

function ResultBadge({ result }: { result: string | null }) {
  if (!result) return null;
  const map: Record<string, { label: string; variant: BadgeVariant }> = {
    match: { label: "Bate", variant: "success" },
    divergent: { label: "Divergente", variant: "warning" },
    inconclusive: { label: "Inconclusivo", variant: "neutral" },
  };
  const m = map[result] || { label: result, variant: "neutral" };
  return <Badge variant={m.variant}>{m.label}</Badge>;
}

function ValidationRow({ v }: { v: Validation }) {
  const title =
    v.val_type === "name_match"
      ? "Match semântico de nome"
      : v.val_type === "ean_match"
      ? "Conferência de GTIN/EAN"
      : v.val_type === "ncm_tax_match"
      ? "Tributação por NCM (base fiscal)"
      : v.val_type === "adequacao"
      ? "Adequação fiscal da nota"
      : v.val_type;
  return (
    <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3 space-y-2">
      <div className="flex items-center gap-2">
        <Icon
          name={v.val_type === "ean_match" ? "package" : "fileText"}
          size={14}
        />
        <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {title}
        </span>
        <ResultBadge result={v.val_result} />
        {v.val_score !== null && (
          <span className="text-[11px] text-muted-foreground">
            · {v.val_score}% similar
          </span>
        )}
      </div>
      <div className="grid gap-2 text-xs md:grid-cols-2">
        <div>
          <div className="text-muted-foreground">Produto na base</div>
          <div className="font-medium">{v.val_matched_description || "—"}</div>
          {v.val_matched_gtin && (
            <div className="text-muted-foreground">
              GTIN: {v.val_matched_gtin}
            </div>
          )}
        </div>
        {v.val_llm_reasoning && (
          <div>
            <div className="text-muted-foreground">Análise da IA</div>
            <div>{v.val_llm_reasoning}</div>
          </div>
        )}
      </div>
    </div>
  );
}

// Banner não-acusatório quando parte da tributação ainda não tem regra
// (sem_regra) ou a UF não tem bloco estadual (uf_sem_bloco).
function CoverageBanner({ detail }: { detail?: AdequacaoDetail | null }) {
  if (!detail) return null;
  const semRegra = detail.tax_status === "sem_regra";
  const ufSemBloco = detail.tax_status_est === "uf_sem_bloco";
  if (!semRegra && !ufSemBloco) return null;
  const msg = semRegra
    ? "Parte da tributação ainda não tem regra cadastrada para este NCM. Os campos sem regra aparecem como “sem informação ainda” e já foram sinalizados internamente para cadastro."
    : "Auditoria estadual ainda não disponível para esta UF. Os campos estaduais (ICMS, CFOP, CST) aparecem como “sem informação ainda”; os federais (NCM, CEST, PIS, COFINS) foram auditados normalmente.";
  const tone = semRegra ? "warning" : "info";
  return (
    <div
      className="flex items-start gap-2 rounded-md p-3"
      style={{
        background: `var(--surface-${tone})`,
        border: `1px solid color-mix(in oklab, var(--${tone}-600) 22%, transparent)`,
      }}
    >
      <Icon
        name={semRegra ? "alertTriangle" : "info"}
        size={14}
        className="mt-0.5 shrink-0"
        style={{ color: `var(--${tone}-600)` }}
      />
      <p className="text-xs leading-snug text-[var(--text-secondary)]">{msg}</p>
    </div>
  );
}

// Uma linha "declarado vs esperado" por campo, respeitando a cobertura do motor.
// 'pending'/'na' nunca aparecem como reprovação.
function FieldCoverageRow({ f }: { f: FieldDetail }) {
  return (
    <div className="flex items-center justify-between gap-2 text-xs">
      <span className="w-16 shrink-0 font-medium text-[var(--text-secondary)]">{f.field}</span>
      <div className="flex flex-1 flex-wrap items-center justify-end gap-2">
        {f.coverage === "pending" ? (
          <Badge variant="neutral">sem informação ainda — em breve</Badge>
        ) : f.coverage === "na" || f.applicable === false ? (
          // `applicable: false` é o motor dizendo "não dá para comparar": é o caso da auditoria
          // por PRODUTO (catálogo), onde o item nasce sem nada declarado — não existe nota.
          // Antes a tela lia só o `ok` e carimbava "Divergente" nos 6 campos, fazendo parecer que
          // o cadastro do cliente estava todo errado quando não havia o que conferir. O motor já
          // estava certo: o `item_adequacao_pct` desses itens é nulo, eles não entram na conta.
          <span className="text-[var(--text-tertiary)]">
            {f.declared == null && f.expected
              ? `não há nota para comparar · esperado: ${f.expected}`
              : "não aplicável"}
          </span>
        ) : (
          <>
            <span className="hf-tabular text-[var(--text-secondary)]">Nota: {f.declared || "—"}</span>
            <span className="text-[var(--text-tertiary)]">·</span>
            <span className="hf-tabular text-[var(--text-secondary)]">Esperado: {f.expected || "—"}</span>
            <Badge variant={f.ok ? "success" : "danger"}>
              <Icon name={f.ok ? "check" : "x"} size={12} />
              {f.ok ? "OK" : "Divergente"}
            </Badge>
          </>
        )}
      </div>
    </div>
  );
}

function FieldCoverageList({ detail }: { detail?: AdequacaoDetail | null }) {
  const fields = detail?.fields ?? [];
  if (fields.length === 0) return null;
  return (
    <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3 space-y-1.5">
      <div className="text-xs font-semibold uppercase tracking-wide text-[var(--text-tertiary)]">
        Conferência por campo
      </div>
      {fields.map((f) => (
        <FieldCoverageRow key={f.field} f={f} />
      ))}
    </div>
  );
}

// ── Perfil tributário completo (item_tax_snapshot, todas as colunas) ──────
// Exibição apenas (fora do score). Mostra TODOS os campos do NCM apurado,
// agrupados por bloco. Campo ausente/nulo → "—" (sem informação ainda).
type FmtKind = "pct" | "num" | "cst" | "text" | "date" | "bool";

export function fmtTaxValue(raw: unknown, kind: FmtKind): string {
  if (raw === null || raw === undefined || raw === "") return "—";
  switch (kind) {
    case "pct": {
      const n = Number(raw);
      if (!Number.isFinite(n)) return "—";
      return (
        n.toLocaleString("pt-BR", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        }) + "%"
      );
    }
    case "num": {
      const n = Number(raw);
      if (!Number.isFinite(n)) return "—";
      return n.toLocaleString("pt-BR", { maximumFractionDigits: 4 });
    }
    case "cst": {
      const n = Number(raw);
      if (Number.isFinite(n)) return String(Math.trunc(n)).padStart(2, "0");
      return String(raw);
    }
    case "date": {
      const s = String(raw).slice(0, 10);
      const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
      return m ? `${m[3]}/${m[2]}/${m[1]}` : String(raw);
    }
    case "bool": {
      const s = String(raw).trim().toUpperCase();
      if (["S", "T", "1", "TRUE", "SIM"].includes(s)) return "Sim";
      if (["N", "F", "0", "FALSE", "NAO", "NÃO"].includes(s)) return "Não";
      return String(raw);
    }
    default:
      return String(raw);
  }
}

type TaxRow = { label: string; key: string; fmt: FmtKind };
type TaxGroup = { title: string; rows: TaxRow[] };

export const ESTADUAL_GROUPS: TaxGroup[] = [
  {
    title: "ICMS",
    rows: [
      { label: "Alíquota ICMS", key: "icms", fmt: "pct" },
      { label: "CST / CSOSN", key: "cst_csosn", fmt: "cst" },
      { label: "CFOP", key: "cfop", fmt: "text" },
      { label: "Ad rem ICMS", key: "ad_rem_icms", fmt: "num" },
      { label: "ICMS PDV", key: "icms_pdv", fmt: "pct" },
      { label: "Símb. PDV", key: "simb_pdv", fmt: "text" },
      { label: "Red. BC ICMS", key: "red_bc_icms", fmt: "pct" },
      { label: "Red. BC ICMS-ST", key: "red_bc_icms_st", fmt: "pct" },
      { label: "ICMS-ST", key: "icms_st", fmt: "pct" },
      { label: "IVA / MVA", key: "iva", fmt: "pct" },
      { label: "FCP", key: "fcp", fmt: "pct" },
      { label: "Antecipado", key: "antecipado", fmt: "bool" },
      { label: "Desoneração", key: "desoneracao", fmt: "text" },
      { label: "Diferimento", key: "diferimento", fmt: "pct" },
      { label: "Isenção", key: "isencao", fmt: "pct" },
      { label: "CEST", key: "cest", fmt: "text" },
      { label: "Amparo legal ICMS", key: "amparo_icms", fmt: "text" },
    ],
  },
  {
    title: "Enquadramento / vigência",
    rows: [
      { label: "Atividade", key: "atividade", fmt: "text" },
      { label: "Cód. benefício", key: "beneficio", fmt: "text" },
      { label: "CODANP", key: "codanp", fmt: "text" },
      { label: "Vigência inicial", key: "vigencia_inicial", fmt: "date" },
      { label: "Vigência final", key: "vigencia_final", fmt: "date" },
    ],
  },
];

export const FEDERAL_GROUPS: TaxGroup[] = [
  {
    title: "PIS / COFINS",
    rows: [
      { label: "CST PIS/COFINS (saída)", key: "cst_piscofins_sai", fmt: "cst" },
      { label: "CST PIS/COFINS (entrada)", key: "cst_piscofins_ent", fmt: "cst" },
      { label: "% PIS", key: "pis_pct", fmt: "pct" },
      { label: "% COFINS", key: "cofins_pct", fmt: "pct" },
      { label: "NRI", key: "nri", fmt: "num" },
      { label: "Amparo legal PIS/COFINS", key: "amparo_piscofins", fmt: "text" },
    ],
  },
  {
    title: "IPI",
    rows: [
      { label: "% IPI", key: "ipi_pct", fmt: "pct" },
      { label: "CST IPI entrada", key: "cst_ipi_entrada", fmt: "cst" },
      { label: "CST IPI saída", key: "cst_ipi_saida", fmt: "cst" },
      { label: "Cód. enquadramento", key: "cod_enquadramento", fmt: "num" },
    ],
  },
  {
    title: "CBS — reforma tributária",
    rows: [
      { label: "cClassTrib", key: "cbs_cclastrib", fmt: "num" },
      { label: "Descrição cClassTrib", key: "cbs_cclastrib_desc", fmt: "text" },
      { label: "CST", key: "cbs_cst", fmt: "cst" },
      { label: "Descrição CST", key: "cbs_cst_desc", fmt: "text" },
      { label: "Alíquota", key: "cbs_aliquota", fmt: "pct" },
      { label: "Redução", key: "cbs_reducao", fmt: "pct" },
      { label: "Redução BC", key: "cbs_reducao_bc", fmt: "pct" },
      { label: "Amparo legal", key: "cbs_amparo", fmt: "text" },
      { label: "Vigência inicial", key: "cbs_vig_ini", fmt: "date" },
      { label: "Vigência final", key: "cbs_vig_fim", fmt: "date" },
    ],
  },
  {
    title: "IBS — reforma tributária",
    rows: [
      { label: "cClassTrib", key: "ibs_cclastrib", fmt: "num" },
      { label: "Descrição cClassTrib", key: "ibs_cclastrib_desc", fmt: "text" },
      { label: "CST", key: "ibs_cst", fmt: "cst" },
      { label: "Descrição CST", key: "ibs_cst_desc", fmt: "text" },
      { label: "IBS estadual", key: "ibs_estadual", fmt: "pct" },
      { label: "IBS municipal", key: "ibs_municipal", fmt: "pct" },
      { label: "Redução", key: "ibs_reducao", fmt: "pct" },
      { label: "Redução BC", key: "ibs_reducao_bc", fmt: "pct" },
      { label: "Amparo legal", key: "ibs_amparo", fmt: "text" },
      { label: "Vigência inicial", key: "ibs_vig_ini", fmt: "date" },
      { label: "Vigência final", key: "ibs_vig_fim", fmt: "date" },
    ],
  },
  {
    title: "IS — Imposto Seletivo (reforma)",
    rows: [
      { label: "cClassTrib", key: "is_cclastrib", fmt: "num" },
      { label: "Descrição cClassTrib", key: "is_cclastrib_desc", fmt: "text" },
      { label: "CST", key: "is_cst", fmt: "cst" },
      { label: "Descrição CST", key: "is_cst_desc", fmt: "text" },
      { label: "Alíquota", key: "is_aliquota", fmt: "pct" },
      { label: "Amparo legal", key: "is_amparo", fmt: "text" },
      { label: "Vigência inicial", key: "is_vig_ini", fmt: "date" },
      { label: "Vigência final", key: "is_vig_fim", fmt: "date" },
    ],
  },
];

function TaxGroupBlock({
  group,
  source,
  copyable = false,
}: {
  group: TaxGroup;
  source: Record<string, unknown> | null | undefined;
  copyable?: boolean;
}) {
  return (
    <div className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5">
      <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-[var(--text-tertiary)]">
        {group.title}
      </div>
      <dl className="space-y-1">
        {group.rows.map((r) => {
          const val = fmtTaxValue(source?.[r.key], r.fmt);
          const empty = val === "—";
          return (
            <div key={r.key} className="flex items-baseline justify-between gap-3">
              <dt className="shrink-0 text-[11.5px] text-[var(--text-secondary)]">
                {r.label}
              </dt>
              <dd
                className={
                  "hf-tabular text-right text-[12px] " +
                  (empty
                    ? "text-[var(--text-tertiary)]"
                    : "font-medium text-[var(--text-primary)]")
                }
              >
                {copyable && !empty ? <CopyableValue value={val} /> : val}
              </dd>
            </div>
          );
        })}
      </dl>
    </div>
  );
}

// Exportado para reuso na ficha do PESQPROD (Pesquisar Produto). Mesma ficha tributária,
// fora do contexto de auditoria de nota.
export function TaxProfilePanel({
  snapshot,
  defaultOpen = false,
  copyable = false,
}: {
  snapshot?: TaxSnapshot | null;
  /** Já abre o painel (usado no PESQPROD). Na auditoria fica fechado por padrão. */
  defaultOpen?: boolean;
  /** Mostra botão de copiar em cada valor no hover (usado no PESQPROD). */
  copyable?: boolean;
}) {
  const estadual = snapshot?.estadual ?? null;
  const federal = snapshot?.federal ?? null;
  if (!estadual && !federal) return null;

  return (
    <Accordion
      type="single"
      collapsible
      defaultValue={defaultOpen ? "tax-profile" : undefined}
      className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-subtle)]"
    >
      <AccordionItem value="tax-profile" className="border-b-0">
        <AccordionTrigger className="px-3 py-2.5 text-xs font-semibold uppercase tracking-wide text-[var(--text-tertiary)]">
          Perfil tributário completo do NCM
        </AccordionTrigger>
        <AccordionContent className="px-3 pb-3">
          <p className="mb-2 text-[11px] text-[var(--text-tertiary)]">
            Todos os campos apurados para o NCM nesta UF/atividade. Exibição
            informativa — não entra no score. Campos da reforma (CBS/IBS/IS) não
            existem na nota; são mostrados apenas como referência.
          </p>
          <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
            {estadual && (
              <div className="space-y-2">
                <div className="text-[11px] font-semibold text-[var(--text-secondary)]">
                  Estadual (ICMS)
                </div>
                {ESTADUAL_GROUPS.map((g) => (
                  <TaxGroupBlock
                    key={g.title}
                    group={g}
                    source={estadual as unknown as Record<string, unknown>}
                    copyable={copyable}
                  />
                ))}
              </div>
            )}
            {federal && (
              <div className="space-y-2">
                <div className="text-[11px] font-semibold text-[var(--text-secondary)]">
                  Federal (PIS/COFINS, IPI, reforma)
                </div>
                {FEDERAL_GROUPS.map((g) => (
                  <TaxGroupBlock
                    key={g.title}
                    group={g}
                    source={federal as unknown as Record<string, unknown>}
                    copyable={copyable}
                  />
                ))}
              </div>
            )}
          </div>
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  );
}

/** Lightbox de imagem — overlay full-screen (portal p/ body), fecha por X, backdrop ou Esc. */
function ImageLightbox({
  src,
  alt,
  onClose,
}: {
  src: string;
  alt: string;
  onClose: () => void;
}) {
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    // trava o scroll do fundo enquanto aberto
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  if (typeof document === "undefined") return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={alt || "Imagem do produto"}
      onClick={onClose}
      className="fixed inset-0 z-[1300] flex items-center justify-center bg-black/80 p-6 backdrop-blur-sm"
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Fechar"
        className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20"
      >
        <Icon name="x" size={20} />
      </button>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={alt}
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90vh] max-w-[90vw] rounded-[var(--radius-md)] object-contain shadow-2xl"
      />
    </div>,
    document.body,
  );
}

/**
 * O cartao de UM item da auditoria: os dados apurados, a pergunta do motor quando existe, as
 * sugestoes e todas as acoes (aprovar, reprovar, aplicar NCM, ignorar).
 *
 * Exportado porque o painel lateral da aba Produtos (CAT-06) mostra exatamente isto. Duplicar a
 * regua de auditoria em dois lugares seria garantir que um dos dois fica para tras.
 */
export const ItemCard = React.memo(function ItemCard({
  item,
  auditId,
  category,
  tenantId,
  imageUrl,
  onApprove,
  onRequestReject,
  onApplied,
  onIgnore,
}: {
  item: ReviewItem;
  auditId: string;
  category: Category;
  tenantId?: number;
  /** Foto do produto (MinIO, por GTIN). Em F1 vem null → empty state; F1.2 popula. */
  imageUrl?: string | null;
  onApprove: (itemId: string, report?: ReviewResponse["report"]) => void;
  onRequestReject: (it: ReviewItem) => void;
  onApplied: () => void;
  /** Toggle "ignorar no relatório" (Q2) — persiste e recalcula o %. */
  onIgnore: (itemId: string, ignored: boolean, report?: ReviewResponse["report"]) => void;
}) {
  const [saving, setSaving] = React.useState(false);
  const { confirm, confirmDialog } = useConfirm();
  const [applyingUuid, setApplyingUuid] = React.useState<string | null>(null);
  const [imgError, setImgError] = React.useState(false);
  const [lightboxOpen, setLightboxOpen] = React.useState(false);
  const [ignoring, setIgnoring] = React.useState(false);
  // (POR-04) Quando o contador pede explicação para este item. Estado local: o pedido é por item,
  // e guardar no pai faria a lista inteira redesenhar a cada clique.
  const [porqueSolicitado, setPorqueSolicitado] = React.useState<Record<string, string>>({});

  /**
   * (POR-04) Pede à equipe o fundamento deste produto.
   *
   * O botão só aparece quando o item está no "porquê automático" (a descrição da NCM) — pedir
   * explicação para algo que já tem fundamento escrito só geraria fila para ninguém.
   * Quem decide se pode é o backend: tenant dono da auditoria, 403 antes de gravar, e um pedido
   * aberto por produto+NCM (pedir de novo não duplica).
   */
  const solicitarPorque = async (it: ReviewItem) => {
    try {
      await api.post("/fiscal-audit/porque-solicitar", {
        tenant_id: tenantId,
        item_id: it.item_id,
        audit_id: auditId,
      });
      setPorqueSolicitado((m) => ({
        ...m,
        [it.item_id]: new Date().toLocaleDateString("pt-BR"),
      }));
      toast.success("Pedido enviado. A resposta aparece aqui quando estiver pronta.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível enviar o pedido");
    }
  };
  // Só admin de sistema vê COMO o NCM foi obtido (o método). Gate pelo usuário logado, não pelo
  // tenant. Ver a nota no ReviewView; o backend também omite o campo para não-admin.
  const { user } = useAuth();
  const podeVerMetodo = !!user?.user_is_master_admin;

  const toggleIgnore = async () => {
    const next = !item.item_ignored;
    setIgnoring(true);
    try {
      const res = await api.post<ReviewResponse>("/fiscal-audit/ignore", {
        item_id: item.item_id,
        audit_id: auditId,
        ignored: next,
      });
      toast.success(next ? "Item ignorado no relatório" : "Item voltou ao relatório");
      onIgnore(item.item_id, next, res.report);
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Falha ao atualizar o item");
    } finally {
      setIgnoring(false);
    }
  };

  const scenarios = item.item_tax_scenarios ?? [];
  // "Aplicado" = cenário que o snapshot estadual elegeu (não há flag persistida).
  const appliedUuid = item.item_tax_snapshot?.estadual?.scenario_uuid ?? null;

  const applyScenario = async (s: TaxScenario) => {
    if (!tenantId) {
      toast.error("Tenant não selecionado");
      return;
    }
    const ok = await confirm({
      title: "Aplicar este cenário?",
      description: "A auditoria do item será reavaliada com o cenário escolhido.",
      confirmText: "Aplicar",
    });
    if (!ok) return;
    setApplyingUuid(s.scenario_uuid);
    try {
      // Front só envia o scenario_uuid; o backend revalida e chama avaliar_item.
      await api.post("/fiscal-audit/apply-scenario", {
        tenant_id: tenantId,
        audit_id: auditId,
        item_id: item.item_id,
        scenario_uuid: s.scenario_uuid,
      });
      toast.success("Cenário aplicado — item reavaliado");
      onApplied();
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Falha ao aplicar cenário");
    } finally {
      setApplyingUuid(null);
    }
  };

  const scenarioColumns: DataTableColumn<TaxScenario>[] = [
    {
      key: "atividade",
      header: "Atividade",
      cell: (s) => (
        <div className="flex min-w-0 flex-col gap-1">
          <span className="truncate">{s.atividade || "—"}</span>
          <div className="flex flex-wrap gap-1">
            {s.is_base && <Badge variant="success">Base</Badge>}
            {appliedUuid && s.scenario_uuid === appliedUuid && <Badge variant="info">Aplicado</Badge>}
          </div>
        </div>
      ),
    },
    { key: "beneficio", header: "Benefício", cell: (s) => s.beneficio || "—" },
    {
      key: "icms",
      header: "ICMS%",
      align: "right",
      cell: (s) => (s.icms != null ? <span className="hf-tabular">{s.icms}</span> : "—"),
    },
    {
      key: "cst",
      header: "CST",
      align: "right",
      cell: (s) => (s.cst_csosn != null ? <span className="hf-tabular">{s.cst_csosn}</span> : "—"),
    },
    { key: "cfop", header: "CFOP", cell: (s) => <span className="hf-tabular">{s.cfop || "—"}</span> },
    { key: "cest", header: "CEST", cell: (s) => <span className="hf-tabular">{s.cest || "—"}</span> },
    {
      key: "pis_cst",
      header: "PIS CST",
      align: "right",
      cell: (s) => (s.pis_cst != null ? <span className="hf-tabular">{s.pis_cst}</span> : "—"),
    },
    {
      key: "amparo",
      header: "Amparo",
      cell: (s) => <span className="truncate text-[var(--text-tertiary)]">{s.amparo_icms || "—"}</span>,
    },
    {
      key: "apply",
      header: "",
      align: "right",
      cell: (s) =>
        appliedUuid && s.scenario_uuid === appliedUuid ? null : (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={applyingUuid != null}
            onClick={() => applyScenario(s)}
          >
            {applyingUuid === s.scenario_uuid ? <Spinner size={12} /> : <Icon name="check" size={12} />}
            Aplicar cenário
          </Button>
        ),
    },
  ];

  const approve = async () => {
    setSaving(true);
    try {
      const res = await api.post<ReviewResponse>("/fiscal-audit/review", {
        item_id: item.item_id,
        audit_id: auditId,
        approved: true,
        comment: "",
      });
      toast.success("Item aprovado");
      onApprove(item.item_id, res.report);
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Falha ao aprovar item");
    } finally {
      setSaving(false);
    }
  };

  const [choosing, setChoosing] = React.useState(false);
  const chooseNcm = async (ncm?: string | null) => {
    if (!ncm) return;
    setChoosing(true);
    try {
      await api.post("/fiscal-audit/choose-ncm", { item_id: item.item_id, ncm });
      toast.success("NCM aplicado — vira aprendizado p/ as próximas notas");
      onApprove(item.item_id);
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Falha ao aplicar o NCM");
    } finally {
      setChoosing(false);
    }
  };

  const isReviewable = category === "needs_review";
  const sug = item.item_suggestions;
  const sc = sug?.classificador;
  const sgk = sug?.grok;
  const onlyD = (s?: string | null) => (s || "").replace(/\D/g, "");
  const fmtNcm = (s?: string | null) => {
    const d = onlyD(s);
    return d.length === 8 ? `${d.slice(0, 4)}.${d.slice(4, 6)}.${d.slice(6)}` : d;
  };
  // Pergunta ao contador (quarentena): quando existe, é ELA que decide o item — a escolha entre
  // duas sugestões e o "Aprovar sugestão" não fazem sentido (o item não tem NCM resolvido).
  const pergunta = item.item_adequacao_detail?.quarentena;
  const opcoesPergunta = (pergunta?.opcoes ?? []).filter((o) => !!o);
  const temPergunta = isReviewable && !!pergunta?.pergunta && opcoesPergunta.length > 0;
  // só oferece a escolha quando há DUAS sugestões e elas divergem
  const hasChoice =
    !temPergunta && isReviewable && !!sc?.ncm && !!sgk?.ncm && onlyD(sc.ncm) !== onlyD(sgk.ncm);

  return (
    <Card>
      {lightboxOpen && imageUrl && !imgError && (
        <ImageLightbox
          src={imageUrl}
          alt={item.item_xprod}
          onClose={() => setLightboxOpen(false)}
        />
      )}
      <CardHeader className="pb-2">
        <div className="flex items-start gap-3">
          {imageUrl && !imgError ? (
            <button
              type="button"
              onClick={() => setLightboxOpen(true)}
              aria-label="Ampliar imagem do produto"
              className="group relative flex h-20 w-20 shrink-0 cursor-zoom-in items-center justify-center overflow-hidden rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={imageUrl}
                alt=""
                className="h-full w-full object-contain transition-transform group-hover:scale-105"
                onError={() => setImgError(true)}
              />
              <span className="absolute bottom-1 right-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/50 text-white opacity-0 transition-opacity group-hover:opacity-100">
                <Icon name="search" size={11} />
              </span>
            </button>
          ) : (
            <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]">
              <Icon name="package" size={24} className="text-[var(--text-tertiary)]" />
            </div>
          )}
          <div className="flex min-w-0 flex-1 flex-col gap-1">
          <CardTitle className="text-sm">
            Item {item.item_nitem}: {item.item_xprod}
          </CardTitle>
          <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
            <span>Código: {item.item_cprod || "—"}</span>
            <span>EAN: {item.item_cean || "—"}</span>
            <span>NCM: {item.item_ncm || "—"}</span>
            <span>Qtd: {item.item_qcom}</span>
            <span>Total: {fmtMoney(item.item_vprod)}</span>
          </div>
          {(item.item_ncm_source ||
            item.item_adequacao_pct != null ||
            (item.item_dedup_count ?? 1) > 1) && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              {item.item_ncm_source &&
                (item.item_ncm_source === "none" || !item.item_resolved_ncm ? (
                  // Não resolvido: não exibe o NCM declarado (geralmente lixo, ex. 99999999) —
                  // deixa claro que o item precisa de revisão manual.
                  <Badge variant="danger">NCM não identificado</Badge>
                ) : podeVerMetodo ? (
                  <Badge variant={NCM_SOURCE_META[item.item_ncm_source]?.variant ?? "neutral"}>
                    NCM {item.item_resolved_ncm}
                    {" · "}
                    {NCM_SOURCE_META[item.item_ncm_source]?.label ?? item.item_ncm_source}
                  </Badge>
                ) : (
                  // Usuário comum: só o NCM, nunca o método (aprendido IA, Grok, nome exato…).
                  <Badge variant="neutral">NCM {item.item_resolved_ncm}</Badge>
                ))}
              {item.item_adequacao_pct != null && (
                <Badge variant={adequacaoTone(Number(item.item_adequacao_pct))}>
                  {Number(item.item_adequacao_pct).toFixed(0)}% adequação
                </Badge>
              )}
              {(item.item_dedup_count ?? 1) > 1 && (
                <Badge variant="neutral">×{item.item_dedup_count} itens iguais</Badge>
              )}
            </div>
          )}
          {/* (POR-03) O porquê fica em linha PRÓPRIA, abaixo dos selos: ele é texto para ler, não
              mais um chip para bater o olho — e amontoá-lo com os selos some com ele. */}
          {item.porque && (
            <div className="pt-1">
              <PorqueCell
                porque={item.porque}
                solicitadoEm={porqueSolicitado[item.item_id] ?? null}
                onSolicitar={() => solicitarPorque(item)}
              />
            </div>
          )}
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <CoverageBanner detail={item.item_adequacao_detail} />

        <FieldCoverageList detail={item.item_adequacao_detail} />

        {scenarios.length > 0 && (
          <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3 space-y-2">
            <div className="text-xs font-semibold uppercase tracking-wide text-[var(--text-tertiary)]">
              Cenários de tributação deste NCM
            </div>
            <DataTable
              data={scenarios}
              columns={scenarioColumns}
              rowKey={(s) => s.scenario_uuid}
              density="compact"
            />
          </div>
        )}

        <TaxProfilePanel snapshot={item.item_tax_snapshot} />

        {item.validations.length === 0 ? (
          <div className="text-xs text-muted-foreground italic">
            Nenhuma validação encontrada
          </div>
        ) : (
          item.validations.map((v) => <ValidationRow key={v.val_id} v={v} />)
        )}

        {item.correction && (
          <div className="rounded-md border border-[var(--border-default)] bg-[var(--bg-subtle)] p-3 space-y-1 text-xs">
            <div className="font-semibold text-foreground">
              Correção registrada
            </div>
            {item.correction.corr_corrected_xprod && (
              <div>Nome: {item.correction.corr_corrected_xprod}</div>
            )}
            {item.correction.corr_corrected_cean && (
              <div>GTIN: {item.correction.corr_corrected_cean}</div>
            )}
            {item.correction.corr_corrected_ncm && (
              <div>NCM: {item.correction.corr_corrected_ncm}</div>
            )}
            <div className="border-l-2 border-[var(--border-default)] pl-2 mt-1">
              <strong>Comentário:</strong> {item.correction.corr_comment}
            </div>
          </div>
        )}

        {temPergunta && (
          <div className="space-y-2 rounded-md border border-[var(--border-default)] bg-[var(--bg-subtle)] p-3">
            <div className="flex items-start gap-2 text-xs font-semibold text-foreground">
              <Icon name="info" size={14} className="mt-0.5 shrink-0 text-[var(--primary-600)]" />
              <span>{pergunta?.pergunta}</span>
            </div>
            {opcoesPergunta.map((o, idx) =>
              o.ncm ? (
                <div
                  key={`${o.ncm}-${idx}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2"
                >
                  <div className="min-w-0 text-xs">
                    <Badge variant="info">
                      NCM <span className="hf-tabular">{fmtNcm(o.ncm)}</span>
                    </Badge>
                    {o.rotulo && <span className="ml-1.5 text-muted-foreground">{o.rotulo}</span>}
                  </div>
                  <Button type="button" size="sm" variant="outline" disabled={choosing} onClick={() => chooseNcm(o.ncm)}>
                    {choosing ? <Spinner size={12} /> : <Icon name="check" size={14} />} Usar este
                  </Button>
                </div>
              ) : (
                <Button
                  key={`outro-${idx}`}
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={choosing}
                  onClick={() => onRequestReject(item)}
                >
                  <Icon name="edit" size={14} /> {o.rotulo || "Outro NCM"} — informar
                </Button>
              ),
            )}
            <div className="text-[11px] text-muted-foreground">
              A resposta vale para as próximas notas com este mesmo produto.
            </div>
          </div>
        )}

        {hasChoice && (
          <div className="space-y-2 rounded-md border border-[var(--border-default)] bg-[var(--bg-subtle)] p-3">
            <div className="text-xs font-semibold text-foreground">
              Duas sugestões para este item — escolha a correta:
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2">
              <div className="min-w-0 text-xs">
                <Badge variant="info">NCM {sc?.ncm_fmt || sc?.ncm}</Badge>
                <span className="ml-1.5 text-muted-foreground">
                  {sc?.descricao || "—"}
                  {podeVerMetodo && sc?.confianca != null ? ` · ${Number(sc.confianca).toFixed(0)}% confiança` : ""}
                </span>
                {podeVerMetodo && (
                  <div className="text-[11px] text-muted-foreground">Nossa análise (por similaridade)</div>
                )}
              </div>
              <Button type="button" size="sm" variant="outline" disabled={choosing} onClick={() => chooseNcm(sc?.ncm)}>
                <Icon name="check" size={14} /> Usar este
              </Button>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2">
              <div className="min-w-0 text-xs">
                <Badge variant="warning">NCM {sgk?.ncm}</Badge>
                <span className="ml-1.5 text-muted-foreground">{sgk?.descricao || "—"}</span>
                <div className="text-[11px] text-muted-foreground">
                  {podeVerMetodo ? "IA + busca na web" : "Sugestão alternativa"}
                  {sgk?.valido === false ? " · ⚠ código não consta na tabela vigente" : ""}
                </div>
              </div>
              {sgk?.valido !== false && (
                <Button type="button" size="sm" variant="outline" disabled={choosing} onClick={() => chooseNcm(sgk?.ncm)}>
                  <Icon name="check" size={14} /> Usar este
                </Button>
              )}
            </div>
            <Button type="button" size="sm" variant="ghost" disabled={choosing} onClick={() => onRequestReject(item)}>
              <Icon name="x" size={14} /> Discordo das duas — informar outro
            </Button>
          </div>
        )}

        {isReviewable && !hasChoice && !temPergunta && (
          <div className="flex flex-wrap gap-2 pt-1">
            <Button type="button" size="sm" onClick={approve} disabled={saving}>
              {saving ? <Spinner size={12} /> : <Icon name="check" size={14} />} Aprovar sugestão
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={() => onRequestReject(item)} disabled={saving}>
              <Icon name="edit" size={14} /> Corrigir manualmente
            </Button>
          </div>
        )}

        {/* Ignorar no relatório (Q2) — disponível para qualquer item; toggle. */}
        <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border-subtle)] pt-3">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={toggleIgnore}
            disabled={ignoring}
            className={item.item_ignored ? undefined : "text-[var(--danger-600)]"}
          >
            {ignoring ? (
              <Spinner size={12} />
            ) : (
              <Icon name={item.item_ignored ? "refresh" : "x"} size={14} />
            )}
            {item.item_ignored ? "Voltar ao relatório" : "Ignorar no relatório"}
          </Button>
          {item.item_ignored && (
            <span className="text-[11px] text-[var(--text-tertiary)]">
              Fora do cálculo de conformidade
            </span>
          )}
        </div>
      </CardContent>
      {confirmDialog}
    </Card>
  );
});

// ── Filtros/KPIs da Tela 3 (redesign 2026-08) ────────────────────────
type FilterKey =
  | "all"
  | "needs_review"
  | "aguardando_contador"
  | "sem_ncm"
  | "sem_regra"
  | "auto_approved"
  | "approved_by_user"
  | "rejected_by_user"
  | "timeout_error"
  | "ignored";

const FILTERS: { key: FilterKey; label: string }[] = [
  { key: "all", label: "Todos" },
  { key: "needs_review", label: "Incertos" },
  { key: "aguardando_contador", label: "Aguardando contador" },
  { key: "sem_ncm", label: "Sem NCM" },
  { key: "sem_regra", label: "Sem regra" },
  { key: "auto_approved", label: "Auditados" },
  { key: "approved_by_user", label: "Aprovados" },
  { key: "rejected_by_user", label: "Reprovados" },
  { key: "timeout_error", label: "Erros" },
  { key: "ignored", label: "Ignorados" },
];

// "Sem regra aplicada" (Q1): NCM não identificado OU NCM sem regra tributária
// cadastrada na nossa tabela.
/**
 * (POR-08) As normas citadas na auditoria, sem repetição.
 *
 * Deduplica por referência (a mesma Solução de Consulta aparece em dezenas de itens) e descarta o
 * "porquê automático" — descrição da NCM não é norma, e listá-la como fundamento daria ao rodapé
 * um ar de respaldo que ele não tem. Fundamento sem referência entra pelo resumo: critério técnico
 * da equipe também é fundamento, só não é norma publicada.
 */
export function fundamentosCitados(items: ReviewItem[]) {
  const vistos = new Map<string, { referencia?: string | null; link?: string | null; resumo?: string | null; contraria_costume?: boolean | null }>();
  for (const it of items) {
    const p = it.porque;
    if (!p || p.generico || !p.resumo) continue;
    const chave = p.referencia || p.resumo;
    if (!vistos.has(chave)) {
      vistos.set(chave, {
        referencia: p.referencia ?? null,
        link: p.link ?? null,
        resumo: p.resumo ?? null,
        contraria_costume: p.contraria_costume ?? false,
      });
    }
  }
  // Os que contrariam o costume primeiro: são os que o contador precisa explicar ao cliente.
  return [...vistos.values()].sort((a, b) => Number(!!b.contraria_costume) - Number(!!a.contraria_costume));
}

// Os 3 casos que antes saíam todos como "Sem regra" (08/10): o backend já os separa
// (`tax_status` sem_ncm × sem_regra; `quarentena` = pergunta aberta) — a tela só lê.
//   aguardando_contador: o nome não decide o NCM e a pergunta está com o contador
//   sem_ncm:             não chegou a um NCM e não há pergunta (ex.: IA desligada)
//   sem_regra:           tem NCM, mas não há regra de imposto (em GO toda NCM tem a regra geral)
type SemConclusao = "aguardando_contador" | "sem_ncm" | "sem_regra";

function semConclusao(it: ReviewItem): SemConclusao | null {
  const d = it.item_adequacao_detail;
  const q = d?.quarentena;
  if (q?.pergunta && (q.opcoes ?? []).some((o) => !!o)) return "aguardando_contador";
  if (d?.tax_status === "sem_ncm" || it.item_ncm_source === "none") return "sem_ncm";
  if (d?.tax_status === "sem_regra") return "sem_regra";
  return null;
}

// Bucket exclusivo p/ filtro e KPI. "Ignorado" (Q2) tem precedência máxima —
// sai de qualquer outra contagem. Depois: decisões do usuário (aprovado/
// reprovado) e erro têm precedência; os "sem conclusão" só nos estados automáticos.
function effectiveBucket(it: ReviewItem): Exclude<FilterKey, "all"> {
  if (it.item_ignored) return "ignored";
  const cat = it.item_eval_category ?? "needs_review";
  if (cat === "auto_approved" || cat === "needs_review") {
    const s = semConclusao(it);
    if (s) return s;
  }
  return cat;
}

const SEM_CONCLUSAO_META: Record<SemConclusao, { label: string; variant: BadgeVariant; regra: string }> = {
  aguardando_contador: { label: "Aguardando contador", variant: "info", regra: "Pergunta ao contador" },
  sem_ncm: { label: "Sem NCM", variant: "neutral", regra: "NCM não identificado" },
  sem_regra: { label: "Sem regra", variant: "neutral", regra: "Sem regra aplicada" },
};

function statusMeta(it: ReviewItem): { label: string; variant: BadgeVariant } {
  if (it.item_ignored) return { label: "Ignorado", variant: "neutral" };
  const cat = it.item_eval_category ?? "needs_review";
  if (cat === "approved_by_user") return { label: "Aprovado", variant: "success" };
  if (cat === "rejected_by_user") return { label: "Reprovado", variant: "danger" };
  if (cat === "timeout_error") return { label: "Erro", variant: "danger" };
  const s = semConclusao(it);
  if (s) return SEM_CONCLUSAO_META[s];
  if (cat === "auto_approved") return { label: "Auditado", variant: "success" };
  return { label: "Incerto", variant: "warning" };
}

function confidenceOf(it: ReviewItem): number | null {
  const c = it.item_suggestions?.classificador?.confianca;
  return typeof c === "number" ? c : null;
}

// Foto do produto (F1.2): proxy same-origin por GTIN → webhook N8N → MinIO interno.
// GTIN inválido ("SEM GTIN", vazio) → null → empty-state no painel.
/** Exportada porque o painel lateral da aba Produtos (CAT-06) monta a mesma imagem. */
export function productImageUrl(gtin: string | null | undefined): string | null {
  const digits = (gtin ?? "").replace(/\D/g, "");
  if (digits.length < 8 || digits.length > 14) return null;
  return `/api/product-image/${digits}`;
}

function ruleLabelOf(it: ReviewItem): string {
  const b = effectiveBucket(it);
  if (b === "aguardando_contador" || b === "sem_ncm" || b === "sem_regra")
    return SEM_CONCLUSAO_META[b].regra;
  if (it.item_ncm_source)
    return NCM_SOURCE_META[it.item_ncm_source]?.label ?? it.item_ncm_source;
  return "—";
}

export interface ReviewViewProps {
  data: ReviewViewData;
  onUpdate: (data: ReviewViewData) => void;
  onRefresh?: () => void;
  tenantId?: number;
}

export function ReviewView({ data, onUpdate, onRefresh, tenantId }: ReviewViewProps) {
  const audit = data.audit;
  const auditId = audit?.audit_id || "";
  const [finalizing, setFinalizing] = React.useState(false);
  const { confirm, confirmDialog } = useConfirm();

  // COMO o NCM foi obtido (a "Regra": aprendido IA, nome exato, Grok, token…) é informação
  // INTERNA — só administradores de sistema veem. O gate é pelo USUÁRIO logado
  // (`user_is_master_admin`), NÃO pelo tenant: um admin que entra no workspace de outro continua
  // vendo; um usuário comum nunca vê, nem no próprio. Isto é só a camada visual — o backend
  // (`fiscal-audit/get`) é quem de fato omite o campo para não-admin (senão vaza pela aba de rede).
  const { user } = useAuth();
  const podeVerMetodo = !!user?.user_is_master_admin;

  const finalize = React.useCallback(async () => {
    if (!auditId || !tenantId) return;
    // Ignorados não contam como pendência (bucket próprio via effectiveBucket).
    const pending = data.items.filter(
      (it) => effectiveBucket(it) === "needs_review"
    ).length;
    if (pending > 0) {
      const ok = await confirm({
        title: "Finalizar auditoria?",
        description: `Você tem ${pending} item(ns) ainda em "Itens incertos". Ao finalizar, eles serão aprovados automaticamente aceitando a sugestão da IA.`,
        confirmText: "Finalizar",
        cancelText: "Cancelar",
      });
      if (!ok) return;
    }
    setFinalizing(true);
    try {
      await api.post<{ success: boolean; report: ReportPayload }>(
        "/fiscal-audit/finalize",
        { audit_id: auditId, tenant_id: tenantId }
      );
      toast.success("Auditoria finalizada");
      onRefresh?.();
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Falha ao finalizar auditoria");
    } finally {
      setFinalizing(false);
    }
  }, [auditId, tenantId, data.items, onRefresh, confirm]);

  // Contagem por bucket efetivo (Sem regra é exclusivo) — alimenta KPIs e chips.
  const counts = React.useMemo(() => {
    const c: Record<FilterKey, number> = {
      all: 0,
      needs_review: 0,
      aguardando_contador: 0,
      sem_ncm: 0,
      sem_regra: 0,
      auto_approved: 0,
      approved_by_user: 0,
      rejected_by_user: 0,
      timeout_error: 0,
      ignored: 0,
    };
    for (const it of data.items) {
      c.all++;
      c[effectiveBucket(it)]++;
    }
    return c;
  }, [data.items]);

  const [rejectOpen, setRejectOpen] = React.useState(false);
  const [rejectTarget, setRejectTarget] = React.useState<RejectableItem | null>(
    null
  );

  const moveItem = React.useCallback(
    (
      itemId: string,
      newCategory: Category,
      report?: ReviewResponse["report"]
    ) => {
      const items = data.items.map((it) =>
        it.item_id === itemId
          ? { ...it, item_eval_category: newCategory }
          : it
      );
      const grouped2: Record<Category, ReviewItem[]> = {
        auto_approved: [],
        needs_review: [],
        approved_by_user: [],
        rejected_by_user: [],
        timeout_error: [],
      };
      const totals2: Record<Category, number> = {
        auto_approved: 0,
        needs_review: 0,
        approved_by_user: 0,
        rejected_by_user: 0,
        timeout_error: 0,
      };
      for (const it of items) {
        const cat = (it.item_eval_category as Category) || "needs_review";
        grouped2[cat].push(it);
        totals2[cat]++;
      }
      const next: ReviewViewData = {
        ...data,
        items,
        items_by_category: grouped2,
        totals: totals2,
      };
      if (report) {
        next.report = {
          report_total_validations: report.total_validations,
          report_aprovadas: report.aprovadas,
          report_desaprovadas: report.desaprovadas,
          report_avg_score: report.avg_score,
          report_conformity_pct: report.conformity_pct,
          report_payload: data.report?.report_payload ?? null,
        };
        if (next.audit) {
          next.audit = { ...next.audit, audit_status: "reviewed" };
        }
      }
      onUpdate(next);
    },
    [data, onUpdate]
  );

  const handleApprove = React.useCallback(
    (itemId: string, report?: ReviewResponse["report"]) => {
      moveItem(itemId, "approved_by_user", report);
    },
    [moveItem]
  );

  // F1.1 (Q2): toggle "ignorar no relatório" — atualiza o flag no item e o
  // report (% recalculado no backend, ignorados fora do denominador).
  const handleIgnore = React.useCallback(
    (itemId: string, ignored: boolean, report?: ReviewResponse["report"]) => {
      const items = data.items.map((it) =>
        it.item_id === itemId ? { ...it, item_ignored: ignored } : it
      );
      const next: ReviewViewData = { ...data, items };
      if (report) {
        const prevPayload = data.report?.report_payload ?? null;
        next.report = {
          report_total_validations: report.total_validations,
          report_aprovadas: report.aprovadas,
          report_desaprovadas: report.desaprovadas,
          report_avg_score: report.avg_score,
          report_conformity_pct: report.conformity_pct,
          // Mantém o dashboard, mas atualiza o score exibido (score_total ganha
          // do conformity_pct na leitura) com o % recalculado pelo backend.
          report_payload:
            prevPayload && report.conformity_pct != null
              ? { ...prevPayload, score_total: report.conformity_pct }
              : prevPayload,
        };
      }
      onUpdate(next);
      // Reconcilia o dashboard completo (agregações sensíveis a ignorados).
      onRefresh?.();
    },
    [data, onUpdate, onRefresh]
  );

  // Após aplicar um cenário o item é re-scorado no backend → recarrega a auditoria.
  const handleApplied = React.useCallback(() => {
    onRefresh?.();
  }, [onRefresh]);

  const handleRejected = React.useCallback(
    (itemId: string, report?: ReviewResponse["report"]) => {
      moveItem(itemId, "rejected_by_user", report);
    },
    [moveItem]
  );

  const requestReject = React.useCallback((it: ReviewItem) => {
    // "Esperado pela base" por campo, vindo de item_adequacao_detail.fields[]
    // (o motor já computou o esperado); fallback ao snapshot aninhado.
    const exp: Record<string, string | null> = {};
    for (const f of it.item_adequacao_detail?.fields ?? []) exp[f.field] = f.expected ?? null;
    setRejectTarget({
      item_id: it.item_id,
      item_nitem: it.item_nitem,
      item_xprod: it.item_xprod,
      item_cean: it.item_cean,
      item_ncm: it.item_ncm,
      item_cest: it.item_cest,
      item_cfop: it.item_cfop,
      item_pis: it.item_pis,
      item_cofins: it.item_cofins,
      item_resolved_ncm: it.item_resolved_ncm,
      item_resolved_cest: it.item_resolved_cest,
      expected: {
        ncm: it.item_resolved_ncm ?? exp["NCM"] ?? null,
        cest: it.item_resolved_cest ?? exp["CEST"] ?? it.item_tax_snapshot?.federal?.cest ?? null,
        cfop: exp["CFOP"] ?? it.item_tax_snapshot?.estadual?.cfop ?? null,
        pis: exp["PIS"] ?? null,
        cofins: exp["COFINS"] ?? null,
      },
    });
    setRejectOpen(true);
  }, []);

  // ── Estado do novo layout (Tela 3): busca, filtro, painel de detalhe ──
  // Declarados ANTES de qualquer early return (regra dos Hooks do React).
  const [search, setSearch] = React.useState("");
  const [filter, setFilter] = React.useState<FilterKey>("all");
  const [selectedItemId, setSelectedItemId] = React.useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = React.useState(false);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.items.filter((it) => {
      if (filter !== "all" && effectiveBucket(it) !== filter) return false;
      if (!q) return true;
      return [
        it.item_xprod,
        it.item_ncm,
        it.item_resolved_ncm,
        it.item_cfop,
        it.item_cean,
      ].some((v) => (v ?? "").toString().toLowerCase().includes(q));
    });
  }, [data.items, filter, search]);

  // Item sempre derivado de data.items → reflete atualizações (aprovar/reprovar).
  const selectedItem = React.useMemo(
    () => data.items.find((i) => i.item_id === selectedItemId) ?? null,
    [data.items, selectedItemId]
  );

  const openDetail = React.useCallback((it: ReviewItem) => {
    setSelectedItemId(it.item_id);
    setSheetOpen(true);
  }, []);

  if (!audit) return null;

  const hasReport = !!data.report?.report_payload;
  const isReviewed = audit.audit_status === "reviewed";
  // Permite (re)finalizar quando ainda não está reviewed OU quando está
  // reviewed mas sem report_payload (regenera dashboard).
  const canFinalize = !isReviewed || !hasReport;

  const score =
    data.report?.report_payload?.score_total ??
    data.report?.report_conformity_pct ??
    null;

  const columns: DataTableColumn<ReviewItem>[] = [
    {
      key: "produto",
      header: "Produto",
      cell: (it) => (
        <div className="flex min-w-0 flex-col">
          <span className="truncate font-medium">{it.item_xprod}</span>
          <span className="text-[11px] text-[var(--text-tertiary)]">
            {it.item_cprod ? `Cód. ${it.item_cprod}` : ""}
            {it.item_cprod && it.item_cean ? " · " : ""}
            {it.item_cean ? `EAN ${it.item_cean}` : ""}
          </span>
        </div>
      ),
      sortValue: (it) => it.item_xprod,
    },
    {
      key: "status",
      header: "Status",
      width: 120,
      cell: (it) => {
        const s = statusMeta(it);
        return <Badge variant={s.variant}>{s.label}</Badge>;
      },
    },
    {
      key: "conf",
      header: "Confiança",
      align: "right",
      width: 100,
      cell: (it) => {
        const c = confidenceOf(it);
        return <span className="hf-tabular">{c == null ? "—" : `${c.toFixed(0)}%`}</span>;
      },
      sortValue: (it) => confidenceOf(it) ?? -1,
    },
    {
      key: "ncm_xml",
      header: "NCM declarado",
      width: 124,
      cell: (it) => <span className="hf-tabular">{it.item_ncm || "—"}</span>,
    },
    {
      key: "ncm_sug",
      header: "NCM sugerido",
      width: 124,
      cell: (it) => <span className="hf-tabular">{it.item_resolved_ncm || "—"}</span>,
    },
    {
      key: "cfop",
      header: "CFOP",
      width: 80,
      cell: (it) => <span className="hf-tabular">{it.item_cfop || "—"}</span>,
    },
    // Coluna "Regra" (método de obtenção do NCM): SÓ admin. Para o usuário comum ela nem existe.
    ...(podeVerMetodo
      ? ([
          {
            key: "regra",
            header: "Regra",
            cell: (it) => (
              <span className="truncate text-[var(--text-secondary)]">{ruleLabelOf(it)}</span>
            ),
          },
        ] as DataTableColumn<ReviewItem>[])
      : []),
    {
      key: "acao",
      header: "",
      align: "right",
      width: 48,
      sticky: "right",
      cell: (it) => (
        <button
          type="button"
          className="hf-icon-btn"
          aria-label="Ver detalhe do produto"
          onClick={() => openDetail(it)}
        >
          <Icon name="eye" size={14} />
        </button>
      ),
    },
  ];

  const kpiTiles: {
    key: FilterKey;
    label: string;
    icon: React.ReactNode;
    value: React.ReactNode;
  }[] = [
    {
      key: "all",
      label: "Conformidade",
      icon: <Icon name="shield" size={11} />,
      value: score == null ? "—" : `${Math.round(score)}%`,
    },
    {
      key: "auto_approved",
      label: "Auditados",
      icon: <Icon name="checkCircle" size={11} />,
      value: counts.auto_approved,
    },
    {
      key: "needs_review",
      label: "Incertos",
      icon: <Icon name="helpCircle" size={11} />,
      value: counts.needs_review,
    },
    {
      key: "approved_by_user",
      label: "Aprovados",
      icon: <Icon name="check" size={11} />,
      value: counts.approved_by_user,
    },
    {
      key: "aguardando_contador",
      label: "Aguardando contador",
      icon: <Icon name="clock" size={11} />,
      value: counts.aguardando_contador,
    },
    // raros (em GO toda NCM tem a regra geral): o quadro só aparece quando há algum
    ...(counts.sem_ncm > 0
      ? [{ key: "sem_ncm" as FilterKey, label: "Sem NCM", icon: <Icon name="minus" size={11} />, value: counts.sem_ncm }]
      : []),
    ...(counts.sem_regra > 0
      ? [{ key: "sem_regra" as FilterKey, label: "Sem regra", icon: <Icon name="minus" size={11} />, value: counts.sem_regra }]
      : []),
    {
      key: "timeout_error",
      label: "Erros",
      icon: <Icon name="alertCircle" size={11} />,
      value: counts.timeout_error,
    },
  ];
  // classes literais (o Tailwind só gera o que aparece escrito no código)
  const kpiCols =
    kpiTiles.length >= 8 ? "xl:grid-cols-8" : kpiTiles.length === 7 ? "xl:grid-cols-7" : "xl:grid-cols-6";

  return (
    <div className="space-y-5">
      {confirmDialog}

      {/* Cabeçalho + ações */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          {/* CAT-07 — catálogo também não é nota: os produtos vieram da lista do cliente, e não
              existe emitente nem número. Sem este ramo, o título viraria "Auditoria · NF —",
              um tracinho no lugar de uma nota que nunca existiu. */}
          {audit.audit_source === "catalog" ? (
            <>
              <h1 className="text-2xl font-bold">Auditoria · Produtos do catálogo</h1>
              <p className="text-sm text-muted-foreground">
                {audit.company_nome || "—"}
                {audit.audit_qtd_itens ? ` · ${audit.audit_qtd_itens} produto(s)` : ""}
              </p>
            </>
          ) : /* AUDCSV — planilha não é nota fiscal: sem "NF —" nem dados de emitente. Origem
                 pelo audit_source, com fallback defensivo (sem número e sem emitente). */
          audit.audit_source === "csv" ||
            (!audit.audit_numero_nf && !audit.audit_emit_nome) ? (
            <>
              <h1 className="text-2xl font-bold">Auditoria · Planilha</h1>
              <p className="text-sm text-muted-foreground">
                {audit.company_nome || "—"}
                {audit.audit_import_filename ? ` · ${audit.audit_import_filename}` : ""}
              </p>
            </>
          ) : (
            <>
              <h1 className="text-2xl font-bold">
                Auditoria · NF {audit.audit_numero_nf || "—"}
              </h1>
              <p className="text-sm text-muted-foreground">
                {audit.audit_emit_nome} · {audit.audit_emit_cnpj}
              </p>
            </>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isReviewed && (
            <Badge variant="success">
              <Icon name="check" size={12} /> Auditoria finalizada
            </Badge>
          )}
          {canFinalize && (
            <Button onClick={finalize} disabled={finalizing} size="sm">
              {finalizing && <Spinner size={12} />}
              <Icon name="check" size={14} />
              {finalizing
                ? "Finalizando..."
                : isReviewed
                ? "Gerar dashboard"
                : "Finalizar auditoria"}
            </Button>
          )}
          <Button asChild size="sm" variant="outline">
            <Link href="/audits/nova">
              <Icon name="plus" size={14} /> Nova auditoria
            </Link>
          </Button>
        </div>
      </div>

      <Tabs defaultValue="itens">
        <TabsList className="flex-wrap">
          <TabsTrigger value="itens">
            <Icon name="columns" size={12} />
            <span>Itens</span>
            <Badge variant="neutral" className="ml-1.5">
              {counts.all}
            </Badge>
          </TabsTrigger>
          {hasReport && (
            <TabsTrigger value="conformidade">
              <Icon name="barChart" size={12} />
              <span>Conformidade</span>
              <Badge variant="success" className="ml-1.5">
                {Math.round(score ?? 0)}%
              </Badge>
            </TabsTrigger>
          )}
        </TabsList>

        <TabsContent value="itens" className="space-y-4 pt-3">
          {/* KPIs (clicáveis → filtram a tabela) */}
          <div className={cn("grid grid-cols-2 gap-3 sm:grid-cols-3", kpiCols)}>
            {kpiTiles.map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setFilter(t.key)}
                className={cn(
                  "w-full rounded-[var(--radius-lg)] text-left transition-shadow",
                  filter === t.key && "ring-2 ring-[var(--border-focus)]"
                )}
              >
                <KPI label={t.label} value={t.value} icon={t.icon} />
              </button>
            ))}
          </div>

          {/* Tabela única + chips de filtro + busca */}
          <DataTable
            data={filtered}
            columns={columns}
            rowKey={(it) => it.item_id}
            pageSize={20}
            density="comfortable"
            toolbarLeft={
              <div className="flex flex-wrap items-center gap-1.5">
                {FILTERS.filter(
                  (f) => (f.key !== "sem_ncm" && f.key !== "sem_regra") || counts[f.key] > 0 || filter === f.key
                ).map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    onClick={() => setFilter(f.key)}
                    className={cn(
                      "inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-[12px] font-medium transition-colors",
                      filter === f.key
                        ? "border-[var(--primary-600)] bg-[var(--surface-primary)] text-[var(--on-primary)]"
                        : "border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
                    )}
                  >
                    {f.label}
                    <span className="hf-tabular text-[11px] opacity-70">
                      {counts[f.key]}
                    </span>
                  </button>
                ))}
              </div>
            }
            toolbarRight={
              <Input
                placeholder="Buscar produto, NCM ou CFOP"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-64"
              />
            }
          />
        </TabsContent>

        {hasReport && data.report?.report_payload && (
          <TabsContent value="conformidade" className="pt-3">
            <DashboardView
              payload={data.report.report_payload}
              taxSnapshots={
                Object.fromEntries(
                  (data.items ?? []).map((i) => [i.item_id, i.item_tax_snapshot ?? null]),
                ) as unknown as Record<
                  string,
                  {
                    estadual?: Record<string, unknown> | null
                    federal?: Record<string, unknown> | null
                  } | null
                >
              }
              fundamentos={fundamentosCitados(data.items ?? [])}
              preAuditoria={data.audit?.pre_auditoria ?? null}
            />
          </TabsContent>
        )}
      </Tabs>

      {/* Painel lateral de detalhe (reusa ItemCard — lógica completa preservada) */}
      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent side="right" className="w-[min(560px,calc(100vw-32px))]">
          <SheetHeader>
            <SheetTitle>Detalhe do produto</SheetTitle>
          </SheetHeader>
          <SheetBody>
            {selectedItem && (
              <ItemCard
                key={selectedItem.item_id}
                item={selectedItem}
                auditId={auditId}
                category={selectedItem.item_eval_category ?? "needs_review"}
                tenantId={tenantId}
                imageUrl={productImageUrl(selectedItem.item_cean)}
                onApprove={(id, report) => {
                  handleApprove(id, report);
                  setSheetOpen(false);
                }}
                onRequestReject={(it) => {
                  setSheetOpen(false);
                  requestReject(it);
                }}
                onApplied={handleApplied}
                onIgnore={handleIgnore}
              />
            )}
          </SheetBody>
        </SheetContent>
      </Sheet>

      <RejectItemSheet
        open={rejectOpen}
        onOpenChange={setRejectOpen}
        item={rejectTarget}
        auditId={auditId}
        onRejected={handleRejected}
      />
    </div>
  );
}
