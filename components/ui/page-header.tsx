import * as React from "react";
import { cn } from "@/lib/utils";

export interface PageHeaderProps
  extends Omit<React.HTMLAttributes<HTMLElement>, "title"> {
  eyebrow?: React.ReactNode;
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
}

/**
 * Header padrão de páginas internas do app.
 * - eyebrow: chapéu (categoria/grupo)
 * - title: H1
 * - description: subtitle
 * - actions: botões à direita
 */
export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  className,
  ...props
}: PageHeaderProps) {
  return (
    <header
      className={cn(
        "mb-6 flex items-end justify-between gap-4 border-b border-[var(--border-subtle)] pb-5",
        className
      )}
      {...props}
    >
      <div>
        {eyebrow && (
          <div className="mb-2 text-[10px] font-semibold uppercase tracking-[0.1em] text-[var(--text-tertiary)]">
            {eyebrow}
          </div>
        )}
        <h1 className="text-[28px] font-semibold leading-tight tracking-[-0.02em] text-foreground">
          {title}
        </h1>
        {description && (
          <p className="mt-2 max-w-[720px] text-[14px] leading-[1.55] text-[var(--text-secondary)]">
            {description}
          </p>
        )}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </header>
  );
}

/** Wrapper de seção dentro de páginas. */
export interface SectionProps
  extends Omit<React.HTMLAttributes<HTMLElement>, "title"> {
  title?: React.ReactNode;
  description?: React.ReactNode;
}

export function Section({
  title,
  description,
  children,
  className,
  ...props
}: SectionProps) {
  return (
    <section className={cn("mb-12", className)} {...props}>
      {title && (
        <h2 className="mb-1 text-[18px] font-semibold leading-tight tracking-[-0.01em] text-foreground">
          {title}
        </h2>
      )}
      {description && (
        <p className="mb-4 max-w-[680px] text-[13px] leading-[1.55] text-[var(--text-secondary)]">
          {description}
        </p>
      )}
      {children}
    </section>
  );
}
