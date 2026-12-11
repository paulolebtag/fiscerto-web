"use client";

// PESQPROD — Pesquisar Produto. Página NORMAL do (app): herda sidebar + topbar + guard de auth do
// layout (como Nova auditoria). Sem tela cheia / sem chrome próprio.
import * as React from "react";
import { toast } from "sonner";
import { useTenant } from "@/contexts/TenantContext";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Icon } from "@/components/ui/icon";
import { Spinner } from "@/components/ui/spinner";
import { Combobox } from "@/components/ui/combobox";
import { EmptyState } from "@/components/ui/empty-state";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { AddCreditsModal } from "@/components/credits/AddCreditsModal";
import { ProdutoResultView } from "@/components/produtos/ProdutoResultView";
import { creditsBus } from "@/lib/credits-bus";
import { ApiError } from "@/lib/api";
import { api } from "@/lib/api";
import type { Company } from "@/lib/types";
import {
  suggestProdutos,
  precheckConsulta,
  consultarProduto,
  getFichaConsulta,
  type ProdutoSugestao,
  type AuditChargePreview,
  type ReviewItem,
} from "@/lib/produtos";

const BRL = (v: number) => `R$ ${Number(v || 0).toFixed(2).replace(".", ",")}`;

interface Pendente {
  xprod: string;
  gtin: string | null;
  catalogo: { gtin?: string | null; brand?: string | null; category?: string | null } | null;
}

export default function PesquisarProdutoPage() {
  const { selectedTenant, tenantResolved } = useTenant();
  const tenantId = selectedTenant?.tenant_id ?? null;

  const [companies, setCompanies] = React.useState<Company[]>([]);
  const [companyId, setCompanyId] = React.useState<string | null>(null);

  const [q, setQ] = React.useState("");
  const [sugestoes, setSugestoes] = React.useState<ProdutoSugestao[]>([]);
  const [buscando, setBuscando] = React.useState(false);
  const [activeIndex, setActiveIndex] = React.useState(-1);

  const [pendente, setPendente] = React.useState<Pendente | null>(null);
  const [preview, setPreview] = React.useState<AuditChargePreview | null>(null);
  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const [consultando, setConsultando] = React.useState(false);
  const [ficha, setFicha] = React.useState<{ item: ReviewItem; catalogo: Pendente["catalogo"] } | null>(null);
  const [addCreditsOpen, setAddCreditsOpen] = React.useState(false);

  // --- carrega empresas do tenant p/ o seletor ---
  React.useEffect(() => {
    if (!tenantId) return;
    api
      .get<{ companies: Company[] }>(`/companies-list?tenant_id=${tenantId}`)
      .then((r) => setCompanies(r.companies ?? []))
      .catch(() => setCompanies([]));
  }, [tenantId]);

  // --- busca ao vivo (debounce 250ms, mín. 2 chars) — padrão do CommandPalette ---
  React.useEffect(() => {
    const termo = q.trim();
    if (ficha || !tenantId || termo.length < 2) {
      setSugestoes([]);
      return;
    }
    let vivo = true;
    const t = setTimeout(() => {
      setBuscando(true);
      suggestProdutos(tenantId, termo)
        .then((r) => {
          if (vivo) {
            setSugestoes(r.produtos ?? []);
            setActiveIndex(-1);
          }
        })
        .catch(() => {
          if (vivo) setSugestoes([]);
        })
        .finally(() => {
          if (vivo) setBuscando(false);
        });
    }, 250);
    return () => {
      vivo = false;
      clearTimeout(t);
    };
  }, [q, tenantId, ficha]);

  const iniciarConsulta = React.useCallback(
    async (xprod: string, gtin: string | null, catalogo: Pendente["catalogo"]) => {
      const texto = xprod.trim();
      if (!texto) return;
      if (!tenantId) return;
      if (!companyId) {
        toast.error("Selecione uma empresa antes de consultar.");
        return;
      }
      const p: Pendente = { xprod: texto, gtin, catalogo };
      setPendente(p);
      setConsultando(true);
      try {
        const pv = await precheckConsulta(tenantId, companyId, texto);
        if (pv.error) {
          toast.error("Empresa inválida para esta consulta.");
          setConsultando(false);
          return;
        }
        // Produto já consultado por esta empresa → grátis, vai direto.
        if ((pv.new_count ?? 0) === 0) {
          setConsultando(false);
          await executarConsulta(p);
          return;
        }
        setPreview(pv);
        setConsultando(false);
        setConfirmOpen(true);
      } catch (e) {
        setConsultando(false);
        toast.error(e instanceof Error ? e.message : "Erro ao verificar o custo da consulta.");
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tenantId, companyId],
  );

  async function executarConsulta(p: Pendente) {
    if (!tenantId || !companyId) return;
    setConsultando(true);
    try {
      const res = await consultarProduto(tenantId, companyId, p.xprod, p.gtin);
      if (!res.ok) {
        toast.error("Saldo insuficiente para esta consulta.");
        setAddCreditsOpen(true);
        return;
      }
      creditsBus.emit();
      if (!res.audit_id) {
        toast.error("A consulta não retornou identificador. Tente novamente.");
        return;
      }
      const { item } = await getFichaConsulta(tenantId, res.audit_id);
      if (!item) {
        toast.error("Não foi possível carregar a ficha do produto.");
        return;
      }
      setFicha({ item, catalogo: p.catalogo });
    } catch (e) {
      if (e instanceof ApiError && e.semSaldo) {
        setAddCreditsOpen(true);
      } else {
        toast.error(e instanceof Error ? e.message : "Erro ao consultar o produto.");
      }
    } finally {
      setConsultando(false);
    }
  }

  function confirmarCusto() {
    setConfirmOpen(false);
    if (preview && !preview.sufficient) {
      setAddCreditsOpen(true);
      return;
    }
    if (pendente) executarConsulta(pendente);
  }

  function novaConsulta() {
    setFicha(null);
    setQ("");
    setSugestoes([]);
    setActiveIndex(-1);
    setTimeout(() => document.getElementById("pesqprod-input")?.focus(), 0);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((i) => Math.min(i + 1, sugestoes.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((i) => Math.max(i - 1, -1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const s = activeIndex >= 0 ? sugestoes[activeIndex] : null;
      if (s) {
        iniciarConsulta(s.description, s.gtin, { gtin: s.gtin, brand: s.brand, category: s.category });
      } else if (q.trim().length >= 2) {
        iniciarConsulta(q.trim(), null, null);
      }
    }
  }

  const companyOptions = companies.map((c) => ({
    value: c.company_id,
    label: c.company_nome,
    hint: c.company_uf ?? undefined,
    searchText: `${c.company_nome} ${c.company_uf ?? ""}`,
  }));

  return (
    <>
      <PageHeader
        eyebrow="Auditoria tributária"
        title="Pesquisar produto"
        description="Consulte o NCM, CEST e a tributação esperada de qualquer produto — sem precisar de nota. A consulta usa a empresa escolhida (UF/regime) e cobra R$0,30 por produto novo para ela."
      />

      {ficha ? (
        <ProdutoResultView item={ficha.item} catalogo={ficha.catalogo} onNovaConsulta={novaConsulta} />
      ) : !tenantResolved ? (
        <div className="flex justify-center py-16">
          <Spinner size={20} />
        </div>
      ) : (
        <div className="mx-auto max-w-2xl">
          {/* Seletor de empresa (D1: consulta é por empresa) */}
          <div className="mx-auto mb-3 max-w-md">
            <Combobox
              value={companyId}
              onValueChange={setCompanyId}
              options={companyOptions}
              placeholder="Escolha a empresa…"
              searchPlaceholder="Buscar empresa…"
              emptyText="Nenhuma empresa cadastrada"
              size="md"
              iconLeft={<Icon name="building" size={14} />}
            />
          </div>

          {/* Campo de busca grande */}
          <div className="relative">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-tertiary)]">
              <Icon name="search" size={18} />
            </span>
            <Input
              id="pesqprod-input"
              autoFocus
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={onKeyDown}
              placeholder="Digite o nome ou o código de barras (GTIN) do produto…"
              className="h-12 pl-10 text-base"
            />
            {(buscando || consultando) && (
              <span className="absolute right-3 top-1/2 -translate-y-1/2">
                <Spinner size={16} />
              </span>
            )}
          </div>

          {/* Sugestões */}
          <div className="mt-2">
            {sugestoes.length > 0 && (
              <ul className="overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                {sugestoes.map((s, i) => (
                  <li key={s.product_id}>
                    <button
                      type="button"
                      onMouseEnter={() => setActiveIndex(i)}
                      onClick={() =>
                        iniciarConsulta(s.description, s.gtin, {
                          gtin: s.gtin,
                          brand: s.brand,
                          category: s.category,
                        })
                      }
                      className={
                        "flex w-full items-center gap-3 px-3 py-2 text-left transition-colors " +
                        (i === activeIndex ? "bg-[var(--bg-subtle)]" : "hover:bg-[var(--bg-subtle)]")
                      }
                    >
                      <Thumb gtin={s.gtin} alt={s.description} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] text-[var(--text-primary)]">
                          {s.description}
                        </span>
                        <span className="block truncate text-[11px] text-[var(--text-tertiary)]">
                          {[s.brand, s.ncm ? `NCM ${s.ncm}` : null, s.gtin ? `GTIN ${s.gtin}` : null]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}

            {!buscando && q.trim().length >= 2 && sugestoes.length === 0 && (
              <EmptyState
                icon={<Icon name="search" size={20} />}
                title="Nenhum produto no catálogo"
                description="Pressione Enter para consultar este texto mesmo assim."
              />
            )}
          </div>
        </div>
      )}

      {/* Diálogo de custo */}
      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Confirmar consulta</DialogTitle>
            <DialogDescription>Este produto ainda não foi consultado por esta empresa.</DialogDescription>
          </DialogHeader>
          {preview && (
            <div className="space-y-1 text-sm text-[var(--text-secondary)]">
              <div className="flex justify-between">
                <span>Custo desta consulta</span>
                <span className="hf-tabular font-medium text-[var(--text-primary)]">{BRL(preview.total)}</span>
              </div>
              <div className="flex justify-between">
                <span>Saldo disponível</span>
                <span className="hf-tabular font-medium text-[var(--text-primary)]">{BRL(preview.balance)}</span>
              </div>
              {!preview.sufficient && (
                <p className="pt-2 text-[var(--danger-700)]">
                  Saldo insuficiente. Adicione créditos para continuar.
                </p>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={confirmarCusto} disabled={consultando}>
              {consultando && <Spinner size={12} />}{" "}
              {preview && !preview.sufficient ? "Adicionar créditos" : "Consultar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {addCreditsOpen && (
        <AddCreditsModal
          tenantId={tenantId}
          onClose={() => setAddCreditsOpen(false)}
          onSuccess={() => {
            creditsBus.emit();
            setAddCreditsOpen(false);
          }}
        />
      )}
    </>
  );
}

/** Miniatura 40x40 na lista de sugestões. */
function Thumb({ gtin, alt }: { gtin: string | null; alt: string }) {
  const digits = (gtin || "").replace(/\D/g, "");
  const temGtin = digits.length >= 8 && digits.length <= 14;
  const [erro, setErro] = React.useState(false);
  if (!temGtin || erro) {
    return (
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-tertiary)]">
        <Icon name="package" size={16} />
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`/api/product-image/${digits}`}
      alt={alt}
      onError={() => setErro(true)}
      className="h-10 w-10 shrink-0 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-white object-contain"
    />
  );
}
