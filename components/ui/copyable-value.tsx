"use client";

import * as React from "react";
import { Icon } from "@/components/ui/icon";
import { Tooltip } from "@/components/ui/tooltip";

/**
 * Valor com botão de copiar que só aparece no hover (ou foco). Ícone pequeno + tooltip "Copiar";
 * ao clicar, copia o `value` e mostra um check por ~1,2s. Silencioso se o clipboard estiver bloqueado.
 * Uso: <CopyableValue value="19042000" /> ou <CopyableValue value="19042000">{jsxFormatado}</CopyableValue>
 */
export function CopyableValue({
  value,
  children,
  className,
  iconSize = 12,
}: {
  value: string;
  children?: React.ReactNode;
  className?: string;
  iconSize?: number;
}) {
  const [copied, setCopied] = React.useState(false);

  async function copy(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1200);
    } catch {
      /* clipboard indisponível/bloqueado: falha silenciosa */
    }
  }

  return (
    <span className={"group/copy inline-flex items-center gap-1 " + (className ?? "")}>
      <span>{children ?? value}</span>
      <Tooltip content={copied ? "Copiado!" : "Copiar"}>
        <button
          type="button"
          onClick={copy}
          aria-label="Copiar"
          className="shrink-0 rounded-[var(--radius-xs)] p-0.5 text-[var(--text-tertiary)] opacity-0 transition-opacity hover:text-[var(--text-primary)] focus:opacity-100 focus:outline-none group-hover/copy:opacity-100"
        >
          <Icon name={copied ? "check" : "copy"} size={iconSize} />
        </button>
      </Tooltip>
    </span>
  );
}
