"use client";

import * as React from "react";
import {
  Accordion,
  AccordionItem,
  AccordionTrigger,
  AccordionContent,
} from "@/components/ui/accordion";

// ── Catálogo das ~62 colunas tributárias (item_tax_snapshot / ncm_tax_rules) ──
// Painel reutilizável "Perfil tributário completo do NCM" (accordion = "ver mais").
// Usado pelo detalhe da auditoria (DashboardView) e pelo painel do item (ReviewView).
// Mesmas chaves/labels/format do relatório de produtos (lib/reports/audited-products).

export type FmtKind = "pct" | "num" | "cst" | "text" | "date" | "bool";

export interface TaxProfileSnapshot {
  estadual?: Record<string, unknown> | null;
  federal?: Record<string, unknown> | null;
}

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

export type TaxRow = { label: string; key: string; fmt: FmtKind };
export type TaxGroup = { title: string; rows: TaxRow[] };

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
}: {
  group: TaxGroup;
  source: Record<string, unknown> | null | undefined;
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
                {val}
              </dd>
            </div>
          );
        })}
      </dl>
    </div>
  );
}

/** Painel colapsável (accordion) com todas as colunas tributárias do NCM apurado. */
export function TaxProfilePanel({
  snapshot,
}: {
  snapshot?: TaxProfileSnapshot | null;
}) {
  const estadual = snapshot?.estadual ?? null;
  const federal = snapshot?.federal ?? null;
  if (!estadual && !federal) return null;

  return (
    <Accordion
      type="single"
      collapsible
      className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-subtle)]"
    >
      <AccordionItem value="tax-profile" className="border-b-0">
        <AccordionTrigger className="px-3 py-2.5 text-xs font-semibold uppercase tracking-wide text-[var(--text-tertiary)]">
          Perfil tributário completo do NCM
        </AccordionTrigger>
        <AccordionContent className="px-3 pb-3">
          <p className="mb-2 text-[11px] text-[var(--text-tertiary)]">
            Todos os campos apurados para o NCM nesta UF/atividade. Exibição informativa — não
            entra no score. Campos da reforma (CBS/IBS/IS) não existem na nota; são mostrados
            apenas como referência.
          </p>
          <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
            {estadual && (
              <div className="space-y-2">
                <div className="text-[11px] font-semibold text-[var(--text-secondary)]">
                  Estadual (ICMS)
                </div>
                {ESTADUAL_GROUPS.map((g) => (
                  <TaxGroupBlock key={g.title} group={g} source={estadual} />
                ))}
              </div>
            )}
            {federal && (
              <div className="space-y-2">
                <div className="text-[11px] font-semibold text-[var(--text-secondary)]">
                  Federal (PIS/COFINS, IPI, reforma)
                </div>
                {FEDERAL_GROUPS.map((g) => (
                  <TaxGroupBlock key={g.title} group={g} source={federal} />
                ))}
              </div>
            )}
          </div>
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  );
}
