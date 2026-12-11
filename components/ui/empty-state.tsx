import * as React from "react";
import { cn } from "@/lib/utils";

export interface EmptyStateProps {
  icon?: React.ReactNode;
  title?: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}

/** Empty state — use sempre que uma listagem/tabela está vazia. */
export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: EmptyStateProps) {
  return (
    <div className={cn("hf-empty", className)}>
      {icon && <div className="hf-empty-icon">{icon}</div>}
      {title && <h3 className="hf-empty-title">{title}</h3>}
      {description && <p className="hf-empty-desc">{description}</p>}
      {action}
    </div>
  );
}
