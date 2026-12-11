"use client";

import * as React from "react";
import { useParams } from "next/navigation";
import { api } from "@/lib/api";
import { useBreadcrumbLabel, useTabDetails } from "@/lib/breadcrumb-store";
import { useTenant } from "@/contexts/TenantContext";
import { toast } from "sonner";
import { ProgressView } from "@/components/fiscal-audit/ProgressView";
import {
  ReviewView,
  type ReviewViewData,
} from "@/components/fiscal-audit/ReviewView";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { downloadCsv } from "@/lib/csv";
import {
  csvDaAuditoria,
  nomeArquivoExportAuditoria,
} from "@/lib/audit-export";

export default function AuditDetailPage() {
  const params = useParams();
  const auditId = params?.id as string;
  const { selectedTenant } = useTenant();
  const tenantId = selectedTenant?.tenant_id;

  const [data, setData] = React.useState<ReviewViewData | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [refreshKey, setRefreshKey] = React.useState(0);

  React.useEffect(() => {
    if (!tenantId) return;
    let cancelled = false;
    setLoading(true);
    api
      .get<ReviewViewData>(
        `/fiscal-audit/get?audit_id=${auditId}&tenant_id=${tenantId}`
      )
      .then((d) => {
        if (!cancelled) setData(d);
      })
      .catch(() => {
        if (!cancelled) setData(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [auditId, tenantId, refreshKey]);

  // Breadcrumb (U7.6): mostra "NF <número>" no lugar do UUID da URL.
  useBreadcrumbLabel(
    auditId,
    data?.audit?.audit_numero_nf ? `NF ${data.audit.audit_numero_nf}` : null
  );

  // U7.5 — o tooltip da aba. A EMPRESA vem primeiro de propósito: com várias auditorias abertas,
  // "NF 999001" não diz de quem é. Nada de requisição nova: é o dado que esta página já carregou.
  useTabDetails(auditId, [
    { rotulo: "Empresa", valor: data?.audit?.company_nome ?? "" },
    { rotulo: "Emitente", valor: data?.audit?.audit_emit_nome ?? "" },
    { rotulo: "Emissão", valor: data?.audit?.audit_data_emissao
        ? new Date(data.audit.audit_data_emissao).toLocaleDateString("pt-BR") : "" },
    { rotulo: "Itens", valor: data?.audit?.audit_qtd_itens != null
        ? String(data.audit.audit_qtd_itens) : "" },
    { rotulo: "Status", valor: data?.audit?.audit_status ?? "" },
  ]);

  if (loading) return <div className="text-sm">Carregando auditoria...</div>;
  if (!data?.audit)
    return (
      <div className="text-sm text-muted-foreground">
        Auditoria não encontrada
      </div>
    );

  const status = data.audit.audit_status;

  // Avaliação automática ainda rodando → tela de progresso.
  if (status === "processing" || status === "pending") {
    return (
      <ProgressView
        auditId={auditId}
        onFinished={() => setRefreshKey((k) => k + 1)}
      />
    );
  }

  // RV-12: exportar o relatório em CSV. O botão mora AQUI (a página), não no ReviewView —
  // a tela de revisão é travada pela v5. Toda a formatação vive em lib/audit-export (puro).
  const exportar = () => {
    if (!data.items?.length) {
      toast.info("Esta auditoria não tem itens para exportar.");
      return;
    }
    downloadCsv(nomeArquivoExportAuditoria(data), csvDaAuditoria(data));
    toast.success("Relatório exportado.");
  };

  // Avaliada (e talvez revisada) → tela de revisão com tabs.
  return (
    <div className="flex flex-col gap-3">
      <div className="flex justify-end">
        <Button variant="outline" size="sm" onClick={exportar}>
          <Icon name="download" size={12} /> Exportar relatório
        </Button>
      </div>
      <ReviewView
        data={data}
        onUpdate={setData}
        onRefresh={() => setRefreshKey((k) => k + 1)}
        tenantId={tenantId}
      />
    </div>
  );
}
