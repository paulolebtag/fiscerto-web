"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Dropzone } from "@/components/ui/dropzone";
import { Icon } from "@/components/ui/icon";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Spinner } from "@/components/ui/spinner";
import { Stepper } from "@/components/ui/stepper";
import { Field } from "@/components/ui/field";
import { Combobox, type ComboboxOption } from "@/components/ui/combobox";
import { CompanyDialog } from "@/components/companies/CompanyDialog";
import { api, ApiError } from "@/lib/api";
import { formatBRL, masks } from "@/lib/masks";
import { parseNfeXml, type NfeParsed } from "@/lib/nfe-parse";
import {
  parseCsv,
  autoMapAudit,
  mapeamentoValido,
  montarLinhasAudit,
  linhasParaPayloadAudit,
  AUDIT_CANON_FIELDS,
  type ParsedCsv,
} from "@/lib/csv-audit";
import { useTenant } from "@/contexts/TenantContext";
import type {
  Company,
  AuditChargePreview,
  AuditChargeReason,
  AuditUploadResult,
} from "@/lib/types";
import { creditsBus } from "@/lib/credits-bus";
import { enviar } from "@/lib/conversoes";

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      resolve(result.split(",")[1] || result);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

const onlyDigits = (s: string | null | undefined) => (s ?? "").replace(/\D/g, "");

type Mode = "xml" | "csv";

// Passos por modo — o CSV ganha "Mapear colunas" entre o envio e a conferência.
const STEPS_XML = [{ label: "Enviar arquivo" }, { label: "Conferir empresa" }, { label: "Revisar auditoria" }];
const STEPS_CSV = [
  { label: "Enviar arquivo" },
  { label: "Mapear colunas" },
  { label: "Conferir empresa" },
  { label: "Revisar auditoria" },
];

export function NewAuditWizard() {
  const router = useRouter();
  const { selectedTenant, isSubTenant } = useTenant();

  const [step, setStep] = React.useState(0);
  const [mode, setMode] = React.useState<Mode | null>(null);

  // Empresas do tenant
  const [companies, setCompanies] = React.useState<Company[]>([]);
  const [companiesLoading, setCompaniesLoading] = React.useState(false);

  // Arquivo (comum aos dois modos)
  const [file, setFile] = React.useState<File | null>(null);
  const [parseError, setParseError] = React.useState<string | null>(null);

  // XML
  const [parsed, setParsed] = React.useState<NfeParsed | null>(null);
  const base64Ref = React.useRef<string | null>(null);

  // CSV
  const [csv, setCsv] = React.useState<ParsedCsv | null>(null);
  const [mapping, setMapping] = React.useState<Record<string, string>>({});

  // Empresa selecionada / cadastro inline
  const [companyId, setCompanyId] = React.useState<string>("");
  const [createOpen, setCreateOpen] = React.useState(false);

  // Custo / saldo (precheck — não cobra)
  const [preview, setPreview] = React.useState<AuditChargePreview | null>(null);
  const [checking, setChecking] = React.useState(false);
  const [uploading, setUploading] = React.useState(false);

  const steps = mode === "csv" ? STEPS_CSV : STEPS_XML;

  const loadCompanies = React.useCallback(async (): Promise<Company[]> => {
    if (!selectedTenant) return [];
    setCompaniesLoading(true);
    try {
      const r = await api.get<{ companies: Company[] }>(
        `/companies-list?tenant_id=${selectedTenant.tenant_id}`,
      );
      const list = r.companies ?? [];
      setCompanies(list);
      return list;
    } catch {
      toast.error("Erro ao carregar empresas");
      return [];
    } finally {
      setCompaniesLoading(false);
    }
  }, [selectedTenant]);

  React.useEffect(() => {
    setCompanyId("");
    void loadCompanies();
  }, [loadCompanies]);

  const selectedCompany = companies.find((c) => c.company_id === companyId) ?? null;

  const findByCnpj = React.useCallback(
    (cnpj: string | null): Company | null => {
      const d = onlyDigits(cnpj);
      if (!d) return null;
      return companies.find((c) => onlyDigits(c.company_cnpj) === d) ?? null;
    },
    [companies],
  );

  const prefill = React.useMemo(
    () =>
      parsed
        ? {
            company_nome: parsed.emitNome ?? undefined,
            company_cnpj: parsed.emitCnpj,
            company_uf: parsed.emitUf,
            company_municipio: parsed.emitMunicipio,
          }
        : null,
    [parsed],
  );

  const companyOptions: ComboboxOption<string>[] = companies.map((c) => ({
    value: c.company_id,
    label: c.company_nome + (!c.company_activity_id ? " — sem atividade" : ""),
    searchText: `${c.company_nome} ${c.company_cnpj ?? ""}`,
  }));

  // Linhas do CSV já mapeadas (memoizado) e o payload de rows p/ o backend.
  const csvLinhas = React.useMemo(
    () => (csv ? montarLinhasAudit(csv, mapping) : []),
    [csv, mapping],
  );
  const csvRows = React.useMemo(() => linhasParaPayloadAudit(csvLinhas), [csvLinhas]);
  const csvValidas = csvLinhas.filter((l) => l.status === "ok").length;

  const resetFile = () => {
    setMode(null);
    setFile(null);
    setParsed(null);
    setCsv(null);
    setMapping({});
    setParseError(null);
    setPreview(null);
    setCompanyId("");
    base64Ref.current = null;
    setStep(0);
  };

  const handleFiles = async (files: File[]) => {
    // CSV é sempre 1 arquivo = 1 auditoria. XML pode ser multi (comportamento de hoje), mas não
    // se mistura com planilha — o wizard trata um tipo por vez.
    const exts = files.map((f) => f.name.toLowerCase().split(".").pop() || "");
    const temXml = exts.some((e) => e === "xml");
    const temCsv = exts.some((e) => e === "csv");
    if (temXml && temCsv) {
      toast.error("Envie um tipo por vez: XML da nota OU planilha CSV.");
      return;
    }
    const f = files[0];
    if (!f) return;

    if (temCsv) {
      resetFile();
      setMode("csv");
      setFile(f);
      try {
        const parsedCsv = await parseCsv(f);
        if (parsedCsv.headers.length === 0 || parsedCsv.rows.length === 0) {
          setParseError("A planilha está vazia ou sem cabeçalhos legíveis.");
          return;
        }
        setCsv(parsedCsv);
        setMapping(autoMapAudit(parsedCsv.headers)); // auto-sugestão por nome de coluna
      } catch {
        setParseError("Não foi possível ler o CSV. Confira o arquivo e tente de novo.");
      }
      return;
    }

    if (temXml) {
      resetFile();
      setMode("xml");
      setFile(f);
      try {
        const text = await f.text();
        const p = parseNfeXml(text);
        setParsed(p);
        base64Ref.current = await fileToBase64(f);
        const match = findByCnpj(p.emitCnpj) ?? findByCnpj(p.destDoc);
        setCompanyId(match?.company_id ?? "");
      } catch (e) {
        setParseError(e instanceof Error ? e.message : "Não foi possível ler o XML.");
      }
      return;
    }

    toast.error("Formato não suportado. Envie um .xml de NF-e/NFC-e ou uma planilha .csv.");
  };

  // Precheck: estima custo e checa saldo sem cobrar. Dispara ao mudar empresa (com dados prontos).
  const runPrecheck = React.useCallback(
    async (cid: string) => {
      if (!selectedTenant || !cid) return;
      setChecking(true);
      setPreview(null);
      try {
        let p: AuditChargePreview;
        if (mode === "csv") {
          if (csvRows.length === 0) {
            setChecking(false);
            return;
          }
          p = await api.post<AuditChargePreview>("/fiscal-audit/upload-csv-precheck", {
            tenant_id: selectedTenant.tenant_id,
            company_id: cid,
            rows: csvRows,
          });
        } else {
          if (!base64Ref.current) {
            setChecking(false);
            return;
          }
          p = await api.post<AuditChargePreview>("/fiscal-audit/upload-precheck", {
            tenant_id: selectedTenant.tenant_id,
            company_id: cid,
            xml_base64: base64Ref.current,
          });
        }
        setPreview(p && typeof p.new_count === "number" ? p : null);
      } catch {
        setPreview(null); // precheck indisponível → o backend ainda cobra/bloqueia no envio
      } finally {
        setChecking(false);
      }
    },
    [selectedTenant, mode, csvRows],
  );

  React.useEffect(() => {
    if (!companyId) return;
    if (mode === "csv" && csvRows.length > 0) void runPrecheck(companyId);
    if (mode === "xml" && base64Ref.current) void runPrecheck(companyId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companyId]);

  const onCompanyCreated = async () => {
    const list = await loadCompanies();
    const d = onlyDigits(parsed?.emitCnpj);
    const created = d ? list.find((c) => onlyDigits(c.company_cnpj) === d) : undefined;
    if (created) setCompanyId(created.company_id);
  };

  // Envio real — cobra atomicamente no backend e cria a auditoria.
  const doUpload = async () => {
    if (!selectedTenant || !file || !companyId) return;
    setUploading(true);
    try {
      let res: AuditUploadResult;
      if (mode === "csv") {
        res = await api.post<AuditUploadResult>("/fiscal-audit/upload-csv", {
          tenant_id: selectedTenant.tenant_id,
          company_id: companyId,
          rows: csvRows,
          import_filename: file.name,
          import_mapping: mapping,
        });
      } else {
        const xml_base64 = base64Ref.current ?? (await fileToBase64(file));
        res = await api.post<AuditUploadResult>("/fiscal-audit/upload", {
          tenant_id: selectedTenant.tenant_id,
          company_id: companyId,
          xml_filename: file.name,
          xml_base64,
        });
      }
      const charged = res.charged_count ?? 0;
      toast.success(
        charged > 0
          ? `Recebido: ${res.qtd_itens} itens · ${charged} produto(s) novo(s) cobrado(s) (${formatBRL(res.total ?? 0)})`
          : `Recebido: ${res.qtd_itens} itens (sem produtos novos a cobrar)`,
      );
      creditsBus.emit();
      enviar("audit_created");
      if (res.audit_id) router.push(`/audits/${res.audit_id}`);
    } catch (e) {
      if (e instanceof ApiError && e.semSaldo) {
        const d = (e.data ?? {}) as { needed?: number; balance?: number; reason?: AuditChargeReason };
        setPreview((prev) => ({
          new_count: prev?.new_count ?? 0,
          unit_price: prev?.unit_price ?? 0,
          total: d.needed ?? prev?.total ?? 0,
          payer_kind: isSubTenant ? "child_relationship" : "tenant",
          balance: d.balance ?? 0,
          reason: d.reason ?? "insufficient_tenant",
          sufficient: false,
        }));
        toast.error("Saldo insuficiente para auditar os produtos novos. Adicione créditos para continuar.");
        return;
      }
      toast.error(e instanceof Error ? e.message : "Falha ao enviar");
    } finally {
      setUploading(false);
    }
  };

  const hasRegime = !!(selectedCompany?.company_regime_federal || selectedCompany?.company_regime);
  const insufficient = !!preview && preview.reason !== "ok";

  // Índices de passo dependem do modo (CSV tem um passo a mais).
  const isUpload = step === 0;
  const isMapear = mode === "csv" && step === 1;
  const isEmpresa = mode === "csv" ? step === 2 : step === 1;
  const isRevisar = mode === "csv" ? step === 3 : step === 2;
  const lastStep = steps.length - 1;

  const fileReady = mode === "csv" ? !!csv && !parseError : !!parsed && !parseError;
  const canNext = isUpload
    ? fileReady
    : isMapear
    ? mapeamentoValido(mapping) && csvValidas > 0
    : isEmpresa
    ? !!selectedCompany
    : false;

  // Resumo exibido nos passos empresa/revisar (abstrai XML vs CSV).
  const tipoLabel = mode === "csv" ? "Planilha (CSV)" : parsed?.tipoLabel ?? "—";
  const qtdItens = mode === "csv" ? csvValidas : parsed?.qtdItens ?? 0;

  return (
    <>
      <PageHeader
        eyebrow="Auditoria tributária"
        title="Nova auditoria"
        description="Envie o XML da nota ou uma planilha CSV de produtos, revise e gere a análise tributária."
        actions={
          insufficient ? (
            <Badge variant="danger" className="gap-1.5">
              <Icon name="alertTriangle" size={12} /> Sem créditos
            </Badge>
          ) : null
        }
      />

      <Stepper steps={steps} current={step} className="mb-6" />

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="min-w-0">
          {isUpload && (
            <StepEnviarArquivo
              mode={mode}
              file={file}
              parsed={parsed}
              csv={csv}
              parseError={parseError}
              onFiles={handleFiles}
              onClear={resetFile}
            />
          )}

          {isMapear && csv && (
            <StepMapearColunas
              csv={csv}
              mapping={mapping}
              setMapping={setMapping}
              linhas={csvLinhas}
              validas={csvValidas}
            />
          )}

          {isEmpresa && (
            <StepConferirEmpresa
              mode={mode}
              cnpjXml={parsed?.emitCnpj ?? null}
              options={companyOptions}
              companyId={companyId}
              setCompanyId={setCompanyId}
              companiesLoading={companiesLoading}
              selectedCompany={selectedCompany}
              hasRegime={hasRegime}
              onCadastrar={() => setCreateOpen(true)}
            />
          )}

          {isRevisar && (
            <StepRevisar
              tipoLabel={tipoLabel}
              qtdItens={qtdItens}
              selectedCompany={selectedCompany}
              preview={preview}
              checking={checking}
              insufficient={insufficient}
              isSubTenant={isSubTenant}
              onAddCredits={() => router.push("/credits")}
            />
          )}

          <div className="mt-6 flex items-center justify-between">
            <Button
              variant="outline"
              onClick={() => (step === 0 ? router.push("/audits") : setStep((s) => s - 1))}
              disabled={uploading}
            >
              {step === 0 ? "Cancelar" : "Voltar"}
            </Button>

            {step < lastStep ? (
              <Button onClick={() => setStep((s) => s + 1)} disabled={!canNext}>
                Continuar <Icon name="arrowRight" size={13} />
              </Button>
            ) : (
              <Button onClick={doUpload} disabled={uploading || checking || insufficient}>
                {uploading && <Spinner size={12} />} Auditar agora
              </Button>
            )}
          </div>
        </div>

        <aside className="flex flex-col gap-4">
          <ChecklistCard
            mode={mode}
            fileOk={fileReady}
            mapOk={mode !== "csv" || (mapeamentoValido(mapping) && csvValidas > 0)}
            companyOk={!!selectedCompany}
            regimeOk={hasRegime}
            creditsOk={!!preview && preview.reason === "ok"}
            creditsPending={!preview}
          />
          <HowItWorksCard mode={mode} />
        </aside>
      </div>

      {selectedTenant && (
        <CompanyDialog
          open={createOpen}
          onOpenChange={setCreateOpen}
          tenantId={selectedTenant.tenant_id}
          prefill={prefill}
          onSaved={onCompanyCreated}
        />
      )}
    </>
  );
}

/* ---------------------------------------------------------------- helpers UI */

function DataField({ icon, label, value }: { icon: string; label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2">
      <Icon name={icon} size={14} className="mt-0.5 shrink-0 text-[var(--text-tertiary)]" />
      <div className="min-w-0">
        <div className="text-[11px] uppercase tracking-[0.04em] text-[var(--text-tertiary)]">{label}</div>
        <div className="truncate text-[13px] text-foreground">{value ?? "—"}</div>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- Passo: enviar arquivo */

function StepEnviarArquivo({
  mode,
  file,
  parsed,
  csv,
  parseError,
  onFiles,
  onClear,
}: {
  mode: Mode | null;
  file: File | null;
  parsed: NfeParsed | null;
  csv: ParsedCsv | null;
  parseError: string | null;
  onFiles: (files: File[]) => void;
  onClear: () => void;
}) {
  return (
    <Card>
      <CardContent className="space-y-4 py-5">
        <h2 className="text-[14px] font-semibold text-foreground">Enviar arquivo</h2>

        {!file ? (
          <Dropzone
            accept=".xml,application/xml,text/xml,.csv,text/csv"
            multiple={false}
            onFiles={onFiles}
            title="Arraste o XML da nota ou uma planilha CSV"
            cta="ou selecione do computador"
            hint="NF-e/NFC-e em .xml, ou planilha de produtos em .csv (você mapeia as colunas na etapa seguinte)"
          />
        ) : (
          <div className="flex items-center justify-between rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--bg-subtle)] px-3 py-2">
            <div className="flex min-w-0 items-center gap-2">
              <Icon name={mode === "csv" ? "columns" : "fileText"} size={14} className="shrink-0 text-[var(--text-tertiary)]" />
              <span className="truncate text-[13px]">{file.name}</span>
              <Badge variant="neutral">{mode === "csv" ? "Planilha" : "XML"}</Badge>
            </div>
            <Button variant="ghost" size="xs" onClick={onClear}>
              Trocar
            </Button>
          </div>
        )}

        {parseError && (
          <div className="flex items-start gap-2 rounded-[var(--radius-md)] border border-[color-mix(in_oklab,var(--danger-600)_25%,transparent)] bg-[var(--surface-danger)] px-3 py-2">
            <Icon name="alertTriangle" size={14} className="mt-0.5 shrink-0 text-[var(--danger-700)]" />
            <p className="text-[12.5px] leading-snug text-[var(--text-secondary)]">{parseError}</p>
          </div>
        )}

        {mode === "xml" && (
          <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] p-3.5">
            <div className="mb-3 flex items-center gap-2">
              <span className="text-[13px] font-semibold text-foreground">Dados identificados pelo XML</span>
              <Badge variant={parsed ? "success" : "neutral"}>{parsed ? "Lido" : "Aguardando envio"}</Badge>
            </div>
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
              <DataField icon="building" label="Empresa" value={parsed?.emitNome ?? "—"} />
              <DataField icon="fileText" label="CNPJ" value={parsed?.emitCnpj ? masks.cnpj(parsed.emitCnpj) : "—"} />
              <DataField icon="globe" label="UF" value={parsed?.emitUf ?? "—"} />
              <DataField icon="fileText" label="Tipo da nota" value={parsed?.tipoLabel ?? "—"} />
              <DataField icon="receipt" label="Número da nota" value={parsed?.numero ?? "—"} />
              <DataField icon="package" label="Itens" value={parsed ? String(parsed.qtdItens) : "—"} />
            </div>
          </div>
        )}

        {mode === "csv" && csv && (
          <div className="flex items-start gap-2 rounded-[var(--radius-md)] border border-[color-mix(in_oklab,var(--success-600)_25%,transparent)] bg-[var(--surface-success)] px-3 py-2">
            <Icon name="checkCircle" size={15} className="mt-0.5 shrink-0 text-[var(--success-700)]" />
            <p className="text-[12.5px] leading-snug text-[var(--text-secondary)]">
              Planilha lida: <strong>{csv.headers.length}</strong> colunas · <strong>{csv.rows.length}</strong> linhas.
              No próximo passo você diz qual coluna é qual.
            </p>
          </div>
        )}

        <div className="flex items-start gap-2 text-[12px] leading-snug text-[var(--text-tertiary)]">
          <Icon name="info" size={13} className="mt-0.5 shrink-0" />
          <span>
            No XML a empresa é sugerida pelo CNPJ da nota. Na planilha, sem nota fiscal, o regime vem da
            empresa que você escolher — por isso ela é obrigatória.
          </span>
        </div>
      </CardContent>
    </Card>
  );
}

/* ---------------------------------------------------------------- Passo: mapear colunas (CSV) */

function StepMapearColunas({
  csv,
  mapping,
  setMapping,
  linhas,
  validas,
}: {
  csv: ParsedCsv;
  mapping: Record<string, string>;
  setMapping: (m: Record<string, string>) => void;
  linhas: ReturnType<typeof montarLinhasAudit>;
  validas: number;
}) {
  const colOptions: ComboboxOption<string>[] = csv.headers.map((h) => ({ value: h, label: h }));
  const setCol = (key: string, col: string | null) => setMapping({ ...mapping, [key]: col ?? "" });
  const previewRows = linhas.slice(0, 4);

  return (
    <Card>
      <CardContent className="space-y-4 py-5">
        <div className="flex items-center justify-between">
          <h2 className="text-[14px] font-semibold text-foreground">Mapear colunas</h2>
          <Badge variant={validas > 0 ? "success" : "warning"}>
            {validas} de {csv.rows.length} linha(s) com descrição
          </Badge>
        </div>
        <p className="text-[12.5px] leading-snug text-[var(--text-secondary)]">
          Diga qual coluna da sua planilha corresponde a cada campo. Só a <strong>Descrição</strong> é
          obrigatória — o resto o sistema audita se você mapear.
        </p>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {AUDIT_CANON_FIELDS.map((f) => (
            <Field
              key={f.key}
              label={f.label}
              required={f.required}
              hint={f.required ? "Obrigatório — o motor classifica por ela" : undefined}
            >
              <Combobox
                options={colOptions}
                value={mapping[f.key] || null}
                onValueChange={(v) => setCol(f.key, v)}
                placeholder="— não mapear —"
                searchPlaceholder="Coluna do arquivo…"
                emptyText="Sem colunas"
              />
            </Field>
          ))}
        </div>

        {/* Prévia das primeiras linhas já recortadas pelo de-para */}
        <div className="overflow-x-auto rounded-[var(--radius-md)] border border-[var(--border-subtle)]">
          <table className="hf-table w-full text-[12.5px]">
            <thead>
              <tr>
                <th>Descrição</th>
                <th>NCM</th>
                <th>CFOP</th>
                <th>CST</th>
                <th>Situação</th>
              </tr>
            </thead>
            <tbody>
              {previewRows.map((l) => (
                <tr key={l.linha}>
                  <td className="max-w-[220px] truncate">{l.values.xprod || "—"}</td>
                  <td className="hf-tabular">{l.values.ncm || "—"}</td>
                  <td className="hf-tabular">{l.values.cfop || "—"}</td>
                  <td className="hf-tabular">{l.values.csosn || "—"}</td>
                  <td>
                    {l.status === "ok" ? (
                      <Badge variant="success">Vai auditar</Badge>
                    ) : (
                      <Badge variant="neutral">Sem descrição</Badge>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {csv.rows.length > previewRows.length && (
          <p className="text-[11.5px] text-[var(--text-tertiary)]">
            Mostrando as primeiras {previewRows.length} de {csv.rows.length} linhas.
          </p>
        )}
      </CardContent>
    </Card>
  );
}

/* ---------------------------------------------------------------- Passo: conferir empresa */

function StepConferirEmpresa({
  mode,
  cnpjXml,
  options,
  companyId,
  setCompanyId,
  companiesLoading,
  selectedCompany,
  hasRegime,
  onCadastrar,
}: {
  mode: Mode | null;
  cnpjXml: string | null;
  options: ComboboxOption<string>[];
  companyId: string;
  setCompanyId: (v: string) => void;
  companiesLoading: boolean;
  selectedCompany: Company | null;
  hasRegime: boolean;
  onCadastrar: () => void;
}) {
  const identified = !!selectedCompany;
  return (
    <Card>
      <CardContent className="space-y-4 py-5">
        <h2 className="text-[14px] font-semibold text-foreground">Conferir empresa</h2>

        {mode === "csv" ? (
          <div className="flex items-start gap-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2">
            <Icon name="info" size={15} className="mt-0.5 shrink-0 text-[var(--text-tertiary)]" />
            <p className="text-[12.5px] leading-snug text-[var(--text-secondary)]">
              A planilha não tem nota fiscal, então <strong>o regime desta auditoria vem da empresa
              escolhida</strong>. Selecione a empresa dona destes produtos.
            </p>
          </div>
        ) : identified ? (
          <div className="flex items-start gap-2 rounded-[var(--radius-md)] border border-[color-mix(in_oklab,var(--success-600)_25%,transparent)] bg-[var(--surface-success)] px-3 py-2">
            <Icon name="checkCircle" size={15} className="mt-0.5 shrink-0 text-[var(--success-700)]" />
            <p className="text-[12.5px] leading-snug text-[var(--text-secondary)]">
              Empresa identificada pelo CNPJ do XML. Confira os dados abaixo antes de continuar.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-2 rounded-[var(--radius-md)] border border-[color-mix(in_oklab,var(--warning-600)_25%,transparent)] bg-[var(--surface-warning)] px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2">
              <Icon name="alertTriangle" size={15} className="mt-0.5 shrink-0 text-[var(--warning-600)]" />
              <p className="text-[12.5px] leading-snug text-[var(--text-secondary)]">
                Nenhuma empresa com o CNPJ{" "}
                <strong>{cnpjXml ? masks.cnpj(cnpjXml) : "do XML"}</strong>. Selecione manualmente ou cadastre.
              </p>
            </div>
            <Button size="sm" onClick={onCadastrar} className="shrink-0">
              <Icon name="plus" size={13} /> Cadastrar empresa
            </Button>
          </div>
        )}

        <Field
          label={mode === "csv" ? "Empresa da planilha" : "Empresa da nota"}
          required
          hint={mode === "csv" ? "Define o regime tributário da auditoria." : "Sugerida pelo CNPJ do XML; você pode trocar."}
        >
          <Combobox
            options={options}
            value={companyId || null}
            onValueChange={(v) => setCompanyId(v ?? "")}
            placeholder={companiesLoading ? "Carregando empresas..." : "Selecione a empresa"}
            searchPlaceholder="Nome ou CNPJ…"
            emptyText="Nenhuma empresa"
            disabled={companiesLoading}
          />
        </Field>

        {selectedCompany && (
          <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] p-3.5">
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
              <DataField icon="building" label="Empresa" value={selectedCompany.company_nome} />
              <DataField
                icon="fileText"
                label="CNPJ"
                value={selectedCompany.company_cnpj ? masks.cnpj(selectedCompany.company_cnpj) : "—"}
              />
              <DataField icon="globe" label="UF" value={selectedCompany.company_uf ?? "—"} />
              <DataField
                icon="briefcase"
                label="Regime tributário"
                value={
                  hasRegime ? (
                    <span className="capitalize">
                      {selectedCompany.company_regime_federal ?? selectedCompany.company_regime}
                    </span>
                  ) : (
                    <span className="text-[var(--warning-600)]">Não cadastrado</span>
                  )
                }
              />
            </div>
            {!hasRegime && (
              <p className="mt-3 flex items-start gap-1.5 text-[12px] leading-snug text-[var(--text-secondary)]">
                <Icon name="alertTriangle" size={13} className="mt-0.5 shrink-0 text-[var(--warning-600)]" />
                {mode === "csv"
                  ? "Sem regime cadastrado a auditoria assume Normal. Cadastre o regime em Empresas para o cálculo ficar certo."
                  : "Esta empresa está sem regime tributário. A auditoria roda, mas o ideal é cadastrar o regime em Empresas."}
              </p>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

/* ---------------------------------------------------------------- Passo: revisar */

function StepRevisar({
  tipoLabel,
  qtdItens,
  selectedCompany,
  preview,
  checking,
  insufficient,
  isSubTenant,
  onAddCredits,
}: {
  tipoLabel: string;
  qtdItens: number;
  selectedCompany: Company | null;
  preview: AuditChargePreview | null;
  checking: boolean;
  insufficient: boolean;
  isSubTenant: boolean;
  onAddCredits: () => void;
}) {
  return (
    <Card>
      <CardContent className="space-y-4 py-5">
        <h2 className="text-[14px] font-semibold text-foreground">Revisar auditoria</h2>

        <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] p-3.5">
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
            <DataField icon="building" label="Empresa" value={selectedCompany?.company_nome ?? "—"} />
            <DataField icon="fileText" label="Origem" value={tipoLabel} />
            <DataField icon="package" label="Itens a auditar" value={String(qtdItens)} />
            <DataField icon="globe" label="UF" value={selectedCompany?.company_uf ?? "—"} />
            <DataField
              icon="briefcase"
              label="Regime"
              value={selectedCompany?.company_regime_federal ?? selectedCompany?.company_regime ?? "—"}
            />
          </div>
        </div>

        {checking ? (
          <div className="flex items-center gap-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-3 text-[13px] text-[var(--text-secondary)]">
            <Spinner size={13} /> Calculando produtos novos e saldo…
          </div>
        ) : preview ? (
          <div
            className={
              insufficient
                ? "rounded-[var(--radius-md)] border border-[color-mix(in_oklab,var(--danger-600)_25%,transparent)] bg-[var(--surface-danger)] p-3.5"
                : "rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--bg-subtle)] p-3.5"
            }
          >
            <div className="flex items-center justify-between py-0.5 text-[13px]">
              <span className="text-[var(--text-secondary)]">Produtos novos a auditar</span>
              <span className="hf-tabular font-medium">{preview.new_count}</span>
            </div>
            <div className="flex items-center justify-between py-0.5 text-[13px]">
              <span className="text-[var(--text-secondary)]">Preço por produto</span>
              <span className="hf-tabular">{formatBRL(preview.unit_price)}</span>
            </div>
            <div className="mt-1 flex items-center justify-between border-t border-[var(--border-subtle)] pt-1.5">
              <span className="text-[13px] font-medium">Total a debitar</span>
              <span className="hf-tabular text-[15px] font-semibold">{formatBRL(preview.total)}</span>
            </div>
            <div className="mt-1.5 text-[11.5px] text-[var(--text-tertiary)]">
              Saldo atual: {formatBRL(preview.balance)}. Produtos já auditados antes desta empresa não são
              cobrados de novo.
            </div>

            {insufficient && (
              <div className="mt-3 flex flex-col gap-2 border-t border-[color-mix(in_oklab,var(--danger-600)_20%,transparent)] pt-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-[12.5px] leading-snug text-[var(--danger-700)]">
                  {insufficientMessage(preview, isSubTenant)}
                </p>
                {preview.reason === "insufficient_tenant" && (
                  <Button size="sm" onClick={onAddCredits} className="shrink-0">
                    <Icon name="creditCard" size={12} /> Adicionar créditos
                  </Button>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-3 text-[12.5px] text-[var(--text-secondary)]">
            Não foi possível estimar o custo agora. Você ainda pode enviar — o valor será calculado e cobrado
            no envio (e bloqueado se o saldo for insuficiente).
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function insufficientMessage(p: AuditChargePreview, isSubTenant: boolean): string {
  if (p.reason === "insufficient_parent")
    return "O escritório responsável (tenant pai) está sem créditos. Peça para adicionar créditos.";
  if (p.reason === "insufficient_child")
    return "Seu saldo de auditoria acabou. Fale com o escritório responsável para liberar mais créditos.";
  const needed = formatBRL(p.total ?? 0);
  const balance = formatBRL(p.balance ?? 0);
  return `${isSubTenant ? "O saldo" : "Seu saldo"} é insuficiente. Necessário: ${needed} · Saldo: ${balance}.`;
}

/* ------------------------------------------------------------ Coluna lateral */

function ChecklistRow({
  state,
  title,
  subtitle,
}: {
  state: "ok" | "warn" | "pending";
  title: string;
  subtitle: string;
}) {
  const icon = state === "ok" ? "checkCircle" : state === "warn" ? "alertCircle" : "clock";
  const color =
    state === "ok"
      ? "text-[var(--success-600)]"
      : state === "warn"
      ? "text-[var(--warning-600)]"
      : "text-[var(--text-tertiary)]";
  return (
    <div className="flex items-start gap-2.5 py-1.5">
      <Icon name={icon} size={16} className={`mt-0.5 shrink-0 ${color}`} />
      <div>
        <div className="text-[12.5px] font-medium text-foreground">{title}</div>
        <div className="text-[11.5px] text-[var(--text-tertiary)]">{subtitle}</div>
      </div>
    </div>
  );
}

function ChecklistCard({
  mode,
  fileOk,
  mapOk,
  companyOk,
  regimeOk,
  creditsOk,
  creditsPending,
}: {
  mode: Mode | null;
  fileOk: boolean;
  mapOk: boolean;
  companyOk: boolean;
  regimeOk: boolean;
  creditsOk: boolean;
  creditsPending: boolean;
}) {
  return (
    <Card>
      <CardContent className="py-4">
        <h3 className="mb-2 text-[13px] font-semibold text-foreground">Antes de auditar</h3>
        <ChecklistRow
          state={fileOk ? "ok" : "pending"}
          title="Arquivo lido"
          subtitle={fileOk ? (mode === "csv" ? "Planilha carregada" : "Nota lida") : "Aguardando envio"}
        />
        {mode === "csv" && (
          <ChecklistRow
            state={fileOk ? (mapOk ? "ok" : "warn") : "pending"}
            title="Colunas mapeadas"
            subtitle={!fileOk ? "Aguardando planilha" : mapOk ? "Descrição mapeada" : "Falta a Descrição"}
          />
        )}
        <ChecklistRow
          state={companyOk ? "ok" : "pending"}
          title="Empresa selecionada"
          subtitle={companyOk ? "Empresa definida" : "Aguardando"}
        />
        <ChecklistRow
          state={companyOk ? (regimeOk ? "ok" : "warn") : "pending"}
          title="Regime tributário"
          subtitle={!companyOk ? "Aguardando empresa" : regimeOk ? "Regime definido" : "Sem regime"}
        />
        <ChecklistRow
          state={creditsPending ? "pending" : creditsOk ? "ok" : "warn"}
          title="Créditos disponíveis"
          subtitle={creditsPending ? "Verifique seu saldo" : creditsOk ? "Saldo suficiente" : "Saldo insuficiente"}
        />
      </CardContent>
    </Card>
  );
}

function HowItWorksCard({ mode }: { mode: Mode | null }) {
  const items =
    mode === "csv"
      ? [
          { title: "Ler a planilha", desc: "O sistema lê as colunas do seu CSV." },
          { title: "Mapear colunas", desc: "Você diz qual coluna é a Descrição, o NCM, o CFOP…" },
          { title: "Comparar regras", desc: "As regras são validadas conforme o regime da empresa." },
          { title: "Gerar relatório", desc: "Você recebe as divergências e oportunidades." },
        ]
      : [
          { title: "Ler XML", desc: "O sistema lê e identifica os dados da nota fiscal." },
          { title: "Comparar regras tributárias", desc: "As regras são validadas conforme o regime da empresa." },
          { title: "Gerar relatório", desc: "Você recebe o relatório com divergências e oportunidades." },
        ];
  return (
    <Card>
      <CardContent className="py-4">
        <h3 className="mb-2 text-[13px] font-semibold text-foreground">Como funciona</h3>
        <ol className="flex flex-col gap-3">
          {items.map((it, i) => (
            <li key={it.title} className="flex items-start gap-2.5">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--surface-primary)] text-[10px] font-semibold text-[var(--on-primary)] hf-tabular">
                {i + 1}
              </span>
              <div>
                <div className="text-[12.5px] font-medium text-foreground">{it.title}</div>
                <div className="text-[11.5px] leading-snug text-[var(--text-tertiary)]">{it.desc}</div>
              </div>
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  );
}
