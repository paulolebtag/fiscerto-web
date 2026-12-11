"use client";

import * as React from "react";
import { Tooltip as TooltipPrimitive } from "radix-ui";
import { cn } from "@/lib/utils";

const TooltipProvider = TooltipPrimitive.Provider;
const TooltipRoot = TooltipPrimitive.Root;
const TooltipTrigger = TooltipPrimitive.Trigger;

function TooltipContent({
  className,
  sideOffset = 6,
  ...props
}: React.ComponentProps<typeof TooltipPrimitive.Content>) {
  return (
    <TooltipPrimitive.Portal>
      <TooltipPrimitive.Content
        data-slot="tooltip-content"
        sideOffset={sideOffset}
        className={cn(
          // `--z-tooltip` (1200), nao `z-50`. O shadcn traz `z-50` para TODO overlay
          // portalado, e essa escala nao conversa com a do Hubfiscal: `--z-sticky` e' 100.
          // Resultado: a barra de abas (sticky) pintava POR CIMA da metade de cima do
          // tooltip. A `.hf-tooltip` da components.css ja' usava o token -- eram duas
          // implementacoes do mesmo componente discordando.
          "z-[var(--z-tooltip)] overflow-hidden rounded-[var(--radius-xs)] bg-[var(--neutral-900)] px-2 py-1 text-[11px] text-[var(--neutral-50)] shadow-[var(--shadow-md)] animate-in fade-in-0 zoom-in-95",
          "dark:bg-[var(--neutral-100)] dark:text-[var(--neutral-900)]",
          className
        )}
        {...props}
      />
    </TooltipPrimitive.Portal>
  );
}

/**
 * Wrapper de conveniência. Para casos complexos use TooltipRoot+Trigger+Content.
 *
 * <Tooltip content="Visualizar"><button>...</button></Tooltip>
 */
export interface TooltipProps {
  content: React.ReactNode;
  children: React.ReactNode;
  side?: "top" | "right" | "bottom" | "left";
  /** Distancia do gatilho. Suba quando o gatilho vive dentro de uma barra com padding. */
  sideOffset?: number;
  delayDuration?: number;
  asChild?: boolean;
}

export function Tooltip({
  content,
  children,
  side = "top",
  sideOffset,
  delayDuration = 200,
  asChild = true,
}: TooltipProps) {
  return (
    <TooltipProvider delayDuration={delayDuration}>
      <TooltipRoot>
        <TooltipTrigger asChild={asChild}>{children}</TooltipTrigger>
        <TooltipContent side={side} sideOffset={sideOffset}>
          {content}
        </TooltipContent>
      </TooltipRoot>
    </TooltipProvider>
  );
}

export { TooltipProvider, TooltipRoot, TooltipTrigger, TooltipContent };
