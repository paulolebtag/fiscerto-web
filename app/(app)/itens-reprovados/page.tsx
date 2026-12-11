"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/ui/page-header";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { Input } from "@/components/ui/input";
import { Icon } from "@/components/ui/icon";
import { EmptyState } from "@/components/ui/empty-state";

interface RejectedItem {
  corr_id: string;
  corr_created_at: string;
  corr_comment: string;
  corr_corrected_xprod: string | null;
  corr_corrected_cean: string | null;
  corr_corrected_ncm: string | null;
  corr_corrected_cest: string | null;
  corr_corrected_cfop: string | null;
  corr_corrected_pis: string | null;
  corr_corrected_cofins: string | null;
  corr_original_xprod: string | null;
  corr_tenant_id: number;
  tenants_name: string;
  tenants_slug: string;
  audit_id: string;
  audit_numero_nf: string | null;
  audit_emit_nome: string | null;
  item_nitem: number;
  item_id: string;
  user_name: string;
  user_email: string;
}

function fmtDate(iso: string | null): string {
  if (!iso) return "—";
  try {
    const d = new Date(iso);
    return d.toLocaleDateString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

export default function ItensReprovadosPage() {
  const router = useRouter();
  const { user } = useAuth();
  const isMasterAdmin = !!user?.user_is_master_admin;

  const [items, setItems] = useState<RejectedItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (!isMasterAdmin) {
      router.push("/dashboard");
      return;
    }
    api
      .get<{ items: RejectedItem[] }>("/admin/rejected-items")
      .then((r) => setItems(r.items ?? []))
      .catch(() => toast.error("Erro ao carregar itens reprovados"))
      .finally(() => setLoading(false));
  }, [isMasterAdmin, router]);

  if (!isMasterAdmin) return null;

  const filtered = items.filter((it) => {
    if (!search) return true;
    const q = search.toLowerCase();
    return (
      (it.tenants_name ?? "").toLowerCase().includes(q) ||
      (it.audit_numero_nf ?? "").toLowerCase().includes(q) ||
      (it.corr_corrected_xprod ?? "").toLowerCase().includes(q) ||
      (it.corr_corrected_cean ?? "").toLowerCase().includes(q) ||
      (it.user_name ?? "").toLowerCase().includes(q) ||
      (it.corr_comment ?? "").toLowerCase().includes(q)
    );
  });

  const columns: DataTableColumn<RejectedItem>[] = [
    {
      key: "tenant",
      header: "Cliente",
      sortValue: (r) => r.tenants_name ?? "",
      cell: (r) => (
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--surface-primary)] text-[var(--on-primary)]">
            <Icon name="building" size={13} />
          </span>
          <span className="font-medium text-foreground">{r.tenants_name}</span>
        </div>
      ),
    },
    {
      key: "audit",
      header: "NF",
      width: 130,
      cell: (r) => (
        <Link
          href={`/audits/${r.audit_id}`}
          className="text-[var(--text-link)] hover:underline"
        >
          NF {r.audit_numero_nf ?? "—"} · item {r.item_nitem}
        </Link>
      ),
    },
    {
      key: "name",
      header: "Nome (corrigido)",
      sortValue: (r) => r.corr_corrected_xprod ?? "",
      cell: (r) => (
        <div className="max-w-xs">
          <div className="truncate font-medium text-foreground">
            {r.corr_corrected_xprod || "—"}
          </div>
          {r.corr_original_xprod &&
            r.corr_original_xprod !== r.corr_corrected_xprod && (
              <div className="truncate text-[10.5px] text-[var(--text-tertiary)]">
                Original: {r.corr_original_xprod}
              </div>
            )}
        </div>
      ),
    },
    {
      key: "gtin",
      header: "GTIN",
      width: 130,
      cell: (r) => (
        <span className="hf-mono text-[11.5px] text-[var(--text-secondary)]">
          {r.corr_corrected_cean || "—"}
        </span>
      ),
    },
    {
      key: "ncm",
      header: "NCM",
      width: 90,
      cell: (r) => (
        <span className="hf-mono text-[11.5px] text-[var(--text-secondary)]">
          {r.corr_corrected_ncm || "—"}
        </span>
      ),
    },
    {
      key: "comment",
      header: "Comentário",
      cell: (r) => (
        <span
          className="line-clamp-2 max-w-md text-[12px] text-[var(--text-secondary)]"
          title={r.corr_comment}
        >
          {r.corr_comment}
        </span>
      ),
    },
    {
      key: "user",
      header: "Usuário",
      width: 160,
      sortValue: (r) => r.user_name ?? "",
      cell: (r) => (
        <div className="flex min-w-0 flex-col">
          <span className="truncate font-medium text-foreground">
            {r.user_name}
          </span>
          <span className="truncate text-[10.5px] text-[var(--text-tertiary)]">
            {r.user_email}
          </span>
        </div>
      ),
    },
    {
      key: "date",
      header: "Data",
      width: 140,
      sortValue: (r) => new Date(r.corr_created_at),
      cell: (r) => (
        <span className="text-[11.5px] text-[var(--text-tertiary)]">
          {fmtDate(r.corr_created_at)}
        </span>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Itens reprovados"
        description="Itens auditados que foram reprovados manualmente por usuários, com as correções aplicadas. Visível apenas para administradores master."
      />

      <DataTable
        data={filtered}
        columns={columns}
        rowKey={(r) => r.corr_id}
        loading={loading}
        pageSize={50}
        toolbarLeft={
          <Input
            placeholder="Pesquisar por cliente, NF, GTIN, usuário..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-7 max-w-80 text-[12px]"
          />
        }
        empty={
          <EmptyState
            icon={<Icon name="alertTriangle" size={20} />}
            title="Nenhum item reprovado ainda"
            description="Quando os usuários reprovarem itens em auditorias com correção de campos, eles aparecerão aqui."
          />
        }
      />
    </>
  );
}
