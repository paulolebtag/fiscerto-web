"use client";

import * as React from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { useTenant } from "@/contexts/TenantContext";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Icon } from "@/components/ui/icon";
import { Button } from "@/components/ui/button";
import { ArrowDown, ArrowUp } from "lucide-react";
import { toast } from "sonner";
import { CompanyLink } from "@/components/companies/CompanyLink";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { downloadCsv, toCsv } from "@/lib/csv";
import {
  competenciaLabel,
  competenciasDistintas,
  csvDaListaAuditorias,
  empresasDistintas,
  filtrarAuditorias,
  nomeArquivoListaAuditorias,
} from "@/lib/audit-list";

// RV-14: Radix Select não aceita value "" (string vazia é reservada); este sentinela
// representa "todas" na UI e vira "" (sem filtro) no estado.
const TODAS = "__todas__";

interface AuditRow {
  audit_id: string;
  audit_numero_nf: string | null;
  audit_serie: string | null;
  audit_modelo: string | null;
  audit_emit_nome: string | null;
  audit_emit_cnpj: string | null;
  audit_emit_uf: string | null;
  audit_data_emissao: string | null;
  audit_valor_total: number | null;
  audit_qtd_itens: number | null;
  audit_status: string;
  audit_avg_score: number | null;
  audit_adequacao_pct?: number | null;
  audit_total_aprovado: number | null;
  audit_total_desaprovado: number | null;
  audit_created_at: string;
  audit_company_id?: string | null;
  company_nome?: string | null;
  /** 'xml' (nota) · 'csv' (planilha) · 'catalog' (auditoria por PRODUTO, sem nota). */
  audit_source?: string | null;
  /** Itens que o motor terminou de avaliar — diferente de audit_qtd_itens, que é o que entrou. */
  itens_avaliados?: number | null;
}

/**
 * Uma empresa na aba "Por produto": todas as auditorias de catálogo dela somadas.
 *
 * Por que agrupar: o contador manda 1.200 produtos em lotes, e cada lote vira uma auditoria. Listar
 * lote a lote enche a tela de linhas que ele não pediu e que não significam nada para o trabalho
 * dele — o que ele quer ver é "os produtos desta empresa".
 */
interface EmpresaAgrupada {
  company_id: string;
  company_nome: string;
  auditorias: number;
  produtos: number;
  ultima_em: string | null;
  em_andamento: number;
}

const statusLabel: Record<string, { label: string; tone: string }> = {
  pending: { label: "Pendente", tone: "bg-yellow-100 text-yellow-800" },
  processing: { label: "Processando", tone: "bg-blue-100 text-blue-800" },
  evaluated: { label: "Pronta para revisão", tone: "bg-purple-100 text-purple-800" },
  reviewed: { label: "Finalizada", tone: "bg-emerald-100 text-emerald-800" },
  error: { label: "Erro", tone: "bg-red-100 text-red-800" },
  archived: { label: "Arquivada", tone: "bg-gray-100 text-gray-700" },
};

function fmtMoney(v: number | null) {
  if (v === null || v === undefined) return "—";
  return `R$ ${Number(v).toFixed(2).replace(".", ",")}`;
}
function fmtDate(s: string | null) {
  if (!s) return "—";
  try {
    return new Date(s).toLocaleString("pt-BR");
  } catch {
    return s;
  }
}

export default function AuditsPage() {
  const { selectedTenant } = useTenant();
  const [audits, setAudits] = React.useState<AuditRow[] | null>(null);
  const [loading, setLoading] = React.useState(true);
  // Ordenação por data da auditoria (audit_created_at). Padrão: mais recente primeiro.
  const [sortDir, setSortDir] = React.useState<"desc" | "asc">("desc");

  // RV-14: filtros (empresa + competência) e aba ativa (controlada, para saber o que exportar).
  const [empresa, setEmpresa] = React.useState("");
  const [competencia, setCompetencia] = React.useState("");
  const [aba, setAba] = React.useState("catalog");

  const sortedAudits = React.useMemo(() => {
    if (!audits) return audits;
    const ts = (s: string | null) => {
      const t = s ? new Date(s).getTime() : 0;
      return Number.isFinite(t) ? t : 0;
    };
    return [...audits].sort((a, b) =>
      sortDir === "desc"
        ? ts(b.audit_created_at) - ts(a.audit_created_at)
        : ts(a.audit_created_at) - ts(b.audit_created_at)
    );
  }, [audits, sortDir]);

  /**
   * Separa o que nasceu de NOTA/PLANILHA do que nasceu do CATÁLOGO.
   *
   * São dois trabalhos diferentes com a mesma palavra "auditoria": um parte de um documento (tem
   * número, emitente, valor), o outro parte do cadastro de produtos da empresa (não tem nada
   * disso). Misturados, a auditoria por produto aparecia com três colunas vazias — e coluna vazia
   * o contador lê como defeito.
   *
   * Auditoria antiga vem sem `audit_source`: tratada como nota, que é o que ela era.
   */
  /**
   * A MODALIDADE da auditoria, que é o conceito que o banco já usava e a tela não mostrava:
   * `xml` (nota), `csv` (planilha), `search` (pesquisa avulsa) e `catalog` (o cadastro inteiro
   * da empresa). Cada uma responde a uma pergunta diferente do contador, e misturadas na mesma
   * tabela a de catálogo aparecia com NF, emitente e valor vazios — três colunas em branco que
   * se leem como defeito.
   *
   * Auditoria antiga vem sem `audit_source`: tratada como nota, que é o que ela era.
   */
  const porModalidade = React.useMemo(() => {
    const vazio: Record<string, AuditRow[]> = { xml: [], csv: [], search: [], catalog: [] };
    for (const a of sortedAudits ?? []) {
      const m = a.audit_source ?? "xml";
      (vazio[m] ?? vazio.xml).push(a);
    }
    return vazio;
  }, [sortedAudits]);

  // RV-14 — opções dos filtros. Empresa: todas as modalidades. Competência: só documentos
  // (catálogo não tem data de emissão).
  const empresaOpts = React.useMemo(() => empresasDistintas(audits ?? []), [audits]);
  const compOpts = React.useMemo(
    () =>
      competenciasDistintas(
        (audits ?? []).filter((a) => (a.audit_source ?? "xml") !== "catalog")
      ),
    [audits]
  );

  const filtro = React.useMemo(() => ({ empresa, competencia }), [empresa, competencia]);

  // Documentos filtrados por empresa+competência; catálogo só por empresa (não tem competência).
  const xmlF = React.useMemo(() => filtrarAuditorias(porModalidade.xml, filtro), [porModalidade.xml, filtro]);
  const csvF = React.useMemo(() => filtrarAuditorias(porModalidade.csv, filtro), [porModalidade.csv, filtro]);
  const searchF = React.useMemo(() => filtrarAuditorias(porModalidade.search, filtro), [porModalidade.search, filtro]);
  const catalogF = React.useMemo(
    () => filtrarAuditorias(porModalidade.catalog, { empresa }),
    [porModalidade.catalog, empresa]
  );

  const porProduto = React.useMemo(() => {
    const mapa = new Map<string, EmpresaAgrupada>();
    for (const a of catalogF) {
      const id = a.audit_company_id ?? "";
      if (!id) continue;
      const atual = mapa.get(id) ?? {
        company_id: id,
        company_nome: a.company_nome ?? "Empresa sem nome",
        auditorias: 0,
        produtos: 0,
        ultima_em: null,
        em_andamento: 0,
      };
      atual.auditorias += 1;
      // Conta o que o motor TERMINOU. Somar o que entrou anunciaria trabalho pronto que ainda
      // está rodando — e é o número que o contador usa para decidir se já pode olhar.
      atual.produtos += Number(a.itens_avaliados ?? 0);
      if (a.audit_status === "processing" || a.audit_status === "pending") atual.em_andamento += 1;
      if (!atual.ultima_em || new Date(a.audit_created_at) > new Date(atual.ultima_em)) {
        atual.ultima_em = a.audit_created_at;
      }
      mapa.set(id, atual);
    }
    return [...mapa.values()].sort((x, y) =>
      (y.ultima_em ?? "").localeCompare(x.ultima_em ?? ""),
    );
  }, [catalogF]);

  const temFiltro = empresa !== "" || competencia !== "";
  const nomeEmpresaSel = empresaOpts.find((e) => e.chave === empresa)?.nome;

  // RV-14 — exporta a aba ativa (documento = lista rica; catálogo = resumo por empresa).
  const exportar = () => {
    if (aba === "catalog") {
      if (porProduto.length === 0) {
        toast.info("Nada para exportar nesta aba.");
        return;
      }
      const csv = toCsv(porProduto, [
        { label: "Empresa", value: (e) => e.company_nome },
        { label: "Produtos auditados", value: (e) => e.produtos },
        { label: "Envios", value: (e) => e.auditorias },
        { label: "Último envio", value: (e) => (e.ultima_em ? new Date(e.ultima_em).toLocaleDateString("pt-BR") : "") },
      ]);
      downloadCsv(nomeArquivoListaAuditorias({ empresa }, nomeEmpresaSel), csv);
      toast.success("Lista exportada.");
      return;
    }
    const rows = aba === "xml" ? xmlF : aba === "csv" ? csvF : searchF;
    if (rows.length === 0) {
      toast.info("Nada para exportar nesta aba.");
      return;
    }
    downloadCsv(nomeArquivoListaAuditorias(filtro, nomeEmpresaSel), csvDaListaAuditorias(rows));
    toast.success("Lista exportada.");
  };

  React.useEffect(() => {
    if (!selectedTenant) return;
    setLoading(true);
    api
      .get<{ audits: AuditRow[] }>(
        `/fiscal-audit/list?tenant_id=${selectedTenant.tenant_id}`
      )
      .then((r) => setAudits(r.audits || []))
      .catch(() => setAudits([]))
      .finally(() => setLoading(false));
  }, [selectedTenant]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold">Minhas auditorias</h1>
          <p className="text-muted-foreground text-sm">
            Notas fiscais enviadas para auditoria e seus resultados
          </p>
        </div>
        <Button asChild className="shrink-0">
          <Link href="/audits/nova">
            <Icon name="plus" size={13} /> Nova auditoria
          </Link>
        </Button>
      </div>

      {loading ? (
        <Card>
          <CardContent>
            <div className="py-6 text-sm text-muted-foreground">Carregando...</div>
          </CardContent>
        </Card>
      ) : (
        /* As quatro MODALIDADES de auditoria — o conceito que o banco já usava (`audit_source`) e
           a tela não mostrava. Catálogo vem primeiro de propósito: é a que audita o cadastro
           inteiro da empresa, e é por onde o trabalho começa hoje. */
        <Tabs value={aba} onValueChange={setAba}>
          {/* RV-14 — filtros por empresa e competência + exportar a aba ativa em CSV (Excel). */}
          <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
            <Select
              value={empresa === "" ? TODAS : empresa}
              onValueChange={(v) => setEmpresa(v === TODAS ? "" : v)}
            >
              <SelectTrigger className="h-8 w-full sm:w-64" aria-label="Filtrar por empresa">
                <SelectValue placeholder="Todas as empresas" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={TODAS}>Todas as empresas</SelectItem>
                {empresaOpts.map((e) => (
                  <SelectItem key={e.chave} value={e.chave}>
                    {e.nome}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={competencia === "" ? TODAS : competencia}
              onValueChange={(v) => setCompetencia(v === TODAS ? "" : v)}
            >
              <SelectTrigger
                className="h-8 w-full sm:w-44"
                aria-label="Filtrar por competência"
                disabled={aba === "catalog"}
                title={aba === "catalog" ? "Catálogo não tem competência" : undefined}
              >
                <SelectValue placeholder="Todas as competências" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={TODAS}>Todas as competências</SelectItem>
                {compOpts.map((c) => (
                  <SelectItem key={c} value={c}>
                    {competenciaLabel(c)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {temFiltro && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setEmpresa("");
                  setCompetencia("");
                }}
              >
                <Icon name="x" size={12} /> Limpar
              </Button>
            )}

            <Button variant="outline" size="sm" className="sm:ml-auto" onClick={exportar}>
              <Icon name="download" size={12} /> Exportar CSV
            </Button>
          </div>

          <TabsList variant="line" className="mb-3">
            <TabsTrigger value="catalog">
              Por catálogo de empresa
              {porProduto.length > 0 && (
                <Badge className="ml-2" variant="secondary">{porProduto.length}</Badge>
              )}
            </TabsTrigger>
            <TabsTrigger value="xml">
              Por XML
              {xmlF.length > 0 && (
                <Badge className="ml-2" variant="secondary">{xmlF.length}</Badge>
              )}
            </TabsTrigger>
            <TabsTrigger value="csv">
              Por planilha
              {csvF.length > 0 && (
                <Badge className="ml-2" variant="secondary">{csvF.length}</Badge>
              )}
            </TabsTrigger>
            <TabsTrigger value="search">
              Por pesquisa
              {searchF.length > 0 && (
                <Badge className="ml-2" variant="secondary">{searchF.length}</Badge>
              )}
            </TabsTrigger>
          </TabsList>

          <TabsContent value="catalog">
            <Card>
              <CardHeader>
                <CardTitle className="text-sm font-medium">Por catálogo de empresa</CardTitle>
                <p className="text-xs text-muted-foreground">
                  Os produtos do cadastro da empresa, auditados sem nota. Uma linha por empresa — os
                  envios em lote somam aqui, porque lote é detalhe de execução, não de trabalho.
                </p>
              </CardHeader>
              <CardContent>
                {porProduto.length === 0 ? (
                  <div className="flex flex-col items-center gap-2 py-8 text-sm text-muted-foreground">
                    <Icon name="package" size={24} />
                    <span>Nenhuma auditoria por catálogo ainda</span>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="text-left text-xs uppercase text-muted-foreground">
                          <th className="px-2 py-2">Empresa</th>
                          <th className="px-2 py-2">Produtos auditados</th>
                          <th className="px-2 py-2">Envios</th>
                          <th className="px-2 py-2">Último envio</th>
                          <th className="px-2 py-2"></th>
                        </tr>
                      </thead>
                      <tbody>
                        {porProduto.map((e) => (
                          <tr key={e.company_id} className="border-t border-[var(--border-subtle)]">
                            <td className="px-2 py-2 font-medium">{e.company_nome}</td>
                            <td className="px-2 py-2 hf-tabular">
                              {e.produtos.toLocaleString("pt-BR")}
                              {e.em_andamento > 0 && (
                                <span className="ml-2 text-xs text-muted-foreground">
                                  · {e.em_andamento} em andamento
                                </span>
                              )}
                            </td>
                            <td className="px-2 py-2 hf-tabular">{e.auditorias}</td>
                            <td className="px-2 py-2 hf-tabular whitespace-nowrap">
                              {fmtDate(e.ultima_em)}
                            </td>
                            <td className="px-2 py-2 text-right">
                              <Link
                                href={"/companies/" + e.company_id + "?tab=produtos&situacao=auditados"}
                                className="inline-flex items-center gap-1 text-[var(--text-link)] underline text-xs"
                              >
                                <Icon name="package" size={12} />
                                ver produtos auditados
                              </Link>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="xml">
            <Card>
              <CardContent className="pt-5">
                <TabelaDeAuditorias
                  linhas={xmlF}
                  sortDir={sortDir}
                  onToggleSort={() => setSortDir((d) => (d === "desc" ? "asc" : "desc"))}
                  vazio="Nenhuma auditoria de nota fiscal ainda"
                />
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="csv">
            <Card>
              <CardContent className="pt-5">
                <TabelaDeAuditorias
                  linhas={csvF}
                  sortDir={sortDir}
                  onToggleSort={() => setSortDir((d) => (d === "desc" ? "asc" : "desc"))}
                  vazio="Nenhuma auditoria por planilha ainda"
                />
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="search">
            <Card>
              <CardContent className="pt-5">
                <TabelaDeAuditorias
                  linhas={searchF}
                  sortDir={sortDir}
                  onToggleSort={() => setSortDir((d) => (d === "desc" ? "asc" : "desc"))}
                  vazio="Nenhuma auditoria por pesquisa ainda"
                />
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      )}


    </div>
  );
}

/**
 * A tabela das auditorias que partem de um DOCUMENTO (nota, planilha ou pesquisa avulsa).
 *
 * As tres modalidades compartilham colunas porque compartilham a origem: existe um papel por
 * tras, com numero, emitente e valor. A auditoria por catalogo NAO usa esta tabela — ela nao tem
 * nada disso, e force-la aqui foi o que deixou tres colunas vazias na tela.
 */
function TabelaDeAuditorias({
  linhas,
  sortDir,
  onToggleSort,
  vazio,
}: {
  linhas: AuditRow[];
  sortDir: "desc" | "asc";
  onToggleSort: () => void;
  vazio: string;
}) {
  if (linhas.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 py-8 text-sm text-muted-foreground">
        <Icon name="fileText" size={24} />
        <span>{vazio}</span>
      </div>
    );
  }
  return (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs uppercase text-muted-foreground">
                    <th className="px-2 py-2">Nº NF</th>
                    <th className="px-2 py-2">Emitente</th>
                    <th className="px-2 py-2">Empresa</th>
                    <th className="px-2 py-2">
                      <button
                        type="button"
                        onClick={() =>
                          onToggleSort()
                        }
                        className="inline-flex items-center gap-1 uppercase hover:text-[var(--text-primary)]"
                        title="Ordenar por data da auditoria"
                      >
                        Data da auditoria
                        {sortDir === "desc" ? (
                          <ArrowDown size={12} />
                        ) : (
                          <ArrowUp size={12} />
                        )}
                      </button>
                    </th>
                    <th className="px-2 py-2">Emissão</th>
                    <th className="px-2 py-2">Valor</th>
                    <th className="px-2 py-2">Itens</th>
                    <th className="px-2 py-2">Conformidade</th>
                    <th className="px-2 py-2">Status</th>
                    <th className="px-2 py-2"></th>
                  </tr>
                </thead>
                <tbody>
                  {linhas.map((a) => {
                    const st = statusLabel[a.audit_status] || {
                      label: a.audit_status,
                      tone: "bg-gray-100 text-gray-700",
                    };
                    const isFinalized = a.audit_status === "reviewed";
                    // % de adequação fiscal (redesign NCM). Fallback p/ o score do dashboard antigo.
                    const rawPct = a.audit_adequacao_pct != null
                      ? Number(a.audit_adequacao_pct)
                      : isFinalized && a.audit_avg_score != null
                      ? Number(a.audit_avg_score)
                      : null;
                    const pct = rawPct != null ? Math.round(rawPct) : null;
                    const pctTone = pct == null
                      ? ""
                      : pct >= 85 ? "text-emerald-600"
                      : pct >= 60 ? "text-amber-600"
                      : "text-red-600";
                    return (
                      <tr
                        key={a.audit_id}
                        className="border-t border-[var(--border-subtle)]"
                      >
                        <td className="px-2 py-2 font-medium">
                          {a.audit_numero_nf || "—"}
                          {a.audit_serie ? `/${a.audit_serie}` : ""}
                          {a.audit_modelo === "65" ? (
                            <Badge className="ml-2" variant="secondary">
                              NFC-e
                            </Badge>
                          ) : a.audit_modelo === "55" ? (
                            <Badge className="ml-2" variant="secondary">
                              NFe
                            </Badge>
                          ) : null}
                        </td>
                        <td className="px-2 py-2">
                          <div className="font-medium">
                            {a.audit_emit_nome || "—"}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {a.audit_emit_cnpj}
                            {a.audit_emit_uf ? ` · ${a.audit_emit_uf}` : ""}
                          </div>
                        </td>
                        <td className="px-2 py-2">
                          <CompanyLink
                            companyId={a.audit_company_id ?? null}
                            name={a.company_nome ?? null}
                          />
                        </td>
                        <td className="px-2 py-2 hf-tabular whitespace-nowrap">
                          {fmtDate(a.audit_created_at)}
                        </td>
                        <td className="px-2 py-2">
                          {fmtDate(a.audit_data_emissao)}
                        </td>
                        <td className="px-2 py-2">
                          {fmtMoney(a.audit_valor_total)}
                        </td>
                        <td className="px-2 py-2">{a.audit_qtd_itens || 0}</td>
                        <td className={`px-2 py-2 font-medium ${pctTone}`}>
                          {pct === null ? "—" : `${pct}%`}
                        </td>
                        <td className="px-2 py-2">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${st.tone}`}
                          >
                            {st.label}
                          </span>
                        </td>
                        <td className="px-2 py-2 text-right">
                          <Link
                            href={`/audits/${a.audit_id}`}
                            className="inline-flex items-center gap-1 text-[var(--text-link)] underline text-xs"
                          >
                            {isFinalized ? (
                              <>
                                <Icon name="barChart" size={12} />
                                ver dashboard
                              </>
                            ) : (
                              "ver detalhes"
                            )}
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
  );
}
