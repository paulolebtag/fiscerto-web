"use client";

import * as React from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Chip } from "@/components/ui/chip";
import { CopyableValue } from "@/components/ui/copyable-value";
import { TaxProfilePanel, type ReviewItem } from "@/components/fiscal-audit/ReviewView";

/** Miniatura/foto grande do produto via proxy same-origin. Sem GTIN ou 404 → ícone. */
function ProductPhoto({ gtin, alt, size = 128 }: { gtin?: string | null; alt: string; size?: number }) {
  const digits = (gtin || "").replace(/\D/g, "");
  const temGtin = digits.length >= 8 && digits.length <= 14;
  const [erro, setErro] = React.useState(false);
  if (!temGtin || erro) {
    return (
      <div
        className="flex shrink-0 items-center justify-center rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-tertiary)]"
        style={{ width: size, height: size }}
      >
        <Icon name="package" size={Math.round(size / 3)} />
      </div>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`/api/product-image/${digits}`}
      alt={alt}
      onError={() => setErro(true)}
      className="shrink-0 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-white object-contain"
      style={{ width: size, height: size }}
    />
  );
}

export interface ProdutoResultViewProps {
  item: ReviewItem;
  /** Metadados do catálogo (quando a consulta veio de uma sugestão). */
  catalogo?: { gtin?: string | null; brand?: string | null; category?: string | null } | null;
  onNovaConsulta: () => void;
}

export function ProdutoResultView({ item, catalogo, onNovaConsulta }: ProdutoResultViewProps) {
  const ncm = item.item_resolved_ncm || null;
  const cest = item.item_resolved_cest || item.item_tax_snapshot?.federal?.cest || null;
  const semNcm = item.item_ncm_source === "none" || !ncm;
  const gtin = catalogo?.gtin ?? item.item_cean ?? null;
  const temSnapshot = !!(item.item_tax_snapshot?.estadual || item.item_tax_snapshot?.federal);

  return (
    <div className="mx-auto w-full max-w-3xl space-y-4">
      <div className="flex flex-col gap-4 rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:flex-row">
        <ProductPhoto gtin={gtin} alt={item.item_xprod} size={128} />
        <div className="min-w-0 flex-1 space-y-2">
          <h2 className="text-base font-semibold leading-snug text-[var(--text-primary)]">
            {item.item_xprod}
          </h2>
          <div className="flex flex-wrap items-center gap-1.5">
            {gtin ? (
              <CopyableValue value={gtin}>
                <Chip>GTIN {gtin}</Chip>
              </CopyableValue>
            ) : null}
            {catalogo?.brand ? <Chip>{catalogo.brand}</Chip> : null}
            {catalogo?.category ? <Chip>{catalogo.category}</Chip> : null}
          </div>
        </div>
      </div>

      {/* Destaque: NCM + CEST */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-[var(--text-tertiary)]">
            NCM
          </div>
          {semNcm ? (
            <Badge variant="danger">Não identificado</Badge>
          ) : (
            <CopyableValue value={ncm} iconSize={15}>
              <span className="hf-tabular text-2xl font-semibold text-[var(--text-primary)]">{ncm}</span>
            </CopyableValue>
          )}
        </div>
        <div className="rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-[var(--text-tertiary)]">
            CEST
          </div>
          {cest ? (
            <CopyableValue value={cest} iconSize={15}>
              <span className="hf-tabular text-2xl font-semibold text-[var(--text-primary)]">{cest}</span>
            </CopyableValue>
          ) : (
            <span className="hf-tabular text-2xl font-semibold text-[var(--text-tertiary)]">—</span>
          )}
        </div>
      </div>

      {semNcm && (
        <div className="flex items-start gap-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3 text-[13px] text-[var(--text-secondary)]">
          <Icon name="alertTriangle" size={16} className="mt-0.5 shrink-0 text-[var(--warning-600)]" />
          <span>
            NCM não identificado com confiança para esta descrição. Refine o texto do produto e
            tente novamente.
          </span>
        </div>
      )}

      {/* Tributação por estado (empresa escolhida traz UF/atividade) — reusa a ficha da auditoria */}
      {temSnapshot ? (
        <TaxProfilePanel snapshot={item.item_tax_snapshot} defaultOpen copyable />
      ) : (
        !semNcm && (
          <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3 text-[13px] text-[var(--text-tertiary)]">
            Sem regra de tributação cadastrada para este NCM na UF da empresa. NCM e CEST acima
            seguem válidos.
          </div>
        )
      )}

      <div className="flex justify-center pt-2">
        <Button variant="outline" onClick={onNovaConsulta}>
          <Icon name="search" size={14} /> Nova consulta
        </Button>
      </div>
    </div>
  );
}
