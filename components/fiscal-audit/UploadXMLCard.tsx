"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dropzone } from "@/components/ui/dropzone";
import { Icon } from "@/components/ui/icon";
import { Field } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Combobox, type ComboboxOption } from "@/components/ui/combobox";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { api, ApiError } from "@/lib/api";
import { formatBRL } from "@/lib/masks";
import { useTenant } from "@/contexts/TenantContext";
import type { Company, AuditChargePreview, AuditUploadResult } from "@/lib/types";
import { creditsBus } from "@/lib/credits-bus";

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      const base64 = result.split(",")[1] || result;
      resolve(base64);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export function UploadXMLCard() {
  const router = useRouter();
  const { selectedTenant, isSubTenant } = useTenant();
  const [file, setFile] = React.useState<File | null>(null);
  const [companies, setCompanies] = React.useState<Company[]>([]);
  const [companiesLoading, setCompaniesLoading] = React.useState(false);
  const [companyId, setCompanyId] = React.useState<string>("");
  const [checking, setChecking] = React.useState(false);
  const [uploading, setUploading] = React.useState(false);

  // Confirmação de custo + bloqueio
  const [preview, setPreview] = React.useState<AuditChargePreview | null>(null);
  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const [block, setBlock] = React.useState<AuditChargePreview | null>(null);
  const base64Ref = React.useRef<string | null>(null);

  React.useEffect(() => {
    if (!selectedTenant) return;
    setCompaniesLoading(true);
    setCompanyId("");
    api
      .get<{ companies: Company[] }>(`/companies-list?tenant_id=${selectedTenant.tenant_id}`)
      .then((r) => setCompanies(r.companies ?? []))
      .catch(() => toast.error("Erro ao carregar empresas"))
      .finally(() => setCompaniesLoading(false));
  }, [selectedTenant]);

  const selectedCompany = companies.find((c) => c.company_id === companyId) ?? null;
  const noCompanies = !companiesLoading && companies.length === 0;

  const options: ComboboxOption<string>[] = companies.map((c) => ({
    value: c.company_id,
    label: c.company_nome + (!c.company_activity_id ? " — sem atividade" : ""),
    searchText: `${c.company_nome} ${c.company_cnpj ?? ""}`,
  }));

  const handleFiles = (files: File[]) => {
    const f = files[0];
    if (!f) return;
    if (!f.name.toLowerCase().endsWith(".xml")) {
      toast.error("Arquivo precisa ser .xml");
      return;
    }
    setFile(f);
  };

  // 1) Estima o custo (produtos novos × preço) e checa saldo ANTES de enviar.
  const handleSubmit = async () => {
    if (!selectedTenant) return toast.error("Selecione um tenant antes de enviar a nota");
    if (!file) return toast.error("Selecione o XML da nota");
    if (!companyId) return toast.error("Selecione a empresa da nota");

    setChecking(true);
    let p: AuditChargePreview | null = null;
    try {
      const xml_base64 = await fileToBase64(file);
      base64Ref.current = xml_base64;
      p = await api.post<AuditChargePreview>("/fiscal-audit/upload-precheck", {
        tenant_id: selectedTenant.tenant_id,
        company_id: companyId,
        xml_base64,
      });
    } catch {
      // Precheck indisponível/erro → segue para o envio direto (o backend cobra/bloqueia).
      p = null;
    } finally {
      setChecking(false);
    }

    if (!p || typeof p.new_count !== "number") {
      await doUpload();
      return;
    }
    setPreview(p);
    if (p.reason !== "ok") {
      setBlock(p); // abre modal de bloqueio
    } else if ((p.new_count ?? 0) === 0) {
      await doUpload(); // nenhum produto novo → sem custo, envia direto
    } else {
      setConfirmOpen(true); // mostra o custo p/ confirmar
    }
  };

  // 2) Envio real (cobra atomicamente no backend).
  const doUpload = async () => {
    if (!selectedTenant || !file || !companyId) return;
    setConfirmOpen(false);
    setUploading(true);
    try {
      const xml_base64 = base64Ref.current ?? (await fileToBase64(file));
      const res = await api.post<AuditUploadResult>("/fiscal-audit/upload", {
        tenant_id: selectedTenant.tenant_id,
        company_id: companyId,
        xml_filename: file.name,
        xml_base64,
      });

      // Bloqueio detectado no envio (corrida de saldo) → não criou a nota.
      if (res.ok === false) {
        setBlock({
          new_count: 0,
          unit_price: 0,
          total: res.needed ?? 0,
          payer_kind: isSubTenant ? "child_relationship" : "tenant",
          balance: res.balance ?? 0,
          reason: res.reason ?? "insufficient_tenant",
          sufficient: false,
        });
        return;
      }

      const charged = res.charged_count ?? 0;
      toast.success(
        charged > 0
          ? `Nota recebida: ${res.qtd_itens} itens · ${charged} produto(s) novo(s) cobrado(s) (${formatBRL(res.total ?? 0)})`
          : `Nota recebida: ${res.qtd_itens} itens (sem produtos novos a cobrar)`,
      );
      creditsBus.emit(); // saldo mudou (cobrança da auditoria) → atualiza o badge sem reload
      if (res.audit_id) router.push(`/audits/${res.audit_id}`);
    } catch (e) {
      // B5.3 — 402 é bloqueio por saldo, não falha: o backend diz quanto falta e a tela mostra
      // o mesmo modal do `ok:false`. Sem isto, o usuário via só um toast dizendo "erro".
      if (e instanceof ApiError && e.semSaldo) {
        const d = (e.data ?? {}) as Partial<AuditUploadResult>;
        setBlock({
          new_count: 0,
          unit_price: 0,
          total: d.needed ?? 0,
          payer_kind: isSubTenant ? "child_relationship" : "tenant",
          balance: d.balance ?? 0,
          reason: d.reason ?? "insufficient_tenant",
          sufficient: false,
        });
        return;
      }
      toast.error(e instanceof Error ? e.message : "Falha ao enviar XML");
    } finally {
      setUploading(false);
    }
  };

  const companyHint = noCompanies
    ? "Nenhuma empresa cadastrada. Cadastre uma em Empresas para auditar notas."
    : selectedCompany && !selectedCompany.company_activity_id
    ? "Esta empresa não tem atividade fiscal cadastrada — defina em Empresas para validar os tributos."
    : "Você é cobrado uma vez por produto novo desta empresa. Produtos já auditados antes não são cobrados de novo.";

  const busy = checking || uploading;

  return (
    <>
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium">Enviar nota para auditoria</CardTitle>
          <Icon name="fileText" size={16} className="text-muted-foreground" />
        </CardHeader>
        <CardContent className="space-y-3">
          {!file ? (
            <Dropzone
              accept=".xml,application/xml,text/xml"
              multiple={false}
              onFiles={handleFiles}
              title="Arraste o XML da nota fiscal aqui"
              cta="selecione do computador"
              hint="Aceita NFe (modelo 55) ou NFC-e (modelo 65) em formato .xml"
            />
          ) : (
            <div className="flex items-center justify-between rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--bg-subtle)] px-3 py-2">
              <div className="flex min-w-0 items-center gap-2">
                <Icon name="fileText" size={14} className="shrink-0 text-muted-foreground" />
                <span className="truncate text-sm">{file.name}</span>
              </div>
              <Button variant="ghost" size="xs" onClick={() => setFile(null)} disabled={busy}>
                Trocar
              </Button>
            </div>
          )}

          <Field label="Empresa" required hint={companyHint}>
            <Combobox
              options={options}
              value={companyId || null}
              onValueChange={(v) => setCompanyId(v ?? "")}
              placeholder={companiesLoading ? "Carregando empresas..." : "Selecione a empresa da nota"}
              searchPlaceholder="Nome ou CNPJ…"
              emptyText="Nenhuma empresa"
              disabled={companiesLoading || busy || noCompanies}
            />
          </Field>

          <div className="flex justify-end">
            <Button onClick={handleSubmit} disabled={!file || !companyId || busy}>
              {busy && <Spinner size={12} />} Enviar para auditoria
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Confirmação de custo */}
      <Dialog open={confirmOpen} onOpenChange={(o) => !uploading && setConfirmOpen(o)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Confirmar auditoria</DialogTitle>
            <DialogDescription>
              {selectedCompany?.company_nome ?? "Esta empresa"} tem{" "}
              <strong>{preview?.new_count}</strong> produto(s) ainda não auditado(s).
            </DialogDescription>
          </DialogHeader>
          <div className="rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--bg-subtle)] p-3 text-[13px]">
            <div className="flex items-center justify-between py-0.5">
              <span className="text-[var(--text-secondary)]">Produtos novos</span>
              <span className="hf-tabular font-medium">{preview?.new_count}</span>
            </div>
            <div className="flex items-center justify-between py-0.5">
              <span className="text-[var(--text-secondary)]">Preço por produto</span>
              <span className="hf-tabular">{formatBRL(preview?.unit_price ?? 0)}</span>
            </div>
            <div className="mt-1 flex items-center justify-between border-t border-[var(--border-subtle)] pt-1.5">
              <span className="font-medium">Total a debitar</span>
              <span className="hf-tabular text-[15px] font-semibold">{formatBRL(preview?.total ?? 0)}</span>
            </div>
            <div className="mt-1.5 text-[11.5px] text-[var(--text-tertiary)]">
              Saldo atual: {formatBRL(preview?.balance ?? 0)}. Produtos já auditados antes desta empresa não são cobrados de novo.
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmOpen(false)} disabled={uploading}>
              Cancelar
            </Button>
            <Button onClick={doUpload} disabled={uploading}>
              {uploading && <Spinner size={12} />} Confirmar e enviar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Bloqueio por falta de saldo */}
      <Dialog open={!!block} onOpenChange={(o) => !o && setBlock(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-[var(--danger-700)]">
              <Icon name="alertTriangle" size={16} /> Não foi possível auditar
            </DialogTitle>
          </DialogHeader>
          <BlockMessage block={block} isSubTenant={isSubTenant} />
          <DialogFooter>
            {block?.reason === "insufficient_tenant" ? (
              <>
                <Button variant="outline" onClick={() => setBlock(null)}>
                  Fechar
                </Button>
                <Button onClick={() => router.push("/credits")}>
                  <Icon name="creditCard" size={12} /> Adicionar créditos
                </Button>
              </>
            ) : (
              <Button onClick={() => setBlock(null)}>Entendi</Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function BlockMessage({
  block,
  isSubTenant,
}: {
  block: AuditChargePreview | null;
  isSubTenant: boolean;
}) {
  if (!block) return null;
  const needed = formatBRL(block.total ?? 0);
  const balance = formatBRL(block.balance ?? 0);

  let msg: React.ReactNode;
  if (block.reason === "insufficient_parent") {
    msg = (
      <>
        O escritório responsável (tenant pai) está <strong>sem créditos</strong> no momento, então
        esta auditoria não pôde ser concluída. Entre em contato com o responsável para que ele
        adicione créditos.
      </>
    );
  } else if (block.reason === "insufficient_child") {
    msg = (
      <>
        Seu saldo de auditoria acabou. Fale com o escritório responsável para liberar mais créditos
        antes de auditar novos produtos.
      </>
    );
  } else {
    msg = (
      <>
        {isSubTenant ? "O saldo" : "Seu saldo"} é insuficiente para auditar os produtos novos desta
        nota. Necessário: <strong>{needed}</strong> · Saldo: <strong>{balance}</strong>.
      </>
    );
  }

  return <p className="text-[13px] leading-relaxed text-[var(--text-secondary)]">{msg}</p>;
}
