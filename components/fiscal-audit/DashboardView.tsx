"use client";

import * as React from "react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { KPI } from "@/components/ui/kpi";
import { TaxProfilePanel } from "./tax-profile";
import { useAuth } from "@/contexts/AuthContext";

/** [RV-09] Cobertura de um campo na nota — vem de compute_audit_report(). */
export interface FieldCoverage {
  applicable_items: number;
  na_items: number;
  pending_items: number;
  total_items: number;
  status: "auditado" | "na" | "pending" | "ausente";
}

export interface ReportPayload {
  score_total: number;
  adequacao_pct?: number | null;
  // [RV-09] null = campo NAO MEDIDO (nao se aplica ao regime da nota, ou o
  // motor ainda nao tem regra). Antes vinha 0 e a tela exibia "0,0%" como se
  // fosse reprovacao — era o bug "nao apareceu pis e cofins".
  score_by_field: {
    name: number | null;
    gtin: number | null;
    ncm: number | null;
    cest: number | null;
    cfop: number | null;
    cst?: number | null;
    pis: number | null;
    cofins: number | null;
  };
  /** [RV-09] Explica o "—" de cada campo. Chaves = as de score_by_field. */
  coverage_by_field?: Record<string, FieldCoverage> | null;
  totals: {
    total_items: number;
    timeout_items: number;
    auto_approved_items: number;
    approved_items: number;
    rejected_items: number;
    pending_items: number;
  };
  error_rate: number;
  items_breakdown: Array<{
    item_id: string;
    item_nitem: number;
    item_xprod: string;
    item_cean: string | null;
    category: string;
    name_score: number | null;
    gtin_pct: number | null;
    ncm_pct: number | null;
    cest_pct: number | null;
    cfop_pct: number | null;
    cst_pct?: number | null;
    pis_pct: number | null;
    cofins_pct: number | null;
    master_ncm: string | null;
    master_cest: string | null;
    master_gtin: string | null;
    master_description: string | null;
    // Redesign NCM (tolerante — só vem após a migration compute_audit_report 2026-05-30)
    ncm_source?: string | null;
    resolved_ncm?: string | null;
    adequacao_pct?: number | null;
  }>;
}

// Como o motor resolveu o NCM (item_ncm_source). O classificador é por tokens
// (bag-of-words), não embeddings — daí "por similaridade" no lugar de "semântica".
const NCM_SOURCE_LABEL: Record<string, string> = {
  master_gtin: "via GTIN",
  master_name: "nome exato",
  regra_nome: "regra aprovada",
  ncm_semantic: "por similaridade",
  learned: "aprendido (IA)",
  grok: "via IA (busca na web)",
  none: "não encontrado",
};

function pctTone(pct: number): "success" | "warning" | "danger" {
  if (pct >= 85) return "success";
  if (pct >= 60) return "warning";
  return "danger";
}

function fmtPct(v: number | null | undefined): string {
  if (v == null) return "—";
  return `${Number(v).toFixed(1)}%`;
}

function ScoreGauge({ score }: { score: number }) {
  const tone = pctTone(score);
  const colorVar =
    tone === "success"
      ? "var(--success-600)"
      : tone === "warning"
      ? "var(--warning-600)"
      : "var(--danger-600)";

  return (
    <div className="flex flex-col items-center justify-center py-4">
      <div
        className="relative flex h-40 w-40 items-center justify-center rounded-full"
        style={{
          background: `conic-gradient(${colorVar} ${score * 3.6}deg, var(--bg-subtle) ${score * 3.6}deg)`,
        }}
      >
        <div className="absolute inset-3 flex flex-col items-center justify-center rounded-full bg-[var(--bg-surface)]">
          <div className="text-3xl font-bold text-foreground">
            {score.toFixed(1)}%
          </div>
          <div className="text-[10px] uppercase tracking-wide text-[var(--text-tertiary)]">
            adequação fiscal
          </div>
        </div>
      </div>
    </div>
  );
}

// [RV-09] Motivo exibido quando nao ha o que medir. "—" sozinho parecia bug.
const COVERAGE_REASON: Record<string, string> = {
  na: "nao se aplica a esta nota",
  pending: "sem regra cadastrada ainda",
  ausente: "nao apurado",
};

function FieldRow({
  label,
  value,
  coverage,
}: {
  label: string;
  value: number | null | undefined;
  coverage?: FieldCoverage;
}) {
  // Campo nao medido: sem barra e sem badge colorido — so o motivo.
  if (value == null) {
    const reason =
      COVERAGE_REASON[coverage?.status ?? "ausente"] ?? COVERAGE_REASON.ausente;
    return (
      <div className="flex items-center gap-3">
        <div className="w-32 text-sm text-foreground">{label}</div>
        <div className="flex-1 text-xs text-muted-foreground">{reason}</div>
        <div className="w-16 text-right">
          <Badge variant="neutral">{fmtPct(value)}</Badge>
        </div>
      </div>
    );
  }
  const tone = pctTone(value);
  return (
    <div className="flex items-center gap-3">
      <div className="w-32 text-sm text-foreground">{label}</div>
      <div className="flex-1">
        <Progress value={value} tone={tone} />
      </div>
      <div className="w-16 text-right">
        <Badge variant={tone}>{fmtPct(value)}</Badge>
      </div>
    </div>
  );
}

function Stat({
  label,
  value,
  color,
}: {
  label: string;
  value: React.ReactNode;
  color?: string;
}) {
  return (
    <div>
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="text-2xl font-bold hf-tabular" style={color ? { color } : undefined}>
        {value}
      </div>
    </div>
  );
}

function CategoryBadge({ category }: { category: string }) {
  const map: Record<string, { label: string; variant: React.ComponentProps<typeof Badge>["variant"] }> = {
    auto_approved: { label: "Auto", variant: "success" },
    approved_by_user: { label: "Aprovado", variant: "success" },
    rejected_by_user: { label: "Reprovado", variant: "danger" },
    needs_review: { label: "Incerto", variant: "warning" },
    timeout_error: { label: "Erro", variant: "danger" },
  };
  const m = map[category] || { label: category, variant: "neutral" };
  return <Badge variant={m.variant}>{m.label}</Badge>;
}

export interface DashboardViewProps {
  payload: ReportPayload;
  /** Perfil tributário (as ~62 colunas) por item_id — exibido no "ver mais" da expansão. */
  taxSnapshots?: Record<
    string,
    { estadual?: Record<string, unknown> | null; federal?: Record<string, unknown> | null } | null
  >;
  /**
   * (POR-08) As normas citadas nesta auditoria, para o rodapé do relatório.
   *
   * Vem dos ITENS já carregados, não de um campo novo no `compute_audit_report`: o payload do
   * relatório é gravado uma vez, e o texto do fundamento pode ser corrigido depois — derivar na
   * leitura mantém a promessa de que corrigir a redação corrige todas as auditorias, inclusive
   * as antigas. Opcional: quem não passar, não mostra o bloco.
   */
  /**
   * (PRE-05b) O que a pré-auditoria produziu para esta empresa. `feita: false` é mostrado de
   * propósito: é o que explica um resultado pior, e esconder transformaria a ausência da etapa
   * numa surpresa na próxima conversa com o cliente.
   */
  preAuditoria?: {
    feita?: boolean | null
    pronta_em?: string | null
    perguntas?: number | null
    respondidas?: number | null
    abreviacoes?: number | null
    prefixos?: number | null
  } | null;
  fundamentos?: Array<{
    referencia?: string | null;
    link?: string | null;
    resumo?: string | null;
    contraria_costume?: boolean | null;
  }>;
}

export function DashboardView({ payload, taxSnapshots, fundamentos, preAuditoria }: DashboardViewProps) {
  const {
    score_total,
    adequacao_pct,
    score_by_field,
    coverage_by_field,
    totals,
    error_rate,
    items_breakdown,
  } = payload;

  // Redesign NCM: só exibe as colunas de origem/adequação quando há dado do motor.
  const showNcm = items_breakdown.some(
    (it) => it.ncm_source != null || it.adequacao_pct != null
  );

  // COMO o NCM foi obtido (origem/método: aprendido IA, Grok, nome exato…) é só para admin de
  // sistema. Gate pelo usuário logado, não pelo tenant. Os indicadores NEUTROS (adequação,
  // "certos"/"incertos") continuam para todos — só o NOME do método é escondido.
  const { user } = useAuth();
  const podeVerMetodo = !!user?.user_is_master_admin;
  const showOrigem = showNcm && podeVerMetodo;

  // "Praticamente certos" = NCM resolvido (token c/ confiança, nome exato, GTIN,
  // aprendido ou Grok). "Incertos" = nem o Grok resolveu (item_ncm_source = 'none').
  const certos = items_breakdown.filter(
    (it) => it.ncm_source && it.ncm_source !== "none"
  ).length;
  const incertos = items_breakdown.filter(
    (it) => it.ncm_source === "none"
  ).length;
  const viaIa = items_breakdown.filter(
    (it) => it.ncm_source === "grok" || it.ncm_source === "learned"
  ).length;
  const notaPct = adequacao_pct ?? score_total;

  const [expandedItem, setExpandedItem] = React.useState<string | null>(null);

  return (
    <div className="space-y-6">
      {/* KPIs de resolução do NCM (certo vs incerto) — só com dado do motor novo */}
      {showNcm && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <KPI
            label="Adequação da nota"
            value={
              <span style={{ color: `var(--${pctTone(notaPct)}-600)` }}>
                {fmtPct(notaPct)}
              </span>
            }
            subtle="média de adequação dos itens"
          />
          <KPI
            label="Praticamente certos"
            value={
              <span style={{ color: "var(--success-600)" }}>{certos}</span>
            }
            subtle={`de ${totals.total_items} itens · NCM resolvido`}
          />
          <KPI
            label="Incertos"
            value={
              <span
                style={{
                  color: incertos > 0 ? "var(--warning-600)" : undefined,
                }}
              >
                {incertos}
              </span>
            }
            subtle="precisam de revisão manual"
          />
          {podeVerMetodo && (
            <KPI
              label="Resolvidos via IA"
              value={viaIa}
              subtle="Grok + base aprendida"
            />
          )}
        </div>
      )}

      {/* Top: gauge geral + estatísticas */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card className="md:col-span-1">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Adequação fiscal</CardTitle>
            <CardDescription>Quanto da nota bateu com o que apuramos</CardDescription>
          </CardHeader>
          <CardContent>
            <ScoreGauge score={adequacao_pct ?? score_total} />
          </CardContent>
        </Card>

        <Card className="md:col-span-2">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Status dos itens</CardTitle>
            <CardDescription>
              {totals.total_items} itens auditados no total
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
              <Stat label="Auto-aprovados" value={totals.auto_approved_items} color="var(--success-600)" />
              <Stat label="Aprovados (manual)" value={totals.approved_items} color="var(--success-600)" />
              <Stat label="Reprovados" value={totals.rejected_items} color="var(--danger-600)" />
              <Stat label="Erros (timeout)" value={totals.timeout_items} color="var(--warning-600)" />
              <Stat label="Pendentes" value={totals.pending_items} color="var(--warning-600)" />
              <Stat label="Taxa de erro IA" value={`${error_rate.toFixed(1)}%`} color="var(--warning-600)" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Score por campo */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Conformidade por campo</CardTitle>
          <CardDescription>
            % de itens cujo valor da nota bateu com o que apuramos (por qualquer
            fonte). Campos que nao se aplicam a esta nota aparecem como
            &quot;—&quot; com o motivo — nao sao contados como erro.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <FieldRow
            label="Nome do produto"
            value={score_by_field.name}
            coverage={coverage_by_field?.name}
          />
          <FieldRow
            label="GTIN/EAN"
            value={score_by_field.gtin}
            coverage={coverage_by_field?.gtin}
          />
          <FieldRow
            label="NCM"
            value={score_by_field.ncm}
            coverage={coverage_by_field?.ncm}
          />
          <FieldRow
            label="CEST"
            value={score_by_field.cest}
            coverage={coverage_by_field?.cest}
          />
          <FieldRow
            label="CFOP"
            value={score_by_field.cfop}
            coverage={coverage_by_field?.cfop}
          />
          <FieldRow
            label="CST (ICMS)"
            value={score_by_field.cst}
            coverage={coverage_by_field?.cst}
          />
          <FieldRow
            label="PIS"
            value={score_by_field.pis}
            coverage={coverage_by_field?.pis}
          />
          <FieldRow
            label="COFINS"
            value={score_by_field.cofins}
            coverage={coverage_by_field?.cofins}
          />
        </CardContent>
      </Card>

      {/* Detalhamento por item */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Detalhamento por item</CardTitle>
          <CardDescription>
            Clique numa linha para ver o detalhe de cada campo
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[11px] uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-3 py-2 text-left">#</th>
                <th className="px-3 py-2 text-left">Produto</th>
                <th className="px-3 py-2 text-center">Status</th>
                <th className="px-3 py-2 text-right">Nome</th>
                <th className="px-3 py-2 text-right">GTIN</th>
                <th className="px-3 py-2 text-right">NCM</th>
                <th className="px-3 py-2 text-right">CEST</th>
                <th className="px-3 py-2 text-right">CFOP</th>
                <th className="px-3 py-2 text-right">PIS</th>
                <th className="px-3 py-2 text-right">COFINS</th>
                {showOrigem && <th className="px-3 py-2 text-center">Origem NCM</th>}
                {showNcm && <th className="px-3 py-2 text-right">Adeq.</th>}
              </tr>
            </thead>
            <tbody>
              {items_breakdown.map((it) => (
                <React.Fragment key={it.item_id}>
                  <tr
                    className="cursor-pointer border-b border-[var(--border-subtle)] hover:bg-[var(--bg-subtle)]"
                    onClick={() =>
                      setExpandedItem(
                        expandedItem === it.item_id ? null : it.item_id
                      )
                    }
                  >
                    <td className="px-3 py-2 text-muted-foreground">
                      {it.item_nitem}
                    </td>
                    <td className="px-3 py-2">
                      <div className="max-w-xs truncate font-medium">
                        {it.item_xprod}
                      </div>
                    </td>
                    <td className="px-3 py-2 text-center">
                      <CategoryBadge category={it.category} />
                    </td>
                    <td className="px-3 py-2 text-right hf-mono">
                      {fmtPct(it.name_score)}
                    </td>
                    <td className="px-3 py-2 text-right hf-mono">
                      {fmtPct(it.gtin_pct)}
                    </td>
                    <td className="px-3 py-2 text-right hf-mono">
                      {fmtPct(it.ncm_pct)}
                    </td>
                    <td className="px-3 py-2 text-right hf-mono">
                      {fmtPct(it.cest_pct)}
                    </td>
                    <td className="px-3 py-2 text-right hf-mono">
                      {fmtPct(it.cfop_pct)}
                    </td>
                    <td className="px-3 py-2 text-right hf-mono">
                      {fmtPct(it.pis_pct)}
                    </td>
                    <td className="px-3 py-2 text-right hf-mono">
                      {fmtPct(it.cofins_pct)}
                    </td>
                    {showOrigem && (
                      <td className="px-3 py-2 text-center">
                        {it.ncm_source ? (
                          <Badge variant={it.ncm_source === "none" ? "danger" : "neutral"}>
                            {NCM_SOURCE_LABEL[it.ncm_source] ?? it.ncm_source}
                          </Badge>
                        ) : (
                          "—"
                        )}
                      </td>
                    )}
                    {showNcm && (
                      <td className="px-3 py-2 text-right hf-mono">
                        {fmtPct(it.adequacao_pct)}
                      </td>
                    )}
                  </tr>
                  {expandedItem === it.item_id && (
                    <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)]">
                      <td colSpan={10 + (showOrigem ? 1 : 0) + (showNcm ? 1 : 0)} className="px-3 py-3">
                        <div className="grid gap-3 text-xs md:grid-cols-2">
                          <div>
                            <div className="font-semibold text-foreground">
                              Item da nota
                            </div>
                            <div className="text-muted-foreground">
                              GTIN: {it.item_cean || "—"}
                            </div>
                            {it.resolved_ncm && (
                              <div className="text-muted-foreground">
                                NCM resolvido: {it.resolved_ncm}
                                {podeVerMetodo && it.ncm_source
                                  ? ` (${NCM_SOURCE_LABEL[it.ncm_source] ?? it.ncm_source})`
                                  : ""}
                              </div>
                            )}
                          </div>
                          {it.master_description && (
                            <div>
                              <div className="font-semibold text-foreground">
                                Produto na base
                              </div>
                              <div className="text-muted-foreground">
                                {it.master_description}
                              </div>
                              <div className="text-muted-foreground">
                                GTIN: {it.master_gtin || "—"} · NCM:{" "}
                                {it.master_ncm || "—"} · CEST:{" "}
                                {it.master_cest || "—"}
                              </div>
                            </div>
                          )}
                          {taxSnapshots?.[it.item_id] && (
                            <div className="col-span-full mt-1">
                              <TaxProfilePanel snapshot={taxSnapshots[it.item_id]} />
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* (PRE-05b) A pré-auditoria é o que ensina o sistema a ler os nomes DESTA loja ("COND" é
          condensado aqui e condicionador na loja de baixo). Sem ela, o mesmo motor acerta menos —
          e o relatório precisa dizer se ela foi feita. */}
      {preAuditoria && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Pré-auditoria desta empresa</CardTitle>
            <CardDescription>
              {preAuditoria.feita
                ? 'O contador confirmou como esta loja escreve os nomes antes de auditar.'
                : 'Esta empresa ainda não passou pela pré-auditoria — o sistema leu os nomes sem as confirmações do contador.'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {preAuditoria.feita ? (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Stat label="Perguntas respondidas" value={`${preAuditoria.respondidas ?? 0} de ${preAuditoria.perguntas ?? 0}`} />
                <Stat label="Abreviações confirmadas" value={String(preAuditoria.abreviacoes ?? 0)} />
                <Stat label="Prefixos confirmados" value={String(preAuditoria.prefixos ?? 0)} />
                <Stat
                  label="Concluída em"
                  value={preAuditoria.pronta_em ? new Date(preAuditoria.pronta_em).toLocaleDateString('pt-BR') : '—'}
                />
              </div>
            ) : (
              <p className="text-[13px] text-[var(--text-secondary)]">
                Abrir a aba Pré-auditoria no Fiscerto Desktop e responder as perguntas melhora a
                leitura dos nomes nas próximas auditorias desta empresa.
              </p>
            )}
          </CardContent>
        </Card>
      )}

      {/* (POR-08) As normas citadas na auditoria. Fecha o relatório com a fonte de cada correção:
          é o que o contador leva para o cliente quando a classificação contraria o costume. */}
      {fundamentos && fundamentos.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Fundamentos citados nesta auditoria</CardTitle>
            <CardDescription>
              A base de cada correção. O documento oficial abre em nova aba, para você conferir.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {fundamentos.map((f, i) => (
              <div key={i} className="flex flex-wrap items-baseline gap-2 text-[13px]">
                {f.contraria_costume && <Badge variant="warning">Contraria o costume</Badge>}
                <span>{f.resumo}</span>
                {f.referencia && (
                  <span className="text-[var(--text-secondary)]">— {f.referencia}</span>
                )}
                {f.link && (
                  <a
                    href={f.link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[var(--text-link)] hover:underline"
                  >
                    abrir
                  </a>
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
